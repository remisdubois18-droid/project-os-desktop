/**
 * ODB-FINALISATION, tranche 1 (UC-06) : sur un poste qui n'est pas un Debian 13, l'écran d'import donne la conduite
 * (LibreOffice Base, Calc, XLSX ou CSV), sans bouton « Réessayer le lecteur ODB » ; choisir une base `.odb` est refusé avec
 * cette conduite, sans aucune écriture. Ignoré avec motif sur un hôte Debian 13 : l'état y serait `missing` ou `incomplete`
 * et le bouton présent. Le message de `installedRuntime` (lecture de /etc/os-release) n'est atteignable que par cet essai.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

function hoteDebian13(): boolean {
  try {
    const release = readFileSync('/etc/os-release', 'utf8');
    return /^ID=debian$/m.test(release) && /^VERSION_ID="?13"?$/m.test(release);
  } catch { return false; }
}
test.skip(hoteDebian13(), 'Hôte Debian 13 : lecture de /etc/os-release, l’état serait missing ou incomplete et le bouton « Réessayer » présent');

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(async ([m, p]) => {
    const result = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!result.ok) throw new Error(result.error.message); return result.data as T;
  }, [method, params] as const);
}

test('hors Debian 13 : conduite XLSX ou CSV, pas de bouton Réessayer, refus sans écriture', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace ODB conduite');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'odb-conduite'));
  await page.getByLabel('Votre nom').fill('Recette fictive');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await rubrique(page, 'Import');
  const conduite = page.getByText(/Les bases LibreOffice \(\.odb\) ne sont pas lues sur ce poste/);
  await expect(conduite).toBeVisible({ timeout: 30_000 });
  await expect(conduite).toContainText('LibreOffice Base');
  await expect(conduite).toContainText('Calc');
  await expect(conduite).toContainText('XLSX ou CSV');
  await expect(page.getByRole('button', { name: /lecteur ODB/ })).toHaveCount(0);

  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Projet ODB refusé');
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await app.evaluate(({ dialog }, path) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
  }, resolve('resources/odb/probes/hsqldb.odb'));
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  // Le refus à l'analyse est le bandeau d'erreur (la ligne d'état affiche déjà la conduite avant l'analyse).
  await expect(page.getByRole('alert').filter({ hasText: 'XLSX ou CSV' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByLabel('Table de la base ODB')).toHaveCount(0);
  expect(await api<unknown[]>(page, 'projects.list')).toEqual([]);
  await app.close();
});
