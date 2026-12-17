/**
 * T4b — la colonne qui reçoit les cartes nouvelles, au clavier et à la souris réelle (UC-16 partiel). « Faire de cette colonne celle
 * des cartes nouvelles » ne fait bouger aucune carte à l'écran (les cartes sans rangement sont rangées dans l'ancienne colonne
 * d'accueil par la même opération) ; une carte créée ensuite en dehors du tableau (comme par la fiche, l'import ou une réunion) arrive
 * dans la colonne choisie ; l'ajout rapide y fonctionne ; la colonne choisie ne s'archive pas et l'ancienne peut l'être ; l'entrée est
 * inactive, avec sa raison, sur la colonne qui reçoit déjà. Aucune case n'est utilisée. Essai écrit dans la même passe que le code
 * (écart à la règle « essais d'abord », dit au journal de la fiche).
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { isoToday, launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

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

async function publishTwoBoards(page: Page, key: string): Promise<void> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key, name: `Essai ${key}` });
  const def = structuredClone(draft.definition);
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  const second = structuredClone(def.objectTypes[0]!);
  Object.assign(second, { key: 'idee', label: 'Idée', pluralLabel: 'Idées', refPrefix: 'I' });
  def.objectTypes.push(second);
  def.views.push({ key: 'kanban2', label: 'Idées', kind: 'kanban', typeKeys: ['idee'] });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: def });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
}

async function setup(s: Sandbox, projectName: string, count: number, method: RegExp, typeKey: string, prepare?: (page: Page) => Promise<void>, fields: Record<string, string> = {}) {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Archives');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Archives'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  if (prepare) await prepare(page);
  await nouveauProjet(page);
  await page.getByRole('radio', { name: method }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(projectName);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === projectName)!.id;
  for (let n = 1; n <= count; n++) await api(page, 'items.create', { projectId, typeKey, title: `Carte ${n}`, fields });
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(count);
  return { app, page, projectId };
}


const card = (page: Page, ref: string) => page.locator(`.kanban-card[data-item-ref="${ref}"]`);
const openBtn = (page: Page, ref: string) => card(page, ref).locator('.kanban-card-open');
const bar = (page: Page) => page.getByTestId('kanban-archive-bar');
const col = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"]`);
const colMenu = (page: Page, columnId: string) => col(page, columnId).getByTestId('kanban-col-menu');
const colId = async (page: Page, projectId: string, label: string) => (await api<{ columns: { id: string; label: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).columns.find((c) => c.label === label)!.id;
const live = (page: Page) => page.getByTestId('kanban-live');

async function freeBoard(s: Sandbox, projectName: string, count: number) {
  const x = await setup(s, projectName, count, /Tableau libre/, 'carte', undefined, { echeance: isoToday() });
  await x.page.getByTestId('kanban-start-columns').click();
  await expect(x.page.locator('.kanban-col')).toHaveCount(3);
  return x;
}

async function openPanel(page: Page, count: number): Promise<Locator> {
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: `Éléments archivés (${count})…` }).click();
  const dialog = page.getByRole('dialog', { name: 'Éléments archivés' });
  await expect(dialog).toBeVisible();
  return dialog;
}


const refsIn = (page: Page, columnId: string) => page.locator(`.kanban-col[data-column-id="${columnId}"] .kanban-card .ref`).allTextContents();

test('choisir la colonne des cartes nouvelles : rien ne bouge, la carte nouvelle arrive dans la colonne choisie, l’entrée est inactive avec sa raison là où elle l’est déjà, la colonne choisie ne s’archive pas', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await freeBoard(s, 'Colonne des cartes nouvelles', 4);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  await expect.poll(() => refsIn(page, todo)).toEqual(['C-1', 'C-2', 'C-3', 'C-4']);

  // Sur « À faire » (qui reçoit déjà) : l'entrée est visible mais inactive, avec sa raison.
  await colMenu(page, todo).focus();
  await page.keyboard.press('Enter');
  const already = page.getByRole('menuitem', { name: 'Faire de cette colonne celle des cartes nouvelles' });
  await expect(already).toHaveAttribute('aria-disabled', 'true');
  await expect(already).toHaveAccessibleDescription('Cette colonne reçoit déjà les cartes nouvelles.');
  await page.keyboard.press('Escape');

  // Sur « En cours » : au clavier. Aucune carte ne bouge ; l'annonce dit ce qui arrive dans la colonne.
  await colMenu(page, doing).focus();
  await page.keyboard.press('Enter');
  const entry = page.getByRole('menuitem', { name: 'Faire de cette colonne celle des cartes nouvelles' });
  await expect(entry).not.toHaveAttribute('aria-disabled', 'true');
  await shot(page, 't4-menu-colonne-accueil');
  await entry.focus();
  await page.keyboard.press('Enter');
  await expect(live(page)).toContainText('La colonne « En cours » reçoit maintenant les cartes nouvelles. Les cartes créées en dehors du tableau (fiche, import, réunion) arrivent dans cette colonne.');
  await expect.poll(() => refsIn(page, todo)).toEqual(['C-1', 'C-2', 'C-3', 'C-4']);
  await expect.poll(() => refsIn(page, doing)).toEqual([]);
  expect((await api<{ intakeColumnId: string | null }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' })).intakeColumnId).toBe(doing);
  await expect(colMenu(page, doing)).toBeFocused();

  // Une carte créée hors du tableau (comme la fiche, l'import, une réunion) : sans rangement, elle arrive dans « En cours ».
  await api(page, 'items.create', { projectId, typeKey: 'carte', title: 'Créée hors du tableau', fields: { echeance: isoToday() } });
  await expect.poll(() => refsIn(page, doing)).toEqual(['C-5']);
  await expect.poll(() => refsIn(page, todo)).toEqual(['C-1', 'C-2', 'C-3', 'C-4']);
  // L'ajout rapide dans la colonne choisie crée la carte dans cette colonne ; dans l'ancienne, il la range bien dans l'ancienne.
  await page.locator(`.kanban-col[data-column-id="${doing}"] .kanban-add`).click();
  await page.getByLabel('Titre de la carte').fill('Rapide dans la colonne choisie');
  await page.getByLabel('Titre de la carte').press('Enter');
  await expect.poll(() => refsIn(page, doing)).toEqual(['C-5', 'C-6']);
  await page.getByLabel('Titre de la carte').press('Escape');
  await page.locator(`.kanban-col[data-column-id="${todo}"] .kanban-add`).click();
  await page.getByLabel('Titre de la carte').fill('Rapide dans l’ancienne');
  await page.getByLabel('Titre de la carte').press('Enter');
  await expect.poll(() => refsIn(page, todo)).toEqual(['C-1', 'C-2', 'C-3', 'C-4', 'C-7']);
  await page.getByLabel('Titre de la carte').press('Escape');
  await shot(page, 't4-colonne-accueil-choisie');

  // La fenêtre « Colonnes » nomme la colonne qui reçoit ; la colonne choisie ne s'archive pas, l'ancienne le peut.
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: 'Colonnes…', exact: true }).click();
  const win = page.getByRole('dialog', { name: 'Colonnes du tableau' });
  await expect(win.locator('[data-col-row]', { hasText: 'En cours' })).toContainText('reçoit les cartes nouvelles');
  await expect(win.locator('[data-col-row]', { hasText: 'À faire' })).not.toContainText('reçoit les cartes nouvelles');
  await expect(win.getByRole('button', { name: 'Archiver la colonne « En cours »' })).toBeDisabled();
  await expect(win.getByRole('button', { name: 'Archiver la colonne « À faire »' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await colMenu(page, doing).click();
  await expect(page.getByRole('menuitem', { name: 'Archiver la colonne' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem', { name: 'Archiver la colonne' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Les nombres du projet n'ont pas bougé (les cartes ajoutées mises à part) et aucune étape n'a changé.
  const items = await api<{ state: string | null; ref: string }[]>(page, 'items.list', { projectId });
  expect(items.filter((i) => i.state !== null)).toEqual([]);
  await app.close();
});
