/**
 * BAO-7, étape 2, résultat 6 (UC-15) : « fait depuis le dernier point », fonction pure qui compare deux clichés — éléments
 * passés à « terminé », nouveaux éléments, éléments annulés, échéances déplacées ; premier point : « Premier point : rien à
 * comparer. » ; rien de changé : la phrase le dit avec la date du point précédent.
 */
import { describe, expect, it } from 'vitest';
import type { ReportSnapshotItem } from '../../src/core/contracts/api/reports';
import { FIRST_REPORT, intersectScopes, PARTIAL_NOTE, sinceLastReport } from '../../src/core/reports';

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

describe('BAO-7 — relance 1 : portées des deux clichés', () => {
  const d = it_('d', { typeKey: 'decision' });
  it('le point précédent ne lisait que « action » : une décision existante n’est pas « Nouveau » ; comparaison dite partielle', () => {
    const r = sinceLastReport({ reportDate: '2026-11-01', snapshot: [it_('a')], scope: ['action'] }, [it_('a'), d], { current: null });
    expect(r).toEqual({ lines: [], empty: 'Aucun changement depuis le point du 01/11/2026 parmi les éléments comparables (les deux points n’ont pas été pris avec les mêmes droits).' });
  });
  it('dans l’intersection, « Terminé » et « Nouveau » restent dits, suivis de la ligne de limite', () => {
    const r = sinceLastReport({ reportDate: '2026-11-01', snapshot: [it_('a')], scope: ['action'] }, [it_('a', { category: 'done' }), it_('b'), d], { current: null });
    expect(r.lines).toEqual(['Terminé : A — Titre a', 'Nouveau : B — Titre b', PARTIAL_NOTE]);
  });
  it('aucune portée commune (créateurs, ou lecteur sans type lu) : `null`, variable « à compléter »', () => {
    expect(sinceLastReport({ reportDate: '2026-11-01', snapshot: [it_('a')], scope: ['action'] }, [d], { current: ['decision'] })).toEqual({ lines: null, empty: '' });
    expect(sinceLastReport({ reportDate: '2026-11-01', snapshot: [it_('a')] }, [it_('a')], { reader: [] }).lines).toBeNull();
  });
  it('mêmes portées limitées : comparaison entière, sans ligne de limite', () => {
    const r = sinceLastReport({ reportDate: '2026-11-01', snapshot: [], scope: ['action'] }, [it_('a')], { current: ['action'] });
    expect(r.lines).toEqual(['Nouveau : A — Titre a']);
    expect(intersectScopes(null, ['b', 'a'], ['a', 'c'])).toEqual(['a']);
    expect(intersectScopes(null, null)).toBeNull();
  });
});

describe('BAO-7 — écarts (mise en phrases de valeurs existantes)', () => {
  it('référence : dates déplacées, posées, retirées, jalons ; éléments non lus retirés ; budget au jour du point (jours de travail non lus : jours du calendrier, dit)', async () => {
    const { baselineGapLines, budgetGapLine, GAPS_CALENDAR_DAYS_NOTE } = await import('../../src/core/reports');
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
    // MANDAT-AUTONOMIE l3-1 (S07-b) : sans calendrier de l'équipe (`null`), l'écart reste en jours du calendrier et le rapport le dit.
    expect(baselineGapLines(c, new Set(['a', 'b', 'c']), null)).toEqual([
      'Jalon « Cadrage » : du 01/10/2026 au 08/10/2026 (+7 jours), référence n° 2',
      'Échéance : A-1 — Livrer, du 01/12/2026 au 28/11/2026 (-3 jours), référence n° 2',
      'Début : A-2 — Tester, posée au 02/11/2026 (aucune date à la référence), référence n° 2',
      'Échéance : A-3 — Retirée, retirée (le 05/11/2026 à la référence), référence n° 2',
      GAPS_CALENDAR_DAYS_NOTE,
    ]);
    // Avec le calendrier de l'équipe (lundi à vendredi) : jours de travail, comme l'onglet « Références » (S07-b).
    const { calendarFor } = await import('../../src/core/domain/workcal-resolve');
    const team = calendarFor(null, { team: null, people: [], project: null }).calendar;
    expect(baselineGapLines(c, new Set(['a', 'b', 'c']), team)).toEqual([
      'Jalon « Cadrage » : du 01/10/2026 au 08/10/2026 (+5 jours de travail), référence n° 2',
      'Échéance : A-1 — Livrer, du 01/12/2026 au 28/11/2026 (−2 jours de travail), référence n° 2',
      'Début : A-2 — Tester, posée au 02/11/2026 (aucune date à la référence), référence n° 2',
      'Échéance : A-3 — Retirée, retirée (le 05/11/2026 à la référence), référence n° 2',
    ]);
    expect(budgetGapLine({ currency: 'EUR', planned: 12000, committed: 4500.5, actual: 0 }, '2026-11-19')).toBe('Budget au 19/11/2026 : prévu 12\u00a0000,00 EUR, commandé 4\u00a0500,50 EUR, payé 0,00 EUR');
  });
});
