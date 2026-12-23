/**
 * T8a — Calendrier : mode Mois / Semaine, jour de repère, « +N autres » qui ouvre la liste du jour (UC-16 partiel). Souris réelle et
 * clavier. Aucune date écrite en dur ni jour de la semaine supposé : les dates sont calculées autour du jour de l'essai avec les
 * mêmes règles pures que l'écran (`calendar-weeks.ts`). Les boutons de mode se pilotent par clic puis attente de `aria-pressed`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { dayLongName, monthOf, shiftMonths, shiftWeeks, weekOf, weekTitle } from '../../src/core/domain/calendar-weeks';
import { toIsoDate } from '../../src/core/domain/dates';
import { launch, sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const monthTitle = (iso: string) => `${MONTHS[monthOf(iso).m]} ${monthOf(iso).y}`;

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

async function start(name: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, name));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  return { app, page };
}
async function createBoard(page: Page, name: string, items: { title: string; due?: string }[]) {
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
  for (const i of items) await api(page, 'items.create', { projectId, typeKey: 'carte', title: i.title, fields: i.due ? { echeance: i.due } : {} });
  return projectId;
}
const title = (page: Page) => page.locator('.calendar-title');
const mode = (page: Page, name: 'Mois' | 'Semaine') => page.getByRole('group', { name: 'Affichage du calendrier' }).getByRole('button', { name, exact: true });
async function setMode(page: Page, name: 'Mois' | 'Semaine') {
  await mode(page, name).click();
  await expect(mode(page, name)).toHaveAttribute('aria-pressed', 'true');
}
async function setFilter(page: Page, words: string) {
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: /^Filtrer les / });
  await expect(dlg).toBeVisible();
  await dlg.locator('#kanban-filter-text').fill(words);
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dlg).toBeHidden();
}
const sentence = async (page: Page) => {
  await page.locator('[data-view-export="calendrier"]').click();
  const dlg = page.getByRole('dialog', { name: /Exporter la vue/ });
  await expect(dlg).toBeVisible();
  const text = (await dlg.getByTestId('export-scope-headline').textContent()) ?? '';
  await dlg.getByRole('button', { name: 'Annuler' }).click();
  await expect(dlg).toBeHidden();
  return text;
};

test('Calendrier : semaine, avancer, reculer, « Aujourd’hui », retour au mois qui garde le jour de repère', async () => {
  test.setTimeout(300_000);
  const { app, page } = await start('Semaine');
  const today = toIsoDate(new Date());
  const week = weekOf(today);
  const other = week.days.find((d) => d !== today)!;
  await createBoard(page, 'Semaine', [{ title: 'Aujourd’hui un', due: today }, { title: 'Un autre jour', due: other }, { title: 'Sans date' }]);
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(title(page)).toHaveText(monthTitle(today));
  await expect(mode(page, 'Mois')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Mois précédent' })).toBeVisible();

  await setMode(page, 'Semaine');
  await expect(title(page)).toHaveText(weekTitle(today));
  await expect(page.getByRole('button', { name: 'Semaine précédente' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Semaine suivante' })).toBeVisible();
  await expect(page.locator('.calendar-grid tbody td[data-date]')).toHaveCount(7);
  expect(await page.locator('.calendar-grid tbody td[data-date]').evaluateAll((tds) => tds.map((t) => t.getAttribute('data-date')))).toEqual(week.days);
  // En-têtes « lun. 2 » avec le nom complet du jour pour les lecteurs d'écran.
  await expect(page.locator('.calendar-grid thead th').first()).toHaveAttribute('aria-label', dayLongName(week.days[0]!));
  await expect(page.locator(`.calendar-grid td[data-date="${today}"] .calendar-chip`)).toHaveCount(1);

  await page.getByRole('button', { name: 'Semaine suivante' }).click();
  await expect(title(page)).toHaveText(weekTitle(shiftWeeks(today, 1)));
  await expect(page.locator('.calendar-chip')).toHaveCount(0);
  await page.getByRole('button', { name: 'Semaine précédente' }).click();
  await page.getByRole('button', { name: 'Semaine précédente' }).click();
  await expect(title(page)).toHaveText(weekTitle(shiftWeeks(today, -1)));
  await page.getByRole('button', { name: 'Aujourd’hui' }).click();
  await expect(title(page)).toHaveText(weekTitle(today));

  // Le jour de repère se garde en repassant au mois : trois semaines plus loin, le mois qui le contient.
  for (let k = 0; k < 3; k++) await page.getByRole('button', { name: 'Semaine suivante' }).click();
  const anchor = shiftWeeks(today, 3);
  await expect(title(page)).toHaveText(weekTitle(anchor));
  await setMode(page, 'Mois');
  await expect(title(page)).toHaveText(monthTitle(anchor));
  await page.getByRole('button', { name: 'Mois suivant' }).click();
  await expect(title(page)).toHaveText(monthTitle(shiftMonths(anchor, 1)));
  await setMode(page, 'Semaine');
  await expect(title(page)).toHaveText(weekTitle(shiftMonths(anchor, 1)));
  await app.close();
});

test('« +N autres » : bouton, fenêtre de tous les éléments du jour, Échap, clavier, élément ouvert, filtre commun, export inchangé', async () => {
  test.setTimeout(300_000);
  const { app, page } = await start('Autres');
  const today = toIsoDate(new Date());
  const items = [1, 2, 3, 4, 5].map((n) => ({ title: `Rapport ${n}`, due: today })).concat([{ title: 'Autre sixième', due: today }]);
  const projectId = await createBoard(page, 'Autres', items);
  const eventsBefore = (await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length;
  await ongletProjet(page, 'Calendrier', { exact: true });
  const cell = page.locator(`.calendar-grid td[data-date="${today}"]`);
  await expect(cell.locator('.calendar-chip')).toHaveCount(4);
  const more = cell.getByRole('button', { name: `+2 autres, ${dayLongName(today)}` });
  await expect(more).toHaveText('+2 autres');
  const exportBefore = await sentence(page);

  // Souris : la fenêtre liste les 6, Échap la ferme et le focus revient au bouton.
  await more.click();
  const dlg = page.getByRole('dialog');
  const heading = `${dayLongName(today).charAt(0).toUpperCase()}${dayLongName(today).slice(1)} : 6 éléments`;
  await expect(dlg).toHaveAccessibleName(heading);
  await expect(dlg.getByTestId('calendar-day-list').getByRole('button')).toHaveCount(6);
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(more).toBeFocused();

  // Clavier seul : focus puis Entrée ouvre, Échap ferme.
  await more.focus();
  await page.keyboard.press('Enter');
  await expect(dlg).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(more).toBeFocused();

  // Un élément s'ouvre : la fenêtre se ferme, la fiche s'ouvre seule.
  await more.click();
  await dlg.getByRole('button', { name: /Autre sixième/ }).click();
  await expect(page.getByRole('dialog', { name: heading })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.getByRole('dialog').first()).toContainText('Autre sixième');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Le filtre commun posé en mois est encore là en semaine et dans la fenêtre : 5 éléments retenus, « +1 autre ».
  await setFilter(page, 'rapport');
  await expect(cell.locator('.calendar-chip')).toHaveCount(4);
  await cell.getByRole('button', { name: `+1 autre, ${dayLongName(today)}` }).click();
  await expect(dlg.getByTestId('calendar-day-list').getByRole('button')).toHaveCount(5);
  await expect(dlg).not.toContainText('Autre sixième');
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  const filteredMonth = await sentence(page);
  await setMode(page, 'Semaine');
  await expect(page.getByTestId('kanban-filter-banner')).toBeVisible();
  await expect(page.locator(`.calendar-grid td[data-date="${today}"] .calendar-chip`)).toHaveCount(5);
  await expect(page.locator('.calendar-more')).toHaveCount(0);
  // La portée d'export ne dépend ni du mode ni de la fenêtre.
  expect(await sentence(page)).toBe(filteredMonth);
  await setMode(page, 'Mois');
  expect(await sentence(page)).toBe(filteredMonth);
  expect(filteredMonth).toContain('5 lignes sur 6');
  expect(exportBefore).toContain('6 lignes');

  // Aucune écriture.
  expect((await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length).toBe(eventsBefore);
  await app.close();
});

test('mode et jour de repère : gardés en changeant de vue, remis à zéro en changeant de projet ; barre d’outils sur une ligne à 1280 px', async () => {
  test.setTimeout(300_000);
  const { app, page } = await start('Memoire');
  const today = toIsoDate(new Date());
  await createBoard(page, 'Projet A', [{ title: 'A un', due: today }]);
  await ongletProjet(page, 'Calendrier', { exact: true });
  await setMode(page, 'Semaine');
  await page.getByRole('button', { name: 'Semaine suivante' }).click();
  await expect(title(page)).toHaveText(weekTitle(shiftWeeks(today, 1)));
  // Barre d'outils : une seule ligne à 1280 px (la hauteur de chaque contrôle est celle d'une ligne).
  const tops = await page.locator('.calendar .view-toolbar').locator('button, h2').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(12);
  // Changer de vue puis revenir dans le même projet retrouve mode et jour de repère.
  await ongletProjet(page, 'Liste', { exact: true });
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(mode(page, 'Semaine')).toHaveAttribute('aria-pressed', 'true');
  await expect(title(page)).toHaveText(weekTitle(shiftWeeks(today, 1)));
  // Autre projet : réglages de départ ; revenir au premier : réglages de départ aussi (règle du choix 1).
  const b = await api<{ id: string }>(page, 'projects.create', { name: 'Projet B', methodKey: 'builtin.simple' });
  await api(page, 'items.create', { projectId: b.id, typeKey: 'action', title: 'B un', fields: { echeance: today } });
  await ouvrirProjet(page, 'Projet B');
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(mode(page, 'Mois')).toHaveAttribute('aria-pressed', 'true');
  await expect(title(page)).toHaveText(monthTitle(today));
  await ouvrirProjet(page, 'Projet A');
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(mode(page, 'Mois')).toHaveAttribute('aria-pressed', 'true');
  await expect(title(page)).toHaveText(monthTitle(today));
  await app.close();
});
