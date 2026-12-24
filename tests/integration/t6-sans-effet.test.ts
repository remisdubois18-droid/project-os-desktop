/**
 * T6a — l'essai qui porte D-66 et D-69 pour les colonnes : « en aucun cas le Kanban fait avancer le projet ». Insérer, déplacer une colonne et
 * changer la colonne des cartes nouvelles (la première change) ne changent **aucun nombre du projet** : ni étape, ni avancement, ni retards
 * (tableau de bord, cockpit), ni rappels du projet, ni portefeuille, ni liste des projets, ni charge, ni dépendances, ni clôture. Le relevé complet
 * est pris avant et après ; il est identique à l'octet près, hors Journal (« dernière activité » peut citer le geste, sans titre ni nombre).
 * Replier est un état d'écran : il n'écrit rien, rien à relever côté données (voir `tests/e2e/t6-repli-colonnes.spec.ts` pour les nombres de l'écran).
 * Fichier `.ts`, aucun import d'un `.tsx`. Jumeau de `t4-sans-effet.test.ts`. Écrit dans la même passe que le code (écart dit au journal).
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { compareFreeColumns } from '../../src/core/domain/board';
import { followsStatusOf, needsIntake } from '../../src/core/domain/board-status';
import { planArrangement, runArrangement, type ArrangeAction } from '../../src/core/domain/board-arrange';
import { copyColumnName, rankAfterSource } from '../../src/core/domain/board-arrange';
import { planSort } from '../../src/core/domain/board-sort';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { computeReminders } from '../../src/core/reminders/compute';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const TODAY = '2026-10-29';
const VIEW = 'kanban';

/** Supprime récursivement les clés qui portent le Journal (dernière activité) : seul le Journal a le droit de bouger. */
function withoutActivity(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(withoutActivity);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'lastActivity').map(([k, x]) => [k, withoutActivity(x)]));
  return v;
}

async function world() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const libre = await app.call('projects.create', { name: 'Libre', methodKey: 'essai.libre' });
  const fixe = await app.call('projects.create', { name: 'À étapes', methodKey: 'builtin.simple' });
  const late = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'En retard', fields: { echeance: '2026-10-01' } }))!;
  const later = (await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'À venir', fields: { echeance: '2026-12-01' } }))!;
  await app.call('items.create', { projectId: libre.id, typeKey: 'action', title: 'Sans date' });
  const stepLate = (await app.call('items.create', { projectId: fixe.id, typeKey: 'action', title: 'Étape en retard', fields: { echeance: '2026-10-02' } }))!;
  await app.call('items.create', { projectId: fixe.id, typeKey: 'action', title: 'Étape', fields: { echeance: '2026-11-15' } });
  await app.call('links.create', { projectId: libre.id, fromId: later.id, toId: late.id, kind: 'depends_on' }).catch(() => undefined);
  await app.call('board.setDone', { itemId: later.id, done: true });
  return { app, libre, fixe, late, later, stepLate };
}

/** Tout ce que le projet calcule, hors Journal. */
async function survey(app: BackendApp, ids: string[], stripRank = false) {
  const out: Record<string, unknown> = {};
  out.projects = withoutActivity(await app.call('projects.list', {}));
  out.overview = withoutActivity(await app.call('portfolio.overview', { today: TODAY }));
  out.dependencies = await app.call('portfolio.dependencies', { today: TODAY });
  out.sharedWorkload = await app.call('portfolio.workload', { period: 'week' });
  const reminderProjects = [];
  for (const id of ids) {
    const detail = await app.call('projects.get', { id });
    const listed = await app.call('items.list', { projectId: id, includeDeleted: true });
    // Un tri écrit les rangs des cartes (et eux seuls) : pour lui, le relevé compare tout le reste.
    const items = stripRank ? listed.map(({ rank: _rank, ...rest }) => rest as typeof listed[number]) : listed;
    const definition = detail.method.definition;
    out[`project:${id}`] = detail.project;
    out[`items:${id}`] = items;
    out[`cockpit:${id}`] = computeCockpit(definition, items, TODAY);
    out[`workload:${id}`] = await app.call('finance.workload', { projectId: id });
    out[`closure:${id}`] = await app.call('projects.closureOverview', { id });
    out[`done:${id}`] = (await app.call('board.getDone', { projectId: id })).done.map((d) => d.itemId);
    reminderProjects.push({ id, name: detail.project.name, definition, items });
  }
  out.reminders = computeReminders(reminderProjects, TODAY);
  return JSON.stringify(out);
}

async function arrange(app: BackendApp, projectId: string, action: ArrangeAction) {
  const s = await app.call('board.get', { projectId, viewKey: VIEW });
  const arch = await app.call('board.getArchive', { projectId, viewKey: VIEW });
  const known = new Set(s.columns.map((c) => c.id));
  // Même règle que l'écran (`KanbanView`, `unplacedIds`) : en mode « Oui » (D-321 : sans réponse), seules les cartes sans colonne-statut
  // visible ni rangement valable vont à la colonne des cartes nouvelles.
  const raw = new Map(s.placements.map((p) => [p.itemId, p.columnId]));
  const layout = s.statusColumns && followsStatusOf(s.statusChoice) ? { follows: true, statusColumns: s.statusColumns, archivedStatusColumns: [], initialState: null, visibleIds: known, knownIds: known } : null;
  const unplaced = (await app.call('items.list', { projectId }))
    .filter((i) => (layout ? needsIntake({ ...layout, raw: raw.get(i.id), state: i.state }) : !known.has(raw.get(i.id) ?? '')))
    .map((i) => i.id)
    .sort();
  const plan = planArrangement({ all: s.columns, visible: s.columns, chosen: arch.intakeColumnId, unplaced, action });
  if (!plan.ok) throw new Error(plan.message);
  const ran = await runArrangement(
    {
      intake: async (columnId, previousId, cardIds) => void (await app.call('board.setIntakeColumn', { projectId, viewKey: VIEW, columnId, previousId, cardIds })),
      rank: async (id, rank) => void (await app.call('board.updateColumn', { projectId, id, rank })),
      create: async (label, rank) => {
        const before = new Set(s.columns.map((c) => c.id));
        const next = await app.call('board.createColumn', { projectId, viewKey: VIEW, label, rank });
        return next.columns.find((c) => !before.has(c.id))!.id;
      },
    },
    plan.steps,
  );
  expect(ran).toEqual({ ok: true });
}

describe('insérer et déplacer une colonne ne change aucun nombre du projet (D-66, D-69)', () => {
  it('relevé avant et après insertion, déplacement et première colonne qui change : identique à l’octet près', async () => {
    const { app, libre, fixe } = await world();
    const ids = [libre.id, fixe.id];
    for (const projectId of ids) {
      if ((await app.call('board.get', { projectId, viewKey: VIEW })).columns.length === 0) await app.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }, { label: 'C', rank: '00000003V' }] });
    }
    const before = await survey(app, ids);
    expect(before.length).toBeGreaterThan(2000);
    for (const projectId of ids) {
      const cols = (await app.call('board.get', { projectId, viewKey: VIEW })).columns.sort(compareFreeColumns);
      await arrange(app, projectId, { kind: 'insert', label: 'Insérée à gauche', anchorId: cols[0]!.id, side: 'before' });
      expect(await survey(app, ids)).toBe(before);
      const now = (await app.call('board.get', { projectId, viewKey: VIEW })).columns.sort(compareFreeColumns);
      await arrange(app, projectId, { kind: 'move', id: now[now.length - 1]!.id, anchorId: now[0]!.id, side: 'before' });
      expect(await survey(app, ids)).toBe(before);
      await arrange(app, projectId, { kind: 'move', id: now[0]!.id, anchorId: now[now.length - 1]!.id, side: 'after' });
      expect(await survey(app, ids)).toBe(before);
    }
  }, 120_000);

  it('les cartes ne bougent pas : items.list identique, aucune étape écrite, le Journal ne cite ni titre ni nombre de cartes', async () => {
    const { app, libre } = await world();
    await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }] });
    const list = async () => app.call('items.list', { projectId: libre.id });
    const rows = () => app.requireSession().db.all<Record<string, unknown>>('SELECT * FROM items ORDER BY id');
    const [l0, r0] = [await list(), rows()];
    const cols = (await app.call('board.get', { projectId: libre.id, viewKey: VIEW })).columns.sort(compareFreeColumns);
    await arrange(app, libre.id, { kind: 'insert', label: 'Entre', anchorId: cols[0]!.id, side: 'before' });
    await arrange(app, libre.id, { kind: 'move', id: cols[1]!.id, anchorId: cols[0]!.id, side: 'before' });
    expect(await list()).toEqual(l0);
    expect(rows()).toEqual(r0);
    const events = (await app.call('history.list', { projectId: libre.id, limit: 100 })).filter((e) => /^board\.(column|intake)/.test(e.action));
    expect(events.length).toBeGreaterThan(0);
    const text = JSON.stringify(events);
    for (const secret of ['En retard', 'À venir', 'Sans date']) expect(text).not.toContain(secret);
  }, 120_000);

  it('les lignes du Journal d’un déplacement ou du réglage de la colonne des cartes nouvelles ne citent ni titre ni nombre de cartes (ce que lirait un compte à lecture limitée)', async () => {
    const { app, libre } = await world();
    await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }] });
    const cols = (await app.call('board.get', { projectId: libre.id, viewKey: VIEW })).columns.sort(compareFreeColumns);
    await arrange(app, libre.id, { kind: 'move', id: cols[1]!.id, anchorId: cols[0]!.id, side: 'before' });
    const lines = (await app.call('history.list', { projectId: libre.id, limit: 100 })).filter((e) => /^board\.(columnMoved|intakeSet)$/.test(e.action));
    for (const l of lines) expect(JSON.stringify(l)).not.toMatch(/\d+ cartes?|En retard|À venir|Sans date/);
  }, 120_000);
});

describe('trier une colonne ne change aucun nombre du projet (D-66, D-69)', () => {
  it('relevé avant et après un tri (puis son annulation) : identique à l’octet près hors rangs ; l’export de la vue contient toutes les cartes', async () => {
    const { app, libre, fixe } = await world();
    const ids = [libre.id, fixe.id];
    for (const projectId of ids) await app.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }] });
    const before = await survey(app, ids, true);
    const exportRows = async (projectId: string, name: string) => (await app.call('documents.exportView', { projectId, viewKey: VIEW, format: 'csv', targetPath: join(env.root, `${name}.csv`) })).rows;
    const rowsBefore = [await exportRows(libre.id, 'avant-libre'), await exportRows(fixe.id, 'avant-fixe')];
    for (const projectId of ids) {
      const first = (await app.call('board.get', { projectId, viewKey: VIEW })).columns.sort(compareFreeColumns)[0]!;
      const items = await app.call('items.list', { projectId });
      const cards = items.map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, rank: i.rank, createdAt: i.createdAt, due: typeof i.fields.echeance === 'string' ? i.fields.echeance : null }));
      const plan = planSort(cards, 'title');
      if (!plan.ok || plan.same) throw new Error('un tri attendu');
      await app.call('board.sortColumn', { projectId, viewKey: VIEW, columnId: first.id, criterion: 'title', cards: plan.cards });
      expect(await survey(app, ids, true)).toBe(before);
      await app.call('board.sortColumn', { projectId, viewKey: VIEW, columnId: first.id, criterion: 'restore', cards: plan.before.map((b, i) => ({ itemId: b.itemId, rank: plan.cards.map((c) => c.rank)[i]! })) });
      expect(await survey(app, ids, true)).toBe(before);
    }
    expect([await exportRows(libre.id, 'apres-libre'), await exportRows(fixe.id, 'apres-fixe')]).toEqual(rowsBefore);
  }, 120_000);

  it('les lignes du Journal d’un tri ne citent ni titre, ni nombre de cartes, ni échéance (ce que lirait un compte à lecture limitée)', async () => {
    const { app, libre } = await world();
    await app.call('board.createColumns', { projectId: libre.id, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }] });
    const first = (await app.call('board.get', { projectId: libre.id, viewKey: VIEW })).columns.sort(compareFreeColumns)[0]!;
    const items = await app.call('items.list', { projectId: libre.id });
    const plan = planSort(items.map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, rank: i.rank, createdAt: i.createdAt, due: typeof i.fields.echeance === 'string' ? i.fields.echeance : null })), 'title');
    if (!plan.ok || plan.same) throw new Error('un tri attendu');
    await app.call('board.sortColumn', { projectId: libre.id, viewKey: VIEW, columnId: first.id, criterion: 'title', cards: plan.cards });
    const lines = (await app.call('history.list', { projectId: libre.id, limit: 100 })).filter((e) => e.action === 'board.columnSorted');
    expect(lines).toHaveLength(1);
    expect(JSON.stringify(lines[0]!.data)).not.toMatch(/\d+ cartes?|En retard|À venir|Sans date|2026-/);
    expect(JSON.stringify(lines[0]!.data)).toContain('« A »');
  }, 120_000);
});

describe('copier une colonne (sans cartes) ne change aucun nombre du projet (D-66, D-69)', () => {
  it('relevé avant et après : identique à l’octet près ; les cartes ne bougent pas ; le Journal cite les deux noms sans nombre ni titre', async () => {
    const { app, libre, fixe } = await world();
    const ids = [libre.id, fixe.id];
    for (const projectId of ids) await app.call('board.createColumns', { projectId, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }] });
    const before = await survey(app, ids);
    for (const projectId of ids) {
      const board = await app.call('board.get', { projectId, viewKey: VIEW });
      const first = [...board.columns].sort(compareFreeColumns)[0]!;
      const rank = rankAfterSource(board.columns, first.id);
      if (!rank.ok) throw new Error(rank.message);
      await app.call('board.copyColumn', { projectId, viewKey: VIEW, sourceId: first.id, label: copyColumnName(first.label), rank: rank.rank });
      expect(await survey(app, ids)).toBe(before);
    }
    const lines = (await app.call('history.list', { projectId: libre.id, limit: 100 })).filter((e) => e.action === 'board.columnCopied');
    expect(lines).toHaveLength(1);
    expect(JSON.stringify(lines[0]!.data)).toBe(JSON.stringify({ summary: 'Colonne « A » copiée sous le nom « Copie de A »' }));
  }, 120_000);
});
