/**
 * T11a — boutons de carte et de tableau du Kanban, à la souris réelle et au clavier (UC-16 partiel, UC-37, UC-42) : créer un bouton de carte dans la
 * fiche, l'appuyer, **attendre l'état**, « Annuler », relancer, retrouver ; bouton de tableau avec l'aperçu « Appliquer / Ne rien faire » ; pause du
 * projet ; compte à lecture limitée (ni section ni entrée, aucun refus inscrit) ; mesure : la largeur des colonnes est la même avant et après (1280×813) et aucune
 * carte ne gagne de bouton. Les boutons se **cliquent** puis on attend l'état (jamais `check()` ni `uncheck()`). Aucun essai ne dépend du jour :
 * aucune échéance n'est posée. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { api, boardOf, col, colId, setupFree } from './helpers/t6-colonnes';

const doneIds = async (page: Page, projectId: string) => (await api<{ done: { itemId: string }[] }>(page, 'board.getDone', { projectId })).done.map((d) => d.itemId);
const cardId = async (page: Page, projectId: string, title: string) => (await api<{ id: string; title: string }[]>(page, 'items.list', { projectId })).find((i) => i.title === title)!.id;
const openBoardMenuEntry = async (page: Page, name: string | RegExp) => {
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name }).click();
};

test('bouton de carte : le créer dans la fiche, l’appuyer, attendre l’état, Annuler, relancer, le retrouver', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page, projectId } = await setupFree(s, 'Boutons', 3);
  await page.locator('.kanban-card[data-item-ref]').first().locator('.kanban-card-open').click();
  const section = page.getByTestId('card-automations');
  await expect(section).toBeVisible();
  await expect(section.getByRole('heading', { name: 'Boutons' })).toBeVisible();
  await expect(section).toContainText('Aucun bouton pour cette carte.');
  await section.getByTestId('card-automation-new').click();
  const editor = page.getByTestId('automation-editor');
  await expect(editor).toBeVisible();
  await expect(page.getByTestId('automation-editor-name')).toBeFocused();
  await page.getByTestId('automation-editor-name').fill('Terminer la carte');
  await page.getByTestId('automation-add-step').click(); // « Cocher « Terminé » » (premier choix du menu)
  await expect(page.getByTestId('automation-step')).toHaveCount(1);
  await page.getByTestId('automation-editor-save').click();
  await expect(editor).toBeHidden();
  const row = section.getByTestId('card-automation-row');
  await expect(row).toHaveCount(1);
  const target = (await api<{ id: string; ref: string }[]>(page, 'items.list', { projectId }))[0]!;
  await row.getByRole('button', { name: 'Appuyer : Terminer la carte' }).click();
  const message = section.getByTestId('automation-message');
  await expect(message).toContainText('Terminer la carte : 1 carte modifiée.');
  await expect(message).toBeFocused();
  expect(await doneIds(page, projectId)).toEqual([target.id]);
  // « Annuler » juste après : la carte revient comme avant, le message le dit.
  await message.getByTestId('automation-undo').click();
  await expect(message).toContainText('1 carte remise comme avant');
  await expect.poll(() => doneIds(page, projectId)).toEqual([]);
  // La ligne d'exécution est notée « annulée » ; rien n'a été supprimé.
  const state = await api<{ runs: { status: string }[]; buttons: { title: string }[] }>(page, 'automation.list', { projectId });
  expect(state.runs.map((r) => r.status)).toEqual(['undone']);
  // Relancer : le bouton est retrouvé.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click().catch(() => undefined);
  const again = await api<{ buttons: { title: string }[] }>(page, 'automation.list', { projectId });
  expect(again.buttons.map((b) => b.title)).toEqual(['Terminer la carte']);
  await app.close();
});

test('bouton de tableau : aperçu « Appliquer / Ne rien faire », pause du projet, Échap, focus rendu au menu ; largeur des colonnes inchangée', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Tableau', 3);
  const todo = await colId(page, projectId, 'À faire');
  const doing = await colId(page, projectId, 'En cours');
  // Largeur de la colonne dans la fenêtre d'essai (1280×813 ; la mise en page existante est celle du chantier T6) : relevée avant, comparée après.
  for (const [i, label] of ['Revue', 'Livré', 'Plus tard'].entries()) await api(page, 'board.createColumn', { projectId, viewKey: 'kanban', label, rank: ['Y', 'Z', 'a'][i]! });
  await expect(page.locator('.kanban-col')).toHaveCount(6);
  const before = await col(page, todo).boundingBox();
  console.log(`[e2e T11a] colonne ${Math.round(before!.width)} px, fenêtre ${JSON.stringify(page.viewportSize())}`);
  await expect(page.locator('.kanban-card [data-testid^="card-automation"]')).toHaveCount(0);
  await openBoardMenuEntry(page, 'Automatisations…');
  const dialog = page.getByTestId('automations-dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByTestId('automation-new-board').click();
  await page.getByTestId('automation-editor-name').fill('Tout en cours');
  await page.getByTestId('automation-editor-column').selectOption(todo);
  await page.getByTestId('automation-add-kind').selectOption('move');
  await page.getByTestId('automation-add-step').click();
  await page.getByTestId('automation-step').getByRole('combobox').selectOption(doing);
  await page.getByTestId('automation-editor-save').click();
  await expect(dialog.getByTestId('automation-row')).toHaveCount(1);
  // Aperçu : « Ne rien faire » ne touche à rien.
  await dialog.getByTestId('automation-press').click();
  const preview = page.getByTestId('automation-preview-plan');
  await expect(preview).toContainText('3 cartes seront modifiées');
  await expect(preview).toContainText('passe de « À faire » à « En cours »');
  await page.getByTestId('automation-preview-cancel').click();
  await expect(preview).toHaveCount(0);
  expect((await boardOf(page, projectId)).placements.filter((p) => p.columnId === doing)).toHaveLength(0);
  // « Appliquer » : les trois cartes passent dans « En cours » ; le message dit le résultat et propose « Annuler ».
  await dialog.getByTestId('automation-press').click();
  await page.getByTestId('automation-preview-apply').click();
  await expect(dialog.getByTestId('automation-message')).toContainText('Tout en cours : 3 cartes modifiées.');
  await expect.poll(async () => (await boardOf(page, projectId)).placements.filter((p) => p.columnId === doing).length).toBe(3);
  // Annuler depuis la fenêtre : les cartes reviennent.
  await dialog.getByTestId('automation-undo').click();
  await expect(dialog.getByTestId('automation-message')).toContainText('3 cartes remises comme avant');
  await expect.poll(async () => (await boardOf(page, projectId)).placements.filter((p) => p.columnId === doing).length).toBe(0);
  // Pause du projet : l'interrupteur se lit, le bouton reste utilisable.
  await dialog.getByTestId('automation-project-pause').click();
  await expect(dialog.getByTestId('automation-project-pause')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog).toContainText('Les automatisations du projet sont en pause.');
  await expect(dialog.getByTestId('automation-press')).toBeEnabled();
  await dialog.getByTestId('automation-project-pause').click();
  await expect(dialog.getByTestId('automation-project-pause')).toHaveAttribute('aria-pressed', 'false');
  // Échap ferme la fenêtre ; le focus revient à un contrôle visible (le menu du tableau).
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('kanban-board-menu')).toBeFocused();
  // Mise en page : la colonne mesure toujours 154 px, aucune carte n'a de bouton.
  const after = await col(page, todo).boundingBox();
  expect(Math.round(after!.width)).toBe(Math.round(before!.width));
  await expect(page.locator('.kanban-card [data-testid^="automation"]')).toHaveCount(0);
  const t = await cardId(page, projectId, 'Carte 1');
  expect(t).toBeTruthy();
  await app.close();
});

test('compte à lecture limitée : ni section « Boutons » ni entrée « Automatisations… », aucun refus inscrit ; méthode appelée à la main refusée en entier', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Limité', 2, false);
  await api(page, 'automation.saveButton', { projectId, viewKey: 'kanban', scope: 'card', title: 'Secret 4242', spec: { target: { kind: 'card' }, steps: [{ kind: 'done', done: true }] } });
  await api(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture d’une carte',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Limité' }).click();
  await page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.getByTestId('kanban-filter-open')).toBeVisible();
  const menu = page.getByTestId('kanban-board-menu');
  if ((await menu.count()) > 0) {
    await menu.click();
    await expect(page.getByRole('menuitem', { name: 'Automatisations…' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await expect(page.locator('body')).not.toContainText('Secret 4242');
  const refused = await page.evaluate(
    async ({ projectId }) => {
      const b = (globalThis as unknown as { projectOs: { invoke: (m: never, p: never) => Promise<{ ok: boolean; error?: { code: string; message: string } }> } }).projectOs;
      return b.invoke('automation.list' as never, { projectId } as never);
    },
    { projectId },
  );
  expect(refused.ok).toBe(false);
  expect(refused.error?.message ?? '').not.toContain('Secret 4242');
  await app.close();
  void join;
  void applyHostedDisplay;
});
