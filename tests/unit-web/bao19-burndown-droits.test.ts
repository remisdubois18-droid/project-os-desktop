/**
 * BAO-19, étape 3 — lecture du burndown sous les droits : sans droit de lire tout l'historique et tous les éléments, ou sur une
 * copie partielle, AUCUN appel `history.list` (aucun refus inscrit au Journal) ; avec le droit, lecture page par page jusqu'au
 * début du sprint, sous le compte décidé.
 */
import { describe, expect, it } from 'vitest';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import type { Permission } from '../../src/renderer/components/permissions';
import { BURNDOWN_PAGE, loadBurndownData, type BurndownDeps } from '../../src/renderer/features/agile/burndown-load';

function deps(perms: Record<string, Permission>, pages: HistoryEvent[][] = [[]]) {
  const calls: string[] = [];
  const params: unknown[] = [];
  const d: BurndownDeps = {
    decisionFor: async (method) => {
      calls.push(`decision:${method}`);
      return { permission: perms[method] ?? 'no', account: 'compte-1' };
    },
    listHistory: async (account, p) => {
      calls.push(`history.list:${String(account)}`);
      params.push(p);
      return pages.shift() ?? [];
    },
    loadTeamCalendar: async () => {
      calls.push('workcal');
      return null;
    },
  };
  return { d, calls, params };
}

const ev = (seq: number, at: string): HistoryEvent => ({ seq, id: `e${seq}`, at, actorId: null, actorName: null, projectId: 'p', entityKind: 'item', entityId: 'i', action: 'transitioned', changes: [], data: {}, correlationId: null });

describe('burndown : droit refusé ou partiel', () => {
  for (const [label, perms] of [
    ['historique refusé', { 'history.list': 'no', 'items.get': 'yes' }],
    ['historique partiel', { 'history.list': 'partial', 'items.get': 'yes' }],
    ['éléments partiels', { 'history.list': 'yes', 'items.get': 'partial' }],
  ] as const) {
    it(`${label} : aucun appel history.list, burndown indisponible`, async () => {
      const { d, calls } = deps(perms);
      expect(await loadBurndownData('p', false, '2031-01-06', d)).toEqual({ kind: 'denied' });
      expect(calls.filter((c) => c.startsWith('history.list'))).toEqual([]);
      expect(calls).not.toContain('workcal');
    });
  }

  it('copie partielle : rien n’est appelé, pas même la lecture du droit', async () => {
    const { d, calls } = deps({ 'history.list': 'yes', 'items.get': 'yes' });
    expect(await loadBurndownData('p', true, '2031-01-06', d)).toEqual({ kind: 'denied' });
    expect(calls).toEqual([]);
  });
});

describe('burndown : droit accordé', () => {
  it('pages lues sous le compte décidé, jusqu’au premier événement antérieur au début du sprint', async () => {
    const full = (from: number, at: string) => Array.from({ length: BURNDOWN_PAGE }, (_, i) => ev(from - i, at));
    const pages = [full(3000, '2031-01-10T10:00:00.000Z'), full(2000, '2031-01-03T10:00:00.000Z'), full(1000, '2030-12-01T10:00:00.000Z')];
    const { d, calls, params } = deps({ 'history.list': 'yes', 'items.get': 'yes' }, pages);
    const r = await loadBurndownData('p', false, '2031-01-06', d);
    expect(r.kind).toBe('ok');
    expect(calls.filter((c) => c.startsWith('history.list'))).toEqual(['history.list:compte-1', 'history.list:compte-1']);
    expect(params).toEqual([
      { projectId: 'p', kinds: ['item'], limit: BURNDOWN_PAGE },
      { projectId: 'p', kinds: ['item'], limit: BURNDOWN_PAGE, beforeSeq: 2001 },
    ]);
    expect(r.kind === 'ok' && r.events.length).toBe(2 * BURNDOWN_PAGE);
    expect(calls).toContain('workcal');
  });

  it('page incomplète : lecture arrêtée', async () => {
    const { d, calls } = deps({ 'history.list': 'yes', 'items.get': 'yes' }, [[ev(3, '2031-01-10T10:00:00.000Z')]]);
    await loadBurndownData('p', false, '2031-01-06', d);
    expect(calls.filter((c) => c.startsWith('history.list'))).toHaveLength(1);
  });
});
