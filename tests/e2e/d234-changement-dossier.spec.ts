/**
 * D234-CHANGEMENT-DOSSIER (UC-02, UC-42) — changer le « Dossier des documents » par l'écran, dans l'application assemblée, quand
 * le dossier d'un document de l'ancien dossier partagé a été remplacé par un lien (lien réel, Linux) : « Changer de dossier… » →
 * la liste des éléments refusés s'affiche, sans identifiant ; le réglage reste l'ancien dossier ; les autres fichiers sont dans
 * le nouveau dossier ; rien n'a été lu au-delà du lien → la case, puis « Changer quand même » → réglage changé, liste rappelée ;
 * l'ancien dossier est intact. Le bouton rappelle réellement `documents.setFolder` avec `acceptRefused` (suite de la relecture de
 * l'étape a : le branchement du bouton n'était éprouvé que par un rendu statique).
 * Second parcours (décision d'ORCH, D-235) : retour dans l'espace. Une version enregistrée remplacée par un lien : refus, la liste
 * seule, jamais le choix ; la seule copie de travail remplacée par un lien : la case et « Changer quand même », clic réel, retour fait.
 * Le dialogue natif est simulé comme dans `documents-dossier-partage.spec.ts` (`dialog.showOpenDialog`) ; il n'est pas éprouvé
 * ici, pas plus que Windows (jonction, disque monté sans lettre : `tests/unit/d234-changement-dossier-windows.test.ts`).
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, writeDocx } from '../fixtures/documents/docx-builder';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const SECRET = 'CONTENU-TEMOIN-HORS-DES-RACINES';

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

/** Fichiers ordinaires sous un dossier (chemins relatifs), sans suivre de lien ; vide si le dossier n'existe pas. */
function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(d, e.name));
      else if (e.isFile()) out.push(relative(dir, join(d, e.name)));
    }
  };
  walk(dir);
  return out;
}

/** Instantané d'une arborescence, liens compris (sans les suivre) : chemin → contenu, cible du lien, ou « dossier ». */
function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string, rel: string) => {
    for (const name of readdirSync(d).sort()) {
      const path = join(d, name);
      const r = rel ? `${rel}/${name}` : name;
      const st = lstatSync(path);
      if (st.isSymbolicLink()) out[r] = `lien → ${readlinkSync(path)}`;
      else if (st.isDirectory()) {
        out[r] = 'dossier';
        walk(path, r);
      } else out[r] = readFileSync(path).toString('base64');
    }
  };
  walk(root, '');
  return out;
}

test('changement de dossier avec le dossier d’un document remplacé par un lien : liste, réglage gardé, « Changer quand même », ancien dossier intact', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace partage');
  const oldShare = join(s.root, 'partage-ancien');
  const newShare = join(s.root, 'partage-nouveau');
  const away = join(s.root, 'hors-des-racines');
  for (const d of [oldShare, newShare, away]) mkdirSync(d, { recursive: true });
  const template = writeDocx(join(s.root, 'Compte rendu.docx'), [p('Projet : {{projet}}')].join(''));

  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace partage');
    await page.getByLabel('Dossier de l’espace').fill(wsDir);
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace partage');
    await page.evaluate(async (definition) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('methods.importDefinition', { definition });
      if (!r.ok) throw new Error(r.error.message);
    }, documentsSimpleMethod());
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    await page.getByRole('radio', { name: /exemple documentaire/ }).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Refonte intranet');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain('Documents');

    // Modèle publié, puis ancien dossier partagé réglé (copie vérifiée du modèle).
    const dialog = page.getByRole('dialog');
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Modèles de documents', exact: true }).click();
    await stubChoose(app, template);
    await page.getByRole('button', { name: 'Importer un modèle…' }).click();
    await dialog.getByRole('button', { name: 'Parcourir…' }).click();
    await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode simple — exemple documentaire (1.0.0)' });
    await dialog.getByRole('button', { name: 'Importer' }).click();
    await expect(dialog).toBeHidden();
    const tpl = page.locator('.documents-template[data-template="Compte rendu"]');
    await tpl.getByLabel('Donnée pour « projet »').selectOption({ label: 'Projet — Nom' });
    await tpl.getByLabel('Donnée pour « reference »').selectOption({ label: 'Document — Référence' });
    await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
    await expect(tpl.locator('.documents-ok')).toContainText('Tous les champs sont reliés à des données de la méthode');
    await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
    await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');

    await nav.getByRole('button', { name: 'Dossier des documents', exact: true }).click();
    const screen = page.locator('.documents-folder');
    await stubChoose(app, oldShare);
    await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
    await expect(screen.getByRole('status')).toContainText('Réglage enregistré : 1 fichier copié (empreinte vérifiée)');
    await expect(screen.locator('code')).toHaveText(oldShare);

    // Un document généré : sa copie de travail et sa version 1 sont dans l'ancien dossier partagé.
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await ongletProjet(page, 'Documents', { exact: true });
    await page.getByRole('button', { name: 'Générer un document' }).click();
    await dialog.getByRole('button', { name: 'Générer' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.documents-document[data-document-ref="DOC-1"] .documents-header')).toContainText('Version 1');
    const ofDocument = filesUnder(oldShare).filter((f) => f.includes('DOC-1'));
    expect(ofDocument).toHaveLength(2);

    // Le dossier du document est déplacé hors des racines et remplacé par un lien ; un fichier témoin est posé derrière le lien.
    const folderName = ofDocument[0]!.split(sep)[0]!;
    const folder = join(oldShare, folderName);
    const moved = join(away, 'dossier-du-document');
    renameSync(folder, moved);
    writeFileSync(join(moved, 'piege.txt'), SECRET);
    symlinkSync(moved, folder, 'dir');
    const before = snapshot(oldShare);
    const movedBefore = snapshot(moved);

    // 1. « Changer de dossier… » : refus, liste des éléments refusés, réglage gardé, les autres fichiers copiés.
    await nav.getByRole('button', { name: 'Dossier des documents', exact: true }).click();
    await stubChoose(app, newShare);
    await screen.getByRole('button', { name: 'Changer de dossier…' }).click();
    await expect(screen.getByRole('alert')).toContainText('le réglage n’a pas été modifié');
    const refused = screen.locator('.documents-folder-refused');
    await expect(refused).toContainText('1 élément n’a pas été lu ni copié :');
    await expect(refused.locator('li')).toHaveCount(1);
    // « côté : texte du serveur » : le libellé n'est écrit qu'une fois, dans le texte (décision d'ORCH, D-235).
    await expect(refused.locator('li')).toHaveText(/^Dans l’ancien dossier : Dossier du document « [^»]+ » est un lien : Project OS ne le suit pas et ne l’a pas copié\. Remettez à sa place le dossier ou le fichier d’origine, puis recommencez\. La copie de travail de ce document peut avoir été modifiée ; si vous changez quand même, elle reste dans l’ancien dossier\.$/);
    expect((await refused.locator('li').innerText()).match(/Dossier du document/g)).toHaveLength(1);
    await expect(screen.getByRole('status')).toContainText('1 fichier a déjà été copié dans le nouveau dossier.');
    await expect(screen.getByRole('status')).toContainText('Le dossier des documents n’a pas été changé : les documents restent lus depuis l’ancien dossier, qui n’a pas été vidé.');
    expect(await refused.innerText()).not.toMatch(UUID);
    expect(await refused.innerText()).not.toContain(folderName);
    await expect(screen.locator('code')).toHaveText(oldShare);
    expect(filesUnder(newShare)).toHaveLength(1); // le modèle seul
    expect(filesUnder(newShare).some((f) => f.includes('DOC-1') || f.includes('piege'))).toBe(false);
    for (const f of filesUnder(newShare)) expect(readFileSync(join(newShare, f)).includes(SECRET)).toBe(false);

    // 2. La case commande le bouton ; « Changer quand même » change le réglage et rappelle la liste.
    const group = screen.getByRole('group', { name: 'Changer quand même' });
    const accept = group.getByRole('button', { name: 'Changer quand même' });
    await expect(accept).toBeDisabled();
    await expect(group).toContainText('Pour les retrouver ensuite, revenez à l’ancien dossier : leurs fichiers y sont restés.');
    await group.getByRole('checkbox', { name: /Je comprends que ces documents seront introuvables depuis ce poste/ }).check();
    await expect(accept).toBeEnabled();
    await accept.click();
    await expect(screen.getByRole('status')).toContainText('Réglage enregistré : 0 fichier copié (empreinte vérifiée), 1 déjà présent à l’identique, 1 fichier enregistré manquant.');
    await expect(screen.locator('code')).toHaveText(newShare);
    await expect(screen.locator('.badge', { hasText: 'joignable' })).toBeVisible();
    await expect(refused.locator('li')).toHaveCount(1);
    await expect(refused.locator('li')).toContainText(/^Dans l’ancien dossier : Dossier du document « [^»]+ » est un lien/);
    await expect(screen.getByRole('button', { name: 'Changer quand même' })).toHaveCount(0);
    await expect(screen.getByRole('alert')).toHaveCount(0);
    expect(await screen.innerText()).not.toMatch(UUID);
    const stored = await page.evaluate(async () => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('documents.getFolder', {});
      if (!r.ok) throw new Error(r.error.message);
      return (r.data as { folder: string | null }).folder;
    });
    expect(stored).toBe(newShare);

    // 3. L'ancien dossier est intact (lien compris), comme ce qui se trouve derrière le lien ; rien n'en a été copié.
    expect(snapshot(oldShare)).toEqual(before);
    expect(snapshot(moved)).toEqual(movedBefore);
    expect(filesUnder(newShare)).toHaveLength(1);
  } finally {
    await app.close();
  }
});

test('retour dans l’espace : une version refusée, la liste seule ; la seule copie de travail refusée, « Changer quand même » fait le retour', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace partage');
  const oldShare = join(s.root, 'partage-ancien');
  const away = join(s.root, 'hors-des-racines');
  for (const d of [oldShare, away]) mkdirSync(d, { recursive: true });
  writeFileSync(join(away, 'secret.txt'), SECRET);
  const template = writeDocx(join(s.root, 'Compte rendu.docx'), [p('Projet : {{projet}}')].join(''));

  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace partage');
    await page.getByLabel('Dossier de l’espace').fill(wsDir);
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace partage');
    await page.evaluate(async (definition) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('methods.importDefinition', { definition });
      if (!r.ok) throw new Error(r.error.message);
    }, documentsSimpleMethod());
    await page.getByRole('button', { name: 'Nouveau projet' }).click();
    await page.getByRole('radio', { name: /exemple documentaire/ }).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Refonte intranet');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain('Documents');

    // Modèle publié, puis ancien dossier partagé réglé (copie vérifiée du modèle).
    const dialog = page.getByRole('dialog');
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Modèles de documents', exact: true }).click();
    await stubChoose(app, template);
    await page.getByRole('button', { name: 'Importer un modèle…' }).click();
    await dialog.getByRole('button', { name: 'Parcourir…' }).click();
    await dialog.getByRole('combobox', { name: 'Méthode', exact: true }).selectOption({ label: 'Méthode simple — exemple documentaire (1.0.0)' });
    await dialog.getByRole('button', { name: 'Importer' }).click();
    await expect(dialog).toBeHidden();
    const tpl = page.locator('.documents-template[data-template="Compte rendu"]');
    await tpl.getByLabel('Donnée pour « projet »').selectOption({ label: 'Projet — Nom' });
    await tpl.getByLabel('Donnée pour « reference »').selectOption({ label: 'Document — Référence' });
    await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
    await expect(tpl.locator('.documents-ok')).toContainText('Tous les champs sont reliés à des données de la méthode');
    await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
    await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');

    await nav.getByRole('button', { name: 'Dossier des documents', exact: true }).click();
    const screen = page.locator('.documents-folder');
    await stubChoose(app, oldShare);
    await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
    await expect(screen.getByRole('status')).toContainText('Réglage enregistré : 1 fichier copié (empreinte vérifiée)');
    await expect(screen.locator('code')).toHaveText(oldShare);

    // Un document généré : sa copie de travail et sa version 1 sont dans l'ancien dossier partagé.
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await ongletProjet(page, 'Documents', { exact: true });
    await page.getByRole('button', { name: 'Générer un document' }).click();
    await dialog.getByRole('button', { name: 'Générer' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.documents-document[data-document-ref="DOC-1"] .documents-header')).toContainText('Version 1');
    const ofDocument = filesUnder(oldShare).filter((f) => f.includes('DOC-1'));
    expect(ofDocument).toHaveLength(2);
    const version = join(oldShare, ofDocument.find((f) => f.split(sep).includes('versions'))!);
    const working = join(oldShare, ofDocument.find((f) => !f.split(sep).includes('versions'))!);
    const inSpace = () => filesUnder(join(wsDir, 'files', 'documents'));
    const refused = screen.locator('.documents-folder-refused');
    const back = screen.getByRole('button', { name: 'Ranger de nouveau les documents dans l’espace' });
    await nav.getByRole('button', { name: 'Dossier des documents', exact: true }).click();

    // 1. La version enregistrée et la copie de travail sont remplacées par des liens : le retour est refusé (il manquerait une
    //    version dans l'espace), la liste seule, jamais le choix.
    const versionKept = join(away, 'version-gardee.docx');
    renameSync(version, versionKept);
    symlinkSync(join(away, 'secret.txt'), version);
    renameSync(working, join(away, 'copie-de-travail-gardee.docx'));
    symlinkSync(join(away, 'secret.txt'), working);
    await back.click();
    await expect(screen.getByRole('alert')).toContainText('1 fichier de document est introuvable');
    await expect(refused.locator('li')).toHaveCount(2);
    await expect(refused.locator('li').filter({ hasText: 'une version' })).toHaveText(/^Dans l’ancien dossier : Dossier du document « [^»]+ », une version est un lien/);
    await expect(screen.getByRole('button', { name: 'Changer quand même' })).toHaveCount(0);
    await expect(screen.getByRole('checkbox')).toHaveCount(0);
    await expect(screen.locator('code')).toHaveText(oldShare);

    // 2. La version est remise ; seule la copie de travail reste un lien : refus qui laisse le choix.
    unlinkSync(version);
    renameSync(versionKept, version);
    const before = snapshot(oldShare);
    await back.click();
    await expect(screen.getByRole('alert')).toContainText('le réglage n’a pas été modifié');
    await expect(refused.locator('li')).toHaveText(/^Dans l’ancien dossier : Dossier du document « [^»]+ », la copie de travail est un lien : Project OS ne le suit pas et ne l’a pas copié\./);
    await expect(screen.locator('code')).toHaveText(oldShare);
    await expect(screen.getByRole('status')).toContainText('1 fichier a déjà été copié dans le nouveau dossier.');
    const group = screen.getByRole('group', { name: 'Changer quand même' });
    const accept = group.getByRole('button', { name: 'Changer quand même' });
    await expect(accept).toBeDisabled();
    await group.getByRole('checkbox', { name: /Je comprends que ces documents seront introuvables depuis ce poste/ }).check();
    await accept.click();

    // 3. Le retour est fait : les documents sont dans l'espace, la liste est rappelée, rien n'a été lu à travers le lien.
    await expect(screen).toContainText('Les documents sont rangés dans l’espace (réglage par défaut).');
    // La version a été copiée par le premier essai du retour (refusé) : elle est reconnue « déjà présente à l'identique ».
    await expect(screen.getByRole('status')).toContainText('Réglage enregistré : 0 fichier copié (empreinte vérifiée), 2 déjà présents à l’identique.');
    await expect(refused.locator('li')).toHaveCount(1);
    await expect(screen.getByRole('button', { name: 'Changer quand même' })).toHaveCount(0);
    await expect(screen.getByRole('alert')).toHaveCount(0);
    expect(inSpace().filter((f) => f.includes('DOC-1'))).toHaveLength(1); // la version ; la copie de travail refusée n'est pas copiée
    for (const f of inSpace()) expect(readFileSync(join(wsDir, 'files', 'documents', f)).includes(SECRET)).toBe(false);
    expect(snapshot(oldShare)).toEqual(before);
  } finally {
    await app.close();
  }
});
