/**
 * T6a (point 4 de la fiche, UC-16, UC-42) : quand la première colonne visible change, l'ancienne première reste la colonne des cartes
 * nouvelles si personne n'a rien choisi, et les cartes sans rangement restent où elles étaient. Les écritures sont celles de
 * `planArrangement`, jouées sur l'API réelle (aucune méthode neuve). Constat qui fonde le plan : `board.setIntakeColumn` sur la colonne qui
 * reçoit déjà les cartes ne fait RIEN (la garde « déjà la colonne d'accueil »), d'où le passage par une autre colonne visible.
 */
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { PosError } from '../../src/core/contracts/errors';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { compareFreeColumns } from '../../src/core/domain/board';
import { planArrangement, runArrangement, type ArrangeAction, type ArrangeApi } from '../../src/core/domain/board-arrange';
import { visibleColumns } from '../../src/core/domain/board-archive';
import { replayAsOldPost } from './t4-poste-ancien';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
afterEach(() => env?.cleanup());
const VIEW = 'kanban';

async function rejected(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code, (e as PosError).message).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Essai' });
  const draft = await app.call('methods.createDraft', { from: { key: 'builtin.blank', version: '1.0.0' }, key: 'essai.libre', name: 'Essai libre' });
  const def = structuredClone(draft.definition) as MethodDefinition;
  delete (def.objectTypes[0] as { workflow?: string }).workflow;
  def.workflows = [];
  await app.call('methods.updateDraft', { key: 'essai.libre', version: draft.version, definition: def });
  await app.call('methods.publish', { key: 'essai.libre', version: draft.version });
  const project = await app.call('projects.create', { name: 'Tableau libre', methodKey: 'essai.libre' });
  const made = await app.call('board.createColumns', { projectId: project.id, viewKey: VIEW, columns: [{ label: 'A', rank: '00000001V' }, { label: 'B', rank: '00000002V' }, { label: 'C', rank: '00000003V' }] });
  const [a, b, c] = made.columns.map((x) => x.id);
  // Deux cartes sans rangement (créées hors du tableau) et une carte rangée dans C.
  const cards = [await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Libre 1' }), await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Libre 2' })];
  const placed = await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Rangée' });
  await app.call('board.placeCard', { itemId: placed!.id, viewKey: VIEW, columnId: c! });
  return { app, project, a: a!, b: b!, c: c!, free: cards.map((x) => x!.id), placed: placed!.id };
}
type World = Awaited<ReturnType<typeof setup>>;

const state = async (w: World) => w.app.call('board.get', { projectId: w.project.id, viewKey: VIEW });
const archiveState = (w: World) => w.app.call('board.getArchive', { projectId: w.project.id, viewKey: VIEW });
const apiOf = (w: World): ArrangeApi => ({
  intake: async (columnId, previousId, cardIds) => void (await w.app.call('board.setIntakeColumn', { projectId: w.project.id, viewKey: VIEW, columnId, previousId, cardIds })),
  rank: async (id, rank) => void (await w.app.call('board.updateColumn', { projectId: w.project.id, id, rank })),
  create: async (label, rank) => {
    const before = new Set((await state(w)).columns.map((c) => c.id));
    const after = await w.app.call('board.createColumn', { projectId: w.project.id, viewKey: VIEW, label, rank });
    return after.columns.find((c) => !before.has(c.id))!.id;
  },
});

/** L'écran : colonnes visibles, choix, cartes sans rangement ; puis le plan et son exécution. */
async function arrange(w: World, action: ArrangeAction) {
  const s = await state(w);
  const arch = await archiveState(w);
  const hidden = new Set(arch.columns.map((c) => c.columnId));
  const known = new Set(s.columns.map((c) => c.id));
  const placed = new Set(s.placements.filter((p) => known.has(p.columnId)).map((p) => p.itemId));
  const items = (await w.app.call('items.list', { projectId: w.project.id })) as { id: string }[];
  const unplaced = items.map((i) => i.id).filter((id) => !placed.has(id)).sort();
  const plan = planArrangement({ all: s.columns, visible: visibleColumns(s.columns, hidden), chosen: arch.intakeColumnId, unplaced, action });
  if (!plan.ok) throw new Error(plan.message);
  const ran = await runArrangement(apiOf(w), plan.steps);
  return { plan, ran };
}
/** Où l'écran range chaque carte : même règle que `freeBoardColumns`. */
async function layout(w: World): Promise<Record<string, string>> {
  const s = await state(w);
  const arch = await archiveState(w);
  const hidden = new Set(arch.columns.map((c) => c.columnId));
  const visible = visibleColumns(s.columns, hidden).sort(compareFreeColumns);
  const intake = arch.intakeColumnId && visible.some((c) => c.id === arch.intakeColumnId) ? arch.intakeColumnId : visible[0]!.id;
  const items = (await w.app.call('items.list', { projectId: w.project.id })) as { id: string; title: string }[];
  const placed = new Map(s.placements.map((p) => [p.itemId, p.columnId]));
  const out: Record<string, string> = {};
  for (const i of items) {
    const at = placed.get(i.id);
    out[i.title] = visible.some((c) => c.id === at) ? s.columns.find((c) => c.id === at)!.label : s.columns.find((c) => c.id === intake)!.label;
  }
  return out;
}
const order = async (w: World) => (await state(w)).columns.sort(compareFreeColumns).map((c) => c.label);
const BEFORE = { 'Libre 1': 'A', 'Libre 2': 'A', Rangée: 'C' };

describe('T6a : constat — choisir comme colonne d’accueil la colonne qui l’est déjà ne fait rien', () => {
  it('board.setIntakeColumn(première, précédente = première) n’écrit aucune ligne, ni aucun rangement', async () => {
    const w = await setup();
    await w.app.call('board.setIntakeColumn', { projectId: w.project.id, viewKey: VIEW, columnId: w.a, previousId: w.a, cardIds: w.free.sort() });
    expect((await archiveState(w)).intakeColumnId).toBeNull();
    expect((await state(w)).placements.map((p) => p.itemId)).toEqual([w.placed]);
  });
});

describe('T6a : la première colonne visible change, sans choix préalable', () => {
  it('insertion à gauche de la première : les cartes sans rangement restent dans l’ancienne première, qui reste celle des cartes nouvelles', async () => {
    const w = await setup();
    expect(await layout(w)).toEqual(BEFORE);
    const { plan, ran } = await arrange(w, { kind: 'insert', label: 'Idées', anchorId: w.a, side: 'before' });
    expect(ran).toEqual({ ok: true });
    expect(plan.keep).toBe(w.a);
    expect(await order(w)).toEqual(['Idées', 'A', 'B', 'C']);
    expect(await layout(w)).toEqual(BEFORE);
    expect((await archiveState(w)).intakeColumnId).toBe(w.a);
  });
  it('glisser une colonne en tête, ou déplacer à gauche une colonne qui devient première', async () => {
    const w = await setup();
    const { ran } = await arrange(w, { kind: 'move', id: w.c, anchorId: w.a, side: 'before' });
    expect(ran).toEqual({ ok: true });
    expect(await order(w)).toEqual(['C', 'A', 'B']);
    expect(await layout(w)).toEqual(BEFORE);
    expect((await archiveState(w)).intakeColumnId).toBe(w.a);
  });
  it('déplacer à droite la première colonne, ou la glisser ailleurs', async () => {
    const w = await setup();
    await arrange(w, { kind: 'move', id: w.a, anchorId: w.b, side: 'after' });
    expect(await order(w)).toEqual(['B', 'A', 'C']);
    expect(await layout(w)).toEqual(BEFORE);
    expect((await archiveState(w)).intakeColumnId).toBe(w.a);
    const w2 = await setup();
    await arrange(w2, { kind: 'move', id: w2.a, anchorId: w2.c, side: 'after' });
    expect(await order(w2)).toEqual(['B', 'C', 'A']);
    expect(await layout(w2)).toEqual(BEFORE);
  });
  it('tableau d’une seule colonne : l’insertion à gauche passe par la droite, la colonne finit à gauche, les cartes restent', async () => {
    const w = await setup();
    // Une seule colonne visible : B et C sont archivées.
    for (const id of [w.b, w.c]) await w.app.call('board.archiveColumn', { projectId: w.project.id, viewKey: VIEW, id }).catch(() => undefined);
    const arch = await archiveState(w);
    const visibleNow = (await state(w)).columns.filter((c) => !arch.columns.some((x) => x.columnId === c.id));
    // C porte une carte rangée : elle est archivée avec sa colonne ; il reste A seule.
    expect(visibleNow.map((c) => c.label)).toEqual(['A']);
    const { plan, ran } = await arrange(w, { kind: 'insert', label: 'Idées', anchorId: w.a, side: 'before' });
    expect(ran).toEqual({ ok: true });
    expect(plan.steps.map((s) => s.kind)).toEqual(['create', 'intake', 'intake', 'rank']);
    const after = await state(w);
    const idees = after.columns.find((c) => c.label === 'Idées')!;
    expect(compareFreeColumns(idees, after.columns.find((c) => c.id === w.a)!)).toBeLessThan(0);
    expect((await archiveState(w)).intakeColumnId).toBe(w.a);
    expect((await layout(w))['Libre 1']).toBe('A');
  });
});

describe('T6a : cas où rien ne doit changer', () => {
  it('la première ne change pas : une seule écriture, aucun réglage de la colonne des cartes nouvelles', async () => {
    const w = await setup();
    const { plan } = await arrange(w, { kind: 'insert', label: 'Entre', anchorId: w.a, side: 'after' });
    expect(plan.steps.map((s) => s.kind)).toEqual(['create']);
    expect((await archiveState(w)).intakeColumnId).toBeNull();
    expect(await layout(w)).toEqual(BEFORE);
  });
  it('avec un choix préalable, il n’est pas touché', async () => {
    const w = await setup();
    await w.app.call('board.setIntakeColumn', { projectId: w.project.id, viewKey: VIEW, columnId: w.b, previousId: w.a, cardIds: w.free.sort() });
    const { plan } = await arrange(w, { kind: 'move', id: w.c, anchorId: w.a, side: 'before' });
    expect(plan.keep).toBeNull();
    expect(plan.steps.map((s) => s.kind)).toEqual(['rank']);
    expect((await archiveState(w)).intakeColumnId).toBe(w.b);
    expect((await layout(w))['Libre 1']).toBe('A'); // rangée dans A par le choix de B
  });
});

describe('T6a : ordre d’écriture et rejeu partiel', () => {
  it('le réglage vient avant le déplacement : si le déplacement est refusé, les cartes sont restées où elles étaient', async () => {
    const w = await setup();
    const api = apiOf(w);
    const failing: ArrangeApi = { ...api, rank: async () => { throw new PosError('VALIDATION', 'Refusé.'); } };
    const s = await state(w);
    const plan = planArrangement({ all: s.columns, visible: s.columns, chosen: null, unplaced: w.free.sort(), action: { kind: 'move', id: w.c, anchorId: w.a, side: 'before' } });
    if (!plan.ok) throw new Error(plan.message);
    const ran = await runArrangement(failing, plan.steps);
    expect(ran).toMatchObject({ ok: false, done: 2 });
    expect(await order(w)).toEqual(['A', 'B', 'C']);
    expect(await layout(w)).toEqual(BEFORE);
    expect((await archiveState(w)).intakeColumnId).toBe(w.a); // seule trace : un choix explicite, dit à la personne
  });
  it('rejeu partiel chez un second poste : le réglage reçu seul ne change rien à l’écran ; le déplacement reçu seul déplace les cartes sans rangement (limite écrite)', async () => {
    const w = await setup();
    // Réglage seul (chez un poste qui rejoue) : mêmes cartes, mêmes colonnes.
    await replayAsOldPost(w.app, 'board.setIntakeColumn', { projectId: w.project.id, viewKey: VIEW, columnId: w.b, previousId: w.a, cardIds: w.free.sort() });
    await replayAsOldPost(w.app, 'board.setIntakeColumn', { projectId: w.project.id, viewKey: VIEW, columnId: w.a, previousId: w.b, cardIds: [] });
    expect(await layout(w)).toEqual(BEFORE);
    // Déplacement reçu seul, sans le réglage : l'ancienne première n'est plus première et rien ne la garde.
    const w2 = await setup();
    await replayAsOldPost(w2.app, 'board.updateColumn', { projectId: w2.project.id, id: w2.c, rank: '00000000V' });
    expect(await order(w2)).toEqual(['C', 'A', 'B']);
    expect((await layout(w2))['Libre 1']).toBe('C');
  });
});

describe('T6a : droits', () => {
  it('le droit de board.setIntakeColumn est celui de board.updateColumn (groupe « projects »)', async () => {
    const { CAPABILITY_PRECISIONS } = await import('../../src/core/access/catalog');
    const a = CAPABILITY_PRECISIONS['board.setIntakeColumn'];
    const b = CAPABILITY_PRECISIONS['board.updateColumn'];
    expect(a).toBeDefined();
    expect({ group: a!.group, nature: a!.nature }).toEqual({ group: b!.group, nature: b!.nature });
    expect(a!.group).toBe('projects');
  });
});
