/**
 * T8c — section « Répartition des cartes du tableau » sous le tableau de bord (UC-15 partiel, UC-08). Souris réelle. Dans cet essai qui
 * lit le tableau de bord, on attend toujours deux lectures identiques de suite avant de comparer. Les nombres existants (encarts de la
 * méthode) sont comparés avant et après archiver, restaurer, déplacer, supprimer : ils ne bougent pas ; la section, elle, suit.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';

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
const history = (page: Page) => api<{ seq: number; entityKind: string }[]>(page, 'history.list', { limit: 1000 });

async function start(name: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, name));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  return { app, page };
}
async function createBoard(page: Page, name: string) {
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Tableau libre/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  return (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === name)!.id;
}
const card = async (page: Page, projectId: string, title: string, fields: Record<string, string>) => (await api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'carte', title, fields })).id;

/** Les encarts de la méthode (hors « activité », qui raconte le Journal) : texte lu deux fois de suite, identique. */
async function stableCockpit(page: Page): Promise<string> {
  const read = () => page.locator('.cockpit [data-cockpit]:not([data-cockpit="activite"])').evaluateAll((els) => els.map((e) => (e as unknown as { innerText: string }).innerText).join('\n---\n'));
  let previous = await read();
  for (let k = 0; k < 20; k++) {
    await page.waitForTimeout(250);
    const now = await read();
    if (now === previous) return now;
    previous = now;
  }
  throw new Error('Le tableau de bord ne se stabilise pas.');
}
/** Lignes « nom → nombre » d'un des trois tableaux de la section. */
const lines = (page: Page, caption: string, block = 0) =>
  page.locator('[data-testid="board-spread-block"]').nth(block).locator('table', { has: page.locator('caption', { hasText: new RegExp(`^${caption}$`) }) }).first().locator('tbody tr').evaluateAll((rows) =>
    rows.map((r) => `${r.querySelector('th')!.textContent}→${(r.querySelectorAll('td')[0]!.textContent ?? '').replace(/\D+/g, '')}`),
  );


/** La section de répartition est repliée à l'ouverture du tableau de bord et ne lit rien tant qu'elle l'est (D-113) : la déplier. */
async function openSpread(page: Page) {
  const toggle = page.getByTestId('board-spread-toggle');
  await expect(toggle).toBeVisible();
  if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

test('la section dit les bons nombres, suit archiver, restaurer, déplacer, supprimer ; aucun nombre existant ne bouge ; elle se replie', async () => {
  test.setTimeout(300_000);
  const { app, page } = await start('Repartition');
  const projectId = await createBoard(page, 'Répartition');
  const c1 = await card(page, projectId, 'Alpha', { responsable: 'Marie' });
  const c2 = await card(page, projectId, 'Bravo', { responsable: 'Zoé' });
  const c3 = await card(page, projectId, 'Charlie', {});
  const c4 = await card(page, projectId, 'Delta', { responsable: 'Marie' });
  const c5 = await card(page, projectId, 'Echo archivée', { responsable: 'Zoé' });
  const c6 = await card(page, projectId, 'Foxtrot supprimée', { responsable: 'Marie' });
  const label = async (name: string) => (await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name, color: 'rouge' })).labels.find((l) => l.name === name)!.id;
  const urgent = await label('Urgent');
  const finance = await label('Finance');
  const finale = await label('Finale');
  for (const [item, lab] of [[c1, urgent], [c1, finance], [c2, urgent], [c4, finance], [c5, finale], [c6, finale]] as const) await api(page, 'label.attach', { itemId: item, labelId: lab });
  const cols = await api<{ columns: { id: string; label: string }[] }>(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: [{ label: 'À faire', rank: 'a' }, { label: 'En cours', rank: 'b' }, { label: 'Fini', rank: 'c' }] });
  const col = (name: string) => cols.columns.find((c) => c.label === name)!.id;
  for (const [item, name] of [[c1, 'En cours'], [c3, 'En cours'], [c4, 'Fini'], [c5, 'Fini']] as const) await api(page, 'board.placeCard', { itemId: item, viewKey: 'kanban', columnId: col(name) });
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [c5] });
  const six = await api<{ id: string; rev: number }>(page, 'items.get', { id: c6 });
  await api(page, 'items.delete', { id: c6, rev: six.rev });

  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await openSpread(page);
  const block = page.getByTestId('board-spread-block');
  await expect(block).toHaveCount(1);
  await expect(block.getByRole('heading', { name: 'Répartition des cartes du tableau « Kanban »' })).toBeVisible();
  await expect(block).toContainText('Ces nombres sont propres au tableau : ils ne changent ni l’avancement, ni les rappels, ni les nombres du projet.');
  // La carte archivée et la carte supprimée ne sont pas comptées.
  await expect.poll(() => lines(page, 'Par colonne')).toEqual(['À faire→1', 'En cours→2', 'Fini→1']);
  expect(await lines(page, 'Par responsable')).toEqual(['Marie→2', 'Zoé→1', 'Sans responsable→1']);
  expect(await lines(page, 'Par étiquette')).toEqual(['Finance→2', 'Urgent→2', 'Sans étiquette→1']);
  await expect(block).not.toContainText('Finale');
  await expect(block).toContainText('Une carte à plusieurs étiquettes compte dans chacune');
  // Chiffres écrits, barre décorative.
  await expect(block.locator('tbody tr').first().locator('td').first()).toHaveText(/\d+ cartes?/);
  await expect(block.locator('.board-spread-bar').first()).toHaveAttribute('aria-hidden', 'true');

  const cockpit = await stableCockpit(page);
  const eventsBefore = await history(page);

  // Archiver puis restaurer une carte : la section suit, pas un seul nombre des encarts.
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [c4] });
  await expect.poll(() => lines(page, 'Par colonne')).toEqual(['À faire→1', 'En cours→2', 'Fini→0']);
  expect(await lines(page, 'Par responsable')).toEqual(['Marie→1', 'Zoé→1', 'Sans responsable→1']);
  expect(await stableCockpit(page)).toBe(cockpit);
  await api(page, 'board.restoreCards', { projectId, viewKey: 'kanban', cards: [{ itemId: c4, columnId: null }] });
  await expect.poll(() => lines(page, 'Par colonne')).toEqual(['À faire→1', 'En cours→2', 'Fini→1']);
  expect(await stableCockpit(page)).toBe(cockpit);

  // Déplacer une carte d'une colonne à l'autre change « Par colonne ».
  await api(page, 'board.placeCard', { itemId: c3, viewKey: 'kanban', columnId: col('Fini') });
  await expect.poll(() => lines(page, 'Par colonne')).toEqual(['À faire→1', 'En cours→1', 'Fini→2']);
  expect(await stableCockpit(page)).toBe(cockpit);

  // Supprimer puis restaurer (A5b) la carte supprimée : elle réapparaît avec ses étiquettes et son rangement ; « Finale » apparaît alors.
  const trash = await api<{ id: string; rev: number }>(page, 'items.get', { id: c6 });
  await api(page, 'items.restore', { id: c6, rev: trash.rev });
  await expect.poll(() => lines(page, 'Par étiquette')).toContain('Finale→1');
  expect(await lines(page, 'Par responsable')).toEqual(['Marie→3', 'Zoé→1', 'Sans responsable→1']);
  const afterRestore = await history(page);
  void eventsBefore;
  void afterRestore;

  // La section se replie, le bouton garde le focus ; elle se redéplie.
  const toggle = page.getByTestId('board-spread-toggle');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toBeFocused();
  await expect(block).toBeHidden();
  await expect(toggle).toHaveText('Afficher la répartition des cartes du tableau');
  // Replié : gardé en changeant de vue, remis à zéro en changeant de projet.
  await ongletProjet(page, 'Kanban', { exact: true });
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await expect(page.getByTestId('board-spread-toggle')).toHaveAttribute('aria-expanded', 'false');
  const other = await api<{ id: string }>(page, 'projects.create', { name: 'Autre projet', methodKey: 'builtin.board' });
  await card(page, other.id, 'Seule', {});
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Autre projet' }).click();
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await expect(page.getByTestId('board-spread-toggle')).toHaveAttribute('aria-expanded', 'false');
  await page.getByTestId('board-spread-toggle').click();
  await expect(page.getByTestId('board-spread-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('board-spread-block')).toContainText('Par colonne');
  await app.close();
});

test('méthode sans tableau : aucune section ; méthode à deux tableaux : deux blocs', async () => {
  test.setTimeout(300_000);
  const { app, page } = await start('Blocs');
  const base = structuredClone(BUILTIN_METHODS.find((m) => m.key === 'builtin.board' && m.version === '1.2.0')!);
  const noBoard = { ...base, key: 'essai.sanstableau', name: 'Sans tableau', version: '1.0.0', views: base.views.filter((v) => v.kind !== 'kanban'), dashboard: { cards: [{ kind: 'builtin' as const, key: 'activite' as const }] } };
  await api(page, 'methods.importDefinition', { definition: noBoard });
  await api(page, 'methods.importDefinition', { definition: { ...base, key: 'essai.deuxtableaux', name: 'Deux tableaux', version: '1.0.0', views: [...base.views, { key: 'kanban2', label: 'Second tableau', kind: 'kanban', typeKeys: ['carte'] }] } });
  const empty = await api<{ id: string }>(page, 'projects.create', { name: 'Sans tableau', methodKey: 'essai.sanstableau' });
  await card(page, empty.id, 'Une', {});
  const two = await api<{ id: string }>(page, 'projects.create', { name: 'Deux tableaux', methodKey: 'essai.deuxtableaux' });
  await card(page, two.id, 'Une', {});
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Sans tableau' }).click();
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await expect(page.locator('.cockpit')).toBeVisible();
  await expect(page.getByTestId('board-spread')).toHaveCount(0);
  await expect(page.getByText('Répartition des cartes du tableau')).toHaveCount(0);
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Deux tableaux' }).click();
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await openSpread(page);
  await expect(page.getByTestId('board-spread-block')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Répartition des cartes du tableau « Kanban »' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Répartition des cartes du tableau « Second tableau »' })).toBeVisible();
  await app.close();
});

test('compte qui lit les cartes mais ni les colonnes, ni les étiquettes, ni l’archive : phrases à la place, aucun nom ni nombre venant de ce qu’il ne lit pas, aucune écriture', async () => {
  test.setTimeout(300_000);
  const { app, page } = await start('Droits repartition');
  const projectId = await createBoard(page, 'Droits');
  const a = await card(page, projectId, 'Rapport', { responsable: 'Marie' });
  await card(page, projectId, 'Réunion', { responsable: 'Zoé' });
  const archived = await card(page, projectId, 'Ancienne', { responsable: 'Marie' });
  const lab = (await api<{ labels: { id: string; name: string }[] }>(page, 'label.create', { projectId, name: 'Confidentiel', color: 'rouge' })).labels.find((l) => l.name === 'Confidentiel')!.id;
  await api(page, 'label.attach', { itemId: a, labelId: lab });
  await api(page, 'board.createColumns', { projectId, viewKey: 'kanban', columns: [{ label: 'Colonne secrète', rank: 'a' }] });
  await api(page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [archived] });

  const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
  await sansCodeSurCePoste(page);
  const lou = await api<{ id: string }>(page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture des projets et des éléments',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  const before = await history(page);

  await page.locator('.sidebar-sub').getByRole('button', { name: 'Droits' }).click();
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await openSpread(page);
  await expect.poll(() => lines(page, 'Par colonne')).toEqual(['Colonne secrète→2']);
  await api(page, 'access.selectAccount', { accountId: lou.id });
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Droits' }).click();
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await openSpread(page);
  const block = page.getByTestId('board-spread-block');
  await expect(block).toContainText('Votre compte ne lit pas les colonnes du tableau.');
  await expect(block).toContainText('Votre compte ne lit pas les étiquettes de ce projet.');
  await expect(block).toContainText('Votre compte ne lit pas l’archive : les cartes archivées sont comptées.');
  // Les cartes archivées sont comptées pour ce compte : Marie a 2 cartes (Rapport, Ancienne).
  await expect.poll(() => lines(page, 'Par responsable')).toEqual(['Marie→2', 'Zoé→1']);
  const text = await block.innerText();
  for (const secret of ['Confidentiel', 'Colonne secrète', 'Par colonne', 'Par étiquette']) expect(text).not.toContain(secret);

  await api(page, 'access.selectAccount', { accountId: owner.id });
  const after = await history(page);
  const denials = (h: { entityKind: string }[]) => h.filter((e) => e.entityKind === 'access_denial').length;
  const content = (h: { entityKind: string }[]) => h.filter((e) => !e.entityKind.startsWith('access')).length;
  expect(denials(after)).toBe(denials(before));
  expect(content(after)).toBe(content(before));
  await app.close();
});
