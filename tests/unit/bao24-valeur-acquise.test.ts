/**
 * BAO-24 étape 1 — valeur acquise, calcul pur (UC-18). Valeurs écrites À LA MAIN d'après le cas chiffré de la fiche
 * (`docs/chantiers/BAO-24-VALEUR-ACQUISE.md`, « Règles de calcul »), puis les cas de bord demandés : projet en avance, en
 * retard, en dépassement, tâche terminée, non commencée, date d'état avant le début et après la fin, sans coût réel,
 * période vide, éléments écartés.
 *
 * Fuseau forcé à UTC−3 le temps de l'essai : une date lue par `new Date(...)` en heure locale décalerait les périodes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  computeEarnedValue,
  earnedValueReadsDecided,
  UNFINISHED_PROGRESS_CAP,
  type EarnedValueInput,
  type EarnedValueLineInput,
  type EarnedValueTaskInput,
} from '../../src/core/finance';
import { calendarFor } from '../../src/core/domain/workcal-resolve';

let savedTz: string | undefined;
beforeAll(() => {
  savedTz = process.env.TZ;
  process.env.TZ = 'America/Sao_Paulo';
});
afterAll(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

/** Cas chiffré de la fiche : période mois, jours du calendrier. */
const T1: EarnedValueTaskInput = {
  cost: 3000,
  shares: { '2026-01': 1000, '2026-02': 1000, '2026-03': 1000 },
  done: true,
  actuals: [
    { date: '2026-01-31', amount: 1100 },
    { date: '2026-02-27', amount: 1100 },
    { date: '2026-03-10', amount: 1100 },
  ],
};
const T2: EarnedValueTaskInput = {
  cost: 2000,
  shares: { '2026-03': 1000, '2026-04': 1000 },
  done: false,
  spent: 1,
  remaining: 3,
  actuals: [
    { date: '2026-03-05', amount: 300 },
    { date: '2026-03-25', amount: 300 },
  ],
};
const L: EarnedValueLineInput = { planned: 1000, actual: 400, date: '2026-02-15', done: false };

function caseOf(asOf: string, over: Partial<EarnedValueInput> = {}): EarnedValueInput {
  return { asOf, periodKind: 'month', calendar: null, tasks: [T1, T2], lines: [L], ...over };
}

describe('BAO-24 — cas chiffré de la fiche', () => {
  it('date d’état 2026-03-31 : VP 5 000, VA 3 500, CR 4 300, CPI 0,81, SPI 0,70, projection 7 371,43', () => {
    const r = computeEarnedValue(caseOf('2026-03-31'));
    expect(r.plannedValue).toBe(5000);
    expect(r.earnedValue).toBe(3500);
    expect(r.actualCost).toBe(4300);
    expect(r.costVariance).toBe(-800);
    expect(r.scheduleVariance).toBe(-1500);
    expect(r.cpi).toBe(0.81);
    expect(r.spi).toBe(0.7);
    expect(r.budgetAtCompletion).toBe(6000);
    // 6 000 ÷ (3 500 ÷ 4 300) = 7 371,428… : calculée sur le CPI non arrondi.
    expect(r.estimateAtCompletion).toBe(7371.43);
    expect(r.excluded).toEqual([]);
  });

  it('séries cumulées par mois : prévu, réalisé jusqu’à la date d’état, acquis à la période de la date d’état', () => {
    const r = computeEarnedValue(caseOf('2026-03-31'));
    expect(r.periods.map((p) => p.key)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04']);
    expect(r.periods.map((p) => p.status)).toEqual(['past', 'past', 'current', 'future']);
    expect(r.periods.map((p) => p.planned)).toEqual([1000, 2000, 2000, 1000]);
    expect(r.periods.map((p) => p.plannedCumulative)).toEqual([1000, 3000, 5000, 6000]);
    expect(r.periods.map((p) => p.actual)).toEqual([1100, 1500, 1700, null]);
    expect(r.periods.map((p) => p.actualCumulative)).toEqual([1100, 2600, 4300, null]);
    expect(r.periods.map((p) => p.earnedCumulative)).toEqual([null, null, 3500, null]);
  });

  it('date d’état 2026-03-16 : mars compté 16/31 (jours du calendrier), réalisé daté jusqu’au 16 inclus', () => {
    const r = computeEarnedValue(caseOf('2026-03-16'));
    // VP = 1 000 + 1 000 (T1 jan., fév.) + 1 000 (ligne du 15/02) + 16/31 × 1 000 (T1 mars) + 16/31 × 1 000 (T2 mars)
    //    = 3 000 + 32 000 / 31 = 4 032,258… → 4 032,26
    expect(r.plannedValue).toBe(4032.26);
    expect(r.earnedValue).toBe(3500);
    // CR = 3 300 (T1) + 300 (T2 du 05/03 ; celui du 25/03 est après) + 400 (ligne) = 4 000
    expect(r.actualCost).toBe(4000);
    expect(r.costVariance).toBe(-500);
    expect(r.scheduleVariance).toBe(-532.26);
    expect(r.cpi).toBe(0.88); // 3 500 ÷ 4 000 = 0,875
    expect(r.spi).toBe(0.87); // 3 500 ÷ 4 032,26 = 0,868…
    expect(r.estimateAtCompletion).toBe(6857.14); // 6 000 × 4 000 ÷ 3 500
    expect(r.periods.find((p) => p.key === '2026-03')!.actual).toBe(1400);
    expect(r.periods.find((p) => p.key === '2026-03')!.status).toBe('current');
  });
});

describe('BAO-24 — jours de travail et bornes de la tâche', () => {
  const march: EarnedValueTaskInput = { cost: 1000, shares: { '2026-03': 1000 }, done: false, actuals: [] };

  it('jours de travail (lundi à vendredi) : 11 jours sur 22 au 16 mars → la moitié', () => {
    const cal = calendarFor(null, { team: null, people: [], project: null }).calendar;
    const r = computeEarnedValue({ asOf: '2026-03-16', periodKind: 'month', calendar: cal, tasks: [march], lines: [] });
    expect(r.plannedValue).toBe(500);
  });

  it('tâche finie avant la date d’état dans la période en cours : comptée entière, pas au prorata du mois', () => {
    const t = { ...march, start: '2026-03-01', end: '2026-03-10' };
    const r = computeEarnedValue({ asOf: '2026-03-16', periodKind: 'month', calendar: null, tasks: [t], lines: [] });
    expect(r.plannedValue).toBe(1000);
    const sansBornes = computeEarnedValue({ asOf: '2026-03-16', periodKind: 'month', calendar: null, tasks: [march], lines: [] });
    expect(sansBornes.plannedValue).toBe(516.13); // 16/31 × 1 000
  });

  it('calendrier propre à la tâche : il prime sur celui du calcul', () => {
    const cal = calendarFor(null, { team: null, people: [], project: null }).calendar;
    const r = computeEarnedValue({ asOf: '2026-03-16', periodKind: 'month', calendar: null, tasks: [{ ...march, calendar: cal }], lines: [] });
    expect(r.plannedValue).toBe(500);
  });

  it('période semaine : clé du lundi, prorata des jours de la semaine', () => {
    const t: EarnedValueTaskInput = { cost: 700, shares: { '2026-03-09': 700 }, done: false, actuals: [] };
    const r = computeEarnedValue({ asOf: '2026-03-11', periodKind: 'week', calendar: null, tasks: [t], lines: [] });
    expect(r.periods.map((p) => p.key)).toEqual(['2026-03-09']);
    expect(r.plannedValue).toBe(300); // lundi, mardi, mercredi : 3/7 × 700
  });
});

describe('BAO-24 — situations du projet', () => {
  it('projet en avance et sous le coût : SPI et CPI au-dessus de 1', () => {
    const t: EarnedValueTaskInput = { cost: 1000, shares: { '2026-03': 1000 }, done: true, actuals: [{ date: '2026-03-10', amount: 500 }] };
    const r = computeEarnedValue({ asOf: '2026-03-16', periodKind: 'month', calendar: null, tasks: [t], lines: [] });
    expect(r.plannedValue).toBe(516.13);
    expect(r.earnedValue).toBe(1000);
    expect(r.actualCost).toBe(500);
    expect(r.spi).toBe(1.94); // 1 000 ÷ 516,13
    expect(r.cpi).toBe(2);
    expect(r.estimateAtCompletion).toBe(500);
  });

  it('tâche non commencée (0 %) et terminée (100 %) : règle 0/100 sans reste à faire', () => {
    const todo: EarnedValueTaskInput = { cost: 400, shares: { '2026-01': 400 }, done: false, actuals: [] };
    const done: EarnedValueTaskInput = { cost: 600, shares: { '2026-01': 600 }, done: true, actuals: [] };
    const r = computeEarnedValue({ asOf: '2026-02-10', periodKind: 'month', calendar: null, tasks: [todo, done], lines: [] });
    expect(r.earnedValue).toBe(600);
    expect(r.plannedValue).toBe(1000);
  });

  it('terminée avec un reste à faire saisi : 100 % (la catégorie « terminé » prime)', () => {
    const t: EarnedValueTaskInput = { cost: 1000, shares: { '2026-01': 1000 }, done: true, spent: 1, remaining: 3, actuals: [] };
    const r = computeEarnedValue({ asOf: '2026-02-10', periodKind: 'month', calendar: null, tasks: [t], lines: [] });
    expect(r.earnedValue).toBe(1000);
  });

  it('reste à faire saisi mais temps passé et reste nuls : règle 0/100', () => {
    const t: EarnedValueTaskInput = { cost: 1000, shares: { '2026-01': 1000 }, done: false, spent: 0, remaining: 0, actuals: [] };
    const r = computeEarnedValue({ asOf: '2026-02-10', periodKind: 'month', calendar: null, tasks: [t], lines: [] });
    expect(r.earnedValue).toBe(0);
  });

  it('ligne budgétaire terminée : son prévu est acquis', () => {
    const r = computeEarnedValue({
      asOf: '2026-03-31',
      periodKind: 'month',
      calendar: null,
      tasks: [],
      lines: [{ planned: 800, actual: 900, date: '2026-03-02', done: true }],
    });
    expect(r.earnedValue).toBe(800);
    expect(r.plannedValue).toBe(800);
    expect(r.actualCost).toBe(900);
    expect(r.cpi).toBe(0.89);
  });

  it('ligne datée après la date d’état : ni son prévu ni son réalisé ne comptent encore', () => {
    const r = computeEarnedValue({
      asOf: '2026-03-31',
      periodKind: 'month',
      calendar: null,
      tasks: [],
      lines: [
        { planned: 300, actual: 100, date: '2026-03-31', done: false },
        { planned: 500, actual: 200, date: '2026-04-01', done: false },
      ],
    });
    expect(r.plannedValue).toBe(300);
    expect(r.actualCost).toBe(100);
    expect(r.budgetAtCompletion).toBe(800);
    expect(r.periods.map((p) => [p.key, p.planned, p.actual])).toEqual([
      ['2026-03', 300, 100],
      ['2026-04', 500, null],
    ]);
    // Dans la période en cours : une ligne datée après la date d'état n'entre pas dans le réalisé de la période.
    const mid = computeEarnedValue({
      asOf: '2026-03-16',
      periodKind: 'month',
      calendar: null,
      tasks: [],
      lines: [{ planned: 300, actual: 100, date: '2026-03-20', done: false }],
    });
    expect(mid.periods.map((p) => [p.key, p.status, p.planned, p.actual])).toEqual([['2026-03', 'current', 300, 0]]);
    expect(mid.plannedValue).toBe(0);
  });

  it('date d’état avant le début : rien de prévu, rien de dépensé, indices non calculables', () => {
    const t: EarnedValueTaskInput = { cost: 3000, shares: { '2026-01': 3000 }, done: false, actuals: [] };
    const r = computeEarnedValue({ asOf: '2025-11-15', periodKind: 'month', calendar: null, tasks: [t], lines: [] });
    expect(r.plannedValue).toBe(0);
    expect(r.earnedValue).toBe(0);
    expect(r.actualCost).toBe(0);
    expect(r.costVariance).toBe(0);
    expect(r.scheduleVariance).toBe(0);
    expect(r.cpi).toBeNull();
    expect(r.spi).toBeNull();
    expect(r.estimateAtCompletion).toBeNull();
    expect(r.budgetAtCompletion).toBe(3000);
    expect(r.periods.map((p) => [p.key, p.status])).toEqual([
      ['2025-11', 'current'],
      ['2025-12', 'future'],
      ['2026-01', 'future'],
    ]);
  });

  it('date d’état après la fin : la VP vaut le budget à l’achèvement', () => {
    const r = computeEarnedValue(caseOf('2026-06-30'));
    expect(r.plannedValue).toBe(6000);
    expect(r.budgetAtCompletion).toBe(6000);
    expect(r.spi).toBe(0.58); // 3 500 ÷ 6 000
    expect(r.actualCost).toBe(4300); // tout le réalisé daté : 3 300 + 600 + 400
    expect(r.periods.map((p) => p.key)).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']);
    expect(r.periods.at(-1)!.earnedCumulative).toBe(3500);
    expect(r.periods.at(-1)!.plannedCumulative).toBe(6000);
  });

  it('sans coût réel : CPI et projection non calculables (jamais 0 ni l’infini), SPI calculé', () => {
    const t: EarnedValueTaskInput = { cost: 1000, shares: { '2026-01': 1000 }, done: false, spent: 1, remaining: 1, actuals: [] };
    const r = computeEarnedValue({ asOf: '2026-02-01', periodKind: 'month', calendar: null, tasks: [t], lines: [] });
    expect(r.actualCost).toBe(0);
    expect(r.cpi).toBeNull();
    expect(r.estimateAtCompletion).toBeNull();
    expect(r.spi).toBe(0.5);
    expect(r.explanations.find((e) => e.key === 'cpi')!.text).toMatch(/non calculable/);
    expect(r.explanations.find((e) => e.key === 'estimateAtCompletion')!.text).toMatch(/non calculable/);
  });

  it('période vide : ligne de série à zéro, cumul reporté', () => {
    const t: EarnedValueTaskInput = { cost: 2000, shares: { '2026-01': 1000, '2026-03': 1000 }, done: false, actuals: [{ date: '2026-01-05', amount: 200 }] };
    const r = computeEarnedValue({ asOf: '2026-03-31', periodKind: 'month', calendar: null, tasks: [t], lines: [] });
    const feb = r.periods.find((p) => p.key === '2026-02')!;
    expect(feb.planned).toBe(0);
    expect(feb.plannedCumulative).toBe(1000);
    expect(feb.actual).toBe(0);
    expect(feb.actualCumulative).toBe(200);
  });

  it('aucun élément : zéros, indices non calculables, aucune période', () => {
    const r = computeEarnedValue({ asOf: '2026-03-31', periodKind: 'month', calendar: null, tasks: [], lines: [] });
    expect(r.budgetAtCompletion).toBe(0);
    expect(r.cpi).toBeNull();
    expect(r.spi).toBeNull();
    expect(r.periods).toEqual([]);
  });
});

// D-271, réponse 11 (lecture de la coordination) : « réalisé valorisé » pour une tâche, « payé » pour une ligne (alignement de la coordination, P-6 à BAO-24).
describe('BAO-24 — éléments écartés, avec leur raison', () => {
  it('annulée, sans date, sans coût, sans avancement : hors de VP, VA et BAC ; réalisé daté compté au coût réel', () => {
    const tasks: EarnedValueTaskInput[] = [
      T1,
      { cost: 500, shares: { '2026-01': 500 }, done: true, cancelled: true, actuals: [{ date: '2026-01-10', amount: 50 }] },
      { cost: 500, shares: null, done: false, actuals: [{ date: '2026-01-10', amount: 70 }] },
      { cost: 0, shares: { '2026-01': 0 }, done: false, actuals: [] },
      { cost: null, shares: null, done: false, actuals: [] },
      { cost: 500, shares: { '2026-01': 500 }, done: null, actuals: [] },
    ];
    const lines: EarnedValueLineInput[] = [
      { planned: 300, actual: 20, date: null, done: false },
      { planned: 300, actual: 300, date: '2026-01-10', done: true, cancelled: true },
      { planned: null, actual: null, date: '2026-01-10', done: false },
    ];
    const r = computeEarnedValue({ asOf: '2026-03-31', periodKind: 'month', calendar: null, tasks, lines });
    expect(r.budgetAtCompletion).toBe(3000);
    expect(r.plannedValue).toBe(3000);
    expect(r.earnedValue).toBe(3000);
    // D-264 : 3 300 (T1) + 50 (tâche annulée, datée) + 70 (tâche sans date, réalisé daté) + 300 (ligne annulée datée) = 3 720 ;
    // les 20 de la ligne sans date restent hors du coût réel (D-265, question 6).
    expect(r.actualCost).toBe(3720);
    const ex = (kind: string, reason: string) => r.excluded.find((e) => e.kind === kind && e.reason === reason);
    expect(ex('task', 'cancelled')).toMatchObject({ count: 1, countedActual: 50, uncountedActual: 0 });
    expect(ex('task', 'undated')).toMatchObject({ count: 1, countedActual: 70, uncountedActual: 0 });
    expect(ex('task', 'noCost')).toMatchObject({ count: 2, countedActual: 0, uncountedActual: 0 });
    expect(ex('task', 'noProgress')).toMatchObject({ count: 1, countedActual: 0, uncountedActual: 0 });
    expect(ex('line', 'undated')).toMatchObject({ count: 1, countedActual: 0, uncountedActual: 20 });
    expect(ex('line', 'cancelled')).toMatchObject({ count: 1, countedActual: 300, uncountedActual: 0 });
    expect(ex('line', 'noCost')).toMatchObject({ count: 1, countedActual: 0, uncountedActual: 0 });
    expect(r.excluded).toHaveLength(7);
    for (const e of r.excluded) expect(e.text.length).toBeGreaterThan(0);
  });

  it('réalisé sans date d’une tâche comptée : écarté du coût réel, et dit', () => {
    const t: EarnedValueTaskInput = { ...T1, actuals: [...T1.actuals, { date: null, amount: 90 }] };
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [t, T2] });
    expect(r.actualCost).toBe(4300);
    expect(r.excluded).toEqual([
      expect.objectContaining({ kind: 'actual', reason: 'undated', count: 1, countedActual: 0, uncountedActual: 90 }),
    ]);
    expect(r.excluded[0]!.text).toBe('1 réalisé valorisé sans date d’une tâche comptée : 90,00, non compté.');
  });

  it('m1 : réalisé sans date de 0 € ou de +50 puis −50 : la raison « sans date » reste dite, avec « montant net nul »', () => {
    const zero: EarnedValueTaskInput = { ...T1, actuals: [...T1.actuals, { date: null, amount: 0 }] };
    const a = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [zero, T2] });
    expect(a.actualCost).toBe(4300);
    expect(a.excluded[0]!.text).toBe('1 réalisé valorisé sans date d’une tâche comptée : montant net nul, non compté.');
    const net: EarnedValueTaskInput = { ...T1, actuals: [...T1.actuals, { date: null, amount: 50 }, { date: null, amount: -50 }] };
    const b = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [net, T2] });
    expect(b.actualCost).toBe(4300);
    expect(b.excluded[0]).toMatchObject({ count: 2, countedActual: 0, uncountedActual: 0 });
    expect(b.excluded[0]!.text).toBe('2 réalisés valorisés sans date de tâches comptées : montant net nul, non compté.');
  });

  it('m2 : réalisés sans date de plusieurs tâches comptées : pluriel accordé', () => {
    const t1: EarnedValueTaskInput = { ...T1, actuals: [...T1.actuals, { date: null, amount: 90 }] };
    const t2: EarnedValueTaskInput = { ...T2, actuals: [...T2.actuals, { date: null, amount: 10 }] };
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [t1, t2] });
    expect(r.actualCost).toBe(4300);
    expect(r.excluded[0]!.text).toBe('2 réalisés valorisés sans date de tâches comptées : 100,00, non compté.');
  });

  it('m3 : une seule formule « sans date » pour la tâche sans date et pour la raison du coût réel', () => {
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, T2, { cost: 500, shares: null, done: false, actuals: [{ date: '2026-02-01', amount: 70 }] }] });
    expect(r.excluded[0]!.text).toContain('tâche sans date');
    const cr = r.explanations.find((e) => e.key === 'actualCost')!.text;
    expect(cr).toContain('sans date, sans avancement');
    expect(cr).not.toContain('planning');
  });

  it('m5 : montant négatif (correction, avoir) sur un élément écarté : il fait baisser le coût réel, 3 300 → 3 250', () => {
    const avoir: EarnedValueTaskInput = { cost: 500, shares: { '2026-01': 500 }, done: true, cancelled: true, actuals: [{ date: '2026-01-20', amount: -50 }] };
    const sans = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1], lines: [] });
    expect(sans.actualCost).toBe(3300);
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, avoir], lines: [] });
    expect(r.actualCost).toBe(3250);
    expect(r.excluded[0]).toMatchObject({ reason: 'cancelled', countedActual: -50, uncountedActual: 0 });
    expect(r.periods.find((p) => p.status === 'current')!.actualCumulative).toBe(3250);
  });

  it('la sortie ne contient que des agrégats : aucune donnée d’entrée recopiée par élément', () => {
    const r = computeEarnedValue(caseOf('2026-03-31'));
    expect(Object.keys(r).sort()).toEqual(
      [
        'actualCost',
        'asOf',
        'budgetAtCompletion',
        'calendarDays',
        'costVariance',
        'cpi',
        'earnedValue',
        'estimateAtCompletion',
        'excluded',
        'explanations',
        'periodKind',
        'periods',
        'plannedValue',
        'scheduleVariance',
        'spi',
      ].sort(),
    );
  });
});

describe('BAO-24 — relance D-264 : réalisé daté d’un élément écarté compté au coût réel', () => {
  /** Question du propriétaire : une tâche annulée qui a déjà coûté 500 (D-264, question 5). */
  const T3 = (date: string | null): EarnedValueTaskInput => ({
    cost: 1000,
    shares: { '2026-02': 1000 },
    done: false,
    cancelled: true,
    actuals: [{ date, amount: 500 }],
  });
  const plain = (s: string) => s.replace(/\u00a0/g, ' ');
  const text = (r: ReturnType<typeof computeEarnedValue>, k: string) => plain(r.explanations.find((e) => e.key === k)!.text);

  it('tâche annulée, 500 datés du 10/02 : CR 4 800, CPI 0,73, projection 8 228,57 ; VP, VA, SPI et BAC inchangés', () => {
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, T2, T3('2026-02-10')] });
    expect(r.plannedValue).toBe(5000);
    expect(r.earnedValue).toBe(3500);
    expect(r.actualCost).toBe(4800); // 4 300 + 500
    expect(r.costVariance).toBe(-1300);
    expect(r.cpi).toBe(0.73); // 3 500 ÷ 4 800 = 0,729…
    expect(r.spi).toBe(0.7);
    expect(r.budgetAtCompletion).toBe(6000); // T3 hors du budget
    expect(r.estimateAtCompletion).toBe(8228.57); // 6 000 × 4 800 ÷ 3 500 = 8 228,571…
    expect(r.excluded).toEqual([
      expect.objectContaining({ kind: 'task', reason: 'cancelled', count: 1, countedActual: 500, uncountedActual: 0 }),
    ]);
    const t = plain(r.excluded[0]!.text);
    expect(t).toBe('1 tâche annulée : hors de la valeur acquise ; réalisé valorisé compté au coût réel : 500,00.');
    expect(t).not.toContain('non compté');
    expect(text(r, 'actualCost')).toContain('dont 500,00 de réalisé valorisé ou de payé d’éléments écartés de la valeur acquise');
    expect(text(r, 'cpi')).toContain('compte aussi l’argent dépensé sur des éléments écartés');
  });

  it('même tâche, réalisé daté du 05/04 (après la date d’état) : hors du CR, dit « daté après le 31/03/2026 »', () => {
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, T2, T3('2026-04-05')] });
    expect(r.actualCost).toBe(4300);
    expect(r.excluded[0]).toMatchObject({ countedActual: 0, uncountedActual: 500 });
    expect(plain(r.excluded[0]!.text)).toContain('réalisé valorisé daté après le 31/03/2026, non compté : 500');
    expect(text(r, 'actualCost')).not.toContain('dont');
    expect(text(r, 'cpi')).not.toContain('éléments écartés');
  });

  it('réalisé sans date d’une tâche annulée : hors du CR, dit « réalisé sans date, non compté »', () => {
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, T2, T3(null)] });
    expect(r.actualCost).toBe(4300);
    expect(r.excluded[0]).toMatchObject({ countedActual: 0, uncountedActual: 500 });
    expect(plain(r.excluded[0]!.text)).toContain('réalisé valorisé sans date, non compté : 500');
  });

  it('ligne annulée datée du 10/01 (prévu 300, réalisé 300) : CR + 300 ; VP, VA et BAC inchangées', () => {
    const cancelledLine: EarnedValueLineInput = { planned: 300, actual: 300, date: '2026-01-10', done: true, cancelled: true };
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), lines: [L, cancelledLine] });
    expect(r.actualCost).toBe(4600);
    expect(r.plannedValue).toBe(5000);
    expect(r.earnedValue).toBe(3500);
    expect(r.budgetAtCompletion).toBe(6000);
    expect(r.periods.find((p) => p.key === '2026-01')!.actual).toBe(1400);
    expect(r.periods.find((p) => p.key === '2026-01')!.planned).toBe(1000);
    const late = computeEarnedValue({ ...caseOf('2026-03-31'), lines: [L, { ...cancelledLine, date: '2026-04-10' }] });
    expect(late.actualCost).toBe(4300);
    expect(late.excluded[0]).toMatchObject({ kind: 'line', reason: 'cancelled', countedActual: 0, uncountedActual: 300 });
  });

  it('séries : le réalisé de février prend les 500, le cumul de mars égale le CR ; le prévu ne bouge pas', () => {
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, T2, T3('2026-02-10')] });
    expect(r.periods.map((p) => p.planned)).toEqual([1000, 2000, 2000, 1000]);
    expect(r.periods.map((p) => p.actual)).toEqual([1100, 2000, 1700, null]);
    expect(r.periods.map((p) => p.actualCumulative)).toEqual([1100, 3100, 4800, null]);
    expect(r.periods.find((p) => p.status === 'current')!.actualCumulative).toBe(r.actualCost);
  });

  it('réalisé daté d’un élément écarté hors des périodes des éléments comptés : la série s’étend jusqu’à lui', () => {
    const early = { ...T3('2025-12-15'), shares: null };
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, T2, early] });
    expect(r.actualCost).toBe(4800);
    expect(r.periods[0]).toMatchObject({ key: '2025-12', planned: 0, actual: 500, actualCumulative: 500 });
    expect(r.periods.find((p) => p.status === 'current')!.actualCumulative).toBe(4800);
  });

  it('m1 : réalisé d’une tâche annulée daté le jour même de la date d’état (31/03) : compté dans le CR', () => {
    const r = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, T2, T3('2026-03-31')] });
    expect(r.actualCost).toBe(4800);
    expect(r.excluded[0]).toMatchObject({ countedActual: 500, uncountedActual: 0 });
    const lendemain = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, T2, T3('2026-04-01')] });
    expect(lendemain.actualCost).toBe(4300);
  });

  it('m2 : réalisé daté d’une tâche « sans coût » ou « sans avancement » : compté dans le CR jusqu’à la date d’état', () => {
    const noCost: EarnedValueTaskInput = { cost: 0, shares: null, done: false, actuals: [{ date: '2026-02-10', amount: 200 }, { date: '2026-04-05', amount: 60 }] };
    const a = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, T2, noCost] });
    expect(a.actualCost).toBe(4500);
    expect(a.excluded[0]).toMatchObject({ reason: 'noCost', countedActual: 200, uncountedActual: 60 });
    const noProgress: EarnedValueTaskInput = { cost: 800, shares: { '2026-02': 800 }, done: null, actuals: [{ date: '2026-02-12', amount: 150 }] };
    const b = computeEarnedValue({ ...caseOf('2026-03-31'), tasks: [T1, T2, noProgress] });
    expect(b.actualCost).toBe(4450);
    expect(b.excluded[0]).toMatchObject({ reason: 'noProgress', countedActual: 150, uncountedActual: 0 });
  });
});

describe('BAO-24 étape 2a, relance 1 — plafond de l’avancement (D-274, réponse 18)', () => {
  /** « Recette » : prévue 4 j (2 000 €), 5 j passés (2 500 € de réalisé valorisé), non terminée, reste seulement calculé (0). */
  const RECETTE: EarnedValueTaskInput = {
    cost: 2000,
    shares: { '2026-03': 1000, '2026-04': 1000 },
    done: false,
    spent: 5,
    remaining: 0,
    planned: 4,
    remainingSource: 'computed',
    actuals: [{ date: '2026-03-20', amount: 2500 }],
  };
  const run = (over: Partial<EarnedValueTaskInput>) =>
    computeEarnedValue({ asOf: '2026-04-30', periodKind: 'month', calendar: null, tasks: [{ ...RECETTE, ...over }], lines: [] });

  it('exemple du propriétaire : 5 j passés sur 4 prévus, non terminée, reste calculé → 4 ÷ 5 = 80 % : VA 1 600, SPI 0,80, CPI 0,64', () => {
    const r = run({});
    expect(r.plannedValue).toBe(2000);
    expect(r.earnedValue).toBe(1600);
    expect(r.actualCost).toBe(2500);
    expect(r.spi).toBe(0.8);
    expect(r.cpi).toBe(0.64);
  });

  it('reste réestimé à la main, même à 0 : respecté tel quel → 100 %', () => {
    expect(run({ remainingSource: 'reestimated' }).earnedValue).toBe(2000);
    // Réestimé à 5 : 5 ÷ (5 + 5) = 50 %, jamais ramené à 80 %.
    expect(run({ remainingSource: 'reestimated', remaining: 5 }).earnedValue).toBe(1000);
  });

  it('tâche terminée : 100 %, quelle que soit la source du reste', () => {
    expect(run({ done: true, remainingSource: 'done' }).earnedValue).toBe(2000);
    expect(run({ done: true }).earnedValue).toBe(2000);
  });

  it('temps passé sous le prévu : avancement d’aujourd’hui, inchangé (1 ÷ (1 + 3) = 25 %)', () => {
    expect(run({ spent: 1, remaining: 3 }).earnedValue).toBe(500);
  });

  it('à égalité (4 j passés sur 4 prévus), non terminée, reste calculé : jamais 100 %, au plus 90 % (D-274, réponse 19) → 1 800', () => {
    expect(run({ spent: 4, remaining: 0 }).earnedValue).toBe(1800);
    // La condition ne lit pas le reste : une source « calculée » à reste non nul avec passé ≥ prévu plafonne aussi (4 ÷ 4, borné à 90 %).
    expect(run({ spent: 4, remaining: 1 }).earnedValue).toBe(1800);
    // Reste réestimé à la main (4 passés, reste 1) : intact, 4 ÷ 5 = 80 %.
    expect(run({ spent: 4, remaining: 1, remainingSource: 'reestimated' }).earnedValue).toBe(1600);
  });

  it('prévu absent ou nul, reste calculé : borne de 90 % seule (relance 3) ; source du reste absente ou « none » : pas de plafond', () => {
    // Relance 3 (D-274) : la borne de 90 % ne lit plus le prévu ; sans prévu, seul le rapport prévu ÷ passé tombe.
    expect(run({ planned: undefined }).earnedValue).toBe(1800);
    expect(run({ planned: null }).earnedValue).toBe(1800);
    expect(run({ planned: 0 }).earnedValue).toBe(1800);
    expect(run({ remainingSource: undefined }).earnedValue).toBe(2000);
    expect(run({ remainingSource: null }).earnedValue).toBe(2000);
    expect(run({ remainingSource: 'none' }).earnedValue).toBe(2000);
  });

  it('le cas chiffré de la fiche ne change pas avec les deux champs (aucune tâche au plafond)', () => {
    const r = computeEarnedValue(caseOf('2026-03-31', { tasks: [{ ...T1, planned: 6, remainingSource: 'done' }, { ...T2, planned: 4, remainingSource: 'computed' }] }));
    expect([r.plannedValue, r.earnedValue, r.actualCost, r.cpi, r.spi, r.estimateAtCompletion]).toEqual([5000, 3500, 4300, 0.81, 0.7, 7371.43]);
  });

  it('borne de 90 % exportée du noyau, et cas de la réponse 19 un à un (avancement = VA ÷ 2 000)', () => {
    expect(UNFINISHED_PROGRESS_CAP).toBe(0.9);
    const progress = (over: Partial<EarnedValueTaskInput>) => run(over).earnedValue / 2000;
    expect(progress({ spent: 4, remaining: 0 })).toBe(0.9); // 4 sur 4
    expect(progress({ spent: 4.2, remaining: 0 })).toBe(0.9); // 4,2 sur 4 : 4 ÷ 4,2 ≈ 95 %, borné à 90 %
    expect(progress({ spent: 5, remaining: 0 })).toBe(0.8); // 5 sur 4 : 4 ÷ 5
    expect(progress({ spent: 4, remaining: 0, remainingSource: 'reestimated' })).toBe(1); // réestimé à 0
    expect(progress({ spent: 4, remaining: 0, done: true })).toBe(1); // terminée
    expect(progress({ spent: 4, remaining: 0, done: true, remainingSource: 'done' })).toBe(1); // terminée, source « done »
    expect(progress({ spent: 3, remaining: 1 })).toBe(0.75); // 3 sur 4, reste 1 : ratio d'aujourd'hui
  });

  it('l’explication de la valeur acquise dit le plafond', () => {
    const text = run({}).explanations.find((e) => e.key === 'earnedValue')!.text;
    expect(text).toContain(EV_CAP_PHRASE);
    expect(text).toContain('terminée : 100 %');
  });
});

/** Phrase de la borne dans l'explication `earnedValue` (relance 3 : la borne de 90 % vaut avant le prévu). */
const EV_CAP_PHRASE =
  'tant que la tâche n’est pas terminée et que personne n’a réestimé son reste à faire, au plus 90 % ; quand le temps passé dépasse le prévu, au plus prévu ÷ passé ; un reste réestimé à la main, même à 0, est respecté (100 % à 0)';

describe('BAO-24 étape 2a, relance 3 — borne de 90 % pour toute tâche non terminée au reste calculé (D-274)', () => {
  /** « Recette » : prévue 4 j (2 000 €), non terminée, reste jamais réestimé (calculé : prévu − passé, borné à 0). */
  const recette = (spent: number, over: Partial<EarnedValueTaskInput> = {}): EarnedValueTaskInput => ({
    cost: 2000,
    shares: { '2026-03': 1000, '2026-04': 1000 },
    done: false,
    spent,
    remaining: Math.max(4 - spent, 0),
    planned: 4,
    remainingSource: 'computed',
    actuals: [],
    ...over,
  });
  const progress = (spent: number, over: Partial<EarnedValueTaskInput> = {}) =>
    computeEarnedValue({ asOf: '2026-04-30', periodKind: 'month', calendar: null, tasks: [recette(spent, over)], lines: [] }).earnedValue / 2000;

  it('avant le prévu : 3,6 j, 3,9 j et 3,99 j sur 4 → 90 % (et non plus 97,5 % ni 99,75 %)', () => {
    expect(progress(3.6)).toBe(0.9);
    expect(progress(3.9)).toBe(0.9);
    expect(progress(3.99)).toBe(0.9);
  });

  it('au prévu et après : 4 et 4,2 sur 4 → 90 % ; 5 sur 4 → 80 % ; sous la borne, 2 sur 4 → 50 % (inchangé)', () => {
    expect(progress(4)).toBe(0.9);
    expect(progress(4.2)).toBe(0.9);
    expect(progress(5)).toBe(0.8);
    expect(progress(2)).toBe(0.5);
  });

  it('reste réestimé à 0 → 100 % ; réestimé à 0,1 après 3,9 j → 97,5 % (aucune borne) ; terminée → 100 %', () => {
    expect(progress(3.9, { remaining: 0, remainingSource: 'reestimated' })).toBe(1);
    expect(progress(3.9, { remaining: 0.1, remainingSource: 'reestimated' })).toBeCloseTo(0.975, 10);
    expect(progress(3.9, { done: true })).toBe(1);
    expect(progress(3.9, { done: true, remainingSource: 'done' })).toBe(1);
    expect(progress(5, { done: true })).toBe(1);
  });

  it('état inconnu (`done: null`), reste calculé : borné comme une tâche non terminée', () => {
    expect(progress(3.9, { done: null })).toBe(0.9);
    expect(progress(5, { done: null })).toBe(0.8);
  });

  it('entrée sans source ou de source « none » : règle d’avant (3,9 j, reste 0,1 → 97,5 %)', () => {
    expect(progress(3.9, { remainingSource: undefined })).toBeCloseTo(0.975, 10);
    expect(progress(3.9, { remainingSource: null })).toBeCloseTo(0.975, 10);
    expect(progress(3.9, { remainingSource: 'none' })).toBeCloseTo(0.975, 10);
  });

  it('suite de jours 3,0 → 3,9 → 4,0 : jamais en baisse jusqu’au prévu ; puis 4,5 → 88,9 % (baisse attendue après le prévu, réponse 18)', () => {
    const days = [3, 3.5, 3.6, 3.9, 3.99, 4];
    const seq = days.map((d) => progress(d));
    for (let i = 1; i < seq.length; i++) expect(seq[i], `${days[i - 1]} → ${days[i]}`).toBeGreaterThanOrEqual(seq[i - 1]!);
    expect(seq[0]).toBe(0.75);
    expect(seq[seq.length - 1]).toBe(0.9);
    expect(Math.round(progress(4.5) * 1000) / 1000).toBe(0.889);
    expect(progress(4.5)).toBeLessThan(0.9);
  });

  it('exemple de la décision en montants : 3,9 j → 1 800 € ; 4 j → 1 800 € ; 5 j → 1 600 €', () => {
    expect(progress(3.9) * 2000).toBe(1800);
    expect(progress(4) * 2000).toBe(1800);
    expect(progress(5) * 2000).toBe(1600);
  });
});

describe('BAO-24 étape 2a, relance 1 — R1 : lectures du projet décidées dans l’aperçu des permissions', () => {
  const READS = ['finance.config', 'finance.budget', 'projects.get'];
  const mine = (decisions: Record<string, string>, account: unknown = { id: 'a' }) => ({ account, capabilities: Object.entries(decisions).map(([method, decision]) => ({ method, decision })) });
  const all = (decision: string) => Object.fromEntries(READS.map((m) => [m, decision]));

  it('mode individuel : oui ; en équipe : les trois lectures entières (`always` ou `granted`)', () => {
    expect(earnedValueReadsDecided(mine({}, null))).toBe(true);
    expect(earnedValueReadsDecided(mine(all('granted')))).toBe(true);
    expect(earnedValueReadsDecided(mine(all('always')))).toBe(true);
    expect(earnedValueReadsDecided(mine({}))).toBe(false);
  });

  it.each(READS)('`%s` partielle, refusée ou absente : non', (method) => {
    for (const decision of ['partial', 'denied', 'unknown']) expect(earnedValueReadsDecided(mine({ ...all('granted'), [method]: decision })), decision).toBe(false);
    const { [method]: _absent, ...rest } = all('granted');
    expect(earnedValueReadsDecided(mine(rest))).toBe(false);
  });
});

describe('BAO-24 — explications écrites', () => {
  it('une explication par chiffre, avec la règle et les montants en français', () => {
    const r = computeEarnedValue(caseOf('2026-03-31'));
    expect(r.explanations.map((e) => e.key)).toEqual([
      'plannedValue',
      'earnedValue',
      'actualCost',
      'costVariance',
      'scheduleVariance',
      'cpi',
      'spi',
      'budgetAtCompletion',
      'estimateAtCompletion',
    ]);
    // `formatAmount` sépare les milliers par une espace insécable : on la ramène à une espace simple pour comparer.
    const text = (k: string) => r.explanations.find((e) => e.key === k)!.text.replace(/\u00a0/g, ' ');
    expect(text('plannedValue')).toContain('5 000');
    expect(text('plannedValue')).toContain('31/03/2026');
    expect(text('plannedValue')).toContain('jours du calendrier');
    expect(text('cpi')).toContain('0,81');
    expect(text('cpi')).toContain('moins de 1 : plus cher que prévu');
    expect(text('spi')).toContain('0,70');
    expect(text('spi')).toContain('moins de 1 : en retard sur le prévu');
    expect(text('costVariance')).toContain('−800');
    expect(text('estimateAtCompletion')).toContain('7 371,43');
    expect(r.calendarDays).toBe(true);
  });

  it('jours de travail lus : l’explication ne parle pas de jours du calendrier', () => {
    const cal = calendarFor(null, { team: null, people: [], project: null }).calendar;
    const r = computeEarnedValue(caseOf('2026-03-16', { calendar: cal }));
    expect(r.calendarDays).toBe(false);
    expect(r.explanations.find((e) => e.key === 'plannedValue')!.text).toContain('jours de travail');
  });

  it('date d’état invalide : erreur explicite', () => {
    expect(() => computeEarnedValue(caseOf('2026-02-30'))).toThrow(/date d’état/i);
  });
});
