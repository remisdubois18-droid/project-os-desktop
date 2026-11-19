/**
 * BAO-7, étape 2, résultat 6 (UC-15) : « fait depuis le dernier point », fonction pure qui compare deux clichés — éléments
 * passés à « terminé », nouveaux éléments, éléments annulés, échéances déplacées ; premier point : « Premier point : rien à
 * comparer. » ; rien de changé : la phrase le dit avec la date du point précédent.
 */
import { describe, expect, it } from 'vitest';
import type { ReportSnapshotItem } from '../../src/core/contracts/api/reports';
import { FIRST_REPORT, sinceLastReport } from '../../src/core/reports';

const it_ = (id: string, over: Partial<ReportSnapshotItem> = {}): ReportSnapshotItem => ({ id, ref: id.toUpperCase(), title: `Titre ${id}`, typeKey: 'action', category: 'todo', due: null, ...over });

describe('BAO-7 — fait depuis le dernier point', () => {
  it('premier point : rien à comparer', () => {
    expect(FIRST_REPORT).toBe('Premier point : rien à comparer.');
    expect(sinceLastReport(null, [it_('a')])).toEqual({ lines: [], empty: FIRST_REPORT });
  });

  it('terminés, nouveaux, annulés, échéances déplacées — dans cet ordre, un élément par ligne', () => {
    const before = { reportDate: '2026-11-01', snapshot: [it_('a'), it_('b', { category: 'active' }), it_('c'), it_('d', { due: '2026-12-01' }), it_('e', { category: 'done' }), it_('f', { due: '2026-12-01' })] };
    const now = [
      it_('a', { category: 'done' }),
      it_('b', { category: 'done' }),
      it_('c', { category: 'cancelled' }),
      it_('d', { due: '2026-12-15' }),
      it_('e', { category: 'done' }),
      it_('f', { due: null }),
      it_('n', { title: 'Nouvelle <action> & "test"', category: 'todo' }),
    ];
    expect(sinceLastReport(before, now)).toEqual({
      lines: [
        'Terminé : A — Titre a',
        'Terminé : B — Titre b',
        'Nouveau : N — Nouvelle <action> & "test"',
        'Annulé : C — Titre c',
        'Échéance déplacée : D — Titre d (du 01/12/2026 au 15/12/2026)',
        'Échéance retirée : F — Titre f (était le 01/12/2026)',
      ],
      empty: 'Aucun changement depuis le point du 01/11/2026.',
    });
  });

  it('rien de changé : liste vide, phrase avec la date du point précédent ; un élément disparu n’est pas inventé', () => {
    const before = { reportDate: '2026-11-01', snapshot: [it_('a'), it_('gone')] };
    expect(sinceLastReport(before, [it_('a')])).toEqual({ lines: [], empty: 'Aucun changement depuis le point du 01/11/2026.' });
  });

  it('un élément nouveau déjà terminé est dit nouveau (pas deux fois)', () => {
    const r = sinceLastReport({ reportDate: '2026-11-01', snapshot: [] }, [it_('x', { category: 'done' })]);
    expect(r.lines).toEqual(['Nouveau : X — Titre x (terminé)']);
  });
});

describe('BAO-7 — écarts (mise en phrases de valeurs existantes)', () => {
  it('référence : dates déplacées, posées, retirées, jalons ; éléments non lus retirés ; budget au jour du point', async () => {
    const { baselineGapLines, budgetGapLine } = await import('../../src/core/reports');
    const c = {
      baseline: { number: 2 } as never,
      milestones: [{ phaseKey: 'p1', label: 'Cadrage', baseline: '2026-10-01', current: '2026-10-08', days: 7 }],
      changed: [
        { id: 'a', ref: 'A-1', title: 'Livrer', changes: [{ field: 'due', label: 'Échéance', baseline: '2026-12-01', current: '2026-11-28', days: -3 }, { field: 'title', label: 'Titre', baseline: 'x', current: 'y' }] },
        { id: 'b', ref: 'A-2', title: 'Tester', changes: [{ field: 'start', label: 'Début', baseline: null, current: '2026-11-02' }] },
        { id: 'c', ref: 'A-3', title: 'Retirée', changes: [{ field: 'due', label: 'Échéance', baseline: '2026-11-05', current: null }] },
        { id: 'hidden', ref: 'D-1', title: 'Secret', changes: [{ field: 'due', label: 'Échéance', baseline: '2026-11-05', current: '2026-11-06', days: 1 }] },
      ],
    };
    expect(baselineGapLines(c, new Set(['a', 'b', 'c']))).toEqual([
      'Jalon « Cadrage » : du 01/10/2026 au 08/10/2026 (+7 jours), référence n° 2',
      'Échéance : A-1 — Livrer, du 01/12/2026 au 28/11/2026 (-3 jours), référence n° 2',
      'Début : A-2 — Tester, posée au 02/11/2026 (aucune date à la référence), référence n° 2',
      'Échéance : A-3 — Retirée, retirée (le 05/11/2026 à la référence), référence n° 2',
    ]);
    expect(budgetGapLine({ currency: 'EUR', planned: 12000, committed: 4500.5, actual: 0 }, '2026-11-19')).toBe('Budget au 19/11/2026 : prévu 12\u00a0000 EUR, engagé 4\u00a0500,5 EUR, réalisé 0 EUR');
  });
});
