/**
 * BAO-18, étape A (UC-42) — l'échéance qui se répète d'une action à statuts sur deux postes et un point réels, en processus (postes simulés). Preuves : A passe
 * l'action à un statut terminé et crée l'action suivante ; N reçoit les écritures ordinaires (action neuve, ligne d'exécution, occurrence, série) et n'exécute
 * rien ; N qui tente la même échéance après réception est refusé ; deux postes qui réclament la même échéance avant de se recevoir convergent sur UNE ligne
 * d'exécution, UNE occurrence et UNE série (les deux ont pu créer leur action : limite dite, comme pour une carte). Dates fixes.
 */
import { describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { readButtonContext, type RunCall } from '../../src/renderer/features/projects/views/automation-run';
import { runStatusRepeat, type StatusRepeatRights } from '../../src/renderer/features/projects/status-repeat/status-repeat-run';
import { failedHere, noConflict, refusedHere, rowsOf, settle, stripped, world } from './t11-montage';

const T = ['automation_runs', 'automation_due_repeats', 'automation_due_occurrences'] as const;
const RIGHTS: StatusRepeatRights = { readLabels: true, readChecklist: true, attachLabels: true, addEntries: true, addLists: true, placeCard: true, reorder: true, create: true, press: true };
const RULE = { unit: 'month', every: 1, anchorDay: 10 } as const;
const READ = { labels: true, done: true, templates: false };
const callOf = (app: BackendApp): RunCall => (m, p) => (app.call as (m: string, p: unknown) => Promise<unknown>)(m, p);

async function start() {
  const w = await world();
  const p = await w.a.call('projects.create', { name: 'Actions', methodKey: 'builtin.blank' });
  await w.a.call('access.shareProject', { projectId: p.id, accountId: w.nina.id, level: 'write' });
  const action = await w.a.call('items.create', { projectId: p.id, typeKey: 'action', title: 'Relevé mensuel', fields: { echeance: '2026-03-10' } });
  const series = (await w.a.call('automation.setDueRepeat', { projectId: p.id, itemId: action.id, rule: RULE })).dueRepeats[0]!.series;
  const def = (await w.a.call('projects.get', { id: p.id })).method.definition as MethodDefinition;
  await settle(w);
  return { w, pid: p.id, action, series, def };
}
const toDone = async (x: BackendApp, id: string) => {
  const it = await x.call('items.get', { id });
  if (it.state !== 'fait') await x.call('items.transition', { id, rev: it.rev, to: 'fait' });
};
const advance = async (x: BackendApp, pid: string, def: MethodDefinition, id: string, series: string, station: string) =>
  runStatusRepeat(callOf(x), { ctx: await readButtonContext(callOf(x), { projectId: pid, viewKey: 'kanban', def, me: 'Moi', read: READ }), item: await x.call('items.get', { id }), series, rule: RULE, today: '2026-03-10', station, rights: RIGHTS });
const live = async (x: BackendApp, pid: string) => (await x.call('items.list', { projectId: pid })).filter((i) => !i.deletedAt);

describe('BAO-18 A : action suivante sur deux postes et un point (UC-42)', () => {
  it('A crée l’action suivante ; N reçoit les écritures ordinaires et n’exécute rien', async () => {
    const { w, pid, action, series, def } = await start();
    await toDone(w.a, action.id);
    const r = await advance(w.a, pid, def, action.id, series, 'poste-A');
    expect(r).toMatchObject({ status: 'done', nextDue: '2026-04-10' });
    await settle(w);
    await noConflict(w);
    for (const x of [w.a, w.n, w.p]) expect(failedHere(x)).toEqual([]);
    for (const t of T) {
      expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
      expect(stripped(rowsOf(w.p, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    }
    const atN = await live(w.n, pid);
    expect(atN.map((i) => [i.id, i.state]).sort()).toEqual([[action.id, 'fait'], [r.next!.id, 'a_faire']].sort());
    expect((await w.n.call('automation.list', { projectId: pid })).dueRepeats[0]!.cardId).toBe(r.next!.id);
    // N tente la même échéance après réception : refusé, aucune seconde action.
    const late = await advance(w.n, pid, def, action.id, series, 'poste-N');
    expect(late.started).toBe(false);
    expect((await live(w.n, pid)).length).toBe(2);
    expect(refusedHere(w.n)).toEqual([]);
  }, 300_000);

  it('A et N réclament la même échéance avant de se recevoir : UNE ligne, UNE occurrence, UNE série partout', async () => {
    const { w, pid, action, series, def } = await start();
    await toDone(w.a, action.id);
    await settle(w);
    const ra = await advance(w.a, pid, def, action.id, series, 'poste-A');
    const rn = await advance(w.n, pid, def, action.id, series, 'poste-N');
    expect(ra.started && rn.started).toBe(true);
    await settle(w);
    for (const x of [w.a, w.n]) expect((await x.call('sync.conflicts', {})).filter((c) => c.kind !== 'reference')).toEqual([]);
    for (const x of [w.a, w.n, w.p]) {
      expect(failedHere(x)).toEqual([]);
      expect(rowsOf(x, 'automation_runs').filter((r) => r.source_kind === 'due')).toHaveLength(1);
      expect(rowsOf(x, 'automation_due_occurrences')).toHaveLength(1);
      expect(rowsOf(x, 'automation_due_repeats')).toHaveLength(1);
    }
    for (const t of T) expect(stripped(rowsOf(w.n, t)), t).toEqual(stripped(rowsOf(w.a, t)));
    expect([ra.next!.id, rn.next!.id]).toContain(rowsOf(w.a, 'automation_due_repeats')[0]!.target_card);
    // L'action terminée reste au statut terminé partout.
    for (const x of [w.a, w.n]) expect((await x.call('items.get', { id: action.id })).state).toBe('fait');
  }, 400_000);
});
