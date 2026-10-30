/**
 * TL1B — rappels des cartes du tableau (UC-15 et UC-16 partiels ; D-66, D-69), application assemblée. Les cartes d'un
 * « Tableau libre » en retard ou à échéance proche ont leur groupe « Cartes du tableau » dans le centre « Rappels », à part
 * des rappels du projet : le premier nombre du bouton ne change pas, un second « Cartes N » apparaît. Les cases se
 * **cliquent** puis on attend l'état (jamais `check()` ni `uncheck()` sur une case dont l'état suit l'écriture).
 * Étape 2b : le groupe et « Me prévenir ». La notification et sa case viennent à l'étape 3 (suite de ce fichier).
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { isoToday, launch, sandbox, shot, type Sandbox } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { tabUntilFocused } from './helpers/keyboard';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const settingsOf = (s: Sandbox) => JSON.parse(readFileSync(join(s.userData, 'settings.json'), 'utf8')) as Record<string, unknown>;
const button = (page: Page) => page.getByTestId('reminders-button');
const panel = (page: Page) => page.getByTestId('reminders-panel');
const section = (page: Page) => page.getByTestId('board-cards-section');
const doneBox = (page: Page, ref: string, title: string) => page.getByRole('checkbox', { name: `Terminé : ${ref} — ${title}` });

/** Espace neuf, menu laissé au choix par défaut. */
async function start(s: Sandbox, name = 'Cartes') {
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, name));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  return { app, page };
}

/** « Tableau libre » créé par l'écran, puis cartes par le pont d'API : C-1 passée, C-2 dans 2 jours, C-3 dans 30 jours, C-4 passée, C-5 sans date. */
async function board(page: Page, name = 'Tableau en retard') {
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
  const today = isoToday();
  const dates: (string | null)[] = [addDays(today, -4), addDays(today, 2), addDays(today, 30), addDays(today, -9), null];
  const ids: string[] = [];
  for (const [i, d] of dates.entries()) ids.push((await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title: `Carte ${i + 1}`, fields: d ? { echeance: d } : {} })).id);
  await api(page, 'board.setDone', { itemId: ids[3]!, done: true }); // C-4 : passée et cochée « Terminé »
  return { projectId, ids };
}

/** Projet à étapes du même espace : une action en retard (−3 jours) et une échéance dans 2 jours. */
async function stepsProject(page: Page) {
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Projet à étapes', methodKey: 'builtin.simple', fields: {} });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: addDays(isoToday(), -3) } });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Écrire la note', fields: { echeance: addDays(isoToday(), 2) } });
  return p.id;
}

test('« Cartes du tableau » : groupe, second nombre, ligne qui ouvre la fiche, case « Terminé », projet à étapes inchangé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  await stepsProject(page);
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : 2', { timeout: 20_000 });
  await button(page).click();
  const before = await Promise.all(['overdue', 'milestones', 'meetings', 'soon', 'decisions'].map((g) => panel(page).locator(`[data-group="${g}"]`).count()));
  const beforeText = await panel(page).innerText();
  expect(beforeText).toContain('Relancer le fournisseur');
  await page.keyboard.press('Escape');

  const { projectId } = await board(page);
  // Le premier nombre ne change pas ; un second « Cartes 2 » apparaît, séparé, et le nom du bouton le dit.
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : 2 ; cartes du tableau : 2', { timeout: 20_000 });
  await expect(button(page).locator('.reminders-count')).toHaveText('2');
  await expect(button(page).locator('.reminders-cards-count')).toHaveText('Cartes 2');
  await button(page).click();
  await expect(section(page).getByRole('heading', { name: 'Cartes du tableau (2)' })).toBeVisible();
  await expect(section(page).locator('[data-board-group="overdue"]')).toContainText('Carte 1');
  await expect(section(page).locator('[data-board-group="overdue"]')).toContainText('en retard de 4 jours');
  await expect(section(page).locator('[data-board-group="soon"]')).toContainText('Carte 2');
  await expect(section(page).locator('[data-board-group="soon"]')).toContainText('dans 2 jours');
  for (const absent of ['Carte 3', 'Carte 4', 'Carte 5']) await expect(section(page)).not.toContainText(absent);
  // Le projet à étapes : mêmes groupes, mêmes lignes, mêmes textes qu'avant les cartes (locators [data-group], sans [data-board-group]).
  const after = await Promise.all(['overdue', 'milestones', 'meetings', 'soon', 'decisions'].map((g) => panel(page).locator(`[data-group="${g}"]`).count()));
  expect(after).toEqual(before);
  await expect(panel(page).locator('[data-group="overdue"]')).toContainText('Relancer le fournisseur');
  await expect(panel(page).locator('[data-group="soon"]')).toContainText('Écrire la note');
  expect(await panel(page).locator('[data-group] [data-board-ref]').count()).toBe(0);
  await expect(panel(page).locator('[data-group="overdue"]')).not.toContainText('Carte 1');
  await shot(page, 'tl1b-rappels-01-centre', { hideNotifications: true });

  // Un clic sur une ligne ouvre la fiche de la carte (depuis un autre écran : le centre est ouvert partout).
  await page.keyboard.press('Escape');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Mon travail', exact: true }).click();
  await button(page).click();
  await section(page).getByRole('button', { name: /Carte 1/ }).click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: /Carte 1/ })).toBeVisible();
  await page.keyboard.press('Escape');

  // Case « Terminé » cliquée sur le tableau : la carte quitte le centre ; décochée, elle revient.
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets' }).first().click().catch(() => undefined);
  await api(page, 'projects.get', { id: projectId });
  await page.getByText('Tableau en retard', { exact: true }).first().click();
  await page.getByRole('tab', { name: 'Kanban', exact: true }).click();
  const box = doneBox(page, 'C-1', 'Carte 1');
  await box.click();
  await expect(box).toBeChecked();
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : 2 ; cartes du tableau : 1', { timeout: 20_000 });
  await button(page).click();
  await expect(section(page).locator('[data-board-group="overdue"]')).toHaveCount(0);
  await expect(section(page)).not.toContainText('Carte 1');
  await page.keyboard.press('Escape');
  await box.click();
  await expect(box).not.toBeChecked();
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : 2 ; cartes du tableau : 2', { timeout: 20_000 });
  await app.close();
});

test('« Me prévenir » au clavier seul : le délai s’applique, settings.json écrit sans « boardReminders », réglage conservé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await start(s);
  await board(page);
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun ; cartes du tableau : 2', { timeout: 20_000 });
  await button(page).click();
  const lead = page.getByLabel('Me prévenir');
  await expect(lead).toHaveValue('3');
  await tabUntilFocused(page, lead);
  await page.keyboard.press('ArrowUp'); // 1 jour avant : la carte dans 2 jours disparaît
  await page.keyboard.press('ArrowUp'); // le jour même
  await expect(lead).toHaveValue('0');
  await expect(section(page).getByRole('heading', { name: 'Cartes du tableau (1)' })).toBeVisible();
  await expect(section(page)).not.toContainText('Carte 2');
  await expect.poll(() => settingsOf(s).boardLeadDays).toBe(0);
  expect('boardReminders' in settingsOf(s)).toBe(false); // « Me prévenir » seul ne fige pas la notification
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown'); // 7 jours avant : la carte dans 30 jours reste absente
  await expect(lead).toHaveValue('7');
  await expect(section(page)).toContainText('Carte 2');
  await expect(section(page)).not.toContainText('Carte 3');
  await expect.poll(() => settingsOf(s).boardLeadDays).toBe(7);
  expect(settingsOf(s).profile).not.toBeNull();
  await shot(page, 'tl1b-rappels-02-reglages', { hideNotifications: true });
  // Échap rend le focus au bouton « Rappels ».
  await page.keyboard.press('Escape');
  await expect(button(page)).toBeFocused();
  await app.close();

  ({ app, page } = await launch(s));
  await expect(button(page)).toBeVisible({ timeout: 20_000 });
  await button(page).click();
  await expect(page.getByLabel('Me prévenir')).toHaveValue('7');
  await app.close();
});

test('focus : une carte focalisée qui disparaît rend le focus au titre de la section, puis au panneau ; jamais à la page', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const { ids } = await board(page);
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun ; cartes du tableau : 2', { timeout: 20_000 });
  await button(page).click();
  const line1 = section(page).locator('[data-board-ref="C-1"]');
  await line1.focus();
  await api(page, 'board.setDone', { itemId: ids[0]!, done: true });
  await expect(section(page).getByRole('heading', { name: 'Cartes du tableau (1)' })).toBeFocused({ timeout: 15_000 });
  const line2 = section(page).locator('[data-board-ref="C-2"]');
  await line2.focus();
  await api(page, 'board.setDone', { itemId: ids[1]!, done: true });
  await expect(section(page)).toHaveCount(0, { timeout: 15_000 });
  await expect(panel(page)).toBeFocused();
  await expect(panel(page)).toContainText('Rien à signaler aujourd’hui.');
  await shot(page, 'tl1b-rappels-03-vide', { hideNotifications: true });
  await app.close();
});

test('projet clos ou archivé, carte supprimée : rien n’est rappelé ; rouvert ou restauré, tout revient', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await start(s);
  const { projectId, ids } = await board(page);
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun ; cartes du tableau : 2', { timeout: 20_000 });
  // Carte supprimée (corbeille) : disparue ; restaurée : revenue.
  const c1 = await api<{ id: string; rev: number }>(page, 'items.get', { id: ids[0]! });
  const del = await api<{ id: string; rev: number }>(page, 'items.delete', { id: c1.id, rev: c1.rev });
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun ; cartes du tableau : 1', { timeout: 20_000 });
  await api(page, 'items.restore', { id: del.id, rev: del.rev });
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun ; cartes du tableau : 2', { timeout: 20_000 });
  // Projet clos puis archivé : ses cartes quittent le centre ; désarchivé et rouvert, elles reviennent.
  const p = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  const closed = await api<{ rev: number }>(page, 'projects.close', { id: projectId, rev: p.project.rev, kind: 'approved', comment: 'Clôture d’essai' });
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun', { timeout: 20_000 });
  const archived = await api<{ rev: number }>(page, 'projects.archive', { id: projectId, rev: closed.rev });
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun');
  const reopened = await api<{ rev: number }>(page, 'projects.unarchive', { id: projectId, rev: archived.rev });
  await api(page, 'projects.reopen', { id: projectId, rev: reopened.rev, reason: 'Réouverture d’essai' });
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun ; cartes du tableau : 2', { timeout: 20_000 });
  await app.close();
});

test('équipe : un compte à lecture partielle ne voit ni ligne, ni nombre, ni titre d’une carte qu’il ne lit pas, sans refus inscrit', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Aide', exact: true }).click();
  const t = await api<{ id: string }>(page, 'projects.create', { name: 'Tableau d’équipe', methodKey: 'builtin.board', fields: {} });
  const lue = await api<{ id: string }>(page, 'items.create', { projectId: t.id, typeKey: 'carte', title: 'Carte lue de Lou', fields: { echeance: addDays(isoToday(), -2) } });
  await api(page, 'items.create', { projectId: t.id, typeKey: 'carte', title: 'Carte SECRETE', fields: { echeance: addDays(isoToday(), -2) } });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture partielle',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: lue.id } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'workspace' } });
  // Le compte complet voit les deux cartes.
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun ; cartes du tableau : 2', { timeout: 20_000 });
  const fromSeq = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

  await api(page, 'access.selectAccount', { accountId: lou.id });
  await expect(page.getByTestId('current-account')).toContainText('Lou');
  await expect(button(page)).toBeVisible();
  await button(page).click();
  // Le projet est sauté par le message existant : ni ligne, ni nombre, ni titre.
  await expect(panel(page)).toContainText('Votre compte ne lit pas 1 projet : ses rappels ne sont pas comptés.');
  await expect(panel(page)).not.toContainText('SECRETE');
  await expect(panel(page)).not.toContainText('Carte lue de Lou');
  await expect(section(page)).toHaveCount(0);
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun');
  await expect(button(page).locator('.reminders-cards-count')).toHaveCount(0);
  await shot(page, 'tl1b-rappels-04-droits', { hideNotifications: true });
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await expect(page.getByTestId('current-account')).toContainText('Camille');
  // Le retour au compte complet remontre les cartes.
  await expect(button(page)).toHaveAccessibleName('Rappels du jour : aucun ; cartes du tableau : 2', { timeout: 20_000 });
  const events = await api<{ seq: number; entityKind: string; entityId: string }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => e.entityId)).toEqual([]);
  await app.close();
});
