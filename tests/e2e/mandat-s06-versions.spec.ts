/**
 * Tranche s06-versions (mandat D-288, vague 10, ligne S06) — parcours dans l'application assemblée, mode individuel, données
 * fictives (Claire) :
 * 1. Claire choisit un dossier où se trouvent « PV recette v1 », « v2 » (plus ancien que v1) et « final », deux comptes rendus
 *    « CR réunion v1/v2 » et un « Planning » : le plan d'import propose deux groupes de versions, dans l'ordre, et signale le
 *    conflit de date ;
 * 2. elle monte « v2 » (le conflit disparaît), la redescend (il revient), sépare « CR réunion v2 » (document à part) ;
 * 3. elle importe : 4 documents et 2 versions ajoutées ; « PV recette » a trois versions dans l'ordre v1, v2, final ;
 * 4. panne (version concurrente) : une version ajoutée au PV depuis l'import rend le lot non annulable, le motif est dit ;
 * 5. second projet, même dossier : le lot entier s'annule depuis la liste des imports, les documents créés sont retirés.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeWordLikeDocx } from '../fixtures/documents/docx-builder';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

test('versions d’un PV importées comme un seul document : ordre, conflit de date, séparation, annulation du lot', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const dir = join(s.root, 'Dossier recette');
  mkdirSync(dir);
  const files: Record<string, number> = { 'PV recette v1.docx': 5, 'PV recette v2.docx': 3, 'PV recette final.docx': 9, 'CR réunion v1.docx': 2, 'CR réunion v2.docx': 4 };
  for (const [name, d] of Object.entries(files)) {
    writeWordLikeDocx(join(dir, name), { title: name });
    utimesSync(join(dir, name), new Date(2026, 2, d, 9, 0), new Date(2026, 2, d, 9, 0));
  }
  writeFileSync(join(dir, 'Planning.txt'), 'Planning de la recette');

  // Dates des fichiers posées à 9 h à l'heure de ce processus : l'application est lancée dans le même fuseau, sinon les heures
  // affichées diffèrent d'un fuseau (recette Windows du 18/12/2026 : « 08:00 » au lieu de « 09:00 » sur l'ouvrier GitHub).
  const { app, page } = await launch(s, { env: { TZ: Intl.DateTimeFormat().resolvedOptions().timeZone } });
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace de Claire');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Claire'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: documentsSimpleMethod() });
  const alpha = await api<{ id: string }>(page, 'projects.create', { name: 'Recette Alpha', methodKey: 'exemple.simple_documents' });
  const beta = await api<{ id: string }>(page, 'projects.create', { name: 'Recette Beta', methodKey: 'exemple.simple_documents' });

  const openImports = async (project: string) => {
    await ouvrirProjet(page, project);
    await ongletProjet(page, 'Imports');
    await expect(page.getByRole('button', { name: 'Importer un fichier…' })).toBeVisible();
  };
  const listFolder = async () => {
    await page.getByRole('button', { name: 'Importer des documents…' }).click();
    await stubOpenDialog(app, dir);
    await page.getByRole('button', { name: 'Parcourir…' }).click();
    await expect(page.locator('tr[data-file="Planning.txt"]')).toBeVisible();
  };

  // 1. Le plan propose deux groupes ordonnés et dit le conflit de date.
  await openImports('Recette Alpha');
  await listFolder();
  const versions = page.getByTestId('imports-docs-versions');
  const pv = versions.locator('[data-version-group="PV recette"]');
  const order = (title: string) => page.getByRole('list', { name: `Versions de « ${title} » (.docx)` }).locator('li[data-version-file]');
  await expect(order('PV recette')).toHaveCount(3);
  expect(await order('PV recette').evaluateAll((li) => li.map((x) => x.getAttribute('data-version-file')))).toEqual(['PV recette v1.docx', 'PV recette v2.docx', 'PV recette final.docx']);
  await expect(pv.getByTestId('imports-docs-version-notes')).toContainText('« PV recette v2.docx » (modifié le 03/03/2026 à 09:00) est plus ancien que « PV recette v1.docx »');
  await expect(page.locator('tr[data-file="PV recette final.docx"]')).toContainText('Version 3 de « PV recette »');
  await expect(page.getByRole('button', { name: 'Importer 3 documents et 3 versions ajoutées' })).toBeEnabled();

  // 2. Monter v2 : le conflit disparaît ; la redescendre : il revient. Séparer « CR réunion v2 ».
  await page.getByRole('button', { name: 'Monter PV recette v2.docx' }).click();
  await expect(pv.getByTestId('imports-docs-version-notes')).toHaveCount(0);
  await expect(page.locator('tr[data-file="PV recette v2.docx"]')).toContainText('Version 1 de « PV recette »');
  await page.getByRole('button', { name: 'Descendre PV recette v2.docx' }).click();
  await expect(pv.getByTestId('imports-docs-version-notes')).toBeVisible();
  await page.getByRole('button', { name: 'Séparer CR réunion v2.docx' }).click();
  await expect(versions.locator('[data-version-group="CR réunion"]')).toHaveCount(0);
  await expect(page.locator('tr[data-file="CR réunion v2.docx"]')).toContainText('CR réunion v2');

  // 3. Import : 4 documents, 2 versions ajoutées.
  await page.getByRole('button', { name: 'Importer 4 documents et 2 versions ajoutées' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'documents importés' })).toHaveText('4 documents importés, 2 versions ajoutées, 0 ignoré, 0 en erreur.', { timeout: 60_000 });
  await expect(page.locator('tr[data-outcome="updated"]')).toHaveCount(2);
  await expect(page.locator('tr[data-outcome="updated"]').first()).toContainText('Version ajoutée');
  const items = await api<{ id: string; title: string; ref: string }[]>(page, 'items.list', { projectId: alpha.id });
  expect(items.map((i) => i.title).sort()).toEqual(['CR réunion v1', 'CR réunion v2', 'PV recette', 'Planning']);
  const pvDoc = items.find((i) => i.title === 'PV recette')!;
  const detail = await api<{ versions: { version: number; note: string | null }[] }>(page, 'documents.get', { documentId: pvDoc.id });
  expect(detail.versions.map((v) => [v.version, v.note])).toEqual([
    [1, null],
    [2, 'Importé du dossier « Dossier recette » : fichier « PV recette v2.docx ».'],
    [3, 'Importé du dossier « Dossier recette » : fichier « PV recette final.docx ».'],
  ]);
  await page.getByRole('button', { name: 'Fermer' }).click();

  // 4. Panne (version concurrente) : une version ajoutée depuis l'import rend le lot non annulable, le motif est dit.
  await api(page, 'documents.importVersion', { documentId: pvDoc.id, sourcePath: writeWordLikeDocx(join(s.root, 'pv-v4.docx'), { title: 'v4' }) });
  await ongletProjet(page, 'Documents');
  await ongletProjet(page, 'Imports');
  const lotAlpha = page.locator('.imports-batch[data-batch="Dossier recette"]');
  await expect(lotAlpha).toContainText('4 documents importés, 2 versions ajoutées, 0 ignoré, 0 en erreur');
  await expect(lotAlpha.getByRole('button', { name: 'Annuler ce lot…' })).toBeDisabled();
  await lotAlpha.getByText('Pourquoi ce lot ne peut-il plus être annulé ?').click();
  await expect(lotAlpha).toContainText(`${pvDoc.ref} a reçu une nouvelle version depuis l’import.`);

  // 5. Second projet : le lot entier s'annule, les documents créés sont retirés.
  await openImports('Recette Beta');
  await listFolder();
  await page.getByRole('button', { name: 'Importer 3 documents et 3 versions ajoutées' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'documents importés' })).toHaveText('3 documents importés, 3 versions ajoutées, 0 ignoré, 0 en erreur.', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Fermer' }).click();
  const lotBeta = page.locator('.imports-batch[data-batch="Dossier recette"]');
  await lotBeta.getByRole('button', { name: 'Annuler ce lot…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Annuler l’import « Dossier recette »' });
  await expect(dialog).toContainText('3 documents créés par ce lot seront supprimés avec leurs versions');
  await dialog.getByLabel('Motif de l’annulation').fill('Mauvais projet');
  await dialog.getByRole('button', { name: 'Annuler le lot' }).click();
  await expect(lotBeta).toContainText('Annulé', { timeout: 30_000 });
  expect(await api<unknown[]>(page, 'items.list', { projectId: beta.id })).toEqual([]);
  await app.close();
});
