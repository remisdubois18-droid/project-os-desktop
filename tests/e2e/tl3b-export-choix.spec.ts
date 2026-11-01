/**
 * TL3B-EXPORT-CHOIX — à l'export de la Liste, la personne choisit entre tout exporter et seulement ce qui est affiché (UC-23, UC-16
 * partiel ; D-87 (6), D-92). Souris réelle, boîte d'enregistrement simulée. « Tout » = comme avant (recherche et masquage de la Liste,
 * sans le filtre) ; « affiché » = exactement les lignes de la Liste, même ordre, mêmes colonnes ; le défaut est « tout » à chaque
 * ouverture ; les phrases disent le même nombre que le fichier ; aucune écriture ; Kanban, Calendrier et Planning : pas de choix.
 * Les boutons radio se pilotent par clic puis attente de l'état. L'identité à l'octet avec le fichier d'avant est portée par
 * `tests/integration/tl3b-export-api.test.ts`, pas par cet essai. Essai écrit dans la même passe que le code (D-60 (14)).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { parseCsv } from '../../src/core/imports/csv';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';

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

const TITLES = ['Rapport budget annuel', 'Budget prévisionnel', 'Réunion équipe', 'Rapport sans date', 'Livrer le lot'];

async function start(s: Sandbox) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Export');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Export'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  return { app, page };
}
async function createBoard(page: Page, name: string) {
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
  const ids: string[] = [];
  for (const title of TITLES) ids.push((await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields: {} })).id);
  return { projectId, ids };
}

/** La boîte d'enregistrement simulée rend `target` et garde le nom proposé. */
async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    const g = globalThis as unknown as { __saveDefaults: string[] };
    g.__saveDefaults = g.__saveDefaults ?? [];
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async (...args: unknown[]) => {
      const opts = args.find((a) => a && typeof a === 'object' && 'defaultPath' in (a as object)) as { defaultPath?: string } | undefined;
      g.__saveDefaults.push(opts?.defaultPath ?? '');
      return { canceled: false, filePath: p };
    };
  }, target);
}
const proposedNames = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __saveDefaults?: string[] }).__saveDefaults ?? []);

const exportButton = (page: Page, view: string) => page.locator(`[data-view-export="${view}"]`);
const exportDialog = (page: Page) => page.getByRole('dialog', { name: /Exporter la vue/ });
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const listRows = (page: Page) =>
  page.locator('table.table tbody tr[data-item-ref]').evaluateAll((rows) => rows.map((r) => [...r.querySelectorAll('td')].slice(0, 2).map((c) => (c.textContent ?? '').trim())));
const listHeaders = (page: Page) => page.locator('table.table thead th').evaluateAll((ths) => ths.map((t) => (t.textContent ?? '').replace(/[▲▼]/g, '').trim()));
const csvTable = (file: string) => parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);
const eventsOf = async (page: Page, projectId: string) => (await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length;

/** Ouvre la fenêtre d'export de `view` ; rend la fenêtre. */
async function openExport(page: Page, view: string) {
  await exportButton(page, view).click();
  const dlg = exportDialog(page);
  await expect(dlg).toBeVisible();
  await dlg.getByLabel('Format').selectOption('csv');
  return dlg;
}
/** Choisit une réponse : on clique puis on attend l'état (jamais `check()`). */
async function choose(dlg: ReturnType<typeof exportDialog>, name: RegExp) {
  const radio = dlg.getByRole('radio', { name });
  await radio.click();
  await expect(radio).toBeChecked();
}
/** Exporte ; rend le texte du fichier et le message de fin. */
async function doExport(page: Page, dlg: ReturnType<typeof exportDialog>, file: string) {
  await dlg.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(dlg).toBeHidden();
  expect(existsSync(file)).toBe(true);
  return readFileSync(file, 'utf8');
}
async function setFilter(page: Page, words: string) {
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: 'Filtrer les éléments' });
  await expect(dlg).toBeVisible();
  await dlg.locator('#kanban-filter-text').fill(words);
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dlg).toBeHidden();
}

test('Liste : le choix, tout comme avant, seulement ce qui est affiché dans le même ordre, défaut remis à zéro, aucune écriture', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const { projectId } = await createBoard(page, 'Choix export');
  await tab(page, 'Liste').click();
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(5);
  const eventsBefore = await eventsOf(page, projectId);
  const out = (n: string) => join(s.root, n);

  // 1. Sans filtre ni carte archivée : aucun choix, une phrase qui dit le nombre de lignes.
  await stubSave(app, out('sans-filtre.csv'));
  let dlg = await openExport(page, 'liste');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('La liste compte 5 lignes : toutes seront exportées.');
  await expect(dlg.getByRole('radio')).toHaveCount(0);
  await expect(dlg.getByRole('group', { name: 'Que voulez-vous exporter ?' })).toHaveCount(0);
  await shot(page, 'tl3b-export-sans-filtre');
  await dlg.getByRole('button', { name: 'Annuler' }).click();
  await expect(dlg).toBeHidden();

  // 2. Filtre actif (mots « rapport » : 2 lignes sur 5) : le groupe de deux réponses, défaut « tout », les deux nombres justes.
  await setFilter(page, 'rapport');
  await expect.poll(async () => (await listRows(page)).length).toBe(2);
  await stubSave(app, out('tout.csv'));
  dlg = await openExport(page, 'liste');
  const group = dlg.getByRole('group', { name: 'Que voulez-vous exporter ?' });
  await expect(group).toBeVisible();
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Un filtre est actif : la liste montre 2 lignes sur 5.');
  const all = dlg.getByRole('radio', { name: /Toutes les lignes de la liste \(5\), sans le filtre/ });
  const shown = dlg.getByRole('radio', { name: /Seulement ce qui est affiché \(2\), avec le filtre/ });
  await expect(all).toBeChecked();
  await expect(shown).not.toBeChecked();
  await expect(all).toBeFocused();
  await shot(page, 'tl3b-export-choix-filtre');

  // 2a. « Tout » : toutes les lignes de la Liste, comme avant ; le message de fin dit le même nombre.
  const tout = await doExport(page, dlg, out('tout.csv'));
  for (const t of TITLES) expect(tout).toContain(t);
  await expect(page.getByText(/Vue exportée : 5 ligne\(s\)/)).toBeVisible();
  await expect(exportButton(page, 'liste')).toBeFocused();

  // 2b. Réouverture : le choix est revenu à « tout » ; on choisit « affiché ».
  await stubSave(app, out('affiche.csv'));
  dlg = await openExport(page, 'liste');
  await expect(dlg.getByRole('radio', { name: /Toutes les lignes de la liste/ })).toBeChecked();
  await choose(dlg, /Seulement ce qui est affiché/);
  await doExport(page, dlg, out('affiche.csv'));
  await expect(page.getByText(/Vue exportée : 2 ligne\(s\)/)).toBeVisible();
  const headers = await listHeaders(page);
  let file = csvTable(out('affiche.csv'));
  expect(file[0]!.length).toBe(headers.length);
  expect(file.slice(1).map((r) => r.slice(0, 2))).toEqual(await listRows(page));
  expect(file.flat().join('|')).not.toContain('Budget prévisionnel');
  // Le texte du filtre n'est ni dans le fichier ni dans le nom proposé.
  expect(readFileSync(out('affiche.csv'), 'utf8').toLowerCase()).not.toContain('rapport;');
  for (const name of await proposedNames(app)) expect(name.toLowerCase()).not.toContain('rapport');

  // 2c. Tri changé en cours de route : l'ordre exporté est celui de l'écran.
  await page.locator('table.table thead').getByRole('button', { name: /^Titre/ }).click();
  await page.locator('table.table thead').getByRole('button', { name: /^Titre/ }).click();
  await expect(page.locator('table.table thead th[aria-sort="descending"]')).toHaveCount(1);
  const screenRows = await listRows(page);
  expect(screenRows.map((r) => r[1])).toEqual(['Rapport sans date', 'Rapport budget annuel']);
  await stubSave(app, out('affiche-tri.csv'));
  dlg = await openExport(page, 'liste');
  await choose(dlg, /Seulement ce qui est affiché/);
  await doExport(page, dlg, out('affiche-tri.csv'));
  file = csvTable(out('affiche-tri.csv'));
  expect(file.slice(1).map((r) => r.slice(0, 2))).toEqual(screenRows);

  // 3. Le nom proposé est le même avec ou sans filtre ; aucune écriture dans le projet ; « tout » filtre actif = « tout » après « Effacer ».
  const names = await proposedNames(app);
  expect(new Set(names).size).toBe(1);
  expect(names[0]).toMatch(/\.csv$/);
  await page.getByTestId('kanban-filter-clear').click();
  await expect(page.getByTestId('kanban-filter-banner')).toHaveCount(0);
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(5);
  // Même Liste, même tri qu'à l'export « tout » du début (par référence) : le tri se mémorise pour la session.
  await page.locator('table.table thead').getByRole('button', { name: /^Réf/ }).click();
  await expect(page.locator('table.table thead th[aria-sort="ascending"]')).toHaveCount(1);
  expect((await listRows(page)).map((r) => r[0])).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-5']);
  expect(await eventsOf(page, projectId)).toBe(eventsBefore);
  await stubSave(app, out('apres-effacer.csv'));
  dlg = await openExport(page, 'liste');
  await expect(dlg.getByRole('radio')).toHaveCount(0);
  const apres = await doExport(page, dlg, out('apres-effacer.csv'));
  expect(apres).toBe(tout);

  // 4. La recherche de la Liste fait partie de « tout » et le libellé la nomme.
  await page.getByPlaceholder('Rechercher par titre ou référence').fill('budget');
  await expect.poll(async () => (await listRows(page)).length).toBe(2);
  await setFilter(page, 'rapport');
  await expect.poll(async () => (await listRows(page)).length).toBe(1);
  await stubSave(app, out('recherche.csv'));
  dlg = await openExport(page, 'liste');
  await expect(dlg.getByRole('radio', { name: /Toutes les lignes de la liste \(2\), avec la recherche en cours, sans le filtre/ })).toBeChecked();
  const withSearch = await doExport(page, dlg, out('recherche.csv'));
  expect(withSearch).toContain('Rapport budget annuel');
  expect(withSearch).toContain('Budget prévisionnel');
  expect(withSearch).not.toContain('Réunion équipe');
  expect(await eventsOf(page, projectId)).toBe(eventsBefore);
  await app.close();
});

test('Liste : le choix revient à « tout » après un changement de vue, le focus revient au bouton, parcours au clavier', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  await createBoard(page, 'Choix clavier');
  await tab(page, 'Liste').click();
  await setFilter(page, 'rapport');
  await expect.poll(async () => (await listRows(page)).length).toBe(2);
  await stubSave(app, join(s.root, 'clavier.csv'));

  // Souris : choisir « affiché », fermer par Échap : le focus est revenu à « Exporter… ».
  let dlg = await openExport(page, 'liste');
  await choose(dlg, /Seulement ce qui est affiché/);
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(exportButton(page, 'liste')).toBeFocused();

  // Changement de vue puis retour : « tout » de nouveau.
  await tab(page, 'Kanban').click();
  await tab(page, 'Liste').click();
  dlg = await openExport(page, 'liste');
  await expect(dlg.getByRole('radio', { name: /Toutes les lignes de la liste/ })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();

  // Clavier seul : Entrée sur le bouton, la réponse cochée a le focus, flèche bas = « affiché », flèche haut = « tout », Tab jusqu'à Annuler, Entrée ferme.
  await exportButton(page, 'liste').focus();
  await page.keyboard.press('Enter');
  dlg = exportDialog(page);
  await expect(dlg).toBeVisible();
  const all = dlg.getByRole('radio', { name: /Toutes les lignes de la liste/ });
  const shown = dlg.getByRole('radio', { name: /Seulement ce qui est affiché/ });
  await expect(all).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(shown).toBeChecked();
  await expect(shown).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(all).toBeChecked();
  await page.keyboard.press('ArrowDown');
  await expect(shown).toBeChecked();
  const annuler = dlg.getByRole('button', { name: 'Annuler' });
  for (let i = 0; i < 6 && !(await annuler.evaluate((el) => el.matches(':focus'))); i++) await page.keyboard.press('Tab');
  await expect(annuler).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dlg).toBeHidden();
  await expect(exportButton(page, 'liste')).toBeFocused();

  // Clavier : Entrée sur « Choisir l'emplacement et exporter » avec « affiché » : 2 lignes, focus revenu au bouton.
  await page.keyboard.press('Enter');
  dlg = exportDialog(page);
  await expect(dlg).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(dlg.getByRole('radio', { name: /Seulement ce qui est affiché/ })).toBeChecked();
  const go = dlg.getByRole('button', { name: 'Choisir l’emplacement et exporter' });
  await go.focus();
  await page.keyboard.press('Enter');
  await expect(dlg).toBeHidden();
  await expect(page.getByText(/Vue exportée : 2 ligne\(s\)/)).toBeVisible();
  await expect(exportButton(page, 'liste')).toBeFocused();
  expect(csvTable(join(s.root, 'clavier.csv')).length).toBe(3);
  await app.close();
});

test('cartes archivées seules : le choix est offert, « tout » les contient, « affiché » non ; Kanban, Calendrier et Planning : pas de choix', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const { projectId, ids } = await createBoard(page, 'Choix archives');
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [ids[1]!] });
  await tab(page, 'Liste').click();
  await expect(page.locator('table.table tbody tr[data-item-ref]')).toHaveCount(4);
  await expect(page.getByTestId('view-archive-mention')).toContainText('L’export de la vue les contient, sauf si vous choisissez « seulement ce qui est affiché ».');
  const eventsBefore = await eventsOf(page, projectId);

  await stubSave(app, join(s.root, 'archives-tout.csv'));
  let dlg = await openExport(page, 'liste');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('La liste montre 4 lignes sur 5. 1 carte archivée n’est pas affichée.');
  await expect(dlg.getByRole('radio', { name: /Toutes les lignes de la liste \(5\), archivées comprises/ })).toBeChecked();
  const tout = await doExport(page, dlg, join(s.root, 'archives-tout.csv'));
  expect(tout).toContain('Budget prévisionnel');

  await stubSave(app, join(s.root, 'archives-affiche.csv'));
  dlg = await openExport(page, 'liste');
  await choose(dlg, /Seulement ce qui est affiché \(4\)/);
  const affiche = await doExport(page, dlg, join(s.root, 'archives-affiche.csv'));
  expect(affiche).not.toContain('Budget prévisionnel');
  expect(csvTable(join(s.root, 'archives-affiche.csv')).length).toBe(5);
  expect(await eventsOf(page, projectId)).toBe(eventsBefore);

  // Autres vues : filtre actif, pas de choix, la phrase le dit, l'export contient toutes les lignes.
  await setFilter(page, 'rapport');
  for (const [name, key] of [['Kanban', 'kanban'], ['Calendrier', 'calendrier'], ['Planning', 'planning']] as const) {
    await tab(page, name).click();
    await stubSave(app, join(s.root, `autre-${key}.csv`));
    dlg = await openExport(page, key);
    await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Toutes les lignes de la vue sont exportées, sans tenir compte du filtre.');
    await expect(dlg.getByRole('radio')).toHaveCount(0);
    if (key === 'kanban') await shot(page, 'tl3b-export-kanban');
    const text = await doExport(page, dlg, join(s.root, `autre-${key}.csv`));
    for (const t of TITLES.filter((t) => t !== 'Budget prévisionnel')) expect(text, `${key} : ${t}`).toContain(t);
  }
  await app.close();
});
