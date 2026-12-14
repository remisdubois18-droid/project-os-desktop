/** Real Electron + Java + MDB/ACCDB. Only native file chooser and the synthetic workspace are controlled. */
import { expect, test, type Page } from '@playwright/test';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(async ([m, p]) => {
    const result = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!result.ok) throw new Error(result.error.message); return result.data as T;
  }, [method, params] as const);
}
/**
 * Lecteur Access FACULTATIF (docs/formats/COMPOSANTS_FACULTATIFS.md), même règle que tests/integration/imports-access.test.ts :
 * composant préparé là où l'application le cherche (installée : `resources/access` à côté de l'exécutable ; sources :
 * PROJECT_OS_ACCESS_DIR, sinon build/access). Absent, le parcours s'ignore avec ce motif, jamais compté comme réussi ;
 * PROJECT_OS_REQUIRE_ACCESS=1 (recette qui a préparé le composant) fait de cette absence un échec.
 */
const installed = process.env.PROJECT_OS_E2E_EXECUTABLE;
const componentWhere = installed ? 'resources/access de l’application installée' : process.env.PROJECT_OS_ACCESS_DIR ? 'PROJECT_OS_ACCESS_DIR' : 'build/access';
const componentDirectory = installed ? join(dirname(installed), 'resources', 'access') : resolve(process.env.PROJECT_OS_ACCESS_DIR || 'build/access');
const componentPrepared = existsSync(join(componentDirectory, 'component.json'));
const componentRequired = process.env.PROJECT_OS_REQUIRE_ACCESS === '1';
test.skip(!componentPrepared && !componentRequired, `Composant Access non préparé (component.json absent de ${componentWhere} ; npm run prepare:access, JDK 21) : parcours Access non exécuté, rien n’est prouvé`);
test('Access : table choisie, NULL visible, exclusions explicites, import et annulation dans Electron', async () => {
  expect(componentPrepared, `PROJECT_OS_REQUIRE_ACCESS=1 : composant Access exigé mais non préparé (component.json absent de ${componentWhere}). Lancez npm run prepare:access avec un JDK 21.`).toBe(true);
  const sandboxed = sandbox();
  const { app, page } = await launch(sandboxed);
  try {
    await page.getByLabel('Nom de l’espace').fill('Access fictif');
    await page.getByLabel('Dossier de l’espace').fill(join(sandboxed.workspaces, 'Access fictif'));
    await page.getByLabel('Votre nom').fill('Recette fictive');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Access fictif');
    await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Import', exact: true }).click();
    await expect(page.getByText(/Lecteur Access disponible/)).toBeVisible();
    await page.getByRole('radio', { name: /Nouveau projet/ }).check();
    await page.getByLabel('Nom du nouveau projet').fill('Projet Access');
    await page.getByLabel('Méthode').selectOption('builtin.simple');
    await app.evaluate(({ dialog }, path) => {
      (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
    }, resolve('tests/fixtures/imports/access/V2010.accdb'));
    await page.getByRole('button', { name: 'Parcourir…' }).click();
    await page.getByRole('button', { name: 'Analyser le fichier' }).click();
    const table = page.getByLabel('Table de la base Access');
    await expect(table).toHaveValue('Actions');
    await expect(page.getByText('Table externe non lue : « Source externe ».')).toBeVisible();
    await expect(page.locator('.imports-columns tr[data-column="Note"]')).toContainText('NULL (valeur absente)');
    await expect(page.locator('.imports-columns tr[data-column="Précis"]')).toContainText('12345678901234567890.12345678');
    // Choose the second table and return; mapping and row decisions must be recomputed.
    await table.selectOption('Autre table');
    await expect(page.locator('.imports-columns')).toContainText('Table secondaire');
    await table.selectOption('Actions');
    await expect(page.locator('.imports-columns')).toContainText('Été 漢字 😀');
    await page.getByLabel('Destination de la colonne « Titre »').selectOption('title');
    for (const name of ['Début', 'Note', 'Montant', 'Actif', 'Octet', 'Précis']) {
      await page.getByLabel(`Destination de la colonne « ${name} »`).selectOption('');
      await expect(page.getByRole('button', { name: 'Voir l’aperçu' })).toBeEnabled();
    }
    await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
    await expect(page.getByRole('heading', { name: '3. Aperçu (rien n’est encore enregistré)' })).toBeVisible();
    expect(await api<unknown[]>(page, 'projects.list')).toEqual([]);
    await shot(page, 'access-apercu-table');
    await page.getByRole('button', { name: 'Importer 3 lignes' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('3 créés');
    const projects = await api<{ id: string }[]>(page, 'projects.list');
    const items = await api<{ title: string }[]>(page, 'items.list', { projectId: projects[0]!.id });
    expect(items.map((item) => item.title).sort()).toEqual(['Note absente', 'Troisième action', 'Été 漢字 😀'].sort());
    const batches = await api<{ id: string }[]>(page, 'imports.list', { projectId: projects[0]!.id });
    await api(page, 'imports.revert', { id: batches[0]!.id, reason: 'Recette du retour arrière Access' });
    expect(await api<unknown[]>(page, 'items.list', { projectId: projects[0]!.id })).toEqual([]);
  } finally { await app.close(); }
});
