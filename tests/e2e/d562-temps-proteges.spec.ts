/**
 * D-562, D-563 — aucune minute perdue sans que la personne l'ait vu et choisi : une case d'heures en cours de saisie pendant que le minuteur
 * ajoute du temps ; un élément supprimé pendant que son minuteur tourne ; une carte de tableau libre cochée depuis le plan du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { TimesheetWeek } from '../../src/core/contracts/api/timesheets';
import { dayLongName } from '../../src/core/domain/calendar-weeks';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, optionsCreation, sandbox, shot } from './app';
import { ouvrirProjet, partie, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';

const ME = 'Camille Martin';

async function open() {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await optionsCreation(page);
  await page.getByLabel('Nom de l’espace').fill('Mon espace');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Mon espace'));
  await page.getByLabel('Votre nom').fill(ME);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon espace');
  const later = page.getByRole('button', { name: 'Plus tard' });
  if (await later.count()) await later.first().click();
  await appelPont(page, 'people.add', { name: ME });
  await appelPont(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  return { app, page };
}
const newProject = (page: Page, name: string, methodKey: string) => appelPont<{ id: string }>(page, 'projects.create', { name, methodKey, fields: {} });
const newItem = (page: Page, projectId: string, typeKey: string, title: string) => appelPont<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey, title, fields: {} });
const banner = (page: Page) => page.getByTestId('timer-banner');
const saved = async (page: Page, projectId: string) =>
  (await appelPont<TimesheetWeek>(page, 'timesheets.week', { projectId, weekOf: isoToday() })).rows.flatMap((r) => r.cells.map((c) => `${r.ref} ${c.day} ${c.quantity}`));

/** Arrête le minuteur par le bandeau et enregistre cette durée. */
async function stopTimer(page: Page, duration: string) {
  await banner(page).getByRole('button', { name: 'Arrêter', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Enregistrer le temps du minuteur' });
  await dialog.getByLabel('Durée').fill(duration);
  await dialog.getByRole('button', { name: 'Enregistrer le temps' }).click();
  await expect(dialog).toHaveCount(0);
}

test('une case en cours de saisie ne remplace pas le temps ajouté par le minuteur sans choix', async () => {
  test.setTimeout(180_000);
  const { app, page } = await open();
  const project = await newProject(page, 'Chantier', 'exemple.simple_pilotage');
  const a = await newItem(page, project.id, 'action', 'Migration');
  const today = isoToday();
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Temps', { exact: true });
  const cell = page.getByLabel(`${a.ref} Migration, ${dayLongName(today)}, temps en j`);
  const save = page.getByRole('button', { name: 'Enregistrer la semaine' });
  await cell.fill('0,25');
  await appelPont(page, 'myday.startTimer', { itemId: a.id });
  // Une écriture par le pont ne prévient pas l'écran : un changement du projet le fait relire, comme dans l'usage.
  await newItem(page, project.id, 'action', 'Recette');
  await stopTimer(page, '7 h');

  // La saisie reste, le temps ajouté se voit, et rien ne s'enregistre avant le choix.
  const line = page.getByText(`${a.ref}, ${dayLongName(today)} : le temps enregistré est passé à 1 j depuis votre saisie.`);
  await expect(line).toBeVisible();
  await expect(cell).toHaveValue('0,25');
  await expect(save).toBeDisabled();
  await shot(page, 'd562-case-changee', { hideNotifications: true });
  await page.getByRole('button', { name: `Prendre le temps enregistré : ${a.ref}, ${dayLongName(today)}` }).click();
  await expect(line).toHaveCount(0);
  await expect(cell).toHaveValue('1');
  await expect(cell).toBeFocused();
  expect(await saved(page, project.id)).toEqual([`${a.ref} ${today} 1`]);

  // L'autre choix : la valeur tapée remplace, en connaissance de cause.
  await cell.fill('0,5');
  await appelPont(page, 'timesheets.set', { projectId: project.id, entries: [{ itemId: a.id, day: today, quantity: 2 }] });
  await page.getByRole('button', { name: `Garder ma saisie : ${a.ref}, ${dayLongName(today)}` }).click();
  await save.click();
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)')).toBeVisible();
  expect(await saved(page, project.id)).toEqual([`${a.ref} ${today} 0.5`]);
  await app.close();
});

test('supprimer un élément dont le minuteur tourne : le temps se dit et s’enregistre d’abord', async () => {
  test.setTimeout(180_000);
  const { app, page } = await open();
  const project = await newProject(page, 'Chantier', 'exemple.simple_pilotage');
  const a = await newItem(page, project.id, 'action', 'Migration');
  const b = await newItem(page, project.id, 'action', 'Recette');
  await appelPont(page, 'myday.startTimer', { itemId: a.id });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await expect(banner(page)).toContainText('Migration');
  await banner(page).getByRole('button', { name: /Migration/ }).click();
  const sheet = page.getByRole('dialog', { name: new RegExp(a.ref) });
  await sheet.getByRole('button', { name: 'Supprimer', exact: true }).click();
  const question = page.getByRole('dialog', { name: 'Supprimer cet élément ?' });
  await expect(question).toContainText(`Le minuteur tourne sur ${a.ref}`);
  await shot(page, 'd562-supprimer-minuteur', { hideNotifications: true });
  await question.getByRole('button', { name: 'Enregistrer le temps d’abord…' }).click();
  const time = page.getByRole('dialog', { name: 'Enregistrer le temps du minuteur' });
  await time.getByLabel('Durée').fill('3 h 30');
  await time.getByRole('button', { name: 'Enregistrer le temps' }).click();
  await expect(time).toHaveCount(0);
  await expect(banner(page)).toHaveCount(0);
  await expect(question).not.toContainText('Le minuteur tourne');
  expect(await saved(page, project.id)).toEqual([`${a.ref} ${isoToday()} 0.5`]);
  await question.getByRole('button', { name: 'Supprimer l’élément' }).click();
  await expect(sheet).toHaveCount(0);

  // Supprimé sans enregistrer : le minuteur reste affiché, et un autre ne l'efface pas.
  await appelPont(page, 'myday.startTimer', { itemId: b.id });
  const item = await appelPont<{ rev: number }>(page, 'items.get', { id: b.id });
  await appelPont(page, 'items.delete', { id: b.id, rev: item.rev });
  await expect(banner(page)).toContainText('dans la corbeille');
  const c = await newItem(page, project.id, 'action', 'Formation');
  await expect(appelPont(page, 'myday.startTimer', { itemId: c.id })).rejects.toThrow(/Le minuteur tourne déjà pour « Recette »/);
  await banner(page).getByRole('button', { name: 'Arrêter', exact: true }).click();
  const stop = page.getByRole('dialog', { name: 'Arrêter le minuteur ?' });
  await expect(stop).toContainText('Pour garder ce temps, restaurez-le d’abord.');
  await stop.getByRole('button', { name: 'Arrêter sans enregistrer' }).click();
  await expect(banner(page)).toHaveCount(0);
  await app.close();
});

test('plusieurs éléments à la corbeille, clôture, projet supprimé : la même phrase sur le minuteur', async () => {
  test.setTimeout(180_000);
  const { app, page } = await open();
  const project = await newProject(page, 'Chantier', 'exemple.simple_pilotage');
  const a = await newItem(page, project.id, 'action', 'Migration');
  await newItem(page, project.id, 'action', 'Recette');
  await appelPont(page, 'myday.startTimer', { itemId: a.id });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Actions', { exact: true });
  await page.getByRole('checkbox', { name: 'Choisir toutes les lignes' }).check({ force: true });
  await page.getByTestId('list-bulk-more').click();
  await page.getByRole('menuitem', { name: 'Mettre à la corbeille…' }).click();
  const question = page.getByRole('dialog', { name: 'Mettre à la corbeille' });
  const notice = page.getByTestId('timer-notice');
  await expect(question.getByTestId('timer-notice')).toContainText(`Le minuteur tourne sur ${a.ref} « Migration »`);
  await notice.getByRole('button', { name: 'Enregistrer le temps d’abord…' }).click();
  const time = page.getByRole('dialog', { name: 'Enregistrer le temps du minuteur' });
  // Validée au clavier : la fenêtre du dessous ne prend pas cette touche pour elle.
  await time.getByLabel('Durée').fill('7 h');
  await time.getByLabel('Durée').press('Enter');
  await expect(notice).toHaveCount(0);
  await expect(question).toBeVisible();
  expect(await page.evaluate('document.activeElement.closest("[role=dialog]") !== null')).toBe(true);
  expect(await saved(page, project.id)).toEqual([`${a.ref} ${isoToday()} 1`]);
  expect((await appelPont<unknown[]>(page, 'items.list', { projectId: project.id })).length).toBe(2);
  await question.getByRole('button', { name: 'Annuler' }).click();

  await appelPont(page, 'myday.startTimer', { itemId: a.id });
  await ongletProjet(page, 'Fiche projet');
  await page.getByRole('button', { name: 'Clôturer le projet…' }).click();
  await expect(notice).toContainText('Une fois le projet clôturé, ce temps ne pourra plus être enregistré.');
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
  await page.getByRole('button', { name: 'Supprimer le projet « Chantier »' }).click();
  await expect(notice).toContainText('Une fois le projet supprimé, ce temps ne pourra plus être enregistré.');
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer le projet' }).click();
  await expect(banner(page)).toContainText('Migration (projet dans la corbeille)');
  await app.close();
});

test('un minuteur oublié plus de 24 heures : la durée se demande au lieu d’être préremplie et refusée', async () => {
  test.setTimeout(180_000);
  const { app, page } = await open();
  const project = await newProject(page, 'Chantier', 'exemple.simple_pilotage');
  const a = await newItem(page, project.id, 'action', 'Migration');
  await appelPont(page, 'myday.startTimer', { itemId: a.id });
  await newItem(page, project.id, 'action', 'Recette');
  await expect(banner(page)).toBeVisible();
  await page.clock.setFixedTime(Date.now() + 30 * 3_600_000);
  await banner(page).getByRole('button', { name: 'Arrêter', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Enregistrer le temps du minuteur' });
  await expect(dialog.getByLabel('Durée')).toHaveValue('');
  await expect(dialog).toContainText('Le minuteur tourne depuis 30 h');
  await dialog.getByLabel('Durée').fill('30 h');
  await expect(dialog).toContainText('Une durée ne dépasse pas 24 heures.');
  await expect(dialog.getByRole('button', { name: 'Enregistrer le temps' })).toBeDisabled();
  await dialog.getByLabel('Durée').fill('7 h');
  await dialog.getByRole('button', { name: 'Enregistrer le temps' }).click();
  await expect(banner(page)).toHaveCount(0);
  expect(await saved(page, project.id)).toEqual([`${a.ref} ${isoToday()} 1`]);
  await app.close();
});

test('une carte de tableau libre se coche et se décoche depuis le plan du jour', async () => {
  test.setTimeout(180_000);
  const { app, page } = await open();
  const project = await newProject(page, 'Idées', 'builtin.board');
  const a = await newItem(page, project.id, 'carte', 'Choisir un lieu');
  await appelPont(page, 'myday.plan', { day: isoToday(), targets: [{ kind: 'item', id: a.id }] });
  // Le plan est écrit sans passer par l'écran : « Ma journée », peut-être déjà ouverte, se relit en y revenant.
  await partie(page, 'Portefeuille');
  await partie(page, 'Ma journée');
  const plan = page.getByTestId('day-plan');
  const line = plan.locator(`[data-day-line="${a.ref}"]`);
  const box = line.getByRole('checkbox', { name: `Terminer ${a.ref}` });
  await box.click();
  await expect(line).toHaveClass(/is-done/);
  await expect(plan).toContainText('Tout est fait. Bravo.');
  const done = () => appelPont<{ itemIds: string[] }>(page, 'board.getDone', { projectId: project.id });
  await expect.poll(async () => JSON.stringify(await done())).toContain(a.id);
  await shot(page, 'd562-carte-libre-cochee', { hideNotifications: true });
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(line).not.toHaveClass(/is-done/);
  await expect(box).not.toBeChecked();
  // Marquée « Terminée » sur le tableau : le plan le dit aussitôt.
  await appelPont(page, 'board.setDone', { itemId: a.id, done: true });
  await expect(line).toHaveClass(/is-done/);
  await app.close();
});
