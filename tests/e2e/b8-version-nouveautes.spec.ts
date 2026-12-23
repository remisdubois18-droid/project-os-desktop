/**
 * OPS-N01 (audit du 2026-12-16, chantier B8), sur l'application construite : l'aide dit quelle version est installée et
 * de quelle construction elle vient (commit inscrit par scripts/build.mjs), puis ce qui change dans cette version.
 */
import { expect, test } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

test('aide › Nouveautés : version, construction et entrée de la version', async () => {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  const commit = spawnSync('git', ['rev-parse', '--short=9', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Version');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Version'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  await rubrique(page, 'Aide');
  await page.getByRole('tab', { name: 'Nouveautés' }).click();
  const version = page.getByTestId('help-version');
  await expect(version).toContainText(`Version installée : ${pkg.version}`);
  await expect(version).toContainText(`Construction ${commit} du `);
  await expect(page.getByTestId('help-nouveautes').getByRole('heading', { name: new RegExp(`^${pkg.version.replaceAll('.', '\\.')}`) })).toBeVisible();
  await app.close();
});
