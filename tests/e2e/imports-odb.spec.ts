/** Real Electron and real installed-path discovery; only the synthetic host installation is prepared. */
import { expect, test, type Page } from '@playwright/test';
import { join, resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { prepareE2eInstallation } from '../fixtures/imports/odb/e2e-installation';

test.skip(process.platform !== 'linux' || !process.env.PROJECT_OS_ODB_TEST_RUNTIME, 'Requires the separately qualified Linux Base runtime');
async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(async ([m, p]) => {
    const result = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!result.ok) throw new Error(result.error.message); return result.data as T;
  }, [method, params] as const);
}
async function openSpace(page: Page, directory: string) {
  await page.getByLabel('Nom de l’espace').fill('ODB fictif');
  await page.getByLabel('Dossier de l’espace').fill(directory);
  await page.getByLabel('Votre nom').fill('Recette fictive');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('ODB fictif');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Import', exact: true }).click();
}
for (const unavailable of [false, true]) test(unavailable ? 'ODB refuses when the real inner bwrap is absent' : 'ODB table choice, visible NULL, explicit exclusions, import and revert in Electron', async () => {
  test.setTimeout(180_000);
  const box = sandbox();
  for (const child of ['', 'Documents', 'Desktop', 'AppData/Roaming', 'AppData/Local']) mkdirSync(join(box.profile, child), { recursive: true });
  const launcher = await prepareE2eInstallation(box.root, unavailable);
  const previous = process.env.PROJECT_OS_E2E_EXECUTABLE;
  process.env.PROJECT_OS_E2E_EXECUTABLE = launcher;
  const { app, page } = await launch(box);
  try {
    await openSpace(page, join(box.workspaces, 'odb'));
    if (unavailable) {
      const status = await api<{ state: string; code: string }>(page, 'imports.odbStatus', { refresh: true });
      expect(status).toMatchObject({ state: 'incomplete', code: 'SANDBOX_UNAVAILABLE' });
      await page.getByRole('button', { name: 'Réessayer le lecteur ODB' }).click();
      await expect(page.getByText(/Bubblewrap 0.12.0 est requis/)).toBeVisible();
      expect(await api<unknown[]>(page, 'projects.list')).toEqual([]);
      await shot(page, 'odb-bwrap-required');
      return;
    }
    await expect(page.getByText(/Lecteur ODB disponible/)).toBeVisible({ timeout: 30_000 });
    const retry = page.getByRole('button', { name: /(?:Réessayer le|Vérification du) lecteur ODB/ });
    await retry.click();
    await expect(retry).toBeDisabled();
    await expect(retry).toBeEnabled({ timeout: 30_000 });
    await page.getByRole('radio', { name: /Nouveau projet/ }).check();
    await page.getByLabel('Nom du nouveau projet').fill('Projet ODB');
    await page.getByLabel('Méthode').selectOption('builtin.simple');
    await app.evaluate(({ dialog }, path) => {
      (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
    }, resolve('resources/odb/probes/hsqldb.odb'));
    await page.getByRole('button', { name: 'Parcourir…' }).click();
    await page.getByRole('button', { name: 'Analyser le fichier' }).click();
    const table = page.getByLabel('Table de la base ODB');
    await expect(table).toBeVisible({ timeout: 30_000 });
    await table.selectOption('PEOPLE');
    await expect(page.locator('.imports-columns tr[data-column="NULLABLE"]')).toContainText('NULL (valeur absente)', { timeout: 30_000 });
    for (const name of ['ID', 'NULLABLE', 'EMPTY', 'AMOUNT', 'ACTIVE', 'DAY']) await page.getByLabel(`Destination de la colonne « ${name} »`).selectOption('');
    await page.getByLabel('Destination de la colonne « NAME »').selectOption('title');
    await page.getByRole('button', { name: 'Voir l’aperçu' }).click();
    await expect(page.getByRole('heading', { name: '3. Aperçu (rien n’est encore enregistré)' })).toBeVisible({ timeout: 30_000 });
    expect(await api<unknown[]>(page, 'projects.list')).toEqual([]);
    await shot(page, 'odb-typed-preview');
    await page.getByRole('button', { name: 'Importer 2 lignes' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Import terminé' })).toContainText('2 créés', { timeout: 30_000 });
    const projects = await api<{ id: string }[]>(page, 'projects.list');
    const items = await api<{ title: string }[]>(page, 'items.list', { projectId: projects[0]!.id });
    expect(items.map((i) => i.title).sort()).toEqual(['Élodie fictive', 'Zoë 测试'].sort());
    const batches = await api<{ id: string }[]>(page, 'imports.list', { projectId: projects[0]!.id });
    await api(page, 'imports.revert', { id: batches[0]!.id, reason: 'Annulation ODB fictive' });
    expect(await api<unknown[]>(page, 'items.list', { projectId: projects[0]!.id })).toEqual([]);
  } finally {
    await app.close();
    if (previous === undefined) delete process.env.PROJECT_OS_E2E_EXECUTABLE; else process.env.PROJECT_OS_E2E_EXECUTABLE = previous;
  }
});
