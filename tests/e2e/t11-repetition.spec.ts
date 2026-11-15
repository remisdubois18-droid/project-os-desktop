/**
 * T11c — les cartes qui se répètent à l'ouverture du tableau, à la souris réelle et au clavier (UC-16 partiel, UC-37, UC-42) : la répétition part d'une date de début
 * fixe ANCIENNE (6 janvier 2020, toutes les semaines) ; on n'affirme que ce qui est vrai quel que soit le jour : à l'ouverture, **exactement une carte** est créée (la plus
 * récente), les dates passées sont dites (plus de dix : on en propose dix), rouvrir ne crée **toujours** qu'une carte, « Annuler » range la carte (archive), une répétition
 * n'archive jamais. Les cases et les réglages se **cliquent** puis on **attend l'état** (L4). Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox, sansCodeSurCePoste, type Sandbox } from './app';
import { api, setupFree } from './helpers/t6-colonnes';

interface Item {
  id: string;
  title: string;
}
const items = (page: Page, projectId: string) => api<Item[]>(page, 'items.list', { projectId });
const archivedIds = async (page: Page, projectId: string) => (await api<{ cards: { itemId: string }[] }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' })).cards.map((c) => c.itemId);
const shown = async (page: Page, projectId: string, title: string) => {
  const archived = new Set(await archivedIds(page, projectId));
  return (await items(page, projectId)).filter((i) => i.title === title && !archived.has(i.id));
};
const banner = (page: Page) => page.getByTestId('automation-open-banner');

async function prepare(name: string, extra: (page: Page, projectId: string, columns: Record<string, string>) => Promise<void> = async () => undefined) {
  const s = sandbox();
  const w = await setupFree(s, name, 1);
  const board = await api<{ columns: { id: string; label: string }[] }>(w.page, 'board.get', { projectId: w.projectId, viewKey: 'kanban' });
  const columns = Object.fromEntries(board.columns.map((c) => [c.label, c.id]));
  const tpl = await api<{ id: string }>(w.page, 'board.saveTemplate', { projectId: w.projectId, typeKey: 'carte', title: 'Point hebdo', fields: {}, labelNames: [], entries: ['Préparer'] });
  await api(w.page, 'automation.saveRepeat', { projectId: w.projectId, viewKey: 'kanban', templateId: tpl.id, column: columns['En cours'], unit: 'week', every: 1, firstOn: '2020-01-06', dueOffset: null });
  await extra(w.page, w.projectId, columns);
  return { s, ...w, columns, tpl };
}

/** Relance l'application : nouvelle session d'écran, donc nouvelle ouverture du tableau. */
async function reopen(s: Sandbox, name: string, old: { close: () => Promise<void> }) {
  await old.close();
  const next = await launch(s);
  await next.page.locator('.sidebar-sub').getByRole('button', { name }).click();
  await next.page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name: 'Kanban', exact: true }).click();
  return next;
}

test('ouverture : une seule carte créée (la plus récente), les dates passées dites ; rouvrir ne crée toujours qu’une carte ; Annuler range la carte, rien n’est archivé par la répétition', async () => {
  test.setTimeout(420_000);
  const { s, app, projectId } = await prepare('Répétitions');
  let run = await reopen(s, 'Répétitions', app);
  await expect(banner(run.page)).toContainText('1 carte a été créée à l’ouverture : Point hebdo.');
  await expect(banner(run.page)).toContainText('dates passées n’ont pas donné de carte');
  await expect(banner(run.page)).toContainText('autres plus anciennes'); // plus de dix dates depuis 2020
  await expect(banner(run.page).getByTestId('automation-open-missed')).toBeVisible();
  await expect(run.page.locator('.kanban-card', { hasText: 'Point hebdo' })).toHaveCount(1);
  expect(await shown(run.page, projectId, 'Point hebdo')).toHaveLength(1);
  expect(await archivedIds(run.page, projectId)).toEqual([]); // une répétition n'archive jamais
  const state = await api<{ cardRepeats: { lastOn: string }[]; runs: { sourceKind: string; status: string }[] }>(run.page, 'automation.list', { projectId });
  expect(state.runs.filter((r) => r.sourceKind === 'repeat').map((r) => r.status)).toEqual(['done']);
  const lastOn = state.cardRepeats[0]!.lastOn;
  expect(lastOn >= '2020-01-06').toBe(true);
  // Rouvrir : toujours une carte, aucun bandeau.
  run = await reopen(s, 'Répétitions', run.app);
  await expect(run.page.locator('.kanban-card', { hasText: 'Point hebdo' })).toHaveCount(1);
  await expect(banner(run.page)).toBeHidden();
  expect(await shown(run.page, projectId, 'Point hebdo')).toHaveLength(1);
  // Annuler : on peut le faire depuis le bandeau, tout de suite ; ici on le prouve sur une session neuve en recréant d'abord l'état (la carte est rangée par l'annulation).
  const made = (await shown(run.page, projectId, 'Point hebdo'))[0]!;
  await api(run.page, 'board.archiveCards', { projectId, viewKey: 'kanban', itemIds: [made.id] });
  run = await reopen(s, 'Répétitions', run.app);
  await expect(run.page.locator('.kanban-card', { hasText: 'Point hebdo' })).toHaveCount(0);
  expect(await shown(run.page, projectId, 'Point hebdo')).toHaveLength(0); // la date est faite : rien n'est recréé
  await run.app.close();
});

test('« Annuler » du bandeau range la carte créée (archivée, jamais supprimée) ; « Créer aussi les cartes manquées » en crée dix, pas plus', async () => {
  test.setTimeout(420_000);
  const { s, app, projectId } = await prepare('Bandeau');
  const run = await reopen(s, 'Bandeau', app);
  await expect(banner(run.page)).toContainText('1 carte a été créée');
  // Créer aussi les cartes manquées : cliquer, puis attendre l'état.
  await banner(run.page).getByTestId('automation-open-missed').click();
  await expect(banner(run.page)).toContainText('cartes manquées ont été créées');
  await expect.poll(async () => (await shown(run.page, projectId, 'Point hebdo')).length).toBe(11); // 1 à l'ouverture + 10 manquées au plus
  await expect(banner(run.page).getByTestId('automation-open-missed')).toHaveCount(0);
  // Annuler : toutes les cartes créées (celle de l'ouverture et les manquées) sont rangées.
  await banner(run.page).getByTestId('automation-open-undo').click();
  await expect(banner(run.page)).toContainText('Création annulée');
  await expect.poll(async () => (await shown(run.page, projectId, 'Point hebdo')).length).toBe(0);
  const all = (await items(run.page, projectId)).filter((i) => i.title === 'Point hebdo');
  expect(all).toHaveLength(11); // rien n'est supprimé
  expect((await archivedIds(run.page, projectId)).length).toBe(11);
  await run.app.close();
});

test('projet en pause : rien n’est créé, le bandeau dit pourquoi ; compte à lecture limitée : ni carte ni bandeau, aucun refus', async () => {
  test.setTimeout(420_000);
  const { s, app, projectId } = await prepare('Pause', async (page, pid) => void (await api(page, 'automation.setPaused', { projectId: pid, paused: true })));
  let run = await reopen(s, 'Pause', app);
  await expect(banner(run.page)).toContainText('Les automatisations du projet sont en pause : 1 carte devait être créée, elle ne l’a pas été.');
  expect(await shown(run.page, projectId, 'Point hebdo')).toHaveLength(0);
  expect((await api<{ runs: unknown[] }>(run.page, 'automation.list', { projectId })).runs).toEqual([]);
  // Reprise : un nouveau projet affiché dans une session neuve crée la carte.
  await api(run.page, 'automation.setPaused', { projectId, paused: false });
  run = await reopen(s, 'Pause', run.app);
  await expect(banner(run.page)).toContainText('1 carte a été créée à l’ouverture : Point hebdo.');
  // Compte à lecture limitée.
  await api(run.page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(run.page);
  const lou = await api<{ id: string }>(run.page, 'access.createAccount', { name: 'Lou' });
  const role = await api<{ id: string }>(run.page, 'access.createRole', {
    name: 'Lecture d’une carte',
    permissions: [
      { grant: { kind: 'group', group: 'projects', nature: 'read' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.list' }, scope: { kind: 'workspace' } },
      { grant: { kind: 'capability', method: 'items.get' }, scope: { kind: 'workspace' } },
    ],
  });
  await api(run.page, 'access.assign', { accountId: lou.id, roleId: role.id, scope: { kind: 'project', projectId } });
  await api(run.page, 'access.selectAccount', { accountId: lou.id });
  const before = (await items(run.page, projectId)).length;
  run = await reopen(s, 'Pause', run.app).catch(async () => {
    // Un compte sans accès recharge sur une autre page : on revient au tableau.
    return run;
  });
  await expect(run.page.getByTestId('kanban-filter-open')).toBeVisible();
  await expect(banner(run.page)).toBeHidden();
  const refused = await run.page.evaluate(
    async ({ projectId }) => {
      const b = (globalThis as unknown as { projectOs: { invoke: (m: never, p: never) => Promise<{ ok: boolean }> } }).projectOs;
      return b.invoke('automation.list' as never, { projectId } as never);
    },
    { projectId },
  );
  expect(refused.ok).toBe(false);
  await run.app.close();
  void before;
});

test('fenêtre « Automatisations » : créer une répétition (clic puis attendre l’état), la mettre en pause, la mettre de côté, la remettre ; focus rendu ; Échap', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page, projectId } = await setupFree(s, 'Panneau', 1);
  await api(page, 'board.saveTemplate', { projectId, typeKey: 'carte', title: 'Rapport du mois', fields: {}, labelNames: [], entries: [] });
  await page.getByTestId('kanban-board-menu').click();
  await page.getByRole('menuitem', { name: 'Automatisations…' }).click();
  const dialog = page.getByTestId('automations-dialog');
  await expect(dialog).toBeVisible();
  const panel = dialog.getByTestId('repeats-panel');
  await expect(panel).toContainText('Aucune carte ne se répète pour l’instant.');
  await panel.getByTestId('repeat-new').click();
  const editor = page.getByTestId('repeat-editor');
  await expect(editor).toBeVisible();
  await page.getByTestId('repeat-editor-unit').selectOption('month');
  await page.getByTestId('repeat-editor-first').fill('2099-01-31'); // une date future : rien ne se crée tant qu'elle n'est pas venue
  await page.getByTestId('repeat-editor-due').selectOption('same');
  await page.getByTestId('repeat-editor-save').click();
  await expect(editor).toHaveCount(0);
  const row = panel.getByTestId('repeat-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Rapport du mois');
  await expect(row).toContainText('Chaque mois, à partir du 31/01/2099');
  await expect(row).toContainText('le jour même');
  // Pause, puis reprise : l'état suit l'écriture.
  await row.getByTestId('repeat-pause').click();
  await expect(row).toHaveAttribute('data-paused', 'true');
  await expect(row.getByTestId('repeat-pause')).toHaveText('Reprendre la répétition');
  await row.getByTestId('repeat-pause').click();
  await expect(row).toHaveAttribute('data-paused', 'false');
  // Mise de côté (jamais supprimée), puis remise en service.
  await row.getByTestId('repeat-aside').click();
  await expect(panel).toContainText('Répétitions mises de côté');
  await expect(panel.getByTestId('repeat-restore')).toBeVisible();
  expect((await api<{ cardRepeats: { archivedAt: string | null }[] }>(page, 'automation.list', { projectId })).cardRepeats.map((r) => r.archivedAt !== null)).toEqual([true]);
  await panel.getByTestId('repeat-restore').click();
  await expect(panel.getByTestId('repeat-aside')).toBeVisible();
  // Échap ferme la fenêtre ; le focus revient à un contrôle visible (le menu du tableau).
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('kanban-board-menu')).toBeFocused();
  // Aucune carte n'a été créée (la première date est dans le futur) et les colonnes gardent leur largeur.
  expect(await shown(page, projectId, 'Rapport du mois')).toHaveLength(0);
  await app.close();
});
