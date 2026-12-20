/**
 * T8b — Planning : échelle du temps et regrouper par (UC-16 partiel). Souris réelle ; les choix sont des boutons radio natifs, pilotés
 * par clic puis attente de `toBeChecked`. Aucune date en dur ni jour de la semaine supposé : tout est calculé autour du jour de
 * l'essai. « Automatique » est comparé à la règle codée en dur d'avant T8 (écrite ici une seconde fois).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays, dayNumber, toIsoDate } from '../../src/core/domain/dates';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { launch, sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';

/** C1 (PIL-07) : l'échelle et le regroupement sont repliés sous « Affichage » ; l'essai les déplie. */
async function openSettings(page: Page) {
  const t = page.getByTestId('timeline-display-toggle');
  if ((await t.getAttribute('aria-expanded')) !== 'true') await t.click();
  await expect(page.getByRole('radiogroup', { name: 'Échelle du temps' })).toBeVisible();
}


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
async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}

/** La règle d'échelle codée en dur dans TimelineView avant T8. */
const widthBefore = (days: number) => (days <= 120 ? 26 : days <= 365 ? 10 : 4);
const today = toIsoDate(new Date());
const d = (n: number) => addDays(today, n);

async function start(name: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, name));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  return { s, app, page };
}
async function createBoard(page: Page, name: string) {
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  return (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
}
const card = async (page: Page, projectId: string, title: string, fields: Record<string, string>) => (await api<{ id: string; ref: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields })).id;
const scaleRadio = (page: Page, name: string) => page.getByRole('radiogroup', { name: 'Échelle du temps' }).getByRole('radio', { name });
const groupRadio = (page: Page, name: string) => page.getByRole('radiogroup', { name: 'Regrouper par' }).getByRole('radio', { name });
async function pick(radio: ReturnType<typeof scaleRadio>) {
  await radio.click();
  await expect(radio).toBeChecked();
}
const barWidth = async (page: Page, ref: string) => Math.round((await page.locator(`.timeline-row[data-item-ref="${ref}"] .timeline-bar`).first().boundingBox())!.width);
const titles = (page: Page) => page.locator('.timeline-lane-title').allTextContents();
const refsIn = (page: Page, lane: number) => page.locator('.timeline-lane').nth(lane).locator('.timeline-row').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-item-ref')));

test('Planning : échelle du temps (Automatique = avant), quatre niveaux, date au bord gauche conservée, plafond dit', async () => {
  test.setTimeout(300_000);
  const { page, app } = await start('Echelle');
  const short = await createBoard(page, 'Court');
  await card(page, short, 'Court un', { debut: d(-2), echeance: d(3) });
  await card(page, short, 'Court deux', { debut: d(0), echeance: d(8) });
  await ongletProjet(page, 'Planning', { exact: true });
  await openSettings(page);
  // 30 jours environ : « Automatique » = 26 px par jour, comme avant.
  const from0 = dayNumber(d(-2)) - 3;
  const days = Math.max(dayNumber(d(8)) + 7, from0 + 34) - from0 + 1;
  expect(days).toBeLessThanOrEqual(120);
  expect(await barWidth(page, 'C-1')).toBe(6 * widthBefore(days));
  await expect(scaleRadio(page, 'Automatique')).toBeChecked();
  await expect(groupRadio(page, 'Aucun regroupement')).toBeChecked();
  const dayMarks = await page.locator('.timeline-day').count();
  expect(dayMarks).toBe(days);

  for (const [name, w] of [['Par semaine', 10], ['Par mois', 4], ['Par jour', 26]] as const) {
    await pick(scaleRadio(page, name));
    expect(await barWidth(page, 'C-1')).toBe(6 * w);
    const marks = await page.locator('.timeline-day').count();
    if (w === 26) expect(marks).toBe(days);
    else if (w === 10) expect(marks).toBeGreaterThan(3), expect(marks).toBeLessThan(days);
    else expect(marks).toBe(0);
    await expect(page.locator('.timeline-month').first()).toBeVisible();
  }
  await pick(scaleRadio(page, 'Automatique'));
  expect(await barWidth(page, 'C-1')).toBe(6 * widthBefore(days));

  // 200 jours : « Automatique » = 10 px par jour, comme avant.
  const long = await (async () => {
    const b = await api<{ id: string }>(page, 'projects.create', { name: 'Long', methodKey: 'builtin.board' });
    return b.id;
  })();
  await card(page, long, 'Long un', { debut: d(0), echeance: d(4) });
  await card(page, long, 'Long deux', { debut: d(100), echeance: d(190) });
  await ouvrirProjet(page, 'Long');
  await ongletProjet(page, 'Planning', { exact: true });
  await openSettings(page);
  const longDays = Math.max(dayNumber(d(190)) + 7, dayNumber(d(0)) - 3 + 34) - (dayNumber(d(0)) - 3) + 1;
  expect(widthBefore(longDays)).toBe(10);
  expect(await barWidth(page, 'C-1')).toBe(5 * 10);
  // La date au bord gauche reste au bord gauche : en jours (26 px) à 1300 px, soit 50 jours ; en semaines (10 px), 500 px.
  await pick(scaleRadio(page, 'Par jour'));
  const region = page.getByRole('region', { name: 'Planning' });
  await region.evaluate((el) => { el.scrollLeft = 1300; });
  await expect.poll(() => region.evaluate((el) => el.scrollLeft)).toBe(1300);
  await pick(scaleRadio(page, 'Par semaine'));
  await expect.poll(async () => Math.abs((await region.evaluate((el) => el.scrollLeft)) - 500)).toBeLessThanOrEqual(10);
  await pick(scaleRadio(page, 'Par jour'));
  await expect.poll(async () => Math.abs((await region.evaluate((el) => el.scrollLeft)) - 1300)).toBeLessThanOrEqual(26);

  // Plafond : une date très lointaine rend « Par jour » inactif avec sa raison dite ; « Automatique » continue, sans figer.
  const far = await createBoardViaApi(page, 'Lointain');
  await card(page, far, 'Proche', { debut: d(0), echeance: d(2) });
  await card(page, far, 'Très loin', { debut: '2999-01-01', echeance: '2999-01-05' });
  await ouvrirProjet(page, 'Lointain');
  await ongletProjet(page, 'Planning', { exact: true });
  await openSettings(page);
  await expect(scaleRadio(page, 'Par jour')).toHaveAttribute('aria-disabled', 'true');
  await expect(scaleRadio(page, 'Par jour')).not.toHaveAttribute('disabled', /.*/);
  await expect(page.getByRole('radiogroup', { name: 'Échelle du temps' })).toContainText('Cette échelle est trop fine pour une durée aussi longue.');
  await scaleRadio(page, 'Par jour').click({ force: true }); // Playwright traite aria-disabled comme désactivé : le clic forcé prouve qu'il ne change rien
  await expect(scaleRadio(page, 'Par jour')).not.toBeChecked();
  expect(await page.locator('.timeline-day').count()).toBeLessThan(1500);
  // Les éléments non dessinés restent comptés et exportés : la phrase le dit.
  await expect(page.getByTestId('timeline-not-drawn')).toContainText('trop loin');
  await expect(page.locator('.timeline-row[data-item-ref="C-1"]')).toHaveCount(1);
  await app.close();
});
async function createBoardViaApi(page: Page, name: string) {
  return (await api<{ id: string }>(page, 'projects.create', { name, methodKey: 'builtin.board' })).id;
}

test('Planning : regrouper par responsable, étiquette, colonne ; un seul décompte ; export une fois ; filtre commun ; clavier ; annonce', async () => {
  test.setTimeout(300_000);
  const { s, page, app } = await start('Groupes');
  const projectId = await createBoard(page, 'Groupes');
  const c1 = await card(page, projectId, 'Alpha', { responsable: 'Marie', debut: d(-2), echeance: d(3) });
  const c2 = await card(page, projectId, 'Bravo', { responsable: 'Zoé', debut: d(0), echeance: d(5) });
  const c3 = await card(page, projectId, 'Charlie', { responsable: 'Marie', debut: d(1), echeance: d(2) });
  await card(page, projectId, 'Delta sans date', { responsable: 'Zoé' });
  const c5 = await card(page, projectId, 'Echo', { debut: d(3), echeance: d(8) });
  const label = async (name: string, color: string) => (await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name, color })).labels.find((l) => l.name === name)!.id;
  const urgent = await label('Urgent', 'rouge');
  const finance = await label('Finance', 'vert');
  await api(page, 'label.attach', { itemId: c1, labelId: urgent });
  await api(page, 'label.attach', { itemId: c1, labelId: finance });
  await api(page, 'label.attach', { itemId: c2, labelId: urgent });
  await api(page, 'label.attach', { itemId: c5, labelId: finance });
  const cols = await api<{ columns: { id: string; label: string }[] }>(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: [{ label: 'À faire', rank: 'a' }, { label: 'En cours', rank: 'b' }, { label: 'Fini', rank: 'c' }] });
  const enCours = cols.columns.find((c) => c.label === 'En cours')!.id;
  await api(page, 'board.placeCard', { itemId: c1, viewKey: 'kanban', columnId: enCours });
  await api(page, 'board.placeCard', { itemId: c3, viewKey: 'kanban', columnId: enCours });
  const eventsBefore = (await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length;
  await ongletProjet(page, 'Planning', { exact: true });
  await openSettings(page);
  await expect(page.locator('.timeline-row')).toHaveCount(4);
  await expect(page.locator('.timeline-lane')).toHaveCount(0);

  // Par responsable : Marie (C-1, C-3), Zoé (C-2), puis « Sans responsable » (C-5), chacun dans l'ordre des références ; annonce.
  await pick(groupRadio(page, 'Responsable'));
  await expect.poll(() => titles(page)).toEqual(['Responsable : Marie · 2 éléments', 'Responsable : Zoé · 1 élément', 'Sans responsable · 1 élément']);
  expect(await refsIn(page, 0)).toEqual(['C-1', 'C-3']);
  await expect(page.getByTestId('timeline-announce')).toHaveText('Regroupé par responsable.');
  await expect(page.getByRole('group', { name: 'Responsable : Marie · 2 éléments' })).toBeVisible();
  await expect(page.getByTestId('timeline-many-labels')).toHaveCount(0);

  // Par étiquette : C-1 est dans deux groupes, la phrase le dit, « Sans étiquette » en dernier, aucun groupe vide.
  await pick(groupRadio(page, 'Étiquette'));
  await expect.poll(() => titles(page)).toEqual(['Étiquette : Finance · 2 éléments', 'Étiquette : Urgent · 2 éléments', 'Sans étiquette · 1 élément']);
  await expect(page.locator('.timeline-row[data-item-ref="C-1"]')).toHaveCount(2);
  await expect(page.getByTestId('timeline-many-labels')).toHaveText('Un élément qui porte plusieurs étiquettes apparaît dans chacun de ses groupes.');

  // Par colonne : les colonnes du tableau dans leur ordre ; une colonne sans carte n'existe pas ; C-2 et C-5 (sans rangement) dans la première.
  await pick(groupRadio(page, 'Colonne'));
  await expect.poll(() => titles(page)).toEqual(['Colonne : À faire · 2 éléments', 'Colonne : En cours · 2 éléments']);
  expect(await refsIn(page, 0)).toEqual(['C-2', 'C-5']);

  // Chaque élément une fois dans l'export, quel que soit le regroupement ; « Non planifiés » reste une liste unique.
  await expect(page.locator('.unplanned li')).toHaveCount(1);
  for (const [group, file] of [['Étiquette', 'etiquette.csv'], ['Aucun regroupement', 'aucun.csv']] as const) {
    await pick(groupRadio(page, group));
    await stubSave(app, join(s.root, file));
    await page.locator('[data-view-export="planning"]').click();
    const dlg = page.getByRole('dialog', { name: /Exporter la vue/ });
    await dlg.getByLabel('Format').selectOption('csv');
    await dlg.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
    await expect(dlg).toBeHidden();
    expect(existsSync(join(s.root, file))).toBe(true);
    const lines = readFileSync(join(s.root, file), 'utf8').trim().split(/\r?\n/);
    expect(lines).toHaveLength(6); // l'en-tête + les 5 éléments, chacun une fois
    const refs = lines.slice(1).map((l) => l.split(';')[0]!.replace(/"/g, ''));
    expect(new Set(refs).size).toBe(5);
  }

  // Le filtre commun masque des éléments : un groupe dont tous les éléments sont masqués disparaît.
  await pick(groupRadio(page, 'Responsable'));
  await page.getByTestId('kanban-filter-open').click();
  const dlg = page.getByRole('dialog', { name: /^Filtrer les / });
  await dlg.locator('#kanban-filter-text').fill('bravo');
  await dlg.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  await expect.poll(() => titles(page)).toEqual(['Responsable : Zoé · 1 élément']);
  await page.getByTestId('kanban-filter-clear').click();

  // Clavier seul : les réglages sont avant la zone défilante dans l'ordre de tabulation ; les flèches changent le choix dans le groupe.
  const order = await page.locator('[role="radiogroup"] input, [role="region"][aria-label="Planning"]').evaluateAll((els) => els.map((e) => (e.getAttribute('role') === 'region' ? 'zone' : 'radio')));
  expect(order.indexOf('zone')).toBe(order.length - 1);
  await groupRadio(page, 'Aucun regroupement').focus();
  await page.keyboard.press('ArrowRight');
  await expect(groupRadio(page, 'Responsable')).toBeChecked();
  await expect(groupRadio(page, 'Responsable')).toBeFocused();

  // Aucune écriture.
  expect((await api<unknown[]>(page, 'history.list', { projectId, limit: 500 })).length).toBe(eventsBefore);
  await app.close();
});

test('Planning : réglages gardés en changeant de vue, remis à zéro en changeant de projet ; la ligne de réglages tient à 1280×813', async () => {
  test.setTimeout(300_000);
  const { page, app } = await start('Reglages');
  // Taille de page de l'essai (1280×813) imposée, comme cal-planning-references : sous Windows, la fenêtre est ramenée à la zone de travail (1008×663 sur l'ouvrier).
  await page.setViewportSize({ width: 1280, height: 813 });
  const a = await createBoard(page, 'Projet A');
  await card(page, a, 'Un', { debut: d(0), echeance: d(3), responsable: 'Marie' });
  await ongletProjet(page, 'Planning', { exact: true });
  await openSettings(page);
  const firstRow = page.locator('.timeline-row').first();
  const before = (await firstRow.boundingBox())!.y;
  await pick(scaleRadio(page, 'Par semaine'));
  await pick(groupRadio(page, 'Responsable'));
  // Hauteur : la première ligne de la frise reste visible sans défiler, dans la fenêtre de 813 px.
  const viewport = await page.evaluate(() => (globalThis as unknown as { innerHeight: number }).innerHeight);
  expect(viewport).toBe(813);
  const toolbarHeight = (await page.getByTestId('timeline-controls').boundingBox())!.height;
  // La ligne de réglages ne coûte pas plus qu'une ligne de barre d'outils, et la première ligne de la frise est entièrement visible.
  expect(toolbarHeight).toBeLessThan(40);
  const box = (await firstRow.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(viewport);
  expect(before).toBeLessThan(viewport);
  await ongletProjet(page, 'Liste', { exact: true });
  await ongletProjet(page, 'Planning', { exact: true });
  await openSettings(page);
  await expect(scaleRadio(page, 'Par semaine')).toBeChecked();
  await expect(groupRadio(page, 'Responsable')).toBeChecked();
  const b = await api<{ id: string }>(page, 'projects.create', { name: 'Projet B', methodKey: 'builtin.board' });
  await card(page, b.id, 'Deux', { debut: d(0), echeance: d(3) });
  await ouvrirProjet(page, 'Projet B');
  await ongletProjet(page, 'Planning', { exact: true });
  await openSettings(page);
  await expect(scaleRadio(page, 'Automatique')).toBeChecked();
  await expect(groupRadio(page, 'Aucun regroupement')).toBeChecked();
  await ouvrirProjet(page, 'Projet A');
  await ongletProjet(page, 'Planning', { exact: true });
  await openSettings(page);
  await expect(scaleRadio(page, 'Automatique')).toBeChecked();
  await expect(groupRadio(page, 'Aucun regroupement')).toBeChecked();
  await app.close();
});

test('Planning : méthode à plusieurs tableaux et projet sans tableau commun : « Colonne » inactif avec sa raison', async () => {
  test.setTimeout(300_000);
  const { page, app } = await start('Plusieurs');
  // Méthode à deux tableaux (comme agile, cycle en V, hybride, itérations courtes et services) : importée par le produit.
  const base = structuredClone(BUILTIN_METHODS.find((m) => m.key === 'builtin.board' && m.version === '1.2.0')!);
  await api(page, 'methods.importDefinition', { definition: { ...base, key: 'essai.deuxtableaux', name: 'Deux tableaux', version: '1.0.0', views: [...base.views, { key: 'kanban2', label: 'Second tableau', kind: 'kanban', typeKeys: ['carte'] }] } });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Deux tableaux', methodKey: 'essai.deuxtableaux' })).id;
  await card(page, projectId, 'Un', { debut: d(0), echeance: d(3) });
  await ouvrirProjet(page, 'Deux tableaux');
  await ongletProjet(page, 'Planning', { exact: true });
  await openSettings(page);
  const column = groupRadio(page, 'Colonne');
  await expect(column).toHaveAttribute('aria-disabled', 'true');
  await expect(page.getByRole('radiogroup', { name: 'Regrouper par' })).toContainText('Ce projet a plusieurs tableaux : choisissez le regroupement dans le tableau.');
  await column.click({ force: true });
  await expect(column).not.toBeChecked();
  await app.close();
});
