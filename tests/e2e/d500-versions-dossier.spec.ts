/**
 * D-500, à l'écran : les anciennes versions des documents suivent le projet dans son dossier. Dossier absent, puis revenu : elles y partent
 * toutes seules. Sur un ordinateur neuf, avec le dossier et le mot de passe du projet, elles reviennent et s'ouvrent.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { noteMethod } from '../fixtures/documents/method';
import { ensureTestVault, launch, sandbox, shot, type Sandbox } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { versionLue } from './helpers/magasin';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const SPACE_PASSWORD = 'essai-chiffrement';
const PROJECT_PASSWORD = 'essai-du-projet-partage';

async function createWorkspace(page: Page, s: Sandbox, name: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, name));
  await page.locator('#ws-password').fill(SPACE_PASSWORD);
  await page.locator('#ws-password2').fill(SPACE_PASSWORD);
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  await ensureTestVault(page);
}
const openSheet = async (page: Page) => {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'École');
  await ongletProjet(page, 'Fiche projet');
  await expect(page.getByTestId('project-copy')).toBeVisible();
};
const line = (page: Page) => page.getByTestId('project-copy-versions');

test('les anciennes versions suivent le dossier : absent puis revenu, puis repris sur un ordinateur neuf', async () => {
  test.setTimeout(240_000);
  const [old, fresh] = [sandbox(), sandbox()];
  const folder = join(old.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  const kept = () => readdirSync(join(folder, '.project-os', 'versions'));
  const texts = ['Première rédaction', 'Deuxième rédaction', 'Troisième rédaction'];
  const source = join(old.root, 'note.txt');
  const write = (text: string) => {
    writeFileSync(source, text);
    return source;
  };

  let { app, page } = await launch(old);
  try {
    await createWorkspace(page, old, 'Structure');
    await appelPont(page, 'methods.importDefinition', { definition: noteMethod() });
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'École', code: 'ECO', methodKey: 'test.documents' });
    const { item } = await appelPont<{ item: { id: string } }>(page, 'documents.importFile', { projectId, typeKey: 'note', title: 'Note de cadrage', sourcePath: write(texts[0]!) });
    await appelPont(page, 'projectfolder.move', { projectId, folderPath: folder });
    await openSheet(page);
    const now = page.getByTestId('project-copy').getByRole('button', { name: 'Mettre à jour la copie maintenant' });
    await now.click();
    await expect(line(page)).toHaveText('La version enregistrée du document est aussi dans ce dossier.', { timeout: 60_000 });
    expect(kept()).toHaveLength(1);

    // Deux versions de plus, enregistrées juste avant que le dossier s'en aille.
    for (const text of texts.slice(1)) await appelPont(page, 'documents.importVersion', { documentId: item.id, sourcePath: write(text) });
    renameSync(folder, `${folder}-parti`);
    await now.click();
    await expect(page.getByTestId('project-copy-line')).toContainText('En attente.');
    await expect(line(page)).toHaveText('Versions enregistrées des documents : 1 sur 3 contrôlée dans ce dossier. Les autres suivent peu à peu.');
    // La carte du dossier ne dit plus « joignable » quand la copie vient de le trouver absent.
    await expect(page.getByTestId('project-folder').getByRole('button', { name: 'Réessayer' })).toBeVisible();
    await shot(page, 'd500-versions-dossier-1-absent');
    renameSync(`${folder}-parti`, folder);
    await page.getByTestId('project-folder').getByRole('button', { name: 'Réessayer' }).click();
    await expect(line(page)).toHaveText('Les 3 versions enregistrées des documents sont aussi dans ce dossier.', { timeout: 60_000 });
    await shot(page, 'd500-versions-dossier-2-revenu');
    expect(kept()).toHaveLength(3);
    for (const name of kept()) for (const text of texts) expect(readFileSync(join(folder, '.project-os', 'versions', name), 'utf8')).not.toContain(text);
    await appelPont(page, 'projectcopy.setPassword', { projectId, password: PROJECT_PASSWORD });
    await expect.poll(async () => (await appelPont<{ status: string }>(page, 'projectcopy.update', { projectId })).status, { timeout: 60_000 }).toBe('upToDate');
  } finally {
    await app.close().catch(() => undefined);
  }

  ({ app, page } = await launch(fresh));
  try {
    await createWorkspace(page, fresh, 'Structure bis');
    await app.evaluate(({ dialog }, path) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
    }, folder);
    await rubrique(page, 'Projets');
    await page.getByRole('button', { name: 'Autres façons de créer' }).click();
    await page.getByRole('button', { name: 'Ouvrir le projet d’un dossier…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ouvrir le projet d’un dossier' });
    await dialog.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await dialog.getByLabel('Mot de passe du projet').fill(PROJECT_PASSWORD);
    await dialog.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await dialog.getByRole('button', { name: /^C’est bien cette personne/ }).click();
    await dialog.getByLabel('Pourquoi reprenez-vous ce projet ?').fill('Je prends la suite');
    await dialog.getByRole('button', { name: 'Reprendre ce projet' }).click();
    await expect(dialog.getByTestId('open-folder-taken')).toContainText('3 anciennes versions de documents seront reprises du dossier');
    await shot(page, 'd500-versions-dossier-3-reprise');
    await dialog.getByRole('button', { name: 'Ouvrir le projet' }).click();
    await ongletProjet(page, 'Fiche projet');
    await expect(line(page)).toHaveText('Les 3 versions enregistrées des documents sont aussi dans ce dossier.', { timeout: 90_000 });
    const [project] = await appelPont<{ id: string }[]>(page, 'projects.list', {});
    const [note] = await appelPont<{ item: { id: string } }[]>(page, 'documents.list', { projectId: project!.id });
    const { versions } = await appelPont<{ versions: { version: number; absolutePath: string; intact: boolean }[] }>(page, 'documents.get', { documentId: note!.item.id });
    const read = await Promise.all([...versions].sort((x, y) => x.version - y.version).map(async (v) => readFileSync(await versionLue(page, v), 'utf8')));
    expect(read).toEqual(texts);
  } finally {
    await app.close().catch(() => undefined);
  }
});
