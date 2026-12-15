/**
 * Mandat D-288, tranche s36a1 (S36-a ; UC-03, UC-22, UC-27, UC-37 ; D-302, D-303) — « Exporter le dossier d'un projet », sur
 * l'application construite.
 *
 * Claire a le projet « Intranet » : un document en deux versions rangées dans le dossier partagé de l'entreprise, un visa
 * « Favorable » reçu inscrit sur la version 2. Elle ouvre **Sauvegarde et restauration**, carte **Exporter le dossier d'un
 * projet** : export chiffré (en-tête POSENC `dossier`, déchiffré par l'aide existante), puis en clair après l'avertissement
 * (« Annuler » n'écrit rien ; Échap le referme et rend le focus). L'archive en clair est extraite ; `index.html` est ouvert dans
 * une **fenêtre sans réseau** de l'application de test (session à part, réseau coupé, toute requête autre que `file:` refusée
 * et relevée) : « Version 2 », ligne du visa, lien « Ouvrir la pièce » résolu sur le dossier extrait. Relance de l'application ;
 * panne : une pièce retirée du dossier partagé → l'export se fait, le résultat et l'index disent « introuvable ».
 *
 * Limites : poste Windows, Explorateur (« Extraire tout »), Edge et `certutil` restent à qualifier (Q12). Accès limité : en V1
 * sans comptes (D-291 Q25), il est éprouvé en espace d'équipe simulé dans `tests/integration/mandat-s36a1-dossier.test.ts`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { StreamZipReader } from '../../src/backend/modules/backup/stream-zip';
import { formatDateFr } from '../../src/core/domain/dates';
import { visaLine } from '../../src/core/doc-reviews';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { launch, sandbox } from './app';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function stubSave(app: ElectronApplication, save: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, save);
}

const para = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const PASSWORD = 'Claire-dossier-2026';
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** Extrait une archive ZIP dans `dir` (lecteur ZIP du dépôt, portable ; le lecteur indépendant est éprouvé en intégration). */
async function extract(zip: string, dir: string): Promise<string[]> {
  const r = StreamZipReader.open(zip);
  try {
    const names: string[] = [];
    for (const e of r.entries) {
      const target = join(dir, ...e.name.split('/'));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, await r.readSmall(e));
      names.push(e.name);
    }
    return names;
  } finally {
    r.close();
  }
}

/**
 * Ouvre `index.html` dans une fenêtre cachée sans réseau : session propre, réseau coupé, toute requête autre que `file:` refusée et
 * relevée. Rend le texte de la page, les liens (adresses `file:` résolues) et les requêtes refusées.
 */
async function readIndexOffline(app: ElectronApplication, index: string): Promise<{ text: string; links: { text: string; href: string }[]; blocked: string[] }> {
  return app.evaluate(async ({ BrowserWindow, session }, file) => {
    const ses = session.fromPartition('dossier-tiers-sans-reseau');
    const blocked: string[] = [];
    ses.enableNetworkEmulation({ offline: true });
    ses.webRequest.onBeforeRequest((d, cb) => {
      const ok = d.url.startsWith('file:');
      if (!ok) blocked.push(d.url);
      cb({ cancel: !ok });
    });
    const w = new BrowserWindow({ show: false, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } });
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e) => e.preventDefault());
    try {
      await w.loadFile(file);
      const text = (await w.webContents.executeJavaScript('document.body.innerText')) as string;
      const links = (await w.webContents.executeJavaScript('Array.from(document.querySelectorAll("a")).map((a) => ({ text: a.textContent, href: a.href }))')) as { text: string; href: string }[];
      return { text, links, blocked };
    } finally {
      w.destroy();
    }
  }, index);
}

test('exporter le dossier d’un projet : chiffré, en clair après l’avertissement, index lu sans réseau, relance, pièce retirée', async () => {
  test.setTimeout(300_000);
  const poste = sandbox();
  const share = join(poste.root, 'Documents partagés');
  const sorties = join(poste.root, 'sorties');
  mkdirSync(share, { recursive: true });
  mkdirSync(sorties, { recursive: true });
  let v1Path = '';
  let v2Sha = '';
  let ref = '';
  let docId = '';

  {
    const { app, page } = await launch(poste);
    try {
      await page.getByLabel('Nom de l’espace').fill('Services numériques');
      await page.getByLabel('Dossier de l’espace').fill(join(poste.workspaces, 'Services numériques'));
      await page.getByLabel('Votre nom').fill('Claire');
      await page.locator('#ws-password').fill('essai-chiffrement');
      await page.locator('#ws-password2').fill('essai-chiffrement');
      await page.locator('#ws-remember').check();
      await page.getByRole('button', { name: 'Créer l’espace' }).click();
      await expect(page.locator('.sidebar-ws-name')).toHaveText('Services numériques');
      await api(page, 'documents.setFolder', { folderPath: share });
      await api(page, 'methods.importDefinition', { definition: noteMethod() });
      const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: NOTE_METHOD_KEY });
      await api(page, 'projects.create', { name: 'Refonte RH', methodKey: NOTE_METHOD_KEY });
      const doc = await api<{ item: { id: string; ref: string } }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(poste.root, 'Cahier.docx'), para('Cahier des charges, première rédaction')), title: 'Cahier des charges' });
      ref = doc.item.ref;
      docId = doc.item.id;
      await api(page, 'documents.importVersion', { documentId: doc.item.id, sourcePath: writeDocx(join(poste.root, 'Cahier-v2.docx'), para('Cahier des charges, version relue')) });
      const detail = await api<{ versions: { id: string; version: number; absolutePath: string; sha256: string }[] }>(page, 'documents.get', { documentId: doc.item.id });
      expect(detail.versions.map((v) => v.version)).toEqual([1, 2]);
      v1Path = detail.versions[0]!.absolutePath;
      v2Sha = detail.versions[1]!.sha256;
      expect(v1Path.startsWith(share)).toBe(true);
      const opened = await api<{ circuits: { reviewers: { id: string }[] }[] }>(page, 'docReview.open', { documentId: doc.item.id, versionId: detail.versions[1]!.id, version: 2, reviewers: [{ accountId: null, name: 'Marie Martin' }] });
      await api(page, 'docReview.inscribeVisa', { reviewerId: opened.circuits[0]!.reviewers[0]!.id, verdict: 'favorable', source: 'courriel du 3 décembre' });
      const choice = page.getByTestId('menu-model-choice');
      if (await choice.isVisible().catch(() => false)) await choice.getByRole('button', { name: 'Décider plus tard' }).click();

      // Carte « Exporter le dossier d'un projet », sous « Exporter les données ».
      await page.getByRole('button', { name: 'Sauvegarde et restauration' }).click();
      const card = page.getByTestId('backup-dossier');
      await expect(card.getByRole('heading', { name: 'Exporter le dossier d’un projet' })).toBeVisible();
      await expect(card.getByRole('radio', { name: /Dossier chiffré par un mot de passe/ })).toBeChecked();
      const exporter = card.getByRole('button', { name: 'Exporter le dossier…' });
      await expect(exporter).toBeDisabled();
      await expect(card.getByLabel('Projet')).toContainText('Refonte RH');
      await card.getByLabel('Projet').selectOption({ label: 'Intranet' });
      await card.getByLabel('Mot de passe du dossier', { exact: true }).fill(PASSWORD);
      await card.getByLabel('Confirmer le mot de passe du dossier').fill(`${PASSWORD}-faux`);
      await expect(card.getByText('Les deux mots de passe ne correspondent pas.')).toBeVisible();
      await expect(exporter).toBeDisabled();
      await card.getByLabel('Confirmer le mot de passe du dossier').fill(PASSWORD);
      await expect(exporter).toBeEnabled();

      // 1. Chiffré.
      const chiffre = join(sorties, 'intranet.posdossier');
      await stubSave(app, chiffre);
      await exporter.click();
      await expect(card.getByTestId('backup-dossier-result')).toHaveText(/^Dossier exporté \(chiffré\) : 1 document, 2 versions, 2 pièces, 1 visa, \d+ événements\.$/);
      await expect(card.getByLabel('Mot de passe du dossier', { exact: true })).toHaveValue('');
      const onDisk = readFileSync(chiffre);
      expect(JSON.parse(onDisk.subarray(0, onDisk.indexOf(10)).toString('utf8'))).toMatchObject({ format: 'project-os/encrypted', kind: 'dossier' });
      expect(onDisk.includes(Buffer.from('index.html'))).toBe(false);
      const { plain } = await decryptPayload(chiffre, { password: PASSWORD });
      const dechiffre = join(poste.root, 'dechiffre.zip');
      writeFileSync(dechiffre, plain);
      const names1 = await extract(dechiffre, join(poste.root, 'dechiffre'));
      expect(names1).toEqual(expect.arrayContaining(['index.html', 'LISEZMOI.txt', 'dossier.json', 'journal.csv']));

      // 2. En clair : avertissement ; « Annuler » n'écrit rien ; Échap le referme et rend le focus.
      await card.getByRole('radio', { name: /Dossier en clair, lisible sans Project OS/ }).check();
      await expect(card.getByLabel('Mot de passe du dossier', { exact: true })).toHaveCount(0);
      const annule = join(sorties, 'annule.zip');
      await stubSave(app, annule);
      const enClair = card.getByRole('button', { name: 'Exporter le dossier en clair…' });
      await enClair.click();
      const warning = page.getByRole('dialog', { name: 'Exporter le dossier en clair ?' });
      await expect(warning).toContainText('Toute personne qui obtient le fichier lit tout le dossier, documents compris.');
      await warning.getByRole('button', { name: 'Annuler' }).click();
      await expect(warning).toBeHidden();
      await enClair.click();
      await expect(warning).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(warning).toBeHidden();
      await expect(enClair).toBeFocused();
      expect(existsSync(annule)).toBe(false);
      const clair = join(sorties, 'intranet.zip');
      await stubSave(app, clair);
      await enClair.click();
      await warning.getByRole('button', { name: 'Exporter en clair' }).click();
      await expect(card.getByTestId('backup-dossier-result')).toContainText('Dossier exporté (en clair) : 1 document, 2 versions, 2 pièces, 1 visa,');
      expect(existsSync(annule)).toBe(false);

      // 3. Archive extraite ; `index.html` lu dans une fenêtre sans réseau ; lien de la pièce résolu sur le dossier extrait.
      const dir = join(poste.root, 'extrait');
      const names = await extract(clair, dir);
      const index = await readIndexOffline(app, join(dir, 'index.html'));
      expect(index.blocked).toEqual([]);
      expect(index.text).toContain('Dossier du projet « Intranet »');
      expect(index.text).toContain('Version 2');
      // Ligne du visa calculée par `visaLine` à partir de ce que rend `docReview.list` (jamais écrite en dur : D-298, J4-b).
      const list = await api<{ team: boolean; circuits: { reviewers: { name: string; verdict: 'favorable'; inscribed: boolean; source: string | null; givenByName: string | null; givenAt: string }[] }[] }>(page, 'docReview.list', { documentId: docId });
      const r = list.circuits[0]!.reviewers[0]!;
      expect(index.text).toContain(visaLine({ name: r.name, verdict: r.verdict, inscribed: r.inscribed, source: r.source, byName: r.givenByName ?? 'une personne', date: `${formatDateFr(r.givenAt.slice(0, 10))} (UTC)`, team: list.team }));
      expect(index.text).toContain('Ce qui n’est pas dans ce dossier');
      expect(index.text).toContain('Aucune : chaque pièce a l’empreinte de sa version enregistrée.');
      const opens = index.links.filter((l) => l.text === 'Ouvrir la pièce');
      expect(opens).toHaveLength(2);
      for (const l of index.links) {
        expect(l.href.startsWith('file:')).toBe(true);
        expect(existsSync(fileURLToPath(l.href)), l.href).toBe(true);
      }
      const v2 = opens.map((l) => fileURLToPath(l.href)).find((p) => p.endsWith('v2.docx'))!;
      expect(sha(readFileSync(v2))).toBe(v2Sha);
      expect(names).toContain(`documents/${ref}/v2.docx`);
    } finally {
      await app.close();
    }
  }

  // 4. Relance de l'application, puis panne : la version 1 est retirée du dossier partagé.
  rmSync(v1Path);
  {
    const { app, page } = await launch(poste);
    try {
      // Réouverture au démarrage (en cours pendant l'écran de chargement) ou accueil : attendre l'un des deux avant de choisir
      // (US-017 : la réouverture ne fige plus le processus principal, l'écran peut donc s'afficher avant sa fin).
      const reopened = page.locator('.sidebar-ws-name');
      const home = page.getByRole('button', { name: /Services numériques/ }).first();
      await expect(reopened.or(home).first()).toBeVisible();
      if (!(await reopened.isVisible())) await home.click();
      await expect(page.locator('.sidebar-ws-name')).toHaveText('Services numériques');
      const choice = page.getByTestId('menu-model-choice');
      if (await choice.isVisible().catch(() => false)) await choice.getByRole('button', { name: 'Décider plus tard' }).click();
      await page.getByRole('button', { name: 'Sauvegarde et restauration' }).click();
      const card = page.getByTestId('backup-dossier');
      await card.getByLabel('Projet').selectOption({ label: 'Intranet' });
      await card.getByRole('radio', { name: /Dossier en clair, lisible sans Project OS/ }).check();
      const panne = join(sorties, 'intranet-panne.zip');
      await stubSave(app, panne);
      await card.getByRole('button', { name: 'Exporter le dossier en clair…' }).click();
      await page.getByRole('dialog', { name: 'Exporter le dossier en clair ?' }).getByRole('button', { name: 'Exporter en clair' }).click();
      await expect(card.getByTestId('backup-dossier-result')).toContainText('1 document, 2 versions, 1 pièce, 1 visa,');
      await expect(card.getByTestId('backup-dossier-result')).toContainText('1 pièce introuvable : voir l’index.');
      const dir = join(poste.root, 'extrait-panne');
      const names = await extract(panne, dir);
      expect(names).not.toContain(`documents/${ref}/v1.docx`);
      const index = await readIndexOffline(app, join(dir, 'index.html'));
      expect(index.blocked).toEqual([]);
      expect(index.text).toContain('Pièces manquantes ou différentes');
      expect(index.text).toContain(`${ref} — Cahier des charges, version 1, introuvable, non copiée`);
      expect(index.links.filter((l) => l.text === 'Ouvrir la pièce')).toHaveLength(1);
    } finally {
      await app.close();
    }
  }
});
