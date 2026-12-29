/**
 * D-820 à D-822 (UC-16, UC-18) sur le produit construit : réserver chaque semaine en une fois, réserver pour toute une série de réunions, réunion
 * déplacée qui emmène sa salle, conflit montré dans « Rappels ». Clair et sombre mesurés par axe. Dates fixes lointaines.
 */
import { expect, test, type Page } from '@playwright/test';
import { simpleMethod } from '../../src/core/methods/builtin';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, shot } from './app';
import { decrire, mesurerAccessibilite } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { creerMesProjets, reposer } from './helpers/guide-exemple';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

async function mesurerLesDeux(page: Page, nom: string): Promise<void> {
  for (const theme of ['light', 'dark']) {
    await page.evaluate(`document.documentElement.setAttribute('data-theme', '${theme}')`);
    await reposer(page);
    const { violations } = await mesurerAccessibilite(page);
    expect(violations, decrire(violations)).toEqual([]);
    await shot(page, theme === 'light' ? nom : `${nom}-sombre`);
  }
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);
}

test('réserver chaque semaine, suivre la réunion, prévenir d’un conflit', async () => {
  test.setTimeout(180_000);
  const { app, page } = await launch(sandbox());
  try {
    await creerMesProjets(page);
    const fenetre = page.getByRole('dialog', { name: 'Réserver', exact: true });
    const annonce = page.locator('.toasts');
    const liste = () => appelPont<{ startAt: string; label: string; id: string }[]>(page, 'bookings.list', {});
    const { id: thingId } = await appelPont<{ id: string }>(page, 'bookings.addThing', { name: 'Salle Horizon', kind: 'room', place: '', count: 1, notes: '' });
    const seule = (jour: string, label: string) => appelPont(page, 'bookings.save', { thingId, startAt: `${jour}T09:30`, endAt: `${jour}T11:00`, quantity: 1, label, projectId: null, itemId: null });
    await seule('2031-10-21', 'Formation');

    // Chaque semaine : la fenêtre dit les dates, puis celle qui est prise.
    await rubrique(page, 'Matériel et salles');
    await page.getByRole('button', { name: 'Réserver…', exact: true }).first().click();
    await fenetre.getByLabel('Du', { exact: true }).fill('2031-10-07');
    await fenetre.getByLabel('Au', { exact: true }).fill('2031-10-07');
    await fenetre.getByLabel('Répétition').selectOption({ label: 'Chaque semaine' });
    await fenetre.getByLabel('Jusqu’au').fill('2031-11-04');
    await expect(page.getByTestId('booking-dates')).toHaveText('5 dates, du 07/10/2031 au 04/11/2031.');
    await expect(fenetre.getByLabel('Salle ou matériel')).toContainText('Salle Horizon (pas libre)');
    await fenetre.getByLabel('Salle ou matériel').selectOption(thingId);
    await fenetre.getByLabel('Motif (facultatif)').fill('Point hebdomadaire');
    await fenetre.getByRole('button', { name: 'Réserver', exact: true }).click();
    await expect(page.getByTestId('booking-clash')).toContainText('n’est pas libre à 1 date sur 5');
    await expect(page.getByTestId('booking-clash')).toContainText('Formation');
    await expect(page.getByTestId('booking-clash')).toBeInViewport({ ratio: 0.9 });
    expect(await liste()).toHaveLength(1);
    await mesurerLesDeux(page, 'd820-repetition');
    await fenetre.getByRole('button', { name: 'Réserver les 4 dates libres' }).click();
    await expect(annonce).toContainText('4 dates, du 07/10/2031 au 04/11/2031. 1 date déjà prise est laissée de côté.');
    expect(await liste()).toHaveLength(5);

    // La méthode montre l'espace ; une série de quatre réunions réserve la salle pour toutes.
    const brouillon = await appelPont<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: simpleMethod.key, version: simpleMethod.version }, key: 'essai.salles', name: 'Méthode avec salles' });
    await appelPont(page, 'methods.updateDraft', { key: brouillon.key, version: brouillon.version, definition: { ...brouillon.definition, modules: { ...brouillon.definition.modules, bookings: {} } } });
    await appelPont(page, 'methods.publish', { key: brouillon.key, version: brouillon.version });
    const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: brouillon.key, fields: {} })).id;
    await appelPont(page, 'meetings.schedule', { projectId, title: 'Revue de projet', date: '2031-12-02', hours: { start: '14:00', end: '15:30', timeZone: 'Europe/Paris' }, fields: {}, repeat: { unit: 'week', interval: 1, count: 4 } });
    await page.reload();
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row', { hasText: '02/12/2031' }).first().click();
    await page.getByRole('button', { name: 'Réserver une salle ou du matériel…' }).click();
    await expect(fenetre.getByLabel('Répétition')).toHaveCount(0);
    await fenetre.getByLabel('Réserver aussi pour les 3 réunions suivantes de la série, jusqu’au 23/12/2031').check();
    await fenetre.getByLabel('Salle ou matériel').selectOption({ label: 'Salle Horizon (libre)' });
    await reposer(page);
    await shot(page, 'd820-serie-de-reunions');
    await fenetre.getByRole('button', { name: 'Réserver', exact: true }).click();
    await expect(annonce).toContainText('4 dates, du 02/12/2031 au 23/12/2031');
    await expect(page.getByTestId('item-bookings')).toContainText('le 02/12/2031, de 14 h à 15 h 30');

    // La réunion change de jour : sa salle suit, et le conflit se dit tout de suite puis dans « Rappels ».
    await appelPont(page, 'bookings.save', { thingId, startAt: '2031-12-04T14:00', endAt: '2031-12-04T16:00', quantity: 1, label: 'Entretien', projectId: null, itemId: null });
    const reunion = (await appelPont<{ id: string; rev: number; fields: { date_reunion?: string } }[]>(page, 'items.list', { projectId, typeKeys: ['reunion'] })).find((i) => i.fields.date_reunion === '2031-12-02')!;
    await appelPont(page, 'items.update', { id: reunion.id, rev: reunion.rev, fields: { date_reunion: '2031-12-04' } });
    await expect(annonce).toContainText('Réservation déplacée avec la réunion : Salle Horizon, le 04/12/2031, de 14 h à 15 h 30. Déjà pris à ce moment');
    await expect(page.getByTestId('item-bookings')).toContainText('Conflit');
    await page.getByTestId('reminders-button').click();
    const conflits = page.getByTestId('reminders-bookings');
    await expect(conflits.getByRole('listitem')).toHaveCount(2);
    await expect(conflits).toContainText('Aussi réservé : le 04/12/2031, de 14 h à 16 h, Entretien');
    await expect(page.getByTestId('reminders-breakdown')).toContainText('2 réservations en conflit');
    await mesurerLesDeux(page, 'd822-rappels');
    await conflits.getByRole('button').first().click();
    await page.getByRole('button', { name: 'Voir la première' }).click();

    // Annuler celle-ci et les suivantes, puis revenir en arrière.
    await page.locator('.bookings-slot', { hasText: '14 h à 15 h 30' }).click();
    await page.getByRole('dialog', { name: 'Modifier la réservation' }).getByRole('button', { name: 'Annuler aussi les 3 suivantes' }).click();
    await expect(annonce).toContainText('4 réservations annulées');
    expect(await liste()).toHaveLength(6);
    await annonce.getByRole('button', { name: 'Annuler' }).last().click();
    await expect.poll(async () => (await liste()).length).toBe(10);

    // La réunion annulée libère sa salle ; « Garder la réservation » la remet.
    const seance = await appelPont<{ id: string; rev: number }>(page, 'items.get', { id: reunion.id });
    await appelPont(page, 'items.transition', { id: seance.id, rev: seance.rev, to: 'annulee', comment: 'Reportée' });
    await expect(annonce).toContainText('Réunion annulée, réservation annulée aussi : Salle Horizon, le 04/12/2031');
    expect(await liste()).toHaveLength(9);
    await annonce.getByRole('button', { name: 'Garder la réservation' }).click();
    await expect.poll(async () => (await liste()).length).toBe(10);
  } finally {
    await app.close();
  }
});
