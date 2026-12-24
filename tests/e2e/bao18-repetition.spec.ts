/**
 * BAO-18, étape A — l'échéance qui se répète d'une action à statuts, sur le produit construit, à la souris réelle et au clavier (UC-16). Réponse du
 * propriétaire (D-259) : l'action suivante est une vraie action du projet ; l'action terminée reste visible avec son historique ; rien n'est créé sans le
 * geste d'une personne. Parcours : régler la répétition dans la fiche (clic puis attendre l'état) ; passer l'action à « Fait » dans le volet « Statut » ;
 * le message dit l'action suivante, « Annuler » la met à la corbeille ; une action terminée ailleurs propose « Créer l'action suivante », qu'on active au
 * clavier ; le focus va au message. **Aucune affirmation ne dépend du jour** : l'échéance part du 15 janvier 2020 ; on n'affirme qu'un 15 à venir.
 */
import { expect, test, type Page } from '@playwright/test';
import { sandbox } from './app';
import { api, setupFree } from './helpers/t6-colonnes';
import { deplierPlusOptions } from './helpers/blocs-replies';

interface Item {
  id: string;
  title: string;
  ref: string;
  rev: number;
  state: string | null;
  deletedAt: string | null;
  fields: Record<string, unknown>;
}
const todayIso = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const items = (page: Page, projectId: string) => api<Item[]>(page, 'items.list', { projectId });
const openFiche = async (page: Page, ref: string) => {
  await page.locator(`.kanban-card[data-item-ref="${ref}"] .kanban-card-open`).click();
  const dialog = page.getByRole('dialog');
  await deplierPlusOptions(dialog); // NOV-17 (audit du 21/12) : répétition sous « Plus d’options »
  const section = dialog.getByTestId('status-repeat');
  await expect(section).toBeVisible();
  return { dialog, section };
};

test('action à statuts : régler, passer à « Fait », action suivante créée et annulée ; terminée ailleurs : « Créer l’action suivante » au clavier', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { page, projectId } = await setupFree(s, 'Actions répétées', 1, false, /Méthode vierge/, 'action');
  const first = (await items(page, projectId))[0]!;
  await api(page, 'items.update', { id: first.id, rev: first.rev, fields: { echeance: '2020-01-15' } });
  await api(page, 'comment.add', { itemId: first.id, text: 'Relevé fait en retard' });

  // 1. Régler : la case se clique, puis on attend l'état (jamais « check »).
  let { dialog, section } = await openFiche(page, first.ref);
  await expect(dialog.getByTestId('due-repeat')).toHaveCount(0); // la section de la carte sans statuts n'est pas là
  const toggle = section.getByTestId('status-repeat-toggle');
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await expect(section.getByTestId('status-repeat-summary')).toHaveText('Chaque mois (le 15)');

  // 2. Passer l'action à « Fait » dans le volet « Statut » : l'action suivante est créée par cet écran.
  await dialog.locator('section[aria-label="Statut"]').getByRole('button', { name: 'Fait', exact: true }).click();
  const message = section.getByTestId('automation-message-text');
  await expect(message).toContainText('Action suivante créée');
  await expect(message).toContainText('au statut de départ');
  await expect(message).toContainText('L’action terminée reste telle quelle.');
  await expect(section.getByRole('status')).toBeFocused();
  const after = await items(page, projectId);
  expect(after).toHaveLength(2);
  const done = after.find((i) => i.id === first.id)!;
  const next = after.find((i) => i.id !== first.id)!;
  expect(done.state).toBe('fait');
  expect(done.fields.echeance).toBe('2020-01-15');
  expect((await api<{ count: number }>(page, 'comment.list', { itemId: first.id })).count).toBe(1);
  expect(next.state).toBe('a_faire');
  expect(next.title).toBe(first.title);
  expect((next.fields.echeance as string) >= todayIso()).toBe(true);
  expect((next.fields.echeance as string).endsWith('-15')).toBe(true);
  expect((await api<{ cards: unknown[] }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' })).cards).toEqual([]);

  // 3. « Annuler » : l'action suivante va à la corbeille, l'action terminée ne bouge pas.
  await section.getByTestId('automation-undo').click();
  await expect(message).toContainText('C’est annulé');
  expect((await api<Item>(page, 'items.get', { id: next.id })).deletedAt).not.toBeNull();
  expect((await api<Item>(page, 'items.get', { id: first.id })).state).toBe('fait');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // 4. Une action terminée ailleurs (ici par l'interface de programmation, comme un autre poste) : rien n'est créé tout seul ; la fiche propose le geste.
  const other = await api<Item>(page, 'items.create', { projectId, typeKey: 'action', title: 'Point mensuel', fields: { echeance: '2020-01-15' } });
  await api(page, 'automation.setDueRepeat', { projectId, itemId: other.id, rule: { unit: 'month', every: 1, anchorDay: 15 } });
  const o = await api<Item>(page, 'items.get', { id: other.id });
  await api(page, 'items.transition', { id: other.id, rev: o.rev, to: 'fait' });
  const count = (await items(page, projectId)).length;
  ({ dialog, section } = await openFiche(page, o.ref));
  expect((await items(page, projectId)).length).toBe(count);
  const create = section.getByTestId('status-repeat-create');
  await expect(create).toHaveText('Créer l’action suivante');
  await create.focus();
  await page.keyboard.press('Enter');
  await expect(section.getByTestId('automation-message-text')).toContainText('Action suivante créée');
  await expect(section.getByRole('status')).toBeFocused();
  await expect(section.getByTestId('status-repeat-create')).toHaveCount(0);
  expect((await items(page, projectId)).filter((i) => i.title === 'Point mensuel' && !i.deletedAt)).toHaveLength(2);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('relance 1 : « Annuler » depuis la fenêtre « Boutons et cartes qui se répètent… » met l’action suivante à la corbeille (jamais archivée) ; l’action terminée ne bouge pas', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { page, projectId } = await setupFree(s, 'Actions annulées', 1, false, /Méthode vierge/, 'action');
  const first = (await items(page, projectId))[0]!;
  await api(page, 'items.update', { id: first.id, rev: first.rev, fields: { echeance: '2020-01-15' } });
  await api(page, 'automation.setDueRepeat', { projectId, itemId: first.id, rule: { unit: 'month', every: 1, anchorDay: 15 } });
  const { dialog, section } = await openFiche(page, first.ref);
  await dialog.locator('section[aria-label="Statut"]').getByRole('button', { name: 'Fait', exact: true }).click();
  await expect(section.getByTestId('automation-message-text')).toContainText('Action suivante créée');
  const next = (await items(page, projectId)).find((i) => i.id !== first.id)!;
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: 'Boutons et cartes qui se répètent…' }).click();
  const automations = page.getByTestId('automations-dialog');
  await expect(automations).toBeVisible();
  const run = automations.getByTestId('automation-run').filter({ hasText: 'Échéance qui se répète' });
  await expect(run).toHaveCount(1);
  await run.getByTestId('automation-run-undo').click();
  await expect(automations.getByTestId('automation-message-text')).toContainText('C’est annulé');
  expect((await api<Item>(page, 'items.get', { id: next.id })).deletedAt).not.toBeNull();
  expect((await api<{ cards: { itemId: string }[] }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' })).cards).toEqual([]);
  const done = await api<Item>(page, 'items.get', { id: first.id });
  expect(done.state).toBe('fait');
  expect(done.deletedAt).toBeNull();
  await expect(automations.getByTestId('automation-run').filter({ hasText: 'Échéance qui se répète' })).toContainText('annulée');
});
