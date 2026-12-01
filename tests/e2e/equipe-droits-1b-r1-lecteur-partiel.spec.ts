/**
 * EQUIPE-DROITS, étape 1b, relance 1, décision (f) de la coordination (D-274 ; UC-08, UC-16, UC-36) — un lecteur partiel sur un tableau :
 * Wil liste toutes les cartes du tableau mais n'en lit que deux. L'écran ne présente jamais sa liste comme complète : l'en-tête dit
 * « 2 éléments que vous lisez », le tableau dit en une phrase ce qui n'est pas proposé, le menu du tableau n'offre ni « Copier le
 * tableau… » ni « Garder comme modèle… », et le menu de la colonne n'offre pas « Trier… ». Le propriétaire, qui lit tout, garde « 3 éléments », sans phrase, avec les deux entrées.
 * La page reste montée pendant le changement de compte (relecture sous le compte choisi). Aucun essai ne dépend du jour.
 */
import { expect, test, type Page } from '@playwright/test';
import { ACCESS_GROUPS, CAPABILITY_PRECISIONS } from '../../src/core/access/catalog';
import { sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { api, colId, colMenu, setupFree } from './helpers/t6-colonnes';

const menu = (page: Page) => page.getByTestId('kanban-board-menu');
const WS = { kind: 'workspace' } as const;

test('lecteur partiel sur un tableau : « N éléments que vous lisez », phrase du tableau, ni copie ni modèle ; le propriétaire est inchangé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Chantier', 3);
  const cards = await api<{ id: string; title: string }[]>(page, 'items.list', { projectId });
  expect(cards).toHaveLength(3);

  // Poste seul : le nombre est celui du projet, aucune phrase, la copie est offerte.
  const count = page.getByTestId('project-item-count');
  await expect(count).toHaveText('3 éléments');
  await expect(page.getByTestId('kanban-partial-read')).toHaveCount(0);

  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  // Wil : tout, sauf « Lire un objet », qu'il n'a que sur deux cartes (les autres permissions du groupe des éléments sont données une à une,
  // « Lister les objets », le tableau, le tri et les boutons compris) : rien d'autre que la lecture partielle ne lui retire un geste.
  const groups = ACCESS_GROUPS.map((g) => g.key).filter((k) => k !== 'items');
  const itemMethods = Object.entries(CAPABILITY_PRECISIONS).filter(([method, rule]) => rule.group === 'items' && method !== 'items.get').map(([method]) => method);
  expect(itemMethods).toEqual(expect.arrayContaining(['items.list', 'board.get', 'board.sortColumn', 'board.getTemplates', 'label.get', 'automation.list']));
  const permissions = [
    ...groups.flatMap((group) => [
      { grant: { kind: 'group', group, nature: 'read' }, scope: WS },
      { grant: { kind: 'group', group, nature: 'write' }, scope: WS },
    ]),
    ...itemMethods.map((method) => ({ grant: { kind: 'capability', method }, scope: WS })),
    ...cards.slice(0, 2).map((card) => ({ grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'object', objectId: card.id } })),
  ];
  const todo = await colId(page, projectId, 'À faire');
  const wil = await api<{ id: string }>(page, 'access.createAccount', { name: 'Wil' });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Rôle de Wil', permissions });
  await api(page, 'access.assign', { accountId: wil.id, roleId: role.id, scope: WS });

  // Propriétaire en équipe : inchangé (le passage en équipe ramène au premier onglet ; le choix du menu est remis à plus tard).
  const later = page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' });
  if (await later.isVisible().catch(() => false)) await later.click();
  await expect(count).toHaveText('3 éléments');
  await expect(page.getByTestId('dashboard-partial-read')).toHaveCount(0);
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  await expect(page.getByTestId('kanban-partial-read')).toHaveCount(0);
  await menu(page).click();
  await expect(page.getByRole('menuitem', { name: 'Copier le tableau…' })).toBeVisible();
  await page.keyboard.press('Escape');
  await colMenu(page, todo).click();
  await expect(page.getByRole('menuitem', { name: 'Trier…' })).toBeVisible();
  await page.keyboard.press('Escape');

  // Wil : sa liste ne rend que sa carte ; l'écran le dit.
  await api(page, 'access.selectAccount', { accountId: wil.id });
  await expect(count).toHaveText('2 éléments que vous lisez');
  // Tableau de bord : la même phrase que dans le fichier exporté, sous le titre.
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await expect(page.getByTestId('dashboard-partial-read')).toHaveText('Tableau de bord établi sur les éléments que votre compte lit (lecture partielle du projet).');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(2);
  const phrase = page.getByTestId('kanban-partial-read');
  await expect(phrase).toBeVisible();
  await expect(phrase).toContainText('Votre compte ne lit pas chaque élément de ce projet');
  await expect(phrase).toContainText('la copie du tableau');
  await menu(page).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Copier le tableau…' })).toHaveCount(0);
  await expect(page.getByRole('menuitem', { name: /Garder comme modèle/ })).toHaveCount(0);
  await shot(page, 'equipe-droits-1b-r1-lecteur-partiel');
  await page.keyboard.press('Escape');
  // Le tri de la colonne (deux cartes lues, droit de trier accordé) n'est pas proposé : il changerait le rang de la carte qu'il ne lit pas.
  await colMenu(page, todo).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Trier…' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  // Aucune carte non lue n'est nommée à l'écran.
  for (const hidden of cards.slice(2)) await expect(page.getByText(hidden.title, { exact: true })).toHaveCount(0);

  // Retour au propriétaire : la page se relit, le nombre du projet et les entrées reviennent.
  await api(page, 'access.selectAccount', { accountId: owner.id });
  await expect(count).toHaveText('3 éléments');
  await ongletProjet(page, 'Kanban', { exact: true });
  await expect(page.locator('.kanban-card')).toHaveCount(3);
  await expect(page.getByTestId('kanban-partial-read')).toHaveCount(0);
  await app.close();
});
