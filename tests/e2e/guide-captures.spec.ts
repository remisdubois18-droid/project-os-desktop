/**
 * Captures du guide (chantier S) : écrans du menu que les autres parcours ne photographient pas —
 * l'entrée « Réunions » de tous les projets lisibles (R-50 Q8, lot U3 du chantier U) et « Aide › Pour
 * commencer » (« Aide › Comment faire… » est déjà capturée : `u3-07-aide-comment-faire`,
 * ux-personnalisation.spec.ts). Images : `test-results/screens/s-*.png`, citées par `docs/guide` et
 * réduites par `docs/guide/reduire-captures.mjs` comme les autres captures du guide.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

test('captures du guide : Réunions de tous les projets, Aide « Pour commencer »', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Démonstration');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Demonstration'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  // Un projet avec deux réunions planifiées dans la semaine (période affichée par défaut : today → today+6).
  await nouveauProjet(page);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Continuer' }).click();
  await dialog.getByLabel('Nom du projet').fill('Projet de démonstration');
  await dialog.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Réunions', { exact: true });
  for (const [objet, date] of [
    ['Comité de suivi', addDays(today, 2)],
    ['Point d’avancement', addDays(today, 4)],
  ] as const) {
    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    await dialog.getByLabel('Objet').fill(objet);
    await dialog.getByLabel('Date de la réunion').fill(date);
    await dialog.getByRole('button', { name: 'Planifier' }).click();
    await expect(dialog).toBeHidden();
  }

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Réunions');
  const table = page.getByTestId('meetings-all');
  await expect(table).toContainText('Comité de suivi');
  await expect(table).toContainText('Point d’avancement');
  await page.mouse.move(1200, 780);
  await shot(page, 's-01-reunions-globales', { hideNotifications: true });

  // Aide : « Pour commencer » est le panneau affiché à l'ouverture.
  await rubrique(nav, 'Aide');
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Pour commencer' })).toBeVisible();
  await shot(page, 's-02-aide-pour-commencer', { hideNotifications: true });

  await app.close();
});
