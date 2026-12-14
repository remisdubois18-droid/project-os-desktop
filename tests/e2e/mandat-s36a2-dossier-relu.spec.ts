/**
 * Mandat D-288, tranche s36a2 (S36-a, suite ; UC-03, UC-22, UC-27 ; D-302, D-303) — « Ouvrir et vérifier un dossier exporté »,
 * pièces jointes et raccourci de la fiche du projet, sur l'application construite.
 *
 * Poste A : Claire a le projet « Intranet » (un document en deux versions, une réunion avec une pièce jointe). Dans la **fiche du
 * projet**, près de « Clôturer », **Exporter le dossier du projet…** ouvre la fenêtre de l'export, projet déjà choisi : dossier
 * chiffré, résultat « 1 pièce jointe ».
 *
 * Poste B : Marie, **profil neuf**, sans espace ouvert (accueil). Le dossier chiffré est relu par l'appel du pont sans espace :
 * mauvais mot de passe refusé, rien d'écrit ; bon mot de passe : 3 pièces conformes. Puis, toujours sans espace, l'accueil →
 * « Autres façons de commencer » → **Ouvrir un dossier exporté…** : mot de passe faux (refus clair, rien d'écrit), puis bon mot de
 * passe → dossier extrait, `index.html` lu (pièce jointe nommée). **Relance** de l'application **entre deux opérations** (pas
 * pendant une extraction : l'annulation au milieu est éprouvée en intégration), puis panne : une archive dont une pièce a été remplacée après l'export →
 * « 2 pièces conformes, 1 altérée, 0 manquante », la pièce est nommée.
 *
 * Limites : poste Windows, Explorateur, Edge (Q12). Accès limité : en V1 sans comptes (D-291 Q25), le raccourci absent sans le
 * droit est éprouvé par `tests/unit-web/mandat-s36a2-fenetres.test.ts`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { StreamZipReader, StreamZipWriter } from '../../src/backend/modules/backup/stream-zip';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function invoke(page: Page, method: string, params?: unknown): Promise<{ ok: boolean; data?: any; error?: { code: string; message: string } }> {
  return page.evaluate(
    async ([m, p]) => (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never) as Promise<never>,
    [method, params] as const,
  );
}
async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  const r = await invoke(page, method, params);
  if (!r.ok) throw new Error(`${r.error!.code} : ${r.error!.message}`);
  return r.data as T;
}
async function stubSave(app: ElectronApplication, save: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, save);
}
async function stubOpen(app: ElectronApplication, file: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, file);
}
async function laterChoice(page: Page): Promise<void> {
  const choice = page.getByTestId('menu-model-choice');
  if (await choice.isVisible().catch(() => false)) await choice.getByRole('button', { name: 'Décider plus tard' }).click();
}
async function createSpace(page: Page, dir: string, name: string, user: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.getByLabel('Votre nom').fill(user);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

/** Accueil sans espace : « Autres façons de commencer », puis « Ouvrir un dossier exporté… ». */
async function openFromWelcome(page: Page): Promise<void> {
  const more = page.locator('[data-welcome-actions]');
  if (!(await more.evaluate((el) => (el as unknown as { open: boolean }).open))) await more.locator('summary').click();
  await more.getByRole('button', { name: 'Ouvrir un dossier exporté…' }).click();
}

/** Copie d'une archive ZIP dont l'entrée `entry` a un autre contenu (lecteur et écrivain ZIP du dépôt). */
async function rewrite(from: string, to: string, entry: string, content: string): Promise<void> {
  const r = StreamZipReader.open(from);
  const w = new StreamZipWriter(to, {});
  try {
    for (const e of r.entries) {
      const data = e.name === entry ? Buffer.from(content, 'utf8') : await r.readSmall(e);
      const g = w.add(e.name, { kind: 'buffer', data }, new Date());
      while (!g.next().done);
    }
    w.finish();
  } finally {
    w.close();
    r.close();
  }
}

const para = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const PASSWORD = 'Claire-dossier-2026';

test('dossier relu sur un second poste : raccourci de la fiche, pièce jointe, sans espace, mot de passe faux, relance, pièce altérée', async () => {
  test.setTimeout(300_000);
  const a = sandbox();
  const echange = join(a.root, 'echange');
  mkdirSync(echange, { recursive: true });
  const dossier = join(echange, 'intranet.posdossier');

  // --- Poste A : export par le raccourci de la fiche du projet.
  {
    const { app, page } = await launch(a);
    try {
      await createSpace(page, join(a.workspaces, 'Services numériques'), 'Services numériques', 'Claire');
      await api(page, 'methods.importDefinition', { definition: noteMethod() });
      const project = await api<{ id: string }>(page, 'projects.create', { name: 'Intranet', methodKey: NOTE_METHOD_KEY });
      const doc = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(a.root, 'Cahier.docx'), para('Cahier des charges')), title: 'Cahier des charges' });
      await api(page, 'documents.importVersion', { documentId: doc.item.id, sourcePath: writeDocx(join(a.root, 'Cahier-v2.docx'), para('Cahier des charges relu')) });
      const meeting = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de pilotage', date: '2026-12-01' });
      const plan = join(a.root, 'Plan d’accès.pdf');
      writeFileSync(plan, '%PDF-1.4 plan fictif\n');
      await api(page, 'meetings.addAttachment', { meetingId: meeting.meeting.id, sourcePath: plan });
      await laterChoice(page);

      await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
      await page.locator('.project-card', { hasText: 'Intranet' }).click();
      await ongletProjet(page, 'Fiche projet');
      const shortcut = page.getByTestId('project-dossier-shortcut');
      await shortcut.getByRole('button', { name: 'Exporter le dossier du projet…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Exporter le dossier du projet' });
      await expect(dialog.getByTestId('backup-dossier-fixed')).toHaveText('Projet : Intranet');
      await dialog.getByLabel('Mot de passe du dossier', { exact: true }).fill(PASSWORD);
      await dialog.getByLabel('Confirmer le mot de passe du dossier').fill(PASSWORD);
      await stubSave(app, dossier);
      await dialog.getByRole('button', { name: 'Exporter le dossier…' }).click();
      await expect(dialog.getByTestId('backup-dossier-result')).toContainText('Dossier exporté (chiffré) : 1 document, 2 versions, 2 pièces, 1 pièce jointe,');
      expect(existsSync(dossier)).toBe(true);
    } finally {
      await app.close();
    }
  }

  // --- Poste B : profil neuf, aucun espace ouvert.
  const b = sandbox();
  const bureau = join(b.root, 'bureau');
  mkdirSync(bureau, { recursive: true });
  {
    const { app, page } = await launch(b);
    try {
      await expect(page.getByRole('button', { name: 'Créer l’espace' })).toBeVisible();
      expect(await api(page, 'workspace.current')).toBeNull();
      const wrongDir = join(bureau, 'mauvais');
      const wrong = await invoke(page, 'backup.verifyProjectDossier', { path: dossier, password: 'pas-le-bon-mot', output: 'directory', destination: wrongDir });
      expect(wrong.ok).toBe(false);
      expect(wrong.error!.message).toContain('Mot de passe incorrect');
      expect(readdirSync(bureau)).toEqual([]);
      const zip = join(bureau, 'intranet.zip');
      const ok = await api<{ summary: string; output: { path: string } }>(page, 'backup.verifyProjectDossier', { path: dossier, password: PASSWORD, output: 'zip', destination: zip });
      expect(ok.summary).toBe('3 pièces conformes, 0 altérée, 0 manquante');
      expect(ok.output.path).toBe(zip);
      expect(await api(page, 'workspace.current')).toBeNull();

      // Fenêtre « Ouvrir un dossier exporté » depuis l'accueil, toujours sans espace (« Autres façons de commencer »).
      await openFromWelcome(page);
      const dialog = page.getByRole('dialog', { name: 'Ouvrir un dossier exporté' });
      await stubOpen(app, dossier);
      await dialog.getByRole('button', { name: 'Choisir le fichier du dossier…' }).click();
      await expect(dialog.getByTestId('dossier-open-file')).toHaveText('intranet.posdossier');
      await dialog.getByLabel('Mot de passe du dossier').fill('pas-le-bon-mot');
      await expect(dialog.getByRole('radio', { name: /L’extraire dans un dossier/ })).toBeChecked();
      const extrait = join(bureau, 'Dossier Intranet');
      await stubSave(app, extrait);
      await dialog.getByRole('button', { name: 'Ouvrir et vérifier…' }).click();
      await expect(dialog.getByText(/Mot de passe incorrect/)).toBeVisible();
      expect(existsSync(extrait)).toBe(false);
      await dialog.getByLabel('Mot de passe du dossier').fill(PASSWORD);
      await dialog.getByRole('button', { name: 'Ouvrir et vérifier…' }).click();
      const result = dialog.getByTestId('dossier-open-result');
      await expect(result).toContainText('Dossier du projet « Intranet », exporté par Claire');
      await expect(result).toContainText('3 pièces conformes, 0 altérée, 0 manquante');
      await expect(result).toContainText(join(extrait, 'index.html'));
      const index = readFileSync(join(extrait, 'index.html'), 'utf8');
      expect(index).toContain('Pièces jointes des cartes et des réunions');
      expect(index).toContain('Plan d’accès.pdf');
      expect(readdirSync(bureau).sort()).toEqual(['Dossier Intranet', 'intranet.zip']);
      expect(await api(page, 'workspace.current')).toBeNull();
    } finally {
      await app.close();
    }
  }

  // --- Relance du poste B au milieu, puis panne : une pièce de l'archive remplacée après l'export.
  const zip = join(bureau, 'intranet.zip');
  const altere = join(bureau, 'intranet-altere.zip');
  const entry = (() => {
    const r = StreamZipReader.open(zip);
    try {
      return r.entries.map((e) => e.name).find((n) => n.endsWith('v1.docx'))!;
    } finally {
      r.close();
    }
  })();
  await rewrite(zip, altere, entry, 'Contenu remplacé après l’export');
  {
    const { app, page } = await launch(b);
    try {
      // Relance entre deux opérations : toujours l'accueil, aucun espace ; la carte de « Sauvegarde et restauration » est éprouvée
      // en unit-web (même fenêtre).
      expect(await api(page, 'workspace.current')).toBeNull();
      await openFromWelcome(page);
      const dialog = page.getByRole('dialog', { name: 'Ouvrir un dossier exporté' });
      await stubOpen(app, altere);
      await dialog.getByRole('button', { name: 'Choisir le fichier du dossier…' }).click();
      await expect(dialog.getByLabel('Mot de passe du dossier')).toHaveCount(0);
      await expect(dialog.getByRole('radio', { name: /Enregistrer l’archive déchiffrée/ })).toHaveCount(0);
      await dialog.getByRole('radio', { name: /Le vérifier seulement/ }).check();
      await dialog.getByRole('button', { name: 'Ouvrir et vérifier…' }).click();
      const result = dialog.getByTestId('dossier-open-result');
      await expect(result).toContainText('2 pièces conformes, 1 altérée, 0 manquante');
      await expect(dialog.getByTestId('dossier-open-problems')).toContainText(/Version 1 de « [^»]*Cahier des charges\.docx » : altérée/);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    } finally {
      await app.close();
    }
  }
});
