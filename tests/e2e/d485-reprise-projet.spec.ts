/**
 * D-485, chantier `reprise-projet`, demande A : reprendre un projet depuis son dossier, dans l'application assemblée, avec deux profils qui ne
 * partagent que ce dossier. Un ordinateur neuf part de l'accueil avec le dossier et la feuille de secours ; l'ancien l'apprend, puis les deux
 * avancent chacun de leur côté et la personne choisit. Un dossier local tient lieu de partage : aucun vrai serveur n'est essayé ici.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { ensureTestVault, launch, sandbox, shot, type Sandbox } from './app';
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
const chooses = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);

async function createWorkspace(page: Page, s: Sandbox, name: string): Promise<string> {
  const directory = join(s.workspaces, name);
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(directory);
  await page.locator('#ws-password').fill(PASSWORD);
  await page.locator('#ws-password2').fill(PASSWORD);
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  return directory;
}
const openSheet = async (page: Page) => {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'École');
  await ongletProjet(page, 'Fiche projet');
  await expect(page.getByTestId('project-copy')).toBeVisible();
};
const dialogOf = (page: Page) => page.getByRole('dialog', { name: 'Ouvrir le projet d’un dossier' });
const titles = async (page: Page, projectId: string) => (await api<{ items: { title: string }[] } | { title: string }[]>(page, 'items.list', { projectId }).then((r) => (Array.isArray(r) ? r : r.items))).map((i) => i.title).sort();
/** Copie faite et relue ; un essai peut tomber pendant une autre écriture. */
const copied = (page: Page, projectId: string) => expect.poll(async () => (await api<{ status: string }>(page, 'projectcopy.update', { projectId })).status, { timeout: 60_000 }).toBe('upToDate');

test('deux profils : ordinateur neuf depuis l’accueil, ancien poste prévenu, deux suites à choisir', async () => {
  test.setTimeout(300_000);
  const [old, fresh] = [sandbox(), sandbox()];
  const folder = join(old.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });

  // 1. Ancien ordinateur : un projet dans son dossier, une feuille de secours, une copie déposée.
  let { app, page } = await launch(old);
  let words: string[] = [];
  let projectId = '';
  let directory = '';
  try {
    directory = await createWorkspace(page, old, 'Structure');
    await ensureTestVault(page);
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'École', code: 'ECO', methodKey: 'test.documents' })).id;
    await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Réserver le camion' });
    const sheet = await api<{ words: string[]; mark: string }>(page, 'workspace.recoveryPrepare', { password: PASSWORD });
    await api(page, 'workspace.recoveryConfirm', { mark: sheet.mark });
    words = sheet.words;
    await api(page, 'projectfolder.move', { projectId, folderPath: folder });
    await copied(page, projectId);
  } finally {
    await app.close().catch(() => undefined);
  }
  const visible = () => readdirSync(folder).sort();
  const before = visible();

  // 2. Ordinateur neuf : tout part de l'accueil.
  ({ app, page } = await launch(fresh));
  let dialog = dialogOf(page);
  try {
    await chooses(app, folder);
    await page.locator('[data-welcome-restore]').getByRole('button', { name: 'Ouvrir le projet d’un dossier…' }).click();
    await expect(page.locator('[data-welcome-folder]')).toContainText('Créez d’abord votre Espace de travail');
    await shot(page, 'd485-reprise-accueil');
    await createWorkspace(page, fresh, 'Structure bis');
    await ensureTestVault(page);
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await expect(dialog).toContainText('École');
    await expect(dialog).toContainText('Dernier passage dans ce dossier');
    await expect(dialog).toContainText('Avoir accès au dossier ne suffit pas');

    // Une feuille fausse : refusée, rien n'est créé.
    const fields = dialog.locator('[data-recovery-words] input');
    for (const [i, word] of [...words].reverse().entries()) await fields.nth(i).fill(word);
    await dialog.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await expect(dialog.getByRole('alert')).toBeVisible();
    await shot(page, 'd485-reprise-feuille-refusee');
    expect(await api<unknown[]>(page, 'projects.list', {})).toEqual([]);

    for (const [i, word] of words.entries()) await fields.nth(i).fill(word);
    await dialog.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await expect(dialog.getByTestId('open-folder-stranger')).toContainText('Repère de cet ordinateur');
    await shot(page, 'd485-reprise-reconnaitre');
    await dialog.getByRole('button', { name: /^C’est bien cette personne/ }).click();
    // Dit avant la reprise : ce qui ne reviendra pas.
    await expect(dialog.getByTestId('open-folder-never-back')).toContainText('le son des réunions et les transcriptions');
    const takeButton = dialog.getByRole('button', { name: 'Reprendre ce projet' });
    await expect(takeButton).toBeDisabled();
    await dialog.getByLabel('Pourquoi reprenez-vous ce projet ?').fill('Mon ancien ordinateur est en panne');
    await shot(page, 'd485-reprise-avant');
    await takeButton.click();
    await expect(dialog.getByTestId('open-folder-taken')).toContainText('« École » est dans votre Espace de travail');
    await shot(page, 'd485-reprise-faite');
    await dialog.getByRole('button', { name: 'Ouvrir le projet' }).click();
    await expect(dialog).toBeHidden();
    await ongletProjet(page, 'Fiche projet');
    await expect(page.getByTestId('project-folder-path')).toHaveText(folder);
    expect(await titles(page, projectId)).toEqual(['Réserver le camion']);
    expect(visible()).toEqual(before);
    await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Commander les cartons' });
    await copied(page, projectId);
  } finally {
    await app.close().catch(() => undefined);
  }

  // 3. Ancien ordinateur, revenu : il a continué de son côté. Il l'apprend, ne dépose plus, et ne perd rien.
  ({ app, page } = await launch(old));
  dialog = dialogOf(page);
  try {
    await api(page, 'workspace.open', { directory, password: PASSWORD });
    await page.reload();
    await ensureTestVault(page);
    await chooses(app, folder);
    await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Prévenir les parents' });
    const copies = () => readdirSync(join(folder, '.project-os')).filter((n) => n.startsWith('copie-')).sort();
    const theirs = copies();
    await openSheet(page);
    await page.getByTestId('project-copy').getByRole('button', { name: 'Mettre à jour la copie maintenant' }).click();
    const notice = page.getByTestId('project-copy-taken');
    await expect(notice).toContainText('Vos changements restent enregistrés ici');
    expect(copies()).toEqual(theirs);
    await shot(page, 'd485-reprise-ancien-poste');

    // 4. Deux suites : côte à côte, rien n'est choisi d'office.
    await notice.getByRole('button', { name: 'Ouvrir ce dossier pour comparer…' }).click();
    await dialog.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await expect(dialog).toContainText('Cet Espace de travail peut l’ouvrir');
    await dialog.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    // Copie pas encore reconnue : continuer sans elle est possible, jamais choisi d'office.
    await expect(dialog.getByLabel('Continuer avec ce qui est sur cet ordinateur')).not.toBeChecked();
    await expect(dialog.getByRole('button', { name: 'Reprendre ce projet' })).toBeDisabled();
    await shot(page, 'd485-reprise-inconnu');
    await dialog.getByRole('button', { name: /^C’est bien cette personne/ }).click();
    await expect(dialog).toContainText('Ce projet a continué des deux côtés');
    await expect(dialog.getByRole('button', { name: 'Reprendre ce projet' })).toBeDisabled();
    await dialog.getByLabel('Continuer avec cette copie').check();
    await dialog.getByLabel('Pourquoi reprenez-vous ce projet ?').fill('Le travail continue ici');
    await shot(page, 'd485-reprise-deux-suites');
    await dialog.getByRole('button', { name: 'Reprendre ce projet' }).click();
    await expect(dialog.getByTestId('open-folder-taken')).toContainText('Une copie de ce que vous aviez ici est gardée dans le dossier');
    await dialog.getByRole('button', { name: 'Ouvrir le projet' }).click();
    expect(await titles(page, projectId)).toEqual(['Commander les cartons', 'Réserver le camion']);
    await copied(page, projectId);
    // Rien de lisible dans ce qui est déposé.
    for (const name of copies()) expect(readFileSync(join(folder, '.project-os', name), 'latin1')).not.toContain('Prévenir');

    // 5. La suite mise de côté se rouvre par le même geste, depuis « Projets », et rien ne s'est mélangé.
    await rubrique(page, 'Projets');
    await page.getByRole('button', { name: 'Autres façons de créer' }).click();
    await page.getByRole('button', { name: 'Ouvrir le projet d’un dossier…' }).click();
    await dialog.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await dialog.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await expect(dialog).toContainText('Copie mise de côté');
    await dialog.getByLabel('Continuer avec cette copie').check();
    await dialog.getByRole('button', { name: 'Reprendre ce projet' }).click();
    await expect(dialog.getByTestId('open-folder-taken')).toBeVisible();
    expect(await titles(page, projectId)).toEqual(['Prévenir les parents', 'Réserver le camion']);
  } finally {
    await app.close().catch(() => undefined);
  }
});
