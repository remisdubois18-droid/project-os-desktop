/** Annuler un déplacement (D-605), sur l'API réelle : statut, place et valeurs remis ensemble, ou rien si la carte a changé depuis. */
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mergeChanges, planAxisChange, type AxisChange, type AxisContext } from '../../src/core/domain/board-axes';
import type { Item } from '../../src/core/contracts/entities';
import { PosError } from '../../src/core/contracts/errors';
import type { CallFn } from '../../src/renderer/api/atomic';
import { groupWrite, invertChanges, undoMove, untouchedSince, type DoneMove } from '../../src/renderer/features/projects/views/move-undo';
import { methodeIncident } from '../fixtures/champs-sous-condition';
import { testEnv, type TestEnv } from '../helpers/backend';
import { lotOf } from '../helpers/lot-ecran';

let env: TestEnv | undefined;
afterEach(() => {
  vi.useRealTimers();
  env?.cleanup();
  env = undefined;
});

const VIEW = 'kanban';

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Équipe' });
  const project = await app.call('projects.create', { name: 'Nouveau site', methodKey: 'builtin.simple' });
  const card = (await app.call('items.create', { projectId: project.id, typeKey: 'action', title: 'Préparer la maquette' }))!;
  const at = { projectId: project.id, viewKey: VIEW };
  const { columns } = await app.call('board.get', at);
  const call = app.call.bind(app) as unknown as CallFn;
  const batch = async <T>(fn: (c: CallFn) => Promise<T>): Promise<T> => fn(call);
  const column = (label: string) => columns.find((c) => c.label === label)!;
  const placed = async () => (await app.call('board.get', at)).placements.find((p) => p.itemId === card.id)?.columnId ?? null;
  const go = async (item: Item, to: string) => app.call('items.transition', { id: item.id, rev: item.rev, to });
  const move = (item: Item, more: Partial<DoneMove> = {}): DoneMove => ({ viewKey: VIEW, item, rawColumn: null, fromColumn: { key: column('À faire').id, label: 'À faire' }, toColumn: null, rank: null, state: null, changes: [], ...more });
  return { app, project, card, column, placed, go, move, undo: (m: DoneMove) => undoMove(m, batch) };
}
async function refusal(p: Promise<unknown>): Promise<string> {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(PosError);
  return (e as PosError).code;
}

describe('items.undoTransition', () => {
  it('remet le statut d’avant et le dit au Journal', async () => {
    const { app, project, card, go } = await setup();
    const done = await go(await go(card, 'en_cours'), 'terminee');
    const back = await app.call('items.undoTransition', { id: card.id, rev: done.rev });
    expect(back.state).toBe('en_cours');
    const last = (await app.call('history.list', { projectId: project.id, limit: 300 })).filter((e) => e.entityId === card.id).sort((a, b) => b.seq - a.seq)[0];
    expect(last).toMatchObject({ action: 'transitioned', changes: [{ field: 'state', before: 'terminee', after: 'en_cours' }], data: { undo: true } });
    // Le geste d'avant s'annule à son tour, puis il n'y a plus rien.
    const start = await app.call('items.undoTransition', { id: card.id, rev: back.rev });
    expect(start.state).toBe(card.state);
    expect(await refusal(app.call('items.undoTransition', { id: card.id, rev: start.rev }))).toBe('CONFLICT');
  });

  it('colonne d’origine archivée depuis : la carte revient dans celle où la personne la voyait', async () => {
    const { app, project, card, column, placed, go, move, undo } = await setup();
    const started = await go(card, 'en_cours');
    await app.call('board.archiveColumn', { projectId: project.id, viewKey: VIEW, id: column('Bloquée').id });
    await go(started, 'terminee');
    await app.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: column('Terminée').id });
    expect(await undo(move(started, { state: 'terminee', rawColumn: column('Bloquée').id, fromColumn: { key: column('En cours').id, label: 'En cours' }, toColumn: column('Terminée').id }))).toBe(true);
    expect(await placed()).toBe(column('En cours').id);
  });

  it('un autre passage a eu lieu entre-temps et a fini au même statut : rien n’est annulé', async () => {
    const { app, card, go, move, undo } = await setup();
    const started = await go(card, 'en_cours');
    const again = await go(await go(started, 'terminee'), 'en_cours');
    expect(await refusal(undo(move(card, { state: 'en_cours' })))).toBe('CONFLICT');
    expect(await app.call('items.get', { id: card.id })).toEqual(again);
  });

  it('les mesures du tableau ne voient ni le passage ni son annulation ; le Journal garde les deux (relevé kanban-2)', async () => {
    const { app, project, card, go } = await setup();
    const at = { projectId: project.id, viewKey: VIEW };
    const started = await go(card, 'en_cours');
    const before = await app.call('board.getFlow', at);
    const done = await go(started, 'terminee');
    expect(await app.call('board.getFlow', at)).not.toEqual(before);
    await app.call('items.undoTransition', { id: card.id, rev: done.rev });
    expect(await app.call('board.getFlow', at)).toEqual(before);
    const journal = await app.call('history.list', { projectId: project.id, limit: 300 });
    expect(journal.filter((e) => e.entityId === card.id && e.action === 'transitioned')).toHaveLength(3);
  });

  it('sans chemin de retour dans la méthode, le statut revient quand même', async () => {
    const { app, project, go } = await setup();
    const def = (await app.call('projects.get', { id: project.id })).method.definition;
    const oneWay = def.objectTypes.flatMap((t) => {
      const flow = def.workflows.find((w) => w.key === t.workflow);
      if (!flow || t.traits.includes('document') || t.traits.includes('meeting')) return [];
      const all = flow.transitions ?? [];
      return all.filter((x) => x.from.includes(flow.initial) && !x.commentRequired && !x.conditions?.length && !all.some((y) => y.from.includes(x.to) && y.to === flow.initial)).map((x) => ({ type: t.key, to: x.to }));
    })[0]!;
    const item = (await app.call('items.create', { projectId: project.id, typeKey: oneWay.type, title: 'À sens unique' }))!;
    const moved = await go(item, oneWay.to);
    expect((await app.call('items.availableTransitions', { id: item.id })).some((o) => o.to === item.state)).toBe(false);
    expect((await app.call('items.undoTransition', { id: item.id, rev: moved.rev })).state).toBe(item.state);
  });

  it('refus : révision dépassée, plus de dix minutes, autre personne, projet archivé', async () => {
    const { app, project, card, go } = await setup();
    const moved = await go(card, 'en_cours');
    const undo = (rev = moved.rev) => app.call('items.undoTransition', { id: card.id, rev });
    expect(await refusal(undo(card.rev))).toBe('CONFLICT');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 11 * 60_000 });
    expect(await refusal(undo())).toBe('FORBIDDEN');
    vi.useRealTimers();
    const session = app.requireSession();
    const other = vi.spyOn(session, 'actor', 'get').mockReturnValue({ ...session.actor, name: 'Une autre personne' });
    expect(await refusal(undo())).toBe('FORBIDDEN');
    other.mockRestore();
    session.db.run(`UPDATE projects SET status = 'archived' WHERE id = ?`, project.id);
    expect(await refusal(undo())).toBe('FORBIDDEN');
  });
});

describe('items.undoTransition et les champs d’un passage (D-596)', () => {
  it('les réponses et les mises à jour automatiques reviennent aussi ; une valeur changée depuis n’est jamais écrasée', async () => {
    const { app } = await setup();
    await app.call('methods.importDefinition', { definition: methodeIncident() });
    const project = await app.call('projects.create', { name: 'Incidents', methodKey: 'essai.incidents' });
    const item = (await app.call('items.create', { projectId: project.id, typeKey: 'incident', title: 'Écran noir', fields: { domaine: 'logiciel' } }))!;
    const solve = (rev: number) => app.call('items.transition', { id: item.id, rev, to: 'resolu', fields: { solution: 'Version corrigée', cout: 10 } });
    const done = await solve(item.rev);
    expect(done.fields.cloture).toBeTruthy();
    const back = await app.call('items.undoTransition', { id: item.id, rev: done.rev });
    expect([back.state, back.fields]).toEqual([item.state, item.fields]);
    const again = await solve(back.rev);
    const edited = await app.call('items.update', { id: item.id, rev: again.rev, fields: { cout: 25 } });
    expect(await refusal(app.call('items.undoTransition', { id: item.id, rev: edited.rev }))).toBe('CONFLICT');
    expect(await app.call('items.get', { id: item.id })).toEqual(edited);
  });
});

describe('annuler un geste du tableau', () => {
  it('statut, colonne, rang, responsable et étiquette reviennent ensemble', async () => {
    const { app, project, card, column, placed, go, move, undo } = await setup();
    const label = (await app.call('label.create', { projectId: project.id, name: 'Urgent', color: 'rose' })).labels[0]!;
    const changes: AxisChange[] = [{ fields: { responsable: 'Nadia Benali' }, attach: label.id }];
    const moved = await go(card, 'en_cours');
    await app.call('items.update', { id: card.id, rev: moved.rev, fields: { responsable: 'Nadia Benali' } });
    await app.call('label.attach', { itemId: card.id, labelId: label.id });
    await app.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: column('En cours').id, rank: 'zz' });
    expect(await undo(move(card, { toColumn: column('En cours').id, rank: 'zz', state: 'en_cours', changes }))).toBe(true);
    const now = await app.call('items.get', { id: card.id });
    expect([now.state, now.rank, now.fields.responsable ?? null]).toEqual([card.state, card.rank, null]);
    expect(await placed()).toBe(column('À faire').id);
    expect((await app.call('label.get', { projectId: project.id })).assignments).toEqual([]);
  });

  it('tout ou rien : un refus au milieu de l’annulation ne laisse rien d’écrit', async () => {
    const { app, card, column, placed, go, move } = await setup();
    await go(card, 'en_cours');
    await app.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: column('En cours').id, rank: 'zz' });
    const done = move(card, { toColumn: column('En cours').id, rank: 'zz', state: 'en_cours' });
    const before = await app.call('items.get', { id: card.id });
    const fails = await lotOf<CallFn>(app, { fail: (m) => m === 'board.placeCard' });
    await expect(undoMove(done, fails)).rejects.toThrow('Refus simulé');
    expect(await app.call('items.get', { id: card.id })).toEqual(before);
    expect(await placed()).toBe(column('En cours').id);
    expect(await undoMove(done, await lotOf<CallFn>(app))).toBe(true);
    expect([(await app.call('items.get', { id: card.id })).state, await placed()]).toEqual([card.state, column('À faire').id]);
  });

  it('la carte a changé depuis (place, valeur ou statut) : rien n’est écrit', async () => {
    const { app, card, column, go, move, undo } = await setup();
    await app.call('items.reorder', { id: card.id, rank: 'zz' });
    const same = move(card, { rank: 'zz' });
    await app.call('items.reorder', { id: card.id, rank: 'zy' });
    expect(await undo(same)).toBe(false);
    const fresh = await app.call('items.get', { id: card.id });
    await app.call('board.placeCard', { itemId: card.id, viewKey: VIEW, columnId: column('En cours').id });
    const place = move(fresh, { toColumn: column('En cours').id });
    await go(fresh, 'en_cours');
    expect(await undo(place)).toBe(false);
    expect((await app.call('items.get', { id: card.id })).state).toBe('en_cours');
  });

  it('règles pures : les valeurs reviennent dans l’ordre inverse, un vide redevient vide', () => {
    const item = { fields: { responsable: 'Nadia Benali' }, phase: 'cadrage' };
    const back = invertChanges(item, [{ fields: { responsable: 'Karim Morel', priorite: 'haute' } }, { attach: 'a', detach: 'b' }, { phase: null }]);
    expect(back).toEqual([{ phase: 'cadrage' }, { attach: 'b', detach: 'a' }, { fields: { responsable: 'Nadia Benali', priorite: null } }]);
  });

  it('une liste de personnes changée par le geste (D-613) revient ; changée depuis, elle reste', async () => {
    const { card, move } = await setup();
    const before = { ...card, fields: { ...card.fields, equipe: ['Nadia', 'Sam'] } };
    const done = move(before, { changes: [{ fields: { equipe: ['Karim', 'Sam'] } }] });
    const now = (equipe: string[]) => ({ item: { ...before, fields: { ...before.fields, equipe } }, column: null, labelIds: [] });
    expect(untouchedSince(done, now(['Karim', 'Sam']))).toBe(true);
    expect(untouchedSince(done, now(['Karim', 'Sam', 'Zoé']))).toBe(false);
    expect(invertChanges(before, done.changes)).toEqual([{ fields: { equipe: ['Nadia', 'Sam'] } }]);
  });

  it('ligne et statut dans le même geste : une personne ajoutée au passage, ou par un autre poste, reste citée ; tout s’annule (D-613)', async () => {
    const { app } = await setup();
    const def = methodeIncident();
    def.objectTypes[0]!.fields.push({ key: 'equipe', label: 'Participants', type: 'people' });
    def.workflows[0]!.transitions![0]!.ask!.push({ field: 'equipe' });
    def.views.push({ key: VIEW, label: 'Tableau', kind: 'kanban', typeKeys: ['incident'] });
    await app.call('methods.importDefinition', { definition: def });
    const project = await app.call('projects.create', { name: 'Incidents', methodKey: 'essai.incidents' });
    const made = (await app.call('items.create', { projectId: project.id, typeKey: 'incident', title: 'Écran noir', fields: { equipe: ['Zoé', 'Sam'] } }))!;
    const ctx: AxisContext = { def, typeKeys: ['incident'], cards: [made], labels: [], labelIdsOf: () => [], late: new Set(), today: '2026-12-24' };
    const plan = (card: Item) => {
      const p = planAxisChange('field:equipe', card, '=Zoé', '=Karim', ctx);
      return p.ok ? { ok: true as const, changes: mergeChanges(p.change, null) } : p;
    };
    const side = groupWrite([{ fields: { equipe: ['Karim', 'Sam'] } }], plan, () => undefined);
    // Un autre poste a cité Léa pendant que la fenêtre du passage était ouverte ; la fenêtre ajoute Inès.
    const before = await app.call('items.update', { id: made.id, rev: made.rev, fields: { equipe: ['Zoé', 'Sam', 'Léa'] } });
    const batch = await lotOf<CallFn>(app);
    await batch(async (call) => {
      const done = await call('items.transition', { id: made.id, rev: before.rev, to: 'resolu', fields: { solution: 'Câble changé', equipe: ['Zoé', 'Sam', 'Léa', 'Inès'] } });
      await side.write(call, done);
    });
    expect((await app.call('items.get', { id: made.id })).fields.equipe).toEqual(['Karim', 'Sam', 'Léa', 'Inès']);
    expect(await undoMove({ viewKey: VIEW, item: before, rawColumn: null, fromColumn: null, toColumn: null, rank: null, state: 'resolu', changes: side.changes, base: side.base }, batch)).toBe(true);
    const back = await app.call('items.get', { id: made.id });
    expect([back.state, back.fields]).toEqual([before.state, before.fields]);
  });

  it('un rangement refusé avec un passage de statut laisse l’ancienne colonne : le geste s’annule quand même', async () => {
    const { card, move } = await setup();
    const done = move(card, { rawColumn: 'a', toColumn: 'b', state: 'en_cours' });
    const now = (column: string) => ({ item: { ...card, state: 'en_cours' }, column, labelIds: [] });
    expect([untouchedSince(done, now('a')), untouchedSince(done, now('b')), untouchedSince(done, now('c'))]).toEqual([true, true, false]);
  });
});
