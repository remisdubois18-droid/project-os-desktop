/**
 * EQUIPE-DROITS, étape 1b-suite (D-274 ; UC-08, UC-16, UC-36) — parcours d'un lecteur partiel, application assemblée. Wil liste toutes
 * les cartes du tableau mais n'en lit que deux sur trois :
 * - la vue Liste dit « 2 éléments que vous lisez » (1b-R1-D5 (1)) ;
 * - dans « Automatisations… », le bouton de colonne est grisé avec sa phrase avant tout appui (1b-R1-D3) ;
 * - le menu d'une colonne n'offre ni « Copier la colonne… », ni « Déplacer toutes les cartes… », ni « Archiver toutes les cartes de cette
 *   colonne » (décision (k)) ;
 * - la page « Projets » compte ses seuls éléments lus et le dit sur la carte (décision (j), m6).
 * Le propriétaire, qui lit tout, garde « 3 éléments », le bouton actif, les trois entrées et la carte sans mention.
 * La page reste montée pendant le changement de compte. Aucun essai ne dépend du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { ACCESS_GROUPS, CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';
import { sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { api, colId, colMenu, setupFree } from './helpers/t6-colonnes';

const WS = { kind: 'workspace' } as const;
const COLUMN_GESTURES = ['Copier la colonne…', 'Déplacer toutes les cartes…', 'Archiver toutes les cartes de cette colonne'];
const COLUMN_BUTTON_PARTIAL = 'Votre compte ne lit pas chaque élément de ce projet : ce bouton de colonne ne s’applique pas (il ne toucherait que les cartes que vous lisez).';
type Summary = { id: string; counts: { total: number; todo: number; active: number; done: number } };

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
const goProjects = async (page: Page) => {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Projets', level: 1 })).toBeVisible();
};
const openProject = async (page: Page) => {
  await page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: 'Chantier' }).click();
  await expect(page.getByTestId('project-item-count')).toBeVisible();
};
const card = (page: Page) => page.locator('.project-grid:not(.mark-grid) .project-card', { hasText: 'Chantier' }).locator('.project-card-counts');
const openAutomations = async (page: Page) => {
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: 'Automatisations…' }).click();
  await expect(page.getByTestId('automations-dialog')).toBeVisible();
};
const countsText = (c: Summary['counts']) => `${c.todo + c.active} en cours ou à faire · ${c.done} terminé${c.done > 1 ? 's' : ''}`;

test('lecteur partiel : vue Liste, bouton de colonne grisé, gestes de colonne, carte du projet ; le propriétaire est inchangé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Chantier', 3);
  const cards = await api<{ id: string; title: string }[]>(page, 'items.list', { projectId });
  expect(cards).toHaveLength(3);
  const todo = await colId(page, projectId, 'À faire');
  const fait = await colId(page, projectId, 'Fait');
  // Un bouton de colonne (« Tout finir » : déplace les cartes de « À faire » vers « Fait ») et un bouton qui crée une carte.
  await api(page, 'automation.saveButton', { projectId, viewKey: 'kanban', scope: 'board', title: 'Tout finir', spec: { target: { kind: 'column', column: todo, doneOnly: false }, steps: [{ kind: 'move', column: fait }] } });

  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  // Wil : tout, sauf « Lire un objet », qu'il n'a que sur deux cartes — rien d'autre que la lecture partielle ne lui retire un geste.
  const groups = ACCESS_GROUPS.map((g) => g.key).filter((k) => k !== 'items');
  const itemMethods = Object.entries(CAPABILITY_PRECISIONS).filter(([method, rule]) => rule.group === 'items' && method !== 'items.get').map(([method]) => method);
  expect(itemMethods).toEqual(expect.arrayContaining(['items.list', 'board.get', 'board.moveAllCards', 'board.archiveColumnCards', 'automation.list', 'automation.beginRun']));
  const permissions = [
    ...groups.flatMap((group) => [
      { grant: { kind: 'group', group, nature: 'read' }, scope: WS },
      { grant: { kind: 'group', group, nature: 'write' }, scope: WS },
    ]),
    ...itemMethods.map((method) => ({ grant: { kind: 'capability', method }, scope: WS })),
    ...cards.slice(0, 2).map((c) => ({ grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: c.id } })),
  ];
  const wil = await api<{ id: string }>(page, 'access.createAccount', { name: 'Wil' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Rôle de Wil', permissions });
  await api(page, 'access.assign', { accountId: wil.id, roleId: role.id, scope: WS });
  const later = page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' });
  if (await later.isVisible().catch(() => false)) await later.click();

  // ---- Propriétaire (lit tout) : inchangé.
  await ongletProjet(page, 'Liste', { exact: true });
  const listCount = page.getByTestId('list-item-count');
  await expect(listCount).toHaveText('3 éléments');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  await colMenu(page, todo).click();
  for (const name of COLUMN_GESTURES) await expect(page.getByRole('menuitem', { name })).toBeVisible();
  await page.keyboard.press('Escape');
  await openAutomations(page);
  const row = page.getByTestId('automation-row').filter({ hasText: 'Tout finir' });
  await expect(row.getByTestId('automation-press')).toBeEnabled();
  await expect(page.getByTestId('automations-dialog')).not.toContainText('ne lit pas chaque élément');
  await page.getByTestId('automations-close').click();
  const ownerSummary = (await api<Summary[]>(page, 'projects.list', {})).find((p) => p.id === projectId)!;
  expect(ownerSummary.counts.total).toBe(3);
  await goProjects(page);
  await expect(card(page)).toHaveText(countsText(ownerSummary.counts));
  await expect(page.getByTestId('project-card-partial')).toHaveCount(0);
  await openProject(page);

  // ---- Wil : deux cartes lues sur trois.
  await api(page, 'access.selectAccount', { accountId: wil.id });
  await expect(page.getByTestId('project-item-count')).toHaveText('2 éléments que vous lisez');
  // Vue Liste : le même nombre, dit de la même façon.
  await ongletProjet(page, 'Liste', { exact: true });
  await expect(listCount).toHaveText('2 éléments que vous lisez');
  await expect(page.locator('tr[data-item-ref]')).toHaveCount(2);
  await shot(page, 'equipe-droits-1b-suite-liste');
  // Menu de la colonne : aucun des trois gestes « sur toutes les cartes » ; la phrase du tableau est affichée.
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  await expect(page.getByTestId('kanban-partial-read')).toContainText('Votre compte ne lit pas chaque élément de ce projet');
  await colMenu(page, todo).click();
  await expect(page.getByRole('menu')).toBeVisible();
  for (const name of COLUMN_GESTURES) await expect(page.getByRole('menuitem', { name })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Boutons du tableau : le bouton de colonne est grisé avec sa phrase, avant tout appui ; rien n'est déplacé.
  await openAutomations(page);
  await expect(row.getByTestId('automation-press')).toBeDisabled();
  await expect(row).toContainText(COLUMN_BUTTON_PARTIAL);
  await shot(page, 'equipe-droits-1b-suite-bouton-grise');
  await page.getByTestId('automations-close').click();
  const placements = (await api<{ placements: { itemId: string; columnId: string }[] }>(page, 'board.get', { projectId, viewKey: 'kanban' })).placements;
  expect(placements.filter((p) => p.columnId === fait)).toHaveLength(0);
  // Liste des projets : les nombres de ses seuls éléments lus, et la carte le dit.
  const wilSummary = (await api<Summary[]>(page, 'projects.list', {})).find((p) => p.id === projectId)!;
  expect(wilSummary.counts.total).toBe(2);
  await goProjects(page);
  await expect(card(page)).toHaveText(`${countsText(wilSummary.counts)} (éléments que vous lisez)`);
  await shot(page, 'equipe-droits-1b-suite-carte-projet');
  // Aucune carte non lue n'est nommée à l'écran.
  for (const hidden of cards.slice(2)) await expect(page.getByText(hidden.title, { exact: true })).toHaveCount(0);

  // ---- Retour au propriétaire : la page se relit, la mention part, les nombres du projet reviennent.
  await api(page, 'access.selectAccount', { accountId: owner.id });
  await expect(card(page)).toHaveText(countsText(ownerSummary.counts));
  await expect(page.getByTestId('project-card-partial')).toHaveCount(0);
  await app.close();
});
