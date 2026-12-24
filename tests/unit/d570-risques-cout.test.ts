/** D-570 (UC-17) : coût probable des risques, réserve conseillée, opportunités, retour en arrière dans l'historique. */
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { resolveChangesConfig } from '../../src/core/changes/config';
import { resolveDeliverablesConfig, validateDeliverablesConfig } from '../../src/core/deliverables/config';
import { resolveFinanceConfig, validateFinanceConfig } from '../../src/core/finance/config';
import { resolveRaidConfig, validateRaidConfig } from '../../src/core/raid/config';
import { residualOf } from '../../src/core/raid/review';
import { riskLevelCells } from '../../src/core/risks/columns';
import { computeExposure, computeRiskRegister, computeRiskTrend, costSpread, expectedCost, itemAsOf, resolveRisksConfig, trendDates, validateRisksConfig } from '../../src/core/risks';

const def = simpleMethod;
const risks = resolveRisksConfig(def).config!;
const raid = resolveRaidConfig(def).config!;
let n = 0;
const risk = (fields: Item['fields'], over: Partial<Item> = {}): Item => {
  n++;
  return {
    id: `r${n}`, projectId: 'p', typeKey: 'risque', ref: `RQ-${n}`, seq: n, title: `Risque ${n}`, state: 'identifie', fields, phase: null, origin: { kind: 'manual' },
    createdAt: '2026-01-10T10:00:00.000Z', createdBy: 'A', updatedAt: '2026-01-10T10:00:00.000Z', updatedBy: 'A', deletedAt: null, rev: 1, ...over,
  } as Item;
};
const event = (entityId: string, at: string, action: string, changes: HistoryEvent['changes'] = []): HistoryEvent => ({
  seq: Date.parse(at), id: at, at, actorId: null, actorName: null, projectId: 'p', entityKind: 'item', entityId, action, changes, data: null, correlationId: null,
});

describe('réglages des méthodes fournies en préparation', () => {
  it('chaque bloc est valide et porte les réglages nouveaux', () => {
    for (const m of [simpleMethod, phasesMethod]) {
      expect(resolveRisksConfig(m).issues).toEqual([]);
      expect(resolveRaidConfig(m).issues).toEqual([]);
      expect(resolveFinanceConfig(m).issues).toEqual([]);
      expect(resolveFinanceConfig(m).config?.budget?.transfers?.typeKey).toBe('virement');
      expect(resolveRaidConfig(m).config?.riskReviews).toHaveLength(1);
    }
    expect(resolveChangesConfig(phasesMethod).config?.types[0]?.urgencyField).toBe('urgence');
    expect(resolveDeliverablesConfig(phasesMethod).config?.types[0]?.submittedState).toBe('a_valider');
    expect(resolveDeliverablesConfig(simpleMethod)).toEqual({ config: null, source: 'none', issues: [] });
  });

  it('un réglage faux est refusé avec sa place', () => {
    const paths = (r: { issues: { path?: string }[] }) => r.issues.map((i) => i.path);
    const edit = (key: string, change: (b: any) => void): MethodDefinition => {
      const m = structuredClone(phasesMethod);
      change(m.modules![key]);
      return m;
    };
    const check = (key: string, validate: (b: unknown, d: MethodDefinition) => { issues: { path?: string }[] }, change: (b: any) => void) => {
      const m = edit(key, change);
      return paths(validate(m.modules![key], m));
    };
    expect(check('risks', validateRisksConfig, (b) => delete b.types[0].opportunityOption)).toEqual(['modules.risks.types.0.opportunityOption']);
    expect(check('risks', validateRisksConfig, (b) => (b.types[0].opportunityOption = 'inconnue'))).toEqual(['modules.risks.types.0.opportunityOption']);
    expect(check('risks', validateRisksConfig, (b) => (b.types[0].probabilityPercents = { autre: 10 }))).toEqual(['modules.risks.types.0.probabilityPercents.autre']);
    expect(check('risks', validateRisksConfig, (b) => (b.types[0].probabilityPercents.rare = 120))).toEqual(['modules.risks.types.0.probabilityPercents.rare']);
    expect(check('raid', validateRaidConfig, (b) => (b.decisions[0].dueField = 'motif'))).toEqual(['modules.raid.decisions.0.dueField']);
    expect(check('finance', validateFinanceConfig, (b) => (b.budget.transfers.toField = 'ligne_origine'))).toEqual(['modules.finance.budget.transfers.toField']);
    expect(check('finance', validateFinanceConfig, (b) => (b.budget.transfers.fromField = 'montant'))).toEqual(['modules.finance.budget.transfers.fromField']);
    expect(check('finance', validateFinanceConfig, (b) => (b.budget.reserveCategories = ['inconnue']))).toEqual(['modules.finance.budget.reserveCategories.0']);
    expect(check('finance', validateFinanceConfig, (b) => delete b.budget.types[0].unitPriceField)).toEqual(['modules.finance.budget.types.0.unitPriceField']);
    expect(check('deliverables', validateDeliverablesConfig, (b) => (b.types[0].acceptedState = 'a_valider'))).toEqual(['modules.deliverables.types.0.acceptedState']);
    expect(check('deliverables', validateDeliverablesConfig, (b) => (b.types[0].reworkState = 'a_valider'))).toEqual(['modules.deliverables.types.0.reworkState']);
  });
});

describe('répartition du coût total', () => {
  it('sans risque : tout à zéro', () => expect(costSpread([])).toEqual({ expected: 0, p50: 0, p80: 0, p90: 0, worst: 0, best: 0 }));

  it('un seul risque à 30 % : rien dans 70 % des cas, son coût au-delà', () => {
    expect(costSpread([{ percent: 30, amount: 1000 }])).toEqual({ expected: 300, p50: 0, p80: 1000, p90: 1000, worst: 1000, best: 0 });
  });

  it('deux risques indépendants : valeurs calculées à la main', () => {
    // 0 : 0,35 ; 100 : 0,35 ; 200 : 0,15 ; 300 : 0,15.
    expect(costSpread([{ percent: 50, amount: 100 }, { percent: 30, amount: 200 }])).toMatchObject({ expected: 110, p50: 100, p80: 200, p90: 300 });
  });

  it('un seuil atteint tout juste est retenu malgré l’arrondi binaire', () => {
    expect(costSpread([{ percent: 20, amount: 100 }]).p80).toBe(0);
    expect(costSpread([{ percent: 10, amount: 100 }]).p90).toBe(0);
  });

  it('une chance de 0 ou de 100 % est respectée ; une opportunité compte en moins', () => {
    expect(costSpread([{ percent: 0, amount: 900 }])).toMatchObject({ worst: 0, p90: 0 });
    expect(costSpread([{ percent: 100, amount: 900 }, { percent: 100, amount: -200 }])).toEqual({ expected: 700, p50: 700, p80: 700, p90: 700, worst: 900, best: -200 });
  });

  it('cent risques tous différents : résultat stable, proche de la loi normale, en peu de temps', () => {
    const many = Array.from({ length: 100 }, (_, i) => ({ percent: 30, amount: 1000 + i * 37.13 }));
    const mean = many.reduce((s, r) => s + 0.3 * r.amount, 0);
    const sd = Math.sqrt(many.reduce((s, r) => s + 0.21 * r.amount ** 2, 0));
    const got = costSpread(many);
    expect(got.expected).toBeCloseTo(mean, 0);
    expect(Math.abs(got.p80 - (mean + 0.8416 * sd)) / mean).toBeLessThan(0.01);
    expect(costSpread(many)).toEqual(got);
  });
});

describe('coût probable d’un projet', () => {
  it('avant et après traitement, opportunité, délai, risques à chiffrer', () => {
    const items = [
      risk({ probabilite: 'probable', impact: 'fort', cout_si_arrive: 10000, delai_si_arrive: 10, probabilite_apres: 'rare', cout_apres: 4000, cout_traitement: 500 }),
      risk({ nature: 'opportunite', probabilite: 'possible', cout_si_arrive: 2000 }),
      risk({ probabilite: 'possible' }),
      risk({ probabilite: 'probable', cout_si_arrive: 50000 }, { state: 'clos' }),
      risk({ probabilite: 'probable', cout_si_arrive: 50000 }, { deletedAt: '2026-02-01T00:00:00.000Z' }),
    ];
    const x = computeExposure(def, risks, raid, items);
    expect(x.lines.map((l) => [l.expected, l.expectedAfter, l.treated, l.treatmentGain])).toEqual([[-600, -600, false, null], [6000, 400, true, 5100]]);
    expect(x.before).toMatchObject({ expected: 5400, worst: 10000, best: -2000 });
    expect(x.after.expected).toBe(-200);
    expect(x.reserve).toBe(0);
    expect(x.expectedDelay).toBe(6);
    expect(x.missing.map((m) => m.id)).toEqual([items[2]!.id]);
  });

  it('réserve conseillée : jamais moins que le coût probable', () => {
    const x = computeExposure(def, risks, raid, [risk({ probabilite: 'rare', impact: 'fort', cout_si_arrive: 8000 })]);
    expect(x.after.p80).toBe(0);
    expect(x.reserve).toBe(800);
  });

  it('le total est la somme des montants affichés ; une opportunité n’a pas de niveau', () => {
    const items = [1, 2, 3].map(() => risk({ probabilite: 'rare', impact: 'fort', cout_si_arrive: 10.05 }));
    const x = computeExposure(def, risks, raid, items);
    expect(x.before.expected).toBe(Math.round(x.lines.reduce((n, l) => n + l.expected, 0) * 100) / 100);
    expect(expectedCost(def, risks, raid, items)).toBe(x.after.expected);
    const chance = risk({ nature: 'opportunite', probabilite: 'quasi_certain', impact: 'critique', probabilite_apres: 'quasi_certain', impact_apres: 'critique' });
    expect(riskLevelCells(def, [chance])[chance.id]!.text).toBe('Opportunité');
    expect(residualOf(def, risks, raid.riskReviews![0]!, chance).level).toBeNull();
  });

  it('une méthode sans chance chiffrée ne montre rien', () => {
    const plain = { ...risks, types: risks.types.map(({ probabilityPercents: _p, ...t }) => t) };
    expect(computeExposure(def, plain, raid, [risk({ probabilite: 'rare', cout_si_arrive: 1 })])).toMatchObject({ configured: false, lines: [], reserve: 0 });
  });

  it('une opportunité n’a ni niveau ni case dans la matrice', () => {
    const items = [risk({ probabilite: 'quasi_certain', impact: 'critique', criticite: 16, nature: 'opportunite' }), risk({ probabilite: 'quasi_certain', impact: 'critique', criticite: 16 })];
    const reg = computeRiskRegister(def, resolveRisksConfig(def), items);
    expect(reg.rows.map((r) => [r.opportunity, r.level?.key ?? null])).toEqual([[true, null], [false, 'critique']]);
    expect(reg.matrix!.cells.flatMap((c) => c.itemIds)).toEqual([items[1]!.id]);
    expect(reg.matrix!.unratedIds).toEqual([]);
  });
});

describe('évolution', () => {
  it('fins de mois puis aujourd’hui, sans doublon le dernier jour du mois', () => {
    expect(trendDates('2026-03-15', 3)).toEqual(['2025-12-31', '2026-01-31', '2026-02-28', '2026-03-15']);
    expect(trendDates('2026-03-31', 1)).toEqual(['2026-02-28', '2026-03-31']);
  });

  it('un élément est retrouvé tel qu’il était', () => {
    const it0 = risk({ probabilite: 'rare', cout_si_arrive: 5 }, { state: 'clos', title: 'Après', deletedAt: '2026-04-01T00:00:00.000Z' });
    const events = [
      event(it0.id, '2026-04-01T00:00:00.000Z', 'deleted'),
      event(it0.id, '2026-03-10T00:00:00.000Z', 'transitioned', [{ field: 'state', before: 'identifie', after: 'clos' }]),
      event(it0.id, '2026-02-10T00:00:00.000Z', 'updated', [{ field: 'title', before: 'Avant', after: 'Après' }, { field: 'fields.probabilite', before: 'probable', after: 'rare' }, { field: 'fields.cout_si_arrive', before: undefined, after: 5 }]),
    ];
    expect(itemAsOf(it0, events, '2026-01-01T00:00:00.000Z')).toBeNull();
    expect(itemAsOf(it0, events, '2026-01-31T23:59:59.999Z')).toMatchObject({ title: 'Avant', state: 'identifie', deletedAt: null, fields: { probabilite: 'probable' } });
    expect(itemAsOf(it0, events, '2026-01-31T23:59:59.999Z')!.fields).not.toHaveProperty('cout_si_arrive');
    expect(itemAsOf(it0, events, '2026-02-28T23:59:59.999Z')).toMatchObject({ title: 'Après', state: 'identifie', fields: { probabilite: 'rare', cout_si_arrive: 5 } });
    expect(itemAsOf(it0, events, '2026-03-31T23:59:59.999Z')).toMatchObject({ state: 'clos', deletedAt: null });
    expect(itemAsOf(it0, events, '2026-04-02T00:00:00.000Z')?.deletedAt).not.toBeNull();
  });

  it('comptes par niveau à chaque date, criticité recalculée', () => {
    const a = risk({ probabilite: 'rare', impact: 'faible', criticite: 1, cout_si_arrive: 1000 });
    const events = [event(a.id, '2026-02-10T00:00:00.000Z', 'updated', [{ field: 'fields.probabilite', before: 'quasi_certain', after: 'rare' }, { field: 'fields.impact', before: 'critique', after: 'faible' }, { field: 'fields.criticite', before: 16, after: 1 }])];
    const points = computeRiskTrend({ def, risks, raid, items: [a], events, dates: trendDates('2026-03-15', 3), endOf: (d) => `${d}T23:59:59.999Z` });
    expect(points.map((p) => [p.date, p.byLevel.critique, p.byLevel.faible, p.expected])).toEqual([['2026-01-31', 1, 0, 900], ['2026-02-28', 0, 1, 100], ['2026-03-15', 0, 1, 100]]);
  });
});
