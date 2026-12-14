/**
 * AUD-8 — « Toutes les rubriques » : la recherche ignore les accents et la casse (« reunions » trouve « Réunions »), comme le
 * reste de l’application. Parcours à l’écran, application Electron réelle. Rien n’est vu par une personne.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';

test('toutes les rubriques : la recherche trouve « Réunions » sans accent ni majuscule', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Rubriques accents');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'RubriquesAccents'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Rubriques accents');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Toutes les rubriques', exact: true }).click();
  const liste = page.getByTestId('all-sections');
  await expect(liste.locator('[data-section="shell:meetings"]')).toBeVisible();
  const champ = page.getByLabel('Rechercher une rubrique');
  for (const saisie of ['reunions', 'RÉUNIONS', 'Réunions']) {
    await champ.fill(saisie);
    await expect(liste.locator('[data-section="shell:meetings"]'), `saisie « ${saisie} »`).toBeVisible();
    await expect(liste.locator('[data-section="shell:projects"]')).toHaveCount(0);
  }
  await champ.fill('zzzz');
  await expect(liste.locator('[data-section]')).toHaveCount(0);
  await app.close();
});
