/**
 * Intégration de CAL-c (D-157), sur l'application assemblée : après un enregistrement qui ne change rien côté serveur (ligne vide
 * ajoutée puis enregistrée), quitter la rubrique ne demande plus « Des modifications ne sont pas enregistrées » (garde de sortie
 * UI-02 sans fausse alerte). Espace individuel, écran de 1280×813.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { isoToday, launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

const addDays = (iso: string, n: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

test('mes jours de travail : enregistrer sans changement ne laisse aucune fausse alerte de sortie', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const dialogs: string[] = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    void d.dismiss();
  });
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Seule');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Seule'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await rubrique(page, 'Mes jours de travail');
  const off = page.getByTestId('workdays-off');
  await off.getByRole('button', { name: 'Ajouter une ligne' }).click();
  await off.getByLabel('Jours non travaillés : début 1').fill(addDays(isoToday(), 3));
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toHaveText('Jours enregistrés.');
  // Une ligne vide ajoutée puis enregistrée : rien n'est envoyé de neuf, le serveur ne change rien.
  await off.getByRole('button', { name: 'Ajouter une ligne' }).click();
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toHaveText('Jours enregistrés.');
  await rubrique(page, 'Projets');
  await expect(page.getByRole('heading', { name: 'Mes jours de travail', exact: true })).toHaveCount(0);
  expect(dialogs).toEqual([]);
  await app.close();
});
