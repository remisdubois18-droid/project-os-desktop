/**
 * D-485, chantier `reprise-projet`, demande B : « Partager ce projet… » et « Changer la clé du projet », dans l'application assemblée, avec deux
 * profils qui ne partagent que le dossier. Un dossier local tient lieu de partage : aucun vrai serveur n'est essayé ici.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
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
/** Copie faite et relue ; un essai peut tomber pendant une autre écriture. */
const copied = (page: Page, projectId: string) => expect.poll(async () => (await api<{ status: string }>(page, 'projectcopy.update', { projectId })).status, { timeout: 60_000 }).toBe('upToDate');

const [FIRST, SECOND] = ['un', 'deux'].map((x) => `valeur d essai numero ${x}`) as [string, string];

test('deux profils : projet partagé avec un mot de passe, puis clé changée, l’ancien mot de passe n’ouvre plus', async () => {
  test.setTimeout(300_000);
  const [mine, theirs] = [sandbox(), sandbox()];
  const folder = join(mine.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  let projectId = '';
  let directory = '';
  const share = (page: Page) => page.getByRole('dialog', { name: 'Partager ce projet' });
  const type = async (dialog: Locator, password: string) => {
    await dialog.getByLabel('Nouveau mot de passe du projet').fill(password);
    await dialog.getByLabel('Confirmation').fill(password);
  };

  // 1. Le projet est partagé avec un mot de passe.
  let { app, page } = await launch(mine);
  try {
    directory = await createWorkspace(page, mine, 'Structure');
    await ensureTestVault(page);
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'École', code: 'ECO', methodKey: 'test.documents' })).id;
    await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Réserver le camion' });
    await api(page, 'projectfolder.move', { projectId, folderPath: folder });
    await copied(page, projectId);
    await openSheet(page);
    await page.getByTestId('project-copy').getByRole('button', { name: 'Partager ce projet…' }).click();
    const dialog = share(page);
    await expect(dialog).toContainText('Ce projet n’a pas de mot de passe');
    await expect(dialog).toContainText('se lisent sans mot de passe');
    const place = dialog.getByRole('button', { name: 'Mettre ce mot de passe' });
    await type(dialog, 'court');
    await expect(place).toBeDisabled();
    await type(dialog, FIRST);
    await shot(page, 'd485-partage-mot-de-passe');
    await place.click();
    await expect(dialog.getByTestId('share-project-done')).toContainText('Le mot de passe du projet est en place');
    await expect(dialog.getByTestId('share-project-done')).toContainText('ne pourra pas vous le redire');
    await dialog.getByRole('button', { name: 'Fermer' }).last().click();
    await expect(dialog).toBeHidden();
  } finally {
    await app.close().catch(() => undefined);
  }

  // 2. Un collègue ouvre le dossier avec ce mot de passe, sans reprendre le projet.
  const opens = async (page: Page, password: string) => {
    await rubrique(page, 'Projets');
    await page.getByRole('button', { name: 'Autres façons de créer' }).click();
    await page.getByRole('button', { name: 'Ouvrir le projet d’un dossier…' }).click();
    const dialog = dialogOf(page);
    await dialog.getByRole('button', { name: 'Choisir le dossier…' }).click();
    await dialog.getByLabel(/mot de passe/i).fill(password);
    await dialog.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    return dialog;
  };
  let colleague = '';
  ({ app, page } = await launch(theirs));
  try {
    colleague = await createWorkspace(page, theirs, 'Structure bis');
    await ensureTestVault(page);
    await chooses(app, folder);
    const dialog = await opens(page, FIRST);
    await expect(dialog.getByTestId('open-folder-stranger')).toBeVisible();
  } finally {
    await app.close().catch(() => undefined);
  }

  // 3. Cette personne ne doit plus suivre le projet : la clé change, avec un nouveau mot de passe.
  ({ app, page } = await launch(mine));
  try {
    await api(page, 'workspace.open', { directory, password: PASSWORD });
    await page.reload();
    await ensureTestVault(page);
    await openSheet(page);
    await page.getByTestId('project-copy').getByRole('button', { name: 'Partager ce projet…' }).click();
    await expect(share(page)).toContainText('n’écarte pas une personne qui l’a déjà eu');
    await share(page).getByRole('button', { name: 'Changer la clé du projet…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Changer la clé du projet' });
    await expect(dialog).toContainText('restent lisibles pour elle');
    const change = dialog.getByRole('button', { name: 'Changer la clé du projet' });
    await type(dialog, FIRST);
    await change.click();
    await expect(dialog.getByRole('alert')).toContainText('C’est le mot de passe d’avant');
    await type(dialog, SECOND);
    await shot(page, 'd485-partage-changer-la-cle');
    await change.click();
    await expect(dialog.getByTestId('share-project-done')).toContainText('La clé du projet est changée');
    await dialog.getByRole('button', { name: 'Fermer' }).last().click();
    await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Commander les cartons' });
    await copied(page, projectId);
  } finally {
    await app.close().catch(() => undefined);
  }

  // 4. L'ancien mot de passe n'ouvre plus ; le nouveau, oui.
  ({ app, page } = await launch(theirs));
  try {
    await api(page, 'workspace.open', { directory: colleague, password: PASSWORD });
    await page.reload();
    await ensureTestVault(page);
    await chooses(app, folder);
    const dialog = await opens(page, FIRST);
    await expect(dialog.getByRole('alert')).toContainText('Ce mot de passe n’ouvre pas ce projet');
    await dialog.getByLabel(/mot de passe/i).fill(SECOND);
    await dialog.getByRole('button', { name: 'Ouvrir', exact: true }).click();
    await expect(dialog.getByTestId('open-folder-stranger')).toBeVisible();
  } finally {
    await app.close().catch(() => undefined);
  }
});
