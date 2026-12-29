/**
 * TL3C-EXPORT-VUES — à l'export du Kanban, du Calendrier et du Planning, la personne choisit entre tout exporter et seulement ce
 * qui est affiché (UC-23, UC-16 ; D-94 (4), D-97), comme TL3B l'a fait pour la Liste. Souris réelle, boîte d'enregistrement simulée.
 * « Tout » = toutes les lignes de la vue (archivées comprises) ; « affiché » = exactement les lignes de l'écran ; défaut « tout » à
 * chaque ouverture ; la phrase, le message de fin et le fichier disent le même nombre ; aucune écriture. Les boutons radio se pilotent
 * par clic puis attente de l'état. Aucune date relative : les éléments n'ont pas de date ou une date fixe lointaine, le mois change par
 * navigation. Le premier parcours (Kanban) a été écrit AVANT le code des vues et constaté rouge sur l'assertion des deux boutons radio ;
 * les autres sont écrits avec le code (dit au journal de la fiche).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { parseCsv } from '../../src/core/imports/csv';
import { launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';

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
  await page.getByLabel('Nom de l’Espace de travail').fill('Export');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Export'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  return { app, page };
}
async function createBoard(page: Page, name: string, titles = TITLES, fieldsOf: (n: number) => Record<string, string> = () => ({})) {
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
  const ids: string[] = [];
  for (const [n, title] of titles.entries()) ids.push((await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields: fieldsOf(n) })).id);
  return { projectId, ids };
}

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
const csvTable = (file: string) => parseCsv(readFileSync(file, 'utf8').replace(/^﻿/, ''), ';').records.map((r) => r.cells);
const eventsOf = async (page: Page, projectId: string) => (await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length;

async function openExport(page: Page, view: string) {
  await exportButton(page, view).click();
  const dlg = exportDialog(page);
  await expect(dlg).toBeVisible();
  await dlg.getByLabel('Format').selectOption('csv');
  return dlg;
}
async function choose(dlg: ReturnType<typeof exportDialog>, name: RegExp) {
  const radio = dlg.getByRole('radio', { name });
  await radio.click();
  await expect(radio).toBeChecked();
}
async function doExport(dlg: ReturnType<typeof exportDialog>, file: string) {
  await dlg.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(dlg).toBeHidden();
  expect(existsSync(file)).toBe(true);
  return readFileSync(file, 'utf8');
}
async function setFilter(page: Page, words: string) {
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: /^Filtrer les / });
  await expect(dlg).toBeVisible();
  await dlg.locator('#kanban-filter-text').fill(words);
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect(dlg).toBeHidden();
}
/** Les références des cartes affichées du Kanban, lues dans l'écran. */
const kanbanRefs = (page: Page) => page.locator('.kanban-card[data-item-id]').evaluateAll((cards) => cards.map((c) => (c.querySelector('.kanban-card-ref, [data-testid="kanban-card-ref"]')?.textContent ?? c.getAttribute('data-item-id') ?? '').trim()));
const kanbanIds = (page: Page) => page.locator('.kanban-card[data-item-id]').evaluateAll((cards) => cards.map((c) => c.getAttribute('data-item-id')!));
const refOf = async (page: Page, id: string) => (await api<{ ref: string }>(page, 'items.get', { id })).ref;

test('Kanban : le choix, tout comme avant, seulement les cartes affichées, défaut remis à zéro, aucune écriture', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const { projectId } = await createBoard(page, 'Choix export Kanban');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(5);
  const eventsBefore = await eventsOf(page, projectId);
  const out = (n: string) => join(s.root, n);

  // 1. Sans filtre ni carte archivée : aucun choix, une phrase qui dit le nombre de lignes.
  await stubSave(app, out('sans-filtre.csv'));
  let dlg = await openExport(page, 'kanban');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Le tableau compte 5 lignes : toutes seront exportées.');
  await expect(dlg.getByRole('radio')).toHaveCount(0);
  await dlg.getByRole('button', { name: 'Annuler' }).click();
  await expect(dlg).toBeHidden();
  await expect(exportButton(page, 'kanban')).toBeFocused();

  // 2. Filtre actif (mots « rapport » : 2 cartes sur 5) : deux réponses, défaut « tout », les deux nombres justes.
  await setFilter(page, 'rapport');
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(2);
  await stubSave(app, out('tout.csv'));
  dlg = await openExport(page, 'kanban');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Un filtre est actif : le tableau montre 2 lignes sur 5.');
  const all = dlg.getByRole('radio', { name: /Toutes les lignes du tableau \(5\), sans le filtre/ });
  const shown = dlg.getByRole('radio', { name: /Seulement ce qui est affiché \(2\), avec le filtre/ });
  await expect(all).toBeChecked();
  await expect(shown).not.toBeChecked();
  await expect(all).toBeFocused();
  await shot(page, 'l03-export-vue-choix');

  // 2a. « Tout » : les 5 cartes, le message de fin dit 5.
  const tout = await doExport(dlg, out('tout.csv'));
  for (const t of TITLES) expect(tout).toContain(t);
  await expect(page.getByText(/Vue exportée\s: 5 lignes/).last()).toBeVisible();
  await expect(exportButton(page, 'kanban')).toBeFocused();

  // 2b. Réouverture : de nouveau « tout » ; on choisit « affiché » : exactement les références des cartes de l'écran.
  await stubSave(app, out('affiche.csv'));
  dlg = await openExport(page, 'kanban');
  await expect(dlg.getByRole('radio', { name: /Toutes les lignes du tableau/ })).toBeChecked();
  await choose(dlg, /Seulement ce qui est affiché/);
  await doExport(dlg, out('affiche.csv'));
  await expect(page.getByText(/Vue exportée\s: 2 lignes/).last()).toBeVisible();
  const onScreen = await Promise.all((await kanbanIds(page)).map((id) => refOf(page, id)));
  const file = csvTable(out('affiche.csv'));
  expect(file.slice(1).map((r) => r[0]).sort()).toEqual([...onScreen].sort());
  expect(file.flat().join('|')).not.toContain('Budget prévisionnel');
  expect(readFileSync(out('affiche.csv'), 'utf8').toLowerCase()).not.toContain('rapport;');
  for (const name of await proposedNames(app)) expect(name.toLowerCase()).not.toContain('rapport');

  // 3. Nom proposé identique avec ou sans filtre ; aucune écriture dans le projet.
  expect(new Set(await proposedNames(app)).size).toBe(1);
  expect(await eventsOf(page, projectId)).toBe(eventsBefore);
  void kanbanRefs;
  await app.close();
});

/** Premier jour du mois en cours (jamais « aujourd'hui », « demain » ni un jour de la semaine) : toujours dans le mois visible du Calendrier. */
const firstOfThisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};
const FAR = '2031-06-15';
/** C-1 et C-3 datés ce mois-ci, C-2 lointain, C-4 et C-5 sans date. */
const dated = (n: number): Record<string, string> => (n === 0 || n === 2 ? { echeance: firstOfThisMonth() } : n === 1 ? { echeance: FAR } : {});
const planningRows = (page: Page) => page.locator('.timeline-row').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-item-ref')!));
const unplannedRefs = (page: Page) => page.locator('.unplanned li .ref').allTextContents();
const refsInFile = (file: string) => csvTable(file).slice(1).map((r) => r[0]!).sort();

test('Calendrier et Planning : « affiché » = ce que le filtre retient (sans date compris), le mois visible ne compte pas, la phrase, le message et le fichier disent le même nombre', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const { projectId } = await createBoard(page, 'Choix export dates', TITLES, dated);
  const out = (n: string) => join(s.root, n);
  const eventsBefore = await eventsOf(page, projectId);

  // ---- Calendrier : sans filtre, aucun choix ; la phrase dit aussi les éléments sans date (ils sont dans le fichier).
  await ongletProjet(page, 'Calendrier', { exact: true });
  await expect(page.locator('.calendar-chip')).toHaveCount(2);
  await stubSave(app, out('cal-tout-sans-filtre.csv'));
  let dlg = await openExport(page, 'calendrier');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Le calendrier compte 5 lignes : toutes seront exportées. 2 éléments sans date sont absents de la grille mais présents dans le fichier.');
  await expect(dlg.getByRole('radio')).toHaveCount(0);
  await doExport(dlg, out('cal-tout-sans-filtre.csv'));
  await expect(page.getByText(/Vue exportée\s: 5 lignes/).last()).toBeVisible();
  expect(refsInFile(out('cal-tout-sans-filtre.csv'))).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-5']);

  // ---- Calendrier avec le filtre « rapport » : C-1 (daté, mois visible) et C-4 (sans date) sont retenus ; C-2 (lointain) et C-3 non.
  await setFilter(page, 'rapport');
  await expect(page.locator('.calendar-chip .ref')).toHaveText(['C-1']);
  await stubSave(app, out('cal-tout.csv'));
  dlg = await openExport(page, 'calendrier');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Un filtre est actif : le calendrier montre 2 lignes sur 5. 1 élément sans date est absent de la grille mais présent dans le fichier.');
  await expect(dlg.getByRole('radio', { name: /Toutes les lignes du calendrier \(5\), sans le filtre/ })).toBeChecked();
  await shot(page, 'tl3c-export-calendrier');
  await doExport(dlg, out('cal-tout.csv'));
  expect(refsInFile(out('cal-tout.csv'))).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-5']);
  await expect(exportButton(page, 'calendrier')).toBeFocused();

  // Le mois change entre-temps : la grille ne montre plus C-1, l'export « affiché » reste celui du filtre.
  await page.getByRole('button', { name: 'Mois suivant' }).click();
  await expect(page.locator('.calendar-chip')).toHaveCount(0);
  await stubSave(app, out('cal-affiche.csv'));
  dlg = await openExport(page, 'calendrier');
  await expect(dlg.getByRole('radio', { name: /Toutes les lignes du calendrier/ })).toBeChecked();
  await choose(dlg, /Seulement ce qui est affiché \(2\), avec le filtre/);
  await doExport(dlg, out('cal-affiche.csv'));
  await expect(page.getByText(/Vue exportée\s: 2 lignes/).last()).toBeVisible();
  expect(refsInFile(out('cal-affiche.csv'))).toEqual(['C-1', 'C-4']);
  expect(readFileSync(out('cal-affiche.csv'), 'utf8').toLowerCase()).not.toContain('rapport;');

  // La mention d'archive existe aussi (rien d'archivé ici) : pas de mention. Le filtre est commun : il vaut pour le Planning.
  // ---- Planning : « affiché » = les lignes de la frise ET « Non planifiés » retenus (C-1 ligne, C-4 non planifié).
  await ongletProjet(page, 'Planning', { exact: true });
  await expect.poll(() => planningRows(page)).toEqual(['C-1']);
  await expect.poll(() => unplannedRefs(page)).toEqual(['C-4']);
  await stubSave(app, out('plan-tout.csv'));
  dlg = await openExport(page, 'planning');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Un filtre est actif : le planning montre 2 lignes sur 5.');
  await expect(dlg.getByRole('radio', { name: /Toutes les lignes du planning \(5\), sans le filtre/ })).toBeChecked();
  await shot(page, 'tl3c-export-planning');
  await doExport(dlg, out('plan-tout.csv'));
  expect(refsInFile(out('plan-tout.csv'))).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-5']);
  await stubSave(app, out('plan-affiche.csv'));
  dlg = await openExport(page, 'planning');
  await choose(dlg, /Seulement ce qui est affiché \(2\)/);
  const messages = page.getByText(/Vue exportée\s: 2 lignes/);
  await expect(messages).toHaveCount(0, { timeout: 30_000 }); // celui d'un export précédent s'efface seul
  await doExport(dlg, out('plan-affiche.csv'));
  await expect(messages).toHaveCount(1);
  const onScreen = [...(await planningRows(page)), ...(await unplannedRefs(page))].sort();
  expect(refsInFile(out('plan-affiche.csv'))).toEqual(onScreen);

  // Nom proposé identique avec ou sans filtre (par vue) ; aucune écriture.
  const names = await proposedNames(app);
  expect(names.filter((n) => n.includes('alendrier')).length).toBeGreaterThan(1);
  expect(new Set(names.filter((n) => n.includes('alendrier'))).size).toBe(1);
  expect(await eventsOf(page, projectId)).toBe(eventsBefore);
  await app.close();
});

test('Kanban : cartes archivées (à la main et colonne archivée) — choix offert sans filtre, « tout » les contient, « affiché » non, la phrase les compte', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const { projectId, ids } = await createBoard(page, 'Choix export archives');
  const out = (n: string) => join(s.root, n);
  await ongletProjet(page, 'Kanban', { exact: true });
  await page.getByTestId('kanban-start-columns').click();
  await expect(page.locator('.kanban-col')).toHaveCount(3);
  const cols = (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns;
  const doing = cols.find((c) => c.label === 'En cours')!.id;
  // C-5 passe dans « En cours », puis la colonne est archivée avec sa carte ; C-4 est archivée à la main.
  await api(page, 'board.placeCard', { itemId: ids[4]!, viewKey: 'kanban', columnId: doing });
  await page.getByRole('button', { name: 'Archiver la carte C-4 — Rapport sans date', exact: true }).click();
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(4);
  await api(page, 'board.archiveColumn', { projectId, viewKey: 'kanban', id: doing });
  await expect(page.locator('.kanban-col')).toHaveCount(2);
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(3);

  // Aucun filtre, mais 2 cartes archivées : le choix est offert.
  await stubSave(app, out('tout.csv'));
  let dlg = await openExport(page, 'kanban');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Le tableau montre 3 lignes sur 5. 2 cartes archivées ne sont pas affichées.');
  const all = dlg.getByRole('radio', { name: /Toutes les lignes du tableau \(5\), archivées comprises/ });
  await expect(all).toBeChecked();
  await doExport(dlg, out('tout.csv'));
  expect(refsInFile(out('tout.csv'))).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-5']);
  await stubSave(app, out('affiche.csv'));
  dlg = await openExport(page, 'kanban');
  await choose(dlg, /Seulement ce qui est affiché \(3\)/);
  await doExport(dlg, out('affiche.csv'));
  await expect(page.getByText(/Vue exportée\s: 3 lignes/).last()).toBeVisible();
  const onScreen = await Promise.all((await kanbanIds(page)).map((id) => refOf(page, id)));
  expect(refsInFile(out('affiche.csv'))).toEqual([...onScreen].sort());
  expect(refsInFile(out('affiche.csv'))).not.toContain('C-4');
  expect(refsInFile(out('affiche.csv'))).not.toContain('C-5');
  await app.close();
});

test('changement de vue et de projet : le choix, le nombre et la phrase ne gardent rien de l’ancien ; clavier seul dans les trois vues', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const a = await createBoard(page, 'Projet A', TITLES, dated);
  await ongletProjet(page, 'Kanban', { exact: true });
  await setFilter(page, 'rapport');
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(2);

  // Ouvrir, choisir « affiché », fermer ; rouvrir : de nouveau « tout ». Changer de vue : le filtre est commun, la phrase est celle de la vue.
  let dlg = await openExport(page, 'kanban');
  await choose(dlg, /Seulement ce qui est affiché/);
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(exportButton(page, 'kanban')).toBeFocused();
  await ongletProjet(page, 'Liste', { exact: true });
  dlg = await openExport(page, 'liste');
  await expect(dlg.getByTestId('export-scope-headline')).toContainText('la liste');
  await expect(dlg.getByRole('radio', { name: /Toutes les lignes de la liste/ })).toBeChecked();
  await dlg.getByRole('button', { name: 'Annuler' }).click();
  await expect(exportButton(page, 'liste')).toBeFocused();

  // Un second projet sans filtre : aucune trace de l'ancien (ni nombre, ni choix, ni filtre).
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet B');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const bId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet B')!.id;
  for (const title of ['Alpha', 'Beta']) await api(page, 'items.create', { projectId: bId, typeKey: 'carte', title, fields: {} });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(2);
  dlg = await openExport(page, 'kanban');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Le tableau compte 2 lignes : toutes seront exportées.');
  await expect(dlg.getByRole('radio')).toHaveCount(0);
  // Sans choix offert : le focus initial est le champ « Format » (premier contrôle de la fenêtre), constaté.
  await expect(dlg.getByLabel('Format')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(exportButton(page, 'kanban')).toBeFocused();
  void a;
  await app.close();
});

test('clavier seul dans le Kanban, le Calendrier et le Planning : ouverture, flèches entre les deux réponses, format, export, Échap ; focus initial et ordre de tabulation', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const { projectId } = await createBoard(page, 'Clavier export', TITLES, dated);
  const out = (n: string) => join(s.root, n);
  const eventsBefore = await eventsOf(page, projectId);
  await ongletProjet(page, 'Kanban', { exact: true });
  await setFilter(page, 'rapport');
  for (const [name, view] of [['Kanban', 'kanban'], ['Calendrier', 'calendrier'], ['Planning', 'planning']] as const) {
    await ongletProjet(page, name, { exact: true });
    await stubSave(app, out(`${view}-clavier.csv`));
    const button = exportButton(page, view);
    await button.focus();
    await page.keyboard.press('Enter');
    const dlg = exportDialog(page);
    await expect(dlg).toBeVisible();
    // Choix offert : le focus initial est sur la réponse cochée (« tout »).
    const all = dlg.getByRole('radio', { name: /^Toutes les lignes/ });
    const shown = dlg.getByRole('radio', { name: /^Seulement ce qui est affiché/ });
    await expect(all).toBeFocused();
    await expect(all).toBeChecked();
    // Les flèches passent à l'autre réponse et la cochent ; la phrase de tête (région status) reste celle de la vue.
    await page.keyboard.press('ArrowDown');
    await expect(shown).toBeChecked();
    await expect(shown).toBeFocused();
    await expect(dlg.getByRole('status').first()).toContainText('sur 5');
    // Tabulation : les radios, puis le format.
    await page.keyboard.press('Tab');
    await expect(dlg.getByLabel('Format')).toBeFocused();
    await dlg.getByLabel('Format').selectOption('csv');
    await dlg.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).focus();
    await page.keyboard.press('Enter');
    await expect(dlg).toBeHidden();
    await expect(button).toBeFocused();
    expect(refsInFile(out(`${view}-clavier.csv`))).toEqual(['C-1', 'C-4']);
    // Échap ferme sans exporter et rend le focus au bouton.
    await page.keyboard.press('Enter');
    await expect(dlg).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    await expect(button).toBeFocused();
  }
  expect(await eventsOf(page, projectId)).toBe(eventsBefore);
  await app.close();
});

/**
 * Passage des parcours du 22/12/2026 (échec une fois sur plusieurs) : la vue suivante se montrait sans son filtre le temps de relire la
 * personne de l'écran, et « Exporter… » cliqué à cet instant gelait « toutes seront exportées ». Reproduit ici à coup sûr : la lecture
 * des personnes ne revient qu'à la fin du parcours.
 */
test('vue suivante ouverte pendant la lecture de la personne : le filtre et le choix de l’export sont là tout de suite', async () => {
  const s = sandbox();
  const { app, page } = await start(s);
  await createBoard(page, 'Lecture lente', TITLES, dated);
  await ongletProjet(page, 'Kanban', { exact: true });
  await setFilter(page, 'rapport');
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(2);
  await app.evaluate(({ ipcMain }, canal) => {
    type Handler = (event: unknown, payload: { method?: string }) => Promise<unknown>;
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, Handler> })._invokeHandlers;
    const original = handlers.get(canal)!;
    const attente = new Promise<void>((resolve) => ((globalThis as unknown as { __laisserLire: () => void }).__laisserLire = resolve));
    handlers.set(canal, async (event, payload) => {
      if (payload.method === 'people.list' || payload.method === 'profile.get') await attente;
      return original(event, payload);
    });
  }, IPC_INVOKE_CHANNEL);
  await ongletProjet(page, 'Calendrier', { exact: true });
  await exportButton(page, 'calendrier').click();
  const dlg = exportDialog(page);
  await expect(dlg.getByRole('radio', { name: /^Seulement ce qui est affiché/ })).toBeVisible();
  await expect(dlg.getByRole('status').first()).toContainText('sur 5');
  await app.evaluate(() => (globalThis as unknown as { __laisserLire: () => void }).__laisserLire());
  await app.close();
});

test('Kanban en étapes fixes (méthode simple) : les deux nombres sont ceux de l’écran et du fichier', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Etapes');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Etapes'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Etapes fixes');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle(/Méthode du projet\s: Méthode simple,/)).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Etapes fixes')!.id;
  for (const title of ['Rapport un', 'Rapport deux', 'Autre chose', 'Encore autre']) await api(page, 'items.create', { projectId, typeKey: 'action', title });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(4);
  const out = (n: string) => join(s.root, n);
  const eventsBefore = await eventsOf(page, projectId);
  await setFilter(page, 'rapport');
  await expect(page.locator('.kanban-card[data-item-id]')).toHaveCount(2);
  await stubSave(app, out('etapes-affiche.csv'));
  const dlg = await openExport(page, 'kanban');
  await expect(dlg.getByTestId('export-scope-headline')).toHaveText('Un filtre est actif : le tableau montre 2 lignes sur 4.');
  await choose(dlg, /Seulement ce qui est affiché \(2\)/);
  await doExport(dlg, out('etapes-affiche.csv'));
  const onScreen = await Promise.all((await kanbanIds(page)).map((id) => refOf(page, id)));
  expect(refsInFile(out('etapes-affiche.csv'))).toEqual([...onScreen].sort());
  await stubSave(app, out('etapes-tout.csv'));
  const dlg2 = await openExport(page, 'kanban');
  await doExport(dlg2, out('etapes-tout.csv'));
  expect(refsInFile(out('etapes-tout.csv'))).toHaveLength(4);
  expect(await eventsOf(page, projectId)).toBe(eventsBefore);
  await app.close();
});
