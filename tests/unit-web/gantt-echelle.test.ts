/**
 * Échelle automatique du Gantt (UX-N10, D-395) : jours jusqu'à 120 jours, semaines au lundi jusqu'à 365, mois au-delà (règle de la Frise) ;
 * unité « semaine » déclarée une fois à SVAR, qui commence le lundi ; aujourd'hui marqué dans la bonne colonne.
 */
import { describe, expect, it, vi } from 'vitest';

const registered: { unit: string; config: Record<string, unknown> }[] = [];
vi.mock('@svar-ui/react-gantt', () => ({
  registerScaleUnit: (unit: string, config: Record<string, unknown>) => registered.push({ unit, config }),
}));

const S = await import('../../src/renderer/features/projects/gantt/gantt-scale');

const d = (iso: string) => new Date(`${iso}T00:00:00`);

describe('échelle du Gantt selon la durée', () => {
  it('jours jusqu’à 120 jours, semaines jusqu’à 365, mois au-delà (bornes de la Frise)', () => {
    expect(S.ganttScalePlan(1).level).toBe('day');
    expect(S.ganttScalePlan(120).level).toBe('day');
    expect(S.ganttScalePlan(121).level).toBe('week');
    expect(S.ganttScalePlan(365).level).toBe('week');
    expect(S.ganttScalePlan(366).level).toBe('month');
    expect(S.ganttScalePlan(30).cellWidth).toBe(32);
    expect(S.ganttScalePlan(300).cellWidth).toBe(70);
    expect(S.ganttScalePlan(700).cellWidth).toBe(120);
  });

  it('D-440 : choix à la main, comme la Frise ; un niveau trop fin pour la durée retombe sur « Automatique »', () => {
    expect(S.ganttScalePlan(30, 'month').level).toBe('month');
    expect(S.ganttScalePlan(30, 'week').level).toBe('week');
    expect(S.ganttScalePlan(700, 'day').level).toBe('day');
    expect(S.ganttScalePlan(300, 'auto').level).toBe('week');
    // 30 000 px au plus : 937 jours par jour, 3 000 par semaine, 7 500 par mois.
    expect(S.ganttScaleAvailable('day', 937)).toBe(true);
    expect(S.ganttScaleAvailable('day', 938)).toBe(false);
    expect(S.ganttScaleAvailable('week', 3_001)).toBe(false);
    expect(S.ganttScaleAvailable('month', 7_500)).toBe(true);
    expect(S.ganttScaleAvailable('auto', 1_000_000)).toBe(true);
    expect(S.ganttScalePlan(1_100, 'day').level).toBe('month');
  });

  it('graduations en français : jour, lundi de la semaine, mois ; ligne du haut mois ou année', () => {
    const jours = S.ganttScalePlan(30).scales;
    expect(jours.map((s) => s.unit)).toEqual(['month', 'day']);
    expect(jours[0]!.format(d('2026-12-17'))).toBe('décembre 2026');
    expect(jours[1]!.format(d('2026-12-17'))).toBe('17');
    const semaines = S.ganttScalePlan(300).scales;
    expect(semaines.map((s) => s.unit)).toEqual(['month', S.WEEK_UNIT]);
    expect(semaines[1]!.format(d('2026-12-14'))).toBe('14 déc.');
    const mois = S.ganttScalePlan(700).scales;
    expect(mois.map((s) => s.unit)).toEqual(['year', 'month']);
    expect(mois[0]!.format(d('2027-02-01'))).toBe('2027');
    expect(mois[1]!.format(d('2027-02-01'))).toBe('févr.');
  });

  it('durée montrée : du premier début à la dernière fin, au moins un jour', () => {
    expect(S.spanDays([])).toBe(1);
    expect(S.spanDays([{ start: d('2026-12-01'), end: d('2026-12-01') }])).toBe(1);
    expect(S.spanDays([{ start: d('2026-01-01'), end: d('2026-01-10') }, { start: d('2026-03-01'), end: d('2026-11-01') }])).toBe(304);
    expect(S.spanDays([{ start: d('2026-01-01'), end: null }, { start: d('2026-02-01') }])).toBe(31);
  });

  it('semaine au lundi : début, fin, ajout, écart, semaines d’un mois', () => {
    expect(S.mondayOf(d('2026-12-17')).getDate()).toBe(14); // jeudi → lundi 14
    expect(S.mondayOf(d('2026-12-20')).getDate()).toBe(14); // dimanche → lundi d'avant
    expect(S.mondayOf(d('2026-12-14')).getDate()).toBe(14);
    S.registerMondayWeek();
    S.registerMondayWeek();
    expect(registered).toHaveLength(1);
    const c = registered[0]!.config as {
      start: (x: Date) => Date;
      end: (x: Date) => Date;
      isSame: (a: Date, b: Date) => boolean;
      add: (x: Date, n: number) => Date;
      diff: (a: Date, b: Date) => number;
      smallerCount: Record<string, number>;
      biggerCount: Record<string, (x: Date) => number>;
    };
    expect(registered[0]!.unit).toBe(S.WEEK_UNIT);
    expect(c.start(d('2026-12-17'))).toEqual(d('2026-12-14'));
    expect(c.end(d('2026-12-17')).getTime()).toBe(d('2026-12-21').getTime() - 1);
    expect(c.isSame(d('2026-12-14'), d('2026-12-20'))).toBe(true);
    expect(c.isSame(d('2026-12-20'), d('2026-12-21'))).toBe(false);
    expect(c.add(d('2026-12-14'), 3)).toEqual(d('2027-01-04'));
    expect(c.diff(d('2027-01-04'), d('2026-12-14'))).toBe(3);
    expect(c.smallerCount).toEqual({ day: 7, hour: 168 });
    // Comme la règle de SVAR (écart en semaines ISO entre le 1er du mois et le 1er du suivant) : lundi 30/11 → lundi 28/12.
    expect(c.biggerCount.month!(d('2026-12-01'))).toBe(4);
    expect(c.biggerCount.year!(d('2026-06-01'))).toBeGreaterThanOrEqual(52);
  });

  it('aujourd’hui marqué dans sa semaine (au lundi) ou son mois', () => {
    const today = d('2026-12-17');
    expect(S.columnHoldsToday(d('2026-12-14'), S.WEEK_UNIT, today)).toBe(true);
    expect(S.columnHoldsToday(d('2026-12-21'), S.WEEK_UNIT, today)).toBe(false);
    expect(S.columnHoldsToday(d('2026-12-01'), 'month', today)).toBe(true);
    expect(S.columnHoldsToday(d('2025-12-01'), 'month', today)).toBe(false);
    expect(S.columnHoldsToday(d('2026-01-01'), 'year', today)).toBe(false);
  });

  it('D-522 : le nom d’un mois s’abrège au bord du diagramme, jamais coupé', () => {
    const range = S.shownRange([{ start: d('2026-11-26'), end: d('2027-03-12') }]);
    const month = (iso: string) => S.ganttScalePlan(107, 'week', range).scales[0]!.format(d(iso));
    expect(range).toEqual({ start: d('2026-11-23'), end: d('2027-03-15') });
    expect(month('2026-11-01')).toBe('nov.');
    expect(month('2026-12-01')).toBe('décembre 2026');
    expect(month('2027-03-01')).toBe('mars 2027');
    expect(S.monthLabel(d('2026-11-01'), 40)).toBe('');
    expect(S.shownRange([])).toBeNull();
  });
});
