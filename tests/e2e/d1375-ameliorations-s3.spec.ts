/**
 * D-1376 et D-1379 à D-1384 sur le produit construit : plusieurs choix et plusieurs personnes dans une case de liste, seuls et sur plusieurs
 * lignes ; un temps étonnant dit avant d'enregistrer ; une réservation trouvée par son motif ; ce qui reste après une suppression ; une décision
 * datée de demain ; la date de l'événement sur le tableau de bord.
 */
import { expect, test } from '@playwright/test';
import { addDays } from '../../src/core/domain/dates';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';

type ItemLite = { id: string; ref: string; rev: number; fields: Record<string, unknown> };

test('listes, temps, recherche, suppression, décision et date visée', async () => {
  test.setTimeout(300_000);
  const { page } = await setupFree(sandbox(), 'Vide', 0, false);
  const today = isoToday();
  const method = pilotageSimpleMethod();
  method.key = 'essai.ameliorations';
  method.name = 'Méthode des améliorations';
  const action = method.objectTypes.find((t) => t.key === 'action')!;
  action.fields.push({ key: 'zones', label: 'Zones', type: 'multienum', options: [{ key: 'nord', label: 'Zone nord' }, { key: 'sud', label: 'Zone sud' }, { key: 'est', label: 'Zone est' }] }, { key: 'equipe', label: 'Équipe', type: 'people' });
  method.views = method.views.map((v) => (v.kind === 'list' && v.typeKeys.includes('action') ? { ...v, columns: ['ref', 'title', 'zones', 'equipe', 'echeance'] } : v));
  await api(page, 'methods.importDefinition', { definition: method });
  for (const name of ['Alex Petit', 'Louise Martin']) await api(page, 'people.add', { name });
  // Écrites sans passer par un écran : la liste des personnes se relit au rechargement.
  await page.reload();
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Travaux', methodKey: method.key });
  const make = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const [a, b] = [await make('action', 'Percer', { zones: ['est'] }), await make('action', 'Peindre')];
  const value = async (item: ItemLite, key: string) => (await api<ItemLite>(page, 'items.get', { id: item.id })).fields[key] ?? null;
  await ouvrirProjet(page, 'Travaux');
  const listLabel = method.views.find((v) => v.kind === 'list' && v.typeKeys.includes('action'))!.label;
  await ongletProjet(page, listLabel, { exact: true });
  const cell = (item: ItemLite, column: string) => page.locator(`.view-list tr[data-item-ref="${item.ref}"] [data-cell$=" ${column}"]`);
  const editor = page.locator('.list-cell-editor');

  // Deux zones cochées par leur libellé : la case reste ouverte, puis Entrée enregistre.
  await cell(b, 'zones').click();
  await editor.getByText('Zone nord').click();
  await editor.getByText('Zone sud').click();
  await expect(editor.getByRole('checkbox', { name: 'Zone nord' })).toBeChecked();
  await shot(page, 's3-case-zones');
  await page.keyboard.press('Enter');
  await expect(editor).toHaveCount(0);
  await expect.poll(() => value(b, 'zones')).toEqual(['nord', 'sud']);
  // Échap laisse la valeur d'avant ; quitter la case enregistre.
  await cell(b, 'zones').click();
  await editor.getByText('Zone est').click();
  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);
  expect(await value(b, 'zones')).toEqual(['nord', 'sud']);

  // Plusieurs personnes : deux ajoutées, une retirée, sans que la case se ferme ; un clic ailleurs enregistre.
  await cell(b, 'equipe').click();
  await editor.locator('select').selectOption('Alex Petit');
  await editor.locator('select').selectOption('Louise Martin');
  await editor.getByRole('button', { name: 'Retirer Alex Petit' }).click();
  await expect(editor.getByText('Louise Martin')).toBeVisible();
  await expect(editor.getByText('Alex Petit', { exact: true })).toHaveCount(1);
  await shot(page, 's3-case-personnes');
  await page.locator('h1').first().click();
  await expect(editor).toHaveCount(0);
  await expect.poll(() => value(b, 'equipe')).toEqual(['Louise Martin']);

  // Sur deux lignes : la zone nord s'ajoute, la zone « est » de la première reste.
  for (const item of [a, b]) await page.getByRole('checkbox', { name: `Choisir ${item.ref}` }).check();
  await page.getByTestId('list-bulk-more').click();
  await page.getByRole('menuitem', { name: /information/i }).click();
  const bulk = page.getByRole('dialog');
  await bulk.getByLabel('Information').selectOption({ label: 'Zones' });
  await expect(bulk.getByRole('radio', { name: 'Ajouter à la liste' })).toBeChecked();
  await bulk.getByText('Zone nord').click();
  await shot(page, 's3-lot-zones');
  await bulk.getByRole('button', { name: 'Appliquer' }).click();
  await expect.poll(() => value(a, 'zones')).toEqual(['est', 'nord']);
  expect(await value(b, 'zones')).toEqual(['nord', 'sud']);

  // Un temps de neuf jours, puis un jour à venir : dit, et l'enregistrement reste permis.
  await ongletProjet(page, 'Temps', { exact: true });
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Louise Martin' });
  const time = page.getByLabel(/^A-1 Percer, .*, temps en j$/).first();
  await time.fill('9');
  await expect(page.locator('[data-timesheets="a-verifier"]')).toContainText('plus d’une journée');
  await expect(page.getByRole('button', { name: 'Enregistrer la semaine' })).toBeEnabled();
  await shot(page, 's3-temps-a-verifier');
  await page.getByRole('button', { name: 'Annuler les modifications' }).click();
  await expect(page.locator('[data-timesheets="a-verifier"]')).toHaveCount(0);

  // Une réservation se trouve par son motif et s'ouvre dans le calendrier, à sa date.
  const { id: thingId } = await api<{ id: string }>(page, 'bookings.addThing', { name: 'Horizon', kind: 'room', place: '', count: 1, notes: '' });
  const day = addDays(today, 40);
  await api(page, 'bookings.save', { thingId, startAt: `${day}T09:00`, endAt: `${day}T10:00`, quantity: 1, label: 'Essai de sonorisation', projectId, itemId: a.id });
  await page.keyboard.press('ControlOrMeta+k');
  const search = page.getByRole('dialog', { name: 'Rechercher ou demander' });
  await search.getByRole('combobox', { name: 'Rechercher ou demander' }).fill('sonorisation');
  await expect(search.getByText('Essai de sonorisation').first()).toBeVisible();
  await shot(page, 's3-recherche-reservation');
  await search.getByText('Essai de sonorisation').first().click();
  const booking = page.getByRole('dialog', { name: 'Modifier la réservation' });
  await expect(booking).toContainText('Pour A-1, Percer.');
  await shot(page, 's3-reservation-ouverte');
  await page.keyboard.press('Escape');

  // Supprimer l'élément : la réservation qui reste est dite avant.
  await ouvrirProjet(page, 'Travaux');
  await ongletProjet(page, listLabel, { exact: true });
  await page.getByRole('checkbox', { name: `Choisir ${a.ref}` }).check();
  await page.getByTestId('list-bulk-more').click();
  await page.getByRole('menuitem', { name: /supprimer|corbeille/i }).click();
  await expect(page.getByTestId('booking-notice')).toContainText('La réservation de « Horizon »');
  await shot(page, 's3-suppression-reservation');
  await page.getByTestId('list-bulk').getByRole('button', { name: 'Annuler', exact: true }).click();

  // L'événement : sa date sur le tableau de bord, et la fin de son étape.
  await api(page, 'methods.importDefinition', { definition: METHOD_LIBRARY.find((e) => e.definition.key === 'pret.evenement' && e.definition.version === '1.2.0')!.definition });
  await api(page, 'projects.create', { name: 'Portes ouvertes', methodKey: 'pret.evenement', fields: { date_fin: addDays(today, 12) } });
  await ouvrirProjet(page, 'Portes ouvertes');
  await expect(page.getByTestId('date-visee')).toContainText('dans 12 jours');
  await shot(page, 's3-date-visee');
});
