/**
 * D-806 à D-808 (UC-16, UC-18) sur le produit construit : la liste commune, une réservation à l'heure, un conflit accepté puis défait, la case du
 * Studio, l'onglet et l'encart d'un projet, la salle d'une réunion réservée à ses heures. Clair et sombre mesurés par axe. Dates fixes lointaines.
 */
import { expect, test } from '@playwright/test';
import { simpleMethod } from '../../src/core/methods/builtin';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, shot } from './app';
import { decrire, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { creerMesProjets, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

test('matériel et salles : liste commune, réservation, conflit, méthode, projet, réunion', async () => {
  test.setTimeout(180_000);
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    const fiche = page.getByRole('dialog', { name: 'Ajouter une salle ou un matériel' });
    const fenetre = page.getByRole('dialog', { name: 'Réserver', exact: true });
    const annonce = page.locator('.toasts');

    // La liste, d'abord vide.
    await rubrique(page, 'Matériel et salles');
    await expect(page.getByText('Aucune salle, aucun matériel')).toBeVisible();
    await page.getByRole('button', { name: 'Ajouter une salle ou un matériel…' }).click();
    await fiche.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(fiche.getByText('Donnez un nom.')).toBeVisible();
    await fiche.getByLabel('Nom').fill('Salle Horizon');
    await fiche.getByLabel('Lieu (facultatif)').fill('1er étage');
    await fiche.getByRole('button', { name: 'Ajouter', exact: true }).click();
    const plan = page.getByTestId('bookings-plan');
    const ligne = (nom: string) => plan.locator(`tr[data-thing="${nom}"]`);
    await expect(ligne('Salle Horizon')).toContainText('1er étage');
    await page.getByRole('button', { name: 'Ajouter une salle ou un matériel…' }).click();
    await fiche.getByLabel('Nom').fill('Vidéoprojecteur');
    await fiche.getByLabel('Sorte').selectOption({ label: 'Matériel' });
    await fiche.getByLabel('Nombre d’exemplaires').fill('3');
    await fiche.getByRole('button', { name: 'Ajouter', exact: true }).click();
    await expect(ligne('Vidéoprojecteur')).toContainText('3 exemplaires');

    // Un clic dans la case d'un jour réserve ce jour-là.
    await ligne('Salle Horizon').locator('td').nth(1).click();
    await expect(fenetre.getByLabel('Salle ou matériel')).toContainText('Salle Horizon, 1er étage (libre)');
    const mardi = await fenetre.getByLabel('Du', { exact: true }).inputValue();
    await fenetre.getByLabel('Motif (facultatif)').fill('Atelier des besoins');
    await fenetre.getByRole('button', { name: 'Réserver', exact: true }).click();
    await expect(fenetre).toHaveCount(0);
    await expect(ligne('Salle Horizon').locator('td').nth(1)).toContainText('9 h à 10 h');

    // La même heure : rien n'est écrit sans second accord.
    await ligne('Salle Horizon').getByRole('button', { name: 'Gestes de « Salle Horizon »' }).click();
    await page.getByRole('menuitem', { name: 'Réserver…' }).click();
    await fenetre.getByLabel('Du', { exact: true }).fill(mardi);
    await fenetre.getByLabel('Au', { exact: true }).fill(mardi);
    await fenetre.getByLabel('Heure de début').fill('09:30');
    await fenetre.getByLabel('Heure de fin').fill('11:00');
    await expect(fenetre.getByLabel('Salle ou matériel')).toContainText('Salle Horizon, 1er étage (pas libre)');
    await fenetre.getByLabel('Motif (facultatif)').fill('Comité');
    await fenetre.getByRole('button', { name: 'Réserver', exact: true }).click();
    await expect(page.getByTestId('booking-clash')).toContainText('Atelier des besoins');
    await reposer(page);
    await shot(page, 'd806-conflit');
    expect(await appelPont<unknown[]>(page, 'bookings.list', { from: `${mardi}T00:00` })).toHaveLength(1);
    await fenetre.getByRole('button', { name: 'Réserver quand même' }).click();
    await expect(ligne('Salle Horizon').locator('.is-clash')).toHaveCount(2);
    await reposer(page);
    await shot(page, 'd806-semaine');
    for (const theme of ['light', 'dark']) {
      await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
      await reposer(page);
      const { violations } = await mesurerAccessibilite(page);
      expect(violations, decrire(violations)).toEqual([]);
    }
    await shot(page, 'd806-semaine-sombre');
    await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);
    await annonce.getByRole('button', { name: 'Annuler' }).last().click();
    await expect(ligne('Salle Horizon').locator('.is-clash')).toHaveCount(0);
    await expect(ligne('Salle Horizon').locator('.bookings-slot')).toHaveCount(1);

    // La méthode : la case du Studio écrit le réglage que le projet lit.
    const brouillon = await appelPont<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: simpleMethod.key, version: simpleMethod.version }, key: 'essai.salles', name: 'Méthode avec salles' });
    await appelPont(page, 'methods.updateDraft', { key: brouillon.key, version: brouillon.version, definition: { ...brouillon.definition, modules: { ...brouillon.definition.modules, bookings: {} } } });
    await appelPont(page, 'methods.publish', { key: brouillon.key, version: brouillon.version });
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: brouillon.key, fields: {} })).id;
    await appelPont(page, 'meetings.schedule', { projectId, title: 'Revue de projet', date: '2031-10-14', hours: { start: '14:00', end: '15:30', timeZone: 'Europe/Paris' }, fields: {} });
    await page.reload();
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row').first().click();
    await page.getByRole('button', { name: 'Réserver une salle ou du matériel…' }).click();
    await expect(fenetre.getByLabel('Heure de début')).toHaveValue('14:00');
    await expect(fenetre.getByLabel('Heure de fin')).toHaveValue('15:30');
    await expect(fenetre).toContainText('Revue de projet');
    await fenetre.getByLabel('Salle ou matériel').selectOption({ label: 'Salle Horizon, 1er étage (libre)' });
    await fenetre.getByRole('button', { name: 'Réserver', exact: true }).click();
    await expect(page.getByTestId('item-bookings')).toContainText('le 14/10/2031, de 14 h à 15 h 30');
    await reposer(page);
    await shot(page, 'd806-reunion');

    await ongletProjet(page, 'Matériel et salles', { exact: true });
    const reservations = page.getByRole('table', { name: 'Réservations du projet' });
    await expect(reservations).toContainText('Revue de projet');
    await reposer(page);
    await shot(page, 'd806-projet');
    await reservations.getByRole('button', { name: /^Salle Horizon/ }).click();
    await page.getByRole('dialog', { name: 'Modifier la réservation' }).getByRole('button', { name: 'Annuler la réservation' }).click();
    await expect(page.getByText('Aucune réservation à venir')).toBeVisible();
    await annonce.getByRole('button', { name: 'Annuler' }).last().click();
    await expect(reservations).toContainText('Revue de projet');
    await ongletProjet(page, 'Tableau de bord', { exact: true });
    await expect(page.locator('[data-cockpit="bookings"]')).toContainText('le 14/10/2031, de 14 h à 15 h 30');

    // Retirée avec une réservation à venir : la fenêtre le dit d'abord.
    await rubrique(page, 'Matériel et salles');
    await ligne('Salle Horizon').getByRole('button', { name: 'Gestes de « Salle Horizon »' }).click();
    await page.getByRole('menuitem', { name: 'Retirer de la liste' }).click();
    await expect(page.getByRole('dialog', { name: 'Retirer « Salle Horizon » ?' })).toContainText('en place');
    await page.getByRole('button', { name: 'Retirer de la liste' }).click();
    await page.getByLabel('Montrer ce qui est retiré').check();
    await expect(ligne('Salle Horizon')).toContainText('Retiré de la liste');
  } finally {
    await app.close();
  }
});
