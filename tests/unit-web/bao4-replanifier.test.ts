/**
 * BAO-4 relance D-264, étape R-d — écran « À replanifier » de l'onglet « Temps » : lectures et droits (le vrai `callIfAllowed` s'exécute,
 * l'aperçu des droits est simulé), proposition appliquée par `items.update`, refus du service dit tel quel et rien de gardé, et
 * construction de la liste (pure) sur le jour du **serveur** (`summary.asOf`), jamais l'horloge de l'écran.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const net = vi.hoisted(() => ({ calls: [] as { method: string; params: unknown }[], decisions: {} as Record<string, string>, refuse: null as string | null }));
vi.mock('../../src/renderer/api/client', async (orig) => {
  const actual = await orig<typeof import('../../src/renderer/api/client')>();
  const answer = async (method: string, params?: unknown): Promise<unknown> => {
    net.calls.push({ method, params });
    if (method === 'access.status') return { team: true, currentAccount: { id: 'a1' } };
    if (method === 'access.myPermissions') return { account: { id: 'a1' }, capabilities: Object.entries(net.decisions).map(([m, decision]) => ({ method: m, decision })) };
    if (method === 'items.list') return [];
    if (method === 'finance.workload') return { configured: true, resources: [], unscheduled: [] };
    if (method === 'items.update') {
      if (net.refuse) throw Object.assign(new Error(net.refuse), { code: 'CONFLICT' });
      return { id: 'i1', rev: 3 };
    }
    return null;
  };
  return { ...actual, call: (m: string, p?: unknown) => answer(m, p), callFor: (_a: unknown, m: string, p?: unknown) => answer(m, p) };
});

import type { TimesheetSummary } from '../../src/core/contracts/api/timesheets';
import type { Item } from '../../src/core/contracts/entities';
import { resolveFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { applyEnd, buildReplan, loadReplan } from '../../src/renderer/features/timesheets/replan';

const methods = () => net.calls.map((c) => c.method).filter((m) => !m.startsWith('access.'));
beforeEach(() => {
  net.calls = [];
  net.decisions = {};
  net.refuse = null;
});
afterEach(() => vi.useRealTimers());

describe('R-d — lectures et droits de l’écran', () => {
  it('sans le droit de lire les éléments : aucun appel `items.list` ni `finance.workload`, aucune alerte, aucun bouton', async () => {
    net.decisions = { 'items.list': 'denied', 'finance.workload': 'granted', 'items.update': 'granted' };
    expect(await loadReplan('p1')).toEqual({ items: null, workload: null, canApply: false });
    expect(methods()).toEqual([]);
  });

  it('lecture permise, `items.update` « selon l’élément » (partiel) : lecture faite, aucun bouton', async () => {
    net.decisions = { 'items.list': 'granted', 'finance.workload': 'granted', 'items.update': 'partial' };
    const r = await loadReplan('p1');
    expect(r.canApply).toBe(false);
    expect(methods()).toEqual(['items.list', 'finance.workload']);
  });

  it('`items.update` refusé : aucun bouton ; capacité non lue sans `finance.workload` (aucun appel « pour voir »)', async () => {
    net.decisions = { 'items.list': 'granted', 'finance.workload': 'denied', 'items.update': 'denied' };
    expect(await loadReplan('p1')).toEqual({ items: [], workload: null, canApply: false });
    expect(methods()).toEqual(['items.list']);
  });

  it('droit accordé : bouton offert ; « Appliquer » écrit la fin par `items.update` (version de l’élément jointe)', async () => {
    net.decisions = { 'items.list': 'granted', 'finance.workload': 'granted', 'items.update': 'granted' };
    expect((await loadReplan('p1')).canApply).toBe(true);
    net.calls = [];
    expect(await applyEnd({ id: 'i1', rev: 2 }, 'echeance', '2026-10-15')).toBeNull();
    expect(net.calls).toEqual([{ method: 'items.update', params: { id: 'i1', rev: 2, fields: { echeance: '2026-10-15' } } }]);
  });

  it('refus du service (version périmée, projet clos ou prêté) : la phrase est rendue telle quelle, rien d’autre n’est appelé', async () => {
    net.refuse = 'Cet élément a été modifié entre-temps : rechargez-le.';
    const err = await applyEnd({ id: 'i1', rev: 2 }, 'echeance', '2026-10-15');
    expect(err?.message).toBe('Cet élément a été modifié entre-temps : rechargez-le.');
    expect(methods()).toEqual(['items.update']);
  });
});

describe('R-d — liste « À replanifier » (pure)', () => {
  const def = withRecommendedFinance({ ...simpleMethod, key: 'test.bao4.rd.web', version: '1.0.0' });
  const item = (id: string, fields: Item['fields']): Item => ({ id, projectId: 'p1', typeKey: 'action', ref: id.toUpperCase(), title: `Élément ${id}`, state: 'a_faire', fields, rev: 4 }) as unknown as Item;
  const summary = (asOf: string): TimesheetSummary =>
    ({
      projectId: 'p1',
      asOf,
      configured: true,
      unit: 'j',
      canManage: true,
      rows: [
        { itemId: 'a-1', ref: 'A-1', title: 'Migration', typeKey: 'action', status: 'open', planned: 10, plannedCounted: true, actual: 4, remaining: 6, remainingSource: 'computed', estimate: null, variance: 0, mine: 0, canReestimate: false, otherUnitEntries: 0 },
        { itemId: 'a-2', ref: 'A-2', title: 'Recette', typeKey: 'action', status: 'done', planned: 2, plannedCounted: true, actual: 1, remaining: 0, remainingSource: 'done', estimate: null, variance: -1, mine: 0, canReestimate: false, otherUnitEntries: 0 },
      ],
      totals: { planned: 12, actual: 5, remaining: 6, variance: -1 },
      otherUnitEntries: 0,
      otherUnitEstimates: 0,
    }) as TimesheetSummary;
  const items = [item('a-1', { responsable: 'Claire', debut: '2026-09-24', echeance: '2026-10-07' }), item('a-2', { responsable: 'Claire', debut: '2026-09-24', echeance: '2026-10-01' })];
  const workload = { configured: true, unit: 'j', period: 'week', resources: [{ resource: 'Claire', capacity: 2 }], unscheduled: [{ itemId: 'a-1' }, { itemId: 'a-1' }] };

  it('jour du serveur (jeudi 8 octobre) même si l’horloge de l’écran dit un autre jour ; terminé exclu ; P1, P2 et la note des affectés', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-05-03T08:00:00Z') });
    const r = buildReplan({ def, summary: summary('2026-10-08'), items, workload: workload as never, calendars: null });
    expect(r.text).toBe('1 élément à replanifier : sa fin est passée et il lui reste du travail ; mettez sa date à jour pour réduire l’écart.');
    expect(r.entries.map((e) => [e.ref, e.endKey, e.rev])).toEqual([['A-1', 'echeance', 4]]);
    const e = r.entries[0]!;
    // Jours non lus : chaque jour du calendrier compte. 10 j sur 14 jours ; 6 j → le 9e jour à partir du 8 inclus : vendredi 16.
    expect(e.pace.date).toBe('2026-10-16');
    expect(e.pace.text).toContain('(jours du calendrier (jours de travail non lus))');
    // Capacité 2 j par semaine, 7 jours de la semaine du 5 : 2/7 j par jour ; 6 j → 21 jours : mercredi 28 octobre.
    expect(e.capacity.date).toBe('2026-10-28');
    expect(e.note).toContain('affecté à plusieurs personnes');
  });

  it('aucun élément lu (lecture refusée) : rien à replanifier, aucune phrase', () => {
    expect(buildReplan({ def, summary: summary('2026-10-08'), items: null, workload: null, calendars: null })).toEqual({ text: null, entries: [] });
  });

  it('capacité d’une autre unité que celle du tableau : non employée', () => {
    const r = buildReplan({ def, summary: summary('2026-10-08'), items, workload: { ...workload, unit: 'h' } as never, calendars: null });
    expect(r.entries[0]!.capacity.date).toBeNull();
  });
});
