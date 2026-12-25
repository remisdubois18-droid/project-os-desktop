/**
 * T12b — plafond d'actions de règles par heure, à la souris réelle (D-112) : le régler à 10 dans la fenêtre « Règles des cartes sans statut », atteindre le plafond, voir la phrase et la
 * règle sautée avec sa raison, une seule ligne de plafond au Journal, puis le relever : la règle agit de nouveau. Valeur hors bornes refusée avec sa phrase. Disposition
 * inchangée (1280×813). Les contrôles se cliquent puis on attend l'état (leçon 4). Aucun essai ne dépend du jour. Essai écrit dans la même passe que le code.
 */
import { expect, test, type Page } from '@playwright/test';
import { sandbox } from './app';
import { dragCardToColumn } from './helpers/kanban';
import { api, boardOf, col, setupFree } from './helpers/t6-colonnes';

const doneIds = async (page: Page, projectId: string) => (await api<{ done: { itemId: string }[] }>(page, 'board.getDone', { projectId })).done.map((d) => d.itemId);
const itemOf = async (page: Page, projectId: string, title: string) => (await api<{ ref: string; title: string; id: string }[]>(page, 'items.list', { projectId })).find((i) => i.title === title)!;
const openRules = async (page: Page) => {
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: /^Règles des cartes sans statut/ }).click();
  await expect(page.getByTestId('rules-dialog')).toBeVisible();
};

test('régler le plafond à 10, l’atteindre, voir la phrase et la règle sautée, le relever ; valeur hors bornes refusée', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Plafond', 3);
  const board = await boardOf(page, projectId);
  const sorted = [...board.columns].sort((a, b) => (a.rank < b.rank ? -1 : 1));
  const last = sorted.at(-1)!;
  const widthBefore = (await col(page, sorted[0]!.id).boundingBox())!.width;
  const rule = await api<{ rules: { id: string }[] }>(page, 'rule.create', { projectId, viewKey: 'kanban', name: 'Clore', spec: { when: { kind: 'arrives', column: last.id }, only: [], then: [{ kind: 'done', done: true }] } });
  const ruleId = rule.rules[0]!.id;
  const c1 = await itemOf(page, projectId, 'Carte 1');
  const c2 = await itemOf(page, projectId, 'Carte 2');
  await openRules(page);
  await expect(page.getByTestId('rules-cap-help')).toHaveText('Au plus 100 actions de règles par heure et par projet.');
  await expect(page.getByTestId('rules-used')).toContainText('0 sur 100 actions depuis une heure.');
  // Hors bornes : refusé avec sa phrase, rien n'est réglé.
  await page.getByTestId('rules-cap-input').fill('5');
  await page.getByTestId('rules-cap-save').click();
  await expect(page.getByTestId('rules-cap-error')).toHaveText('Le plafond va de 10 à 500 actions par heure.');
  expect((await api<{ capPerHour: number }>(page, 'rule.list', { projectId })).capPerHour).toBe(100);
  // Régler à 10 : attendre l'état et la relecture.
  await page.getByTestId('rules-cap-input').fill('10');
  await page.getByTestId('rules-cap-save').click();
  await expect(page.getByTestId('rules-cap-help')).toHaveText('Au plus 10 actions de règles par heure et par projet.');
  await expect.poll(async () => (await api<{ capPerHour: number }>(page, 'rule.list', { projectId })).capPerHour).toBe(10);
  await page.getByTestId('rules-close').click();
  expect((await col(page, sorted[0]!.id).boundingBox())!.width).toBe(widthBefore); // ouvrir et fermer la fenêtre ne change pas la disposition
  // Atteindre le plafond : dix actions déjà faites dans l'heure.
  for (let i = 0; i < 10; i++) await api(page, 'rule.begin', { projectId, ruleId, cardId: c1.id, station: 'essai' });
  await dragCardToColumn(page, c1.ref, { id: last.id });
  await expect.poll(async () => (await boardOf(page, projectId)).placements.find((p) => p.itemId === c1.id)?.columnId).toBe(last.id);
  await openRules(page);
  await expect(page.getByTestId('rules-cap-reached')).toHaveText('Plafond atteint : les règles reprennent dans l’heure qui suit.');
  await expect(page.getByTestId('rules-skipped')).toContainText('« Clore » n’a pas pu agir : le plafond est atteint');
  await expect(page.getByTestId('rules-used')).toContainText('10 sur 10 actions depuis une heure.');
  expect(await doneIds(page, projectId)).toEqual([]); // le geste de la personne est fait, la règle n'a pas agi
  const history = await api<{ action: string }[]>(page, 'history.list', { projectId, limit: 200 });
  expect(history.filter((e) => e.action === 'rules.cap')).toHaveLength(1);
  // Relever le plafond : la règle agit de nouveau sur un nouveau geste.
  await page.getByTestId('rules-cap-input').fill('20');
  await page.getByTestId('rules-cap-save').click();
  await expect(page.getByTestId('rules-cap-help')).toHaveText('Au plus 20 actions de règles par heure et par projet.');
  await expect(page.getByTestId('rules-cap-reached')).toHaveCount(0);
  await page.getByTestId('rules-close').click();
  await dragCardToColumn(page, c2.ref, { id: last.id });
  await expect.poll(() => doneIds(page, projectId)).toEqual([c2.id]);
  await app.close();
});
