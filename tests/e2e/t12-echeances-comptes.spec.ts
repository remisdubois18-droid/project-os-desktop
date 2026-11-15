/**
 * T12c — règles d'échéance et comptes (équipe, UC-36) puis projet prêté (F3B, D-87), au produit assemblé. Un compte qui ne peut pas écrire ouvre le tableau : la
 * règle n'agit pas, **aucune ligne de refus au Journal**, aucun bouton qui échoue ; le compte qui peut, sur la même session d'écran, a son propre tour. Un projet
 * prêté depuis ce poste : à l'ouverture, une phrase dit que la règle d'échéance n'a pas agi, **aucune fenêtre de confirmation de prêt** n'apparaît, la carte n'est pas
 * touchée. Échéances calculées à partir du jour de l'application (jamais une date ni un jour de la semaine en dur).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, sansCodeSurCePoste, type Sandbox } from './app';
import { api, setupFree } from './helpers/t6-colonnes';

const dayOf = (page: Page, n = 0): Promise<string> =>
  page.evaluate((k) => {
    const d = new Date();
    d.setDate(d.getDate() + k);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, n);
const comments = async (page: Page, itemId: string) => (await api<{ comments: { text: string }[] }>(page, 'comment.list', { itemId })).comments.map((c) => c.text);
const historyCount = async (page: Page, projectId: string) => {
  const h = await api<unknown>(page, 'history.list', { projectId, limit: 1000 });
  return (Array.isArray(h) ? h : ((h as { events?: unknown[] }).events ?? [])).length;
};
/** Quitte la rubrique puis y revient : le tableau est monté de nouveau (un nouveau tour de l'ouverture). */
async function remountBoard(page: Page) {
  const tabs = page.getByRole('tablist', { name: 'Rubriques du projet' });
  await tabs.getByRole('tab', { name: 'Liste', exact: true }).click();
  await tabs.getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.getByTestId('kanban-filter-open')).toBeVisible();
}

test('compte qui ne peut pas écrire : la règle n’agit pas, aucune ligne de refus au Journal ; le compte qui peut a son propre tour', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Équipe', 2, false);
  const items = await api<{ id: string; title: string; rev: number }[]>(page, 'items.list', { projectId });
  const c1 = items.find((i) => i.title === 'Carte 1')!;
  await api(page, 'items.update', { id: c1.id, rev: c1.rev, fields: { echeance: await dayOf(page, 0) } });
  await api(page, 'rule.create', { projectId, viewKey: 'kanban', name: 'Du jour', spec: { when: { kind: 'dueToday' }, only: [], then: [{ kind: 'comment', text: 'Pour aujourd’hui' }] } });
  const team = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const owner = team.currentAccount.id;
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture du projet',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'group', group: 'items', nature: 'read' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  // Lou lit le projet entier mais ne peut rien écrire : il ouvre le tableau.
  const linesBefore = await historyCount(page, projectId); // lu par le titulaire : Lou ne lit pas l'historique
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await remountBoard(page);
  await page.waitForTimeout(2500);
  await expect(page.getByText(/Règles d’échéance/)).toHaveCount(0); // rien à dire : il n'a pas le droit d'écrire
  await api(page, 'access.selectAccount', { accountId: owner });
  expect(await comments(page, c1.id)).toEqual([]);
  expect(await historyCount(page, projectId)).toBe(linesBefore); // pas une ligne de refus, ni de règle
  expect((await api<{ fired: unknown[] }>(page, 'rule.listFired', { projectId })).fired).toEqual([]);
  // Le compte qui peut écrire, dans la même session d'écran : son propre tour.
  await remountBoard(page);
  await expect.poll(() => comments(page, c1.id), { timeout: 30_000 }).toEqual(['Pour aujourd’hui']);
  await app.close();
});

const paulBox = sandbox();
const share = join(paulBox.root, 'partage');
const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const section = (page: Page, name: string) => nav(page).getByRole('button', { name, exact: true });
async function invoke<T = unknown>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

test('projet prêté depuis ce poste : la règle d’échéance n’agit pas, la phrase le dit, aucune fenêtre de confirmation, la carte n’est pas touchée', async () => {
  test.setTimeout(420_000);
  mkdirSync(share, { recursive: true });
  const { app, page } = await launch(paulBox as Sandbox);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace de Paul');
    await page.getByLabel('Dossier de l’espace').fill(join(paulBox.workspaces, 'Espace de Paul'));
    await page.getByLabel('Votre nom').fill('Paul');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace de Paul');
    await ensureTestVault(page);
    const project = await invoke<{ id: string }>(page, 'projects.create', { name: 'Prêté', code: 'PRE', methodKey: 'builtin.board' });
    await invoke(page, 'board.createColumns', { projectId: project.id, viewKey: 'kanban', columns: [{ label: 'À faire', rank: '00000001V' }, { label: 'Fait', rank: '00000002V' }] });
    const card = await invoke<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'carte', title: 'Carte du jour', fields: { echeance: await dayOf(page, 0) } });
    await invoke(page, 'rule.create', { projectId: project.id, viewKey: 'kanban', name: 'Du jour', spec: { when: { kind: 'dueToday' }, only: [], then: [{ kind: 'comment', text: 'Pour aujourd’hui' }] } });
    await section(page, 'Dossier des documents').click();
    const screen = page.locator('.documents-folder');
    await app.evaluate(({ dialog }, dir) => {
      (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
    }, share);
    await screen.getByRole('button', { name: 'Choisir un dossier…' }).click();
    await expect(screen.getByRole('status')).toContainText('Réglage enregistré');
    await invoke(page, 'projectfile.give', { projectId: project.id, plain: true, to: 'Marie', until: await dayOf(page, 10) });
    // Ouvrir le projet : le tableau est monté, le tour de l'ouverture a lieu.
    await section(page, 'Projets').click();
    await page.getByRole('link', { name: /Prêté/ }).or(page.getByRole('button', { name: /^Prêté/ })).first().click();
    await page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name: 'Kanban', exact: true }).click();
    await expect(page.getByText('Règles d’échéance non appliquées sur 1 carte : le projet est prêté depuis ce poste, les règles d’échéance reprendront quand il sera rendu.')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('dialog', { name: /Ce projet est chez/ })).toHaveCount(0);
    await expect(page.getByText(/Modifier quand même|Ne rien modifier/)).toHaveCount(0);
    expect(await comments(page, card.id)).toEqual([]);
    expect((await invoke<{ fired: unknown[] }>(page, 'rule.listFired', { projectId: project.id })).fired).toEqual([]);
  } finally {
    await app.close();
  }
});
