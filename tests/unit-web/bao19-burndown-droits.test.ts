/**
 * BAO-19, étape 3 — lecture du burndown sous les droits : sans droit de lire tout l'historique et tous les éléments, ou sur une
 * copie partielle, AUCUN appel `history.list` (aucun refus inscrit au Journal) ; avec le droit, lecture page par page jusqu'au
 * début du sprint, sous le compte décidé.
 */
import { describe, expect, it } from 'vitest';
import type { HistoryEvent } from '../../src/core/contracts/entities';
import type { Permission } from '../../src/renderer/components/permissions';
import { BURNDOWN_MAX_PAGES, BURNDOWN_PAGE, loadBurndownData, type BurndownDeps } from '../../src/renderer/features/agile/burndown-load';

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
  it('pages lues sous le compte décidé, jusqu’à une page entière antérieure au début du sprint', async () => {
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

  // Relance 1 : un événement reçu tard d'un autre poste garde sa date d'origine sous un seq local plus grand ; une page dont le
  // plus ancien événement (par seq) précède le début du sprint peut être suivie d'événements du sprint.
  it('événement reçu tard : la lecture continue tant qu’une page entière n’est pas antérieure au début du sprint', async () => {
    const page1 = Array.from({ length: BURNDOWN_PAGE }, (_, i) => ev(3000 - i, '2031-01-10T10:00:00.000Z'));
    page1[BURNDOWN_PAGE - 1] = ev(2001, '2030-12-20T10:00:00.000Z'); // reçu tard, daté d'avant le sprint
    const page2 = Array.from({ length: BURNDOWN_PAGE }, (_, i) => ev(2000 - i, '2031-01-07T10:00:00.000Z'));
    const page3 = Array.from({ length: BURNDOWN_PAGE }, (_, i) => ev(1000 - i, '2030-12-01T10:00:00.000Z'));
    const { d, calls } = deps({ 'history.list': 'yes', 'items.get': 'yes' }, [page1, page2, page3]);
    const r = await loadBurndownData('p', false, '2031-01-06', d);
    expect(calls.filter((c) => c.startsWith('history.list'))).toHaveLength(3);
    expect(r.kind === 'ok' && r.events.length).toBe(3 * BURNDOWN_PAGE);
  });

  it('historique trop long : 50 pages lues au plus, puis « trop long »', async () => {
    const pages = Array.from({ length: BURNDOWN_MAX_PAGES + 5 }, (_, p) => Array.from({ length: BURNDOWN_PAGE }, (_, i) => ev(100_000 - p * BURNDOWN_PAGE - i, '2031-01-10T10:00:00.000Z')));
    const { d, calls } = deps({ 'history.list': 'yes', 'items.get': 'yes' }, pages);
    expect(await loadBurndownData('p', false, '2031-01-06', d)).toEqual({ kind: 'too-long' });
    expect(calls.filter((c) => c.startsWith('history.list'))).toHaveLength(BURNDOWN_MAX_PAGES);
    expect(calls).not.toContain('workcal');
  });

  it('page incomplète : lecture arrêtée', async () => {
    const { d, calls } = deps({ 'history.list': 'yes', 'items.get': 'yes' }, [[ev(3, '2031-01-10T10:00:00.000Z')]]);
    await loadBurndownData('p', false, '2031-01-06', d);
    expect(calls.filter((c) => c.startsWith('history.list'))).toHaveLength(1);
  });
});
