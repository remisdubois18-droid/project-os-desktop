/**
 * Relecture des réunions, dans l'application assemblée : lieu noté dans la préparation et repris dans l'ordre du jour copié, point avec
 * des notes gardé puis retiré, présence proposée selon le moment, série « chaque jour de travail » sans fin de semaine.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { deplier } from './helpers/blocs-replies';

test('lieu, copie de l’ordre du jour, retrait d’un point, présence et série de jours de travail', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace relecture');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace relecture'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
  const dialog = page.getByRole('dialog');

  // 1. « Chaque jour de travail », un vendredi : la série passe au lundi (date lointaine, sans jour férié autour).
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Point du jour');
  await dialog.locator('#meetings-date').fill('2035-02-02');
  await dialog.getByLabel('Répétition').selectOption({ label: 'Chaque jour de travail' });
  await dialog.getByLabel('Nombre de réunions').fill('3');
  await expect(dialog.locator('[data-repeat-summary]')).toHaveText('3 réunions, du 02/02/2035 au 06/02/2035.');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.meetings-row')).toHaveCount(3);
  const m = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await deplier(m.locator('[data-meeting-series]'));
  await expect(m.getByRole('list', { name: 'Réunions de la série' }).getByRole('listitem')).toHaveText([/02\/02\/2035/, /05\/02\/2035/, /06\/02\/2035/]);

  // 2. Le lieu se note dans la préparation ; l'ordre du jour copié le donne.
  const place = m.locator('[data-before-place]');
  await expect(place).toContainText('Aucun lieu indiqué.');
  await place.getByRole('button', { name: 'Modifier le lieu' }).click();
  await place.getByLabel('Lieu').fill('Salle Horizon');
  await place.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(place).toContainText('Salle Horizon');
  for (const title of ['Budget', 'Divers']) {
    await m.getByLabel('Nouveau point').fill(title);
    await m.getByRole('button', { name: 'Ajouter le point' }).click();
    await expect(m.locator('.meetings-agenda > li').filter({ hasText: title })).toBeVisible();
  }
  await app.evaluate(({ clipboard }) => clipboard.writeText('rien'));
  await m.getByRole('button', { name: 'Copier l’ordre du jour' }).click();
  const copied = () => app.evaluate(({ clipboard }) => clipboard.readText());
  await expect.poll(copied).toContain('Salle Horizon');
  expect(await copied()).toContain('1. Budget');

  // 3. Présence : non renseignée avant la séance, présente pendant.
  await expect(m.locator('#meetings-part-att')).toHaveValue('unknown');
  await m.getByRole('tab', { name: 'Tenue' }).click();
  await expect(m.locator('#meetings-part-att')).toHaveValue('present');

  // 4. Un point avec des notes ne part pas sans confirmation ; un point vide, si.
  const budget = m.locator('.meetings-point[data-agenda-title="Budget"]');
  await budget.locator('textarea').fill('Vingt postes à remplacer.');
  await budget.getByRole('button', { name: 'Enregistrer les notes' }).click();
  await expect(budget.getByRole('button', { name: 'Enregistrer les notes' })).toBeDisabled();
  await m.getByRole('tab', { name: 'Préparation' }).click();
  const points = m.locator('.meetings-agenda > li');
  await m.getByRole('button', { name: 'Retirer le point « Budget »' }).click();
  await expect(dialog).toContainText('Retirer ce point ?');
  await dialog.getByRole('button', { name: 'Garder le point' }).click();
  await expect(points).toHaveCount(2);
  await m.getByRole('button', { name: 'Retirer le point « Divers »' }).click();
  await expect(points).toHaveCount(1);
  await expect(dialog).toBeHidden();
  await m.getByRole('button', { name: 'Retirer le point « Budget »' }).click();
  await dialog.getByRole('button', { name: 'Retirer le point' }).click();
  await expect(points).toHaveCount(0);
  await app.close();
});
