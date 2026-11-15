/**
 * T11b — l'échéance qui se répète, à la souris réelle et au clavier (UC-16 partiel, UC-37, UC-42). Décision du propriétaire (D-112, modifiée) : la carte
 * cochée « Terminé » est rangée TELLE QUELLE (consultable, restaurable, jamais supprimée) et UNE SEULE carte propre reste sur le tableau ; « Mois précédents »
 * ouvre les occurrences rangées en lecture ; « Annuler » reste affiché. La case « Terminé » et la case « Répéter l'échéance » se **cliquent** puis on
 * **attend l'état** (jamais `check()` ni `uncheck()`, L4). **Aucune affirmation ne dépend du jour** : la carte part d'une échéance fixe ancienne (15 janvier 2020) ;
 * on n'affirme que ce qui est vrai quel que soit le jour (la nouvelle échéance est un 15, aujourd'hui ou après, plusieurs périodes sont sautées).
 * Essai écrit dans la même passe que le code (écart dit au journal de la fiche).
 */
import { expect, test, type Page } from '@playwright/test';
import { launch, sandbox, sansCodeSurCePoste } from './app';
import { api, setupFree } from './helpers/t6-colonnes';

interface Item {
  id: string;
  title: string;
  rev: number;
  fields: Record<string, unknown>;
}
const todayIso = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const items = (page: Page, projectId: string) => api<Item[]>(page, 'items.list', { projectId });
const archivedIds = async (page: Page, projectId: string) => (await api<{ cards: { itemId: string }[] }>(page, 'board.getArchive', { projectId, viewKey: 'kanban' })).cards.map((c) => c.itemId);
const shownTitles = async (page: Page, projectId: string, title: string) => {
  const archived = new Set(await archivedIds(page, projectId));
  return (await items(page, projectId)).filter((i) => i.title === title && !archived.has(i.id));
};
const card = (page: Page, title: string) => page.locator('.kanban-card', { hasText: title });

async function prepare(name: string) {
  const s = sandbox();
  const w = await setupFree(s, name, 2);
  const first = (await items(w.page, w.projectId)).find((i) => i.title === 'Carte 1')!;
  await api(w.page, 'items.update', { id: first.id, rev: first.rev, fields: { echeance: '2020-01-15', debut: '2020-01-10' } });
  await api(w.page, 'comment.add', { itemId: first.id, text: 'Fait en retard, voir le rapport' });
  return { s, ...w, first };
}

async function openFiche(page: Page, title: string) {
  await card(page, title).locator('.kanban-card-open').click();
  const section = page.getByTestId('due-repeat');
  await expect(section).toBeVisible();
  return section;
}

test('régler la répétition (clic puis attendre l’état), cocher « Terminé » : l’occurrence est rangée telle quelle, une seule carte propre reste ; Annuler ; relancer, retrouver', async () => {
  test.setTimeout(420_000);
  const { s, app, page, projectId, first } = await prepare('Échéance');
  let { app: running, page: view } = { app, page };
  const section = await openFiche(view, 'Carte 1');
  const toggle = section.getByTestId('due-repeat-toggle');
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked(); // la case suit l'écriture au serveur : on attend l'état
  await expect(section.getByTestId('due-repeat-summary')).toHaveText('Chaque mois (le 15)');
  await expect(section).toContainText('Mois précédents (0)');
  await view.keyboard.press('Escape');
  await expect(section).toHaveCount(0);
  // Cocher « Terminé » sur la carte du tableau : cliquer, puis attendre.
  await card(view, 'Carte 1').getByTestId('kanban-done-box').click();
  const layer = view.getByTestId('due-repeat-layer');
  const message = layer.getByTestId('automation-message-text');
  await expect(message).toContainText('Occurrence rangée telle quelle. Échéance avancée au');
  await expect(message).toContainText('passées ont été sautées'); // départ en 2020 : plusieurs périodes
  await expect(layer.getByRole('status')).toBeVisible();
  // Une seule carte « Carte 1 » sur le tableau, l'ancienne est rangée (archive, jamais supprimée).
  await expect(card(view, 'Carte 1')).toHaveCount(1);
  const shown = await shownTitles(view, projectId, 'Carte 1');
  expect(shown).toHaveLength(1);
  expect(shown[0]!.id).not.toBe(first.id);
  expect(await archivedIds(view, projectId)).toEqual([first.id]);
  const old = (await items(view, projectId)).find((i) => i.id === first.id)!;
  expect(old.fields.echeance).toBe('2020-01-15'); // l'occurrence est rangée TELLE QUELLE
  expect((await api<{ count: number }>(view, 'comment.list', { itemId: first.id })).count).toBe(1);
  // La carte propre : un 15, aujourd'hui ou après ; commentaires vides ; le début garde le même écart (5 jours).
  const next = shown[0]!;
  const due = next.fields.echeance as string;
  expect(due >= todayIso()).toBe(true);
  expect(due.endsWith('-15')).toBe(true);
  const gap = (Date.parse(due) - Date.parse(next.fields.debut as string)) / 86_400_000;
  expect(gap).toBe(5);
  expect((await api<{ count: number }>(view, 'comment.list', { itemId: next.id })).count).toBe(0);
  // « Annuler » juste après : la carte rangée revient, la carte propre est rangée à son tour ; la série revient.
  await layer.getByTestId('automation-undo').click();
  await expect(message).toContainText('Avance annulée');
  await expect.poll(async () => archivedIds(view, projectId)).toEqual([next.id]);
  await expect(card(view, 'Carte 1')).toHaveCount(1);
  const st = await api<{ runs: { status: string; sourceKind: string }[]; dueRepeats: { cardId: string }[] }>(view, 'automation.list', { projectId });
  expect(st.runs.map((r) => [r.sourceKind, r.status])).toEqual([['due', 'undone']]);
  expect(st.dueRepeats[0]!.cardId).toBe(first.id);
  // Relancer : la répétition est retrouvée.
  await running.close();
  ({ app: running, page: view } = await launch(s));
  const again = await api<{ dueRepeats: { cardId: string; unit: string; every: number }[]; dueOccurrences: { undone: boolean }[] }>(view, 'automation.list', { projectId });
  expect(again.dueRepeats).toEqual([expect.objectContaining({ cardId: first.id, unit: 'month', every: 1 })]);
  expect(again.dueOccurrences.map((o) => o.undone)).toEqual([true]);
  await running.close();
});

test('« Mois précédents » : après relance, l’occurrence rangée se lit (commentaire gardé) ; Échap rend le focus au lien', async () => {
  test.setTimeout(420_000);
  const { s, app, page, projectId, first } = await prepare('Mois');
  // Régler la répétition au clavier (Espace sur la case).
  let section = await openFiche(page, 'Carte 1');
  await section.getByTestId('due-repeat-toggle').focus();
  await page.keyboard.press('Space');
  await expect(section.getByTestId('due-repeat-toggle')).toBeChecked();
  await page.keyboard.press('Escape');
  await card(page, 'Carte 1').getByTestId('kanban-done-box').click();
  await expect(page.getByTestId('due-repeat-layer').getByTestId('automation-message-text')).toContainText('Échéance avancée au');
  await expect.poll(async () => (await shownTitles(page, projectId, 'Carte 1')).length).toBe(1);
  const nextId = (await shownTitles(page, projectId, 'Carte 1'))[0]!.id;
  expect(await archivedIds(page, projectId)).toEqual([first.id]);
  await app.close();
  const relaunched = await launch(s);
  const view = relaunched.page;
  await view.locator('.sidebar-sub').getByRole('button', { name: 'Mois' }).click();
  await view.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(card(view, 'Carte 1')).toHaveCount(1);
  section = await openFiche(view, 'Carte 1');
  const link = section.getByTestId('due-repeat-previous');
  await expect(link).toHaveText('Mois précédents (1)');
  await link.click();
  const dialog = view.getByTestId('due-occurrences');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByTestId('due-occurrence')).toHaveCount(1);
  await dialog.getByRole('button', { name: /^Lire/ }).click();
  await expect(dialog.getByTestId('due-occurrence-body')).toContainText('Fait en retard, voir le rapport');
  await expect(dialog.getByTestId('due-occurrence-body')).toContainText('Carte 1');
  await view.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(link).toBeFocused();
  expect((await shownTitles(view, projectId, 'Carte 1'))[0]!.id).toBe(nextId);
  await relaunched.app.close();
});

test('pause du projet : cocher « Terminé » n’avance rien, la case se coche normalement, le message le dit ; compte à lecture limitée : ni section ni avance', async () => {
  test.setTimeout(420_000);
  const { app, page, projectId, first } = await prepare('Pause');
  await api(page, 'automation.setDueRepeat', { projectId, itemId: first.id, rule: { unit: 'month', every: 1, anchorDay: 15 } });
  await api(page, 'automation.setPaused', { projectId, paused: true });
  const before = (await items(page, projectId)).length;
  await card(page, 'Carte 1').getByTestId('kanban-done-box').click();
  await expect.poll(async () => (await api<{ done: { itemId: string }[] }>(page, 'board.getDone', { projectId })).done.map((d) => d.itemId)).toEqual([first.id]);
  await expect(page.getByTestId('due-repeat-layer').getByTestId('automation-message-text')).toContainText('pause');
  expect((await items(page, projectId)).length).toBe(before);
  expect(await archivedIds(page, projectId)).toEqual([]);
  expect((await api<{ runs: unknown[] }>(page, 'automation.list', { projectId })).runs).toEqual([]);
  // Compte à lecture limitée : ni la section ni les répétitions (appel à la main refusé en entier).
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
  await page.locator('.sidebar-sub').getByRole('button', { name: 'Pause' }).click();
  await page.getByRole('tablist', { name: 'Rubriques du projet' }).getByRole('tab', { name: 'Kanban', exact: true }).click();
  await expect(page.getByTestId('kanban-filter-open')).toBeVisible();
  await expect(page.getByTestId('due-repeat')).toHaveCount(0);
  const refused = await page.evaluate(
    async ({ projectId, itemId }) => {
      const b = (globalThis as unknown as { projectOs: { invoke: (m: never, p: never) => Promise<{ ok: boolean; error?: { code: string } }> } }).projectOs;
      return b.invoke('automation.setDueRepeat' as never, { projectId, itemId, rule: null } as never);
    },
    { projectId, itemId: first.id },
  );
  expect(refused.ok).toBe(false);
  await app.close();
});
