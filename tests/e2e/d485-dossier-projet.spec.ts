/**
 * D-485 — dossier propre à un projet, par l'écran, dans l'application assemblée : choisir un dossier déjà occupé, y travailler, le voir
 * disparaître, fichier renommé dans l'Explorateur, sauvegarder dossier absent puis présent, restaurer sur un autre poste, retrouver le
 * dossier, ramener le projet, l'effacer. Un dossier renommé joue la coupure : aucun vrai serveur n'est essayé ici.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { launch, reglagesDuPoste, sandbox, shot } from './app';
import { autresGestes } from './helpers/autres-gestes';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const PASSWORD = 'essai-chiffrement';

async function api<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, q]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, q as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

async function stubDialogs(app: ElectronApplication, paths: { save?: string; open?: string }): Promise<void> {
  await app.evaluate(({ dialog }, q) => {
    const d = dialog as unknown as Record<string, unknown>;
    if (q.save) d.showSaveDialog = async () => ({ canceled: false, filePath: q.save });
    if (q.open) d.showOpenDialog = async () => ({ canceled: false, filePaths: [q.open] });
  }, paths);
}

const card = (page: Page) => page.getByTestId('project-folder');
const openSheet = async (page: Page) => {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'École');
  await ongletProjet(page, 'Fiche projet');
  await expect(card(page)).toBeVisible();
};
const openDocument = async (page: Page) => {
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  await expect(page.locator('.documents-document[data-document-ref="N-1"]')).toBeVisible();
};
const backUp = async (app: ElectronApplication, page: Page, archive: string) => {
  await rubrique(page, 'Sauvegarde et restauration');
  await autresGestes(page);
  await stubDialogs(app, { save: archive });
  const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Sauvegarder cet Espace de travail' }) });
  await section.getByLabel('Mot de passe de la sauvegarde').fill(PASSWORD);
  await section.getByLabel('Confirmation').fill(PASSWORD);
  await section.getByRole('button', { name: 'Créer une sauvegarde…' }).click();
  await expect(page.getByRole('heading', { name: 'Sauvegarde créée et vérifiée' })).toBeVisible();
};

test('un projet dans son dossier : choisir, travailler, dossier absent, fichier retrouvé, sauvegarder, restaurer, ramener, effacer', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const folder = join(s.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'plan.txt'), 'à moi');
  const source = join(s.root, 'note.txt');
  writeFileSync(source, 'première rédaction');
  const inFolder = () => readdirSync(join(folder, 'Documents'));

  let { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Structure');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Structure'));
    await page.locator('#ws-password').fill(PASSWORD);
    await page.locator('#ws-password2').fill(PASSWORD);
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Structure');
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'École', code: 'ECO', methodKey: 'test.documents' });
    await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', title: 'Note de cadrage', sourcePath: source });
    // Une pièce de réunion et un compte rendu validé avant le choix du dossier ; une note privée, qui ne doit jamais y aller.
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Revue', date: '2026-10-10' });
    const piece = join(s.root, 'ordre.txt');
    writeFileSync(piece, 'ordre du jour');
    await api(page, 'meetings.addAttachment', { meetingId: meeting.id, sourcePath: piece });
    await api(page, 'meetings.savePrivateNotes', { meetingId: meeting.id, agendaId: null, text: 'pour moi seul' });
    await api(page, 'meetings.generateMinutes', { meetingId: meeting.id });
    await api(page, 'meetings.publishMinutes', { meetingId: meeting.id });

    // 1. Choisir un dossier qui contient déjà un fichier : ce qu'il faut savoir est dit avant ; le fichier présent reste.
    await openSheet(page);
    await expect(card(page)).toContainText('Rangé dans l’Espace de travail');
    await stubDialogs(app, { open: folder });
    await card(page).getByRole('button', { name: 'Choisir le dossier de ce projet…' }).click();
    const confirm = page.getByRole('dialog', { name: 'Ranger le projet dans ce dossier ?' });
    await expect(confirm).toContainText('Toute personne qui a accès à ce dossier pourra lire les documents, les comptes rendus validés et les pièces jointes du projet.');
    await expect(confirm).toContainText('Les anciennes versions des documents restent dans l’Espace de travail.');
    await expect(confirm).toContainText('Aucun ne sera remplacé ni effacé.');
    await confirm.getByRole('button', { name: 'Ranger le projet ici' }).click();
    await expect(card(page)).toContainText('Dossier joignable');
    await expect(page.getByTestId('project-folder-path')).toHaveText(folder);
    expect(inFolder()).toHaveLength(1);
    expect(readdirSync(join(folder, 'Pièces jointes'))).toEqual(['R-1 Revue - ordre.txt']);
    await expect.poll(() => readdirSync(join(folder, 'Comptes rendus'))).toEqual(['R-1 Revue - Compte rendu v1.docx']);
    expect(readFileSync(join(folder, 'plan.txt'), 'utf8')).toBe('à moi');
    await shot(page, 'd485-dossier-joignable');

    // 2. Travailler : le fichier modifié dans le dossier est relevé comme une nouvelle version.
    const [name] = inFolder() as [string];
    writeFileSync(join(folder, 'Documents', name), 'seconde rédaction, plus longue');
    await openDocument(page);
    await expect(page.locator('.documents-header').last()).toContainText('Version 2');

    // 3. Fichier renommé dans l'Explorateur : introuvable, jamais recréé tout seul, puis retrouvé.
    const renamed = join(folder, 'Documents', 'Ma note.txt');
    renameSync(join(folder, 'Documents', name), renamed);
    await openSheet(page);
    await expect(card(page)).toContainText('est introuvable dans le dossier');
    expect(inFolder()).toEqual(['Ma note.txt']);
    await stubDialogs(app, { open: renamed });
    await card(page).getByRole('button', { name: /^Retrouver le fichier/ }).click();
    await expect(card(page)).not.toContainText('est introuvable dans le dossier');

    // 4. Dossier absent : dit sur la carte et sur le document ; la sauvegarde se fait et nomme le projet.
    renameSync(folder, `${folder}-parti`);
    await openSheet(page);
    await card(page).getByRole('button', { name: 'Réessayer' }).click();
    await expect(card(page)).toContainText('Dossier introuvable');
    await shot(page, 'd485-dossier-introuvable');
    await openDocument(page);
    await expect(page.locator('.documents-document')).toContainText('Le fichier de ce document ne peut pas être lu');
    await backUp(app, page, join(s.root, 'sans-dossier.posbackup'));
    await expect(page.getByTestId('backup-folders-missing')).toContainText('École : les fichiers de son dossier ne sont pas dans cette sauvegarde.');
    expect(existsSync(folder)).toBe(false);
    await app.close();

    // 5. Restaurée sur un autre poste : l'absence est dite, « Retrouver le dossier… » reprend le dossier sans rien recopier.
    renameSync(`${folder}-parti`, folder);
    const other = sandbox();
    ({ app, page } = await launch(other));
    const restored = join(other.workspaces, 'Structure');
    await api(page, 'backup.restore', { path: join(s.root, 'sans-dossier.posbackup'), directory: restored, password: PASSWORD });
    await api(page, 'workspace.open', { directory: restored, password: PASSWORD });
    await page.reload();
    await openSheet(page);
    await expect(card(page)).toContainText('Avant la restauration, ce projet avait son dossier, « École ».');
    await expect(card(page)).toContainText('n’a pas pu prendre les fichiers de ce dossier');
    await shot(page, 'd485-apres-restauration');
    await stubDialogs(app, { open: folder });
    await card(page).getByRole('button', { name: 'Retrouver le dossier…' }).click();
    await expect(card(page)).toContainText('Dossier joignable');
    expect(inFolder()).toEqual(['Ma note.txt']);

    // 5 bis. Réglages d'un poste qui n'a jamais accepté ce dossier : il n'est pas contacté avant l'accord de la personne.
    await app.close();
    for (const name of ['settings.json', 'settings.copie.json']) {
      const file = join(reglagesDuPoste(other), name);
      writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), projectFolders: {} }));
    }
    ({ app, page } = await launch(other));
    await api(page, 'workspace.open', { directory: restored, password: PASSWORD });
    await page.reload();
    await openSheet(page);
    await expect(card(page)).toContainText('Dossier à confirmer');
    await shot(page, 'd485-dossier-a-confirmer');
    await card(page).getByRole('button', { name: 'Utiliser ce dossier' }).click();
    const agree = page.getByRole('dialog', { name: 'Utiliser ce dossier ?' });
    await expect(agree).toContainText(folder);
    await agree.getByRole('button', { name: 'Utiliser ce dossier' }).click();
    await expect(card(page)).toContainText('Dossier joignable');
    await stubDialogs(app, { open: folder });

    // 6. Sauvegarde, dossier présent : rien à signaler. Puis retour dans l'Espace de travail : seul le fichier de la personne reste.
    await backUp(app, page, join(s.root, 'avec-dossier.posbackup'));
    await expect(page.getByTestId('backup-folders-missing')).toHaveCount(0);
    await openSheet(page);
    await card(page).getByRole('button', { name: 'Ramener dans l’Espace de travail' }).click();
    await page.getByRole('dialog', { name: 'Ramener le projet dans l’Espace de travail ?' }).getByRole('button', { name: 'Ramener le projet' }).click();
    await expect(card(page)).toContainText('Rangé dans l’Espace de travail');
    await expect.poll(() => readdirSync(folder)).toEqual(['plan.txt']);

    // 7. De nouveau dans le dossier, puis effacé définitivement : ce qui est à la personne reste, et c'est dit.
    await card(page).getByRole('button', { name: 'Choisir le dossier de ce projet…' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ranger le projet ici' }).click();
    await expect(card(page)).toContainText('Dossier joignable');
    const restoredProject = (await api<{ id: string; name: string }[]>(page, 'projects.list')).find((x) => x.name === 'École')!;
    const { project: current } = await api<{ project: { rev: number } }>(page, 'projects.get', { id: restoredProject.id });
    await api(page, 'projects.delete', { id: restoredProject.id, rev: current.rev });
    await rubrique(page, 'Projets');
    await page.getByRole('button', { name: /^Supprimés/ }).click();
    await page.getByRole('button', { name: /définitivement/ }).click();
    const purge = page.getByTestId('purge-project-dialog');
    await expect(purge).toContainText('Vos autres fichiers y restent.');
    await purge.getByRole('textbox').fill('École');
    await page.getByRole('dialog').getByRole('button', { name: 'Effacer définitivement' }).click();
    await expect(page.getByText('1 fichier ou dossier à vous reste')).toBeVisible();
    expect(readdirSync(folder)).toEqual(['plan.txt']);
  } finally {
    await app.close().catch(() => undefined);
  }
});
