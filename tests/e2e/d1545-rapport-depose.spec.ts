/**
 * D-1545 — dans l'application construite : un rapport réglé pour se déposer tout seul en PDF, déposé sans aucun geste à l'ouverture d'une
 * semaine plus tard ; dossier parti, « Rappels » le dit et y conduit ; puis le dépôt arrêté.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';

const WEEK = 7 * 86_400_000;

test('un rapport se dépose tout seul, un échec se lit dans les rappels', async () => {
  // Comme accord-envoi : l'application installée ignore les aiguillages d'essai. Sous Windows, ce parcours se joue sur les sources (e2e-sources).
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée (aiguillage d’essai ignoré)');
  test.setTimeout(180_000);
  const s = sandbox();
  const clock = join(s.root, 'horloge');
  writeFileSync(clock, '0');
  const opts = { env: { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: clock } };
  const folder = join(s.root, 'Partage');
  mkdirSync(folder);
  let { app, page } = await launch(s, opts);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essais');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essais');

  await rubrique(page, 'Rapports');
  await page.getByRole('button', { name: /^Santé des projets/ }).click();
  await expect(page.getByTestId('report-deposit')).toHaveCount(0);
  await page.getByRole('button', { name: 'Exporter…' }).click();
  await page.getByRole('button', { name: /^Le déposer tout seul/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Déposer le rapport tout seul' });
  await expect(dialog.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await app.evaluate(({ dialog: d }, path) => {
    (d as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [path] });
  }, folder);
  await dialog.getByRole('button', { name: 'Choisir le dossier…' }).click();
  await expect(dialog.getByText(folder)).toBeVisible();
  await shot(page, 'd1545-reglage');
  await lisibleClairEtSombre(page, 'réglage du dépôt');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  const line = () => page.getByTestId('report-deposit');
  await expect(line()).toContainText('Déposé tout seul en PDF, chaque lundi à 8 h');
  await line().getByRole('button', { name: 'Déposer maintenant' }).click();
  await expect.poll(() => readdirSync(folder).length).toBe(1);
  expect(readFileSync(join(folder, readdirSync(folder)[0]!)).subarray(0, 5).toString()).toBe('%PDF-');
  await expect(line()).toContainText('Dernier :');
  await shot(page, 'd1545-rapport');
  await app.close();

  // Une semaine plus tard, personne ne touche à rien.
  writeFileSync(clock, String(WEEK));
  ({ app, page } = await launch(s, opts));
  await expect.poll(() => readdirSync(folder).length, { timeout: 45_000 }).toBe(2);
  await app.close();

  renameSync(folder, `${folder}-parti`);
  writeFileSync(clock, String(2 * WEEK));
  ({ app, page } = await launch(s, opts));
  await expect(page.getByTestId('reminders-button')).toContainText('1', { timeout: 45_000 });
  await page.getByTestId('reminders-button').click();
  const missed = page.getByTestId('reminders-deposits');
  await expect(missed).toContainText('Le dossier du dépôt est introuvable');
  await shot(page, 'd1545-rappels');
  await missed.getByRole('button').click();
  await expect(line()).toContainText('Un nouvel essai se fera tout seul.');
  await shot(page, 'd1545-echec');
  await lisibleClairEtSombre(page, 'dépôt en échec');
  await line().getByRole('button', { name: 'Régler le dépôt…' }).click();
  await page.getByRole('dialog', { name: 'Déposer le rapport tout seul' }).getByRole('button', { name: 'Arrêter le dépôt' }).click();
  await expect(line()).toHaveCount(0);
  await app.close();
});
