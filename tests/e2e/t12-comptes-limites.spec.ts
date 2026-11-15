/**
 * T12a — comptes limités (équipe, UC-36) : un compte qui ne lit qu'une carte ne voit ni l'entrée « Règles automatiques… », ni le nom d'une règle, et la méthode appelée
 * à la main est refusée sans révéler le nom ; un compte qui lit le projet sans pouvoir régler les colonnes ouvre la fenêtre en lecture seule : aucun bouton « Ajouter une
 * règle », aucun « Modifier », la pause grisée — jamais un bouton qui échoue. Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { expect, test } from '@playwright/test';
import { sandbox, sansCodeSurCePoste } from './app';
import { api, setupFree } from './helpers/t6-colonnes';

const SECRET = 'Règle secrète 4242';

test('compte à lecture limitée : ni entrée ni nom de règle ; compte en lecture seule : fenêtre sans bouton qui échoue', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Limité', 2, false);
  await api(page, 'rule.create', { projectId, viewKey: 'kanban', name: SECRET, spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }] } });
  await api(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const loRole = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture d’une carte',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: loRole.id, scope: { kind: 'project', projectId } });
  const zoe = await api<{ id: string }>(page, 'access.createAccount', { name: 'Zoé' });
  const zoeRole = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture du projet',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: zoe.id, roleId: zoeRole.id, scope: { kind: 'project', projectId } });
  const board = async () => {
    await page.locator('.sidebar-sub').getByRole('button', { name: 'Limité' }).click();
    await page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name: 'Kanban', exact: true }).click();
    await expect(page.getByTestId('kanban-filter-open')).toBeVisible();
  };
  // 1. Lecture d'une seule carte : ni entrée, ni nom.
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await board();
  const menu = page.getByTestId('kanban-board-menu');
  if ((await menu.count()) > 0) {
    await menu.click();
    await expect(page.getByRole('menuitem', { name: /Règles automatiques/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await expect(page.locator('body')).not.toContainText(SECRET);
  const refused = await page.evaluate(
    async ({ projectId }) => {
      const b = (globalThis as unknown as { projectOs: { invoke: (m: never, p: never) => Promise<{ ok: boolean; error?: { code: string; message: string } }> } }).projectOs;
      return b.invoke('rule.list' as never, { projectId } as never);
    },
    { projectId },
  );
  expect(refused.ok).toBe(false);
  expect(refused.error?.message ?? '').not.toContain(SECRET);
  // 2. Lecture du projet sans droit de régler : fenêtre en lecture seule.
  await api(page, 'access.selectAccount', { accountId: zoe.id });
  await board();
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: /^Règles automatiques/ }).click();
  const dialog = page.getByTestId('rules-dialog');
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('rules-read-only')).toBeVisible();
  await expect(dialog.getByTestId('rules-row')).toHaveCount(1);
  await expect(dialog.getByTestId('rules-row')).toContainText(SECRET);
  await expect(page.getByTestId('rules-add')).toHaveCount(0);
  await expect(page.getByTestId('rules-edit')).toHaveCount(0);
  await expect(page.getByTestId('rules-toggle')).toHaveCount(0);
  await expect(page.getByTestId('rules-pause')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('kanban-board-menu')).toBeFocused();
  await app.close();
});

test('la fenêtre rouvre sans l’état de l’ancien compte : changement de compte, relecture (leçon 6)', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Changement', 2, false);
  await api(page, 'rule.create', { projectId, viewKey: 'kanban', name: SECRET, spec: { when: { kind: 'done' }, only: [], then: [{ kind: 'archive' }] } });
  await api(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Rien', permissions: [{ grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } }] });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  // L'administrateur ouvre la fenêtre : il voit la règle.
  await page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name: 'Kanban', exact: true }).click();
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: /^Règles automatiques/ }).click();
  await expect(page.getByTestId('rules-row')).toContainText(SECRET);
  await page.keyboard.press('Escape');
  // Changement de compte : plus d'entrée, plus de nom nulle part.
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.locator('body')).not.toContainText(SECRET);
  const menu = page.getByTestId('kanban-board-menu');
  if ((await menu.count()) > 0) {
    await menu.click();
    await expect(page.getByRole('menuitem', { name: /Règles automatiques/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  await app.close();
});
