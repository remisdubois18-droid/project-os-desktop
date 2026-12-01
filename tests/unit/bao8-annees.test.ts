/**
 * BAO-8 étape 4, sous-étape 4c-1 (D-269, D-270, D-271) — plusieurs années, répartition prévue, payé et commandé par année :
 * calcul pur (`src/core/finance/budget-years.ts`), configuration (`endDateField`, `plannedSplitField`), méthode d'exemple et
 * classe « montants » de la répartition vers l'IA (CH-178). Valeurs écrites À LA MAIN d'après les cas chiffrés de la fiche
 * (`docs/chantiers/BAO-8-BUDGET-COMPLET.md`, section « Sous-étape 4c (reprise D-271, moment A, ORCH) »).
 *
 * Rien n'est encore branché sur le budget (4c-2) : les pièces datées (`extra`) sont écrites à la main.
 *
 * Fuseau forcé à UTC−3 le temps de l'essai (restauré ensuite) : une année lue par `new Date('2027-01-01').getFullYear()`
 * y donnerait 2026 (mutation c5 à tuer).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BudgetLinkedSource } from '../../src/core/contracts/api/finance';
import type { MethodDefinition } from '../../src/core/contracts/method';
import {
  budgetLineSpan,
  lineSpan,
  lineYearsOutlook,
  plannedByYear,
  plannedSplitEntries,
  readPlannedSplit,
  realByYear,
  RECOMMENDED_BUDGET_TYPE,
  recommendedFinanceBlock,
  resolveFinanceConfig,
  validateFinanceConfig,
  withRecommendedFinance,
} from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { maskForSend } from '../../src/backend/modules/providers/anonymize';
import { buildContextPack } from '../../src/backend/modules/providers/context-pack';
import { applyDataClasses, classValuesOf, type ClassValue } from '../../src/backend/modules/providers/contexts/classes';

let savedTz: string | undefined;
beforeAll(() => {
  savedTz = process.env.TZ;
  process.env.TZ = 'America/Sao_Paulo';
});
afterAll(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

const Y2026_2027 = lineSpan('2026-02-01', '2027-06-30');
const Y2026 = lineSpan('2026-04-15', null);

describe('années de la ligne (fin de la ligne)', () => {
  it('début et fin : années civiles de la date à la fin', () => {
    expect(Y2026_2027).toEqual({ startYear: 2026, endYear: 2027, endDate: '2027-06-30', issue: null });
  });

  it('sans fin : une seule année', () => {
    expect(Y2026).toEqual({ startYear: 2026, endYear: null, endDate: null, issue: null });
  });

  it('fin avant le début : une seule année, dit', () => {
    expect(lineSpan('2027-03-01', '2026-05-01')).toEqual({ startYear: 2027, endYear: null, endDate: null, issue: 'end_before_start' });
  });

  it('fin dans la même année : une seule année (fin gardée)', () => {
    expect(lineSpan('2026-03-01', '2026-11-30')).toEqual({ startYear: 2026, endYear: 2026, endDate: '2026-11-30', issue: null });
  });

  it('fin sans date de ligne : aucune année connue, fin non retenue, dit', () => {
    expect(lineSpan(null, '2027-01-01')).toEqual({ startYear: null, endYear: null, endDate: null, issue: 'no_start' });
  });

  it('date invalide ignorée (pas devinée)', () => {
    expect(lineSpan('2026-02-01', '2027-02-30')).toEqual({ startYear: 2026, endYear: null, endDate: null, issue: null });
  });

  it('année lue sur la chaîne, jamais par `Date` (fuseau UTC−3) : 1er janvier 2027 reste 2027', () => {
    expect(lineSpan('2026-12-31', '2027-01-01')).toMatchObject({ startYear: 2026, endYear: 2027 });
    expect(lineSpan('2027-01-01', null).startYear).toBe(2027);
  });

  it('lue par la configuration du type (champ `endDateField`)', () => {
    const def = method();
    const type = def.objectTypes.find((t) => t.key === 'ligne_budgetaire');
    const cfg = { typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', dateField: 'date_commande', endDateField: 'fin_ligne' };
    expect(budgetLineSpan(type, cfg, { date_commande: '2026-02-01', fin_ligne: '2027-06-30' })).toEqual(Y2026_2027);
    expect(budgetLineSpan(type, { ...cfg, endDateField: undefined }, { date_commande: '2026-02-01', fin_ligne: '2027-06-30' })).toEqual({ startYear: 2026, endYear: null, endDate: null, issue: null });
  });
});

describe('répartition prévue : lecture « année : montant »', () => {
  it('liste lisible, années croissantes', () => {
    expect(readPlannedSplit('2027 : 1000 ; 2026 : 8000', Y2026_2027)).toEqual({ entries: [{ year: 2026, amount: 8000 }, { year: 2027, amount: 1000 }] });
  });

  it('vide ou absente : aucune répartition (pas illisible)', () => {
    expect(readPlannedSplit('', Y2026_2027)).toBeNull();
    expect(readPlannedSplit('   ', Y2026_2027)).toBeNull();
    expect(readPlannedSplit(undefined, Y2026_2027)).toBeNull();
    expect(readPlannedSplit(null, Y2026_2027)).toBeNull();
  });

  it('écriture française des nombres : espaces des milliers, virgule décimale ; retours à la ligne comme séparateurs', () => {
    expect(readPlannedSplit('2026 : 8 000,50\n2027 : 999.5 ;', Y2026_2027)).toEqual({ entries: [{ year: 2026, amount: 8000.5 }, { year: 2027, amount: 999.5 }] });
  });

  it('illisible : année non numérique, montant négatif, année hors de la ligne, année répétée, entrée sans montant', () => {
    for (const text of ['deux mille vingt-six : 8000', '2026 : -8000', '2026 : 8000 ; 2028 : 1000', '2026 : 8000 ; 2026 : 1000', '2026', '2026 : ', '26 : 8000', '2026 : 8 00']) {
      expect(readPlannedSplit(text, Y2026_2027), text).toEqual({ unreadable: true });
    }
  });

  it('ligne sans date (réponse 23) : la répartition est lue, ses années viennent d’elle-même (1900 à 2199)', () => {
    const noDate = lineSpan(null, null);
    expect(readPlannedSplit('2026 : 6 000 ; 2027 : 4 000', noDate)).toEqual({ entries: [{ year: 2026, amount: 6000 }, { year: 2027, amount: 4000 }] });
    expect(readPlannedSplit('1900 : 1 ; 2199 : 2', noDate)).toEqual({ entries: [{ year: 1900, amount: 1 }, { year: 2199, amount: 2 }] });
    expect(readPlannedSplit('2026 : 1 ; 2026 : 2', noDate), 'année répétée').toEqual({ unreadable: true });
    for (const text of ['1899 : 100', '2200 : 100', '0026 : 100']) expect(readPlannedSplit(text, noDate), text).toEqual({ unreadable: true });
    // Fin sans date de début : toujours sans date ; la fin n'est pas retenue et ne borne pas les années.
    expect(readPlannedSplit('2030 : 100', lineSpan(null, '2027-01-01'))).toEqual({ entries: [{ year: 2030, amount: 100 }] });
  });

  it('réponse 22 : le signe « € » en fin de montant est ignoré, avec ou sans espace (ordinaire, insécable, fine)', () => {
    for (const text of ['2026 : 8 000 €', '2026 : 8000€', '2026 : 8000\u00a0€', '2026 : 8\u202f000\u202f€', '2026 : 8000\u2009€']) {
      expect(readPlannedSplit(text, Y2026_2027), text).toEqual({ entries: [{ year: 2026, amount: 8000 }] });
    }
    expect(readPlannedSplit('2026 : 8 000,50 € ; 2027 : 1000', Y2026_2027)).toEqual({ entries: [{ year: 2026, amount: 8000.5 }, { year: 2027, amount: 1000 }] });
  });

  it('signe mal placé ou autre devise, et partie décimale de plus de deux chiffres : illisible', () => {
    for (const text of ['2026 : € 8 000', '2026 : 8 000 €€', '2026 : €', '2026 : 8 000 EUR', '2026 : \u22128 000 €', '2026 : -8 000 €', '2026 : 8 000,505', '2026 : 0.125', '2026 : 8 €000', '2026 : 8000 € ; 2027 : € 1']) {
      expect(readPlannedSplit(text, Y2026_2027), text).toEqual({ unreadable: true });
    }
  });

  it('« 8.000 » et « 8,000 » : illisibles, jamais lus 8 € en silence (choix de la coordination) ; une ou deux décimales lues', () => {
    expect(readPlannedSplit('2026 : 8.000', Y2026_2027)).toEqual({ unreadable: true });
    expect(readPlannedSplit('2026 : 8,000', Y2026_2027)).toEqual({ unreadable: true });
    expect(readPlannedSplit('2026 : 8,5 ; 2027 : 8.05', Y2026_2027)).toEqual({ entries: [{ year: 2026, amount: 8.5 }, { year: 2027, amount: 8.05 }] });
  });

  it('ligne d’une seule année : seule son année est lisible', () => {
    expect(readPlannedSplit('2026 : 500', Y2026)).toEqual({ entries: [{ year: 2026, amount: 500 }] });
    expect(readPlannedSplit('2027 : 500', Y2026)).toEqual({ unreadable: true });
  });
});

describe('prévu par année et « Non réparti »', () => {
  it('ligne 2026-2027 sans répartition : tout le prévu « Non réparti » (jamais partagé à parts égales)', () => {
    expect(plannedByYear({ planned: 10000, tracked: true, split: undefined, span: Y2026_2027 })).toEqual({ plannedByYear: [], plannedUnallocated: 10000, plannedSplitIssue: null, plannedSplitExcess: 0 });
  });

  it('« 2026 : 8000 ; 2027 : 1000 » sur 10 000 € : non réparti 1 000 €', () => {
    expect(plannedByYear({ planned: 10000, tracked: true, split: '2026 : 8000 ; 2027 : 1000', span: Y2026_2027 })).toEqual({
      plannedByYear: [{ year: 2026, amount: 8000 }, { year: 2027, amount: 1000 }],
      plannedUnallocated: 1000,
      plannedSplitIssue: null,
      plannedSplitExcess: 0,
    });
  });

  it('répartition au-delà du prévu : non réparti 0 (jamais négatif), écart dit', () => {
    expect(plannedByYear({ planned: 8500, tracked: true, split: '2026 : 8000 ; 2027 : 1000', span: Y2026_2027 })).toEqual({
      plannedByYear: [{ year: 2026, amount: 8000 }, { year: 2027, amount: 1000 }],
      plannedUnallocated: 0,
      plannedSplitIssue: 'over_planned',
      plannedSplitExcess: 500,
    });
  });

  it('répartition illisible : tout le prévu non réparti, dit', () => {
    expect(plannedByYear({ planned: 10000, tracked: true, split: '2026 : 8000 ; 2026 : 1000', span: Y2026_2027 })).toEqual({ plannedByYear: [], plannedUnallocated: 10000, plannedSplitIssue: 'unreadable', plannedSplitExcess: 0 });
  });

  it('centimes : somme exacte (0,1 + 0,2)', () => {
    expect(plannedByYear({ planned: 0.3, tracked: true, split: '2026 : 0,1 ; 2027 : 0,2', span: Y2026_2027 })).toMatchObject({ plannedUnallocated: 0, plannedSplitIssue: null, plannedSplitExcess: 0 });
  });

  it('prévu vide d’un type qui le suit : compté 0', () => {
    expect(plannedByYear({ planned: null, tracked: true, split: '2026 : 100', span: Y2026_2027 })).toMatchObject({ plannedUnallocated: 0, plannedSplitIssue: 'over_planned', plannedSplitExcess: 100 });
  });

  it('fin avant le début : une seule année, « Non réparti » sans objet', () => {
    const span = lineSpan('2027-03-01', '2026-05-01');
    expect(plannedByYear({ planned: 10000, tracked: true, split: undefined, span })).toEqual({ plannedByYear: [], plannedUnallocated: null, plannedSplitIssue: null, plannedSplitExcess: 0 });
  });

  it('ligne d’une seule année entièrement répartie : « Non réparti » 0 (réponse 24)', () => {
    expect(plannedByYear({ planned: 10000, tracked: true, split: '2026 : 10000', span: Y2026 })).toEqual({ plannedByYear: [{ year: 2026, amount: 10000 }], plannedUnallocated: 0, plannedSplitIssue: null, plannedSplitExcess: 0 });
  });

  it('réponse 24 : ligne d’une seule année partiellement répartie — 2026 : 4 000 € et Non réparti : 6 000 €', () => {
    expect(plannedByYear({ planned: 10000, tracked: true, split: '2026 : 4 000 €', span: Y2026 })).toEqual({ plannedByYear: [{ year: 2026, amount: 4000 }], plannedUnallocated: 6000, plannedSplitIssue: null, plannedSplitExcess: 0 });
  });

  it('ligne d’une seule année sans répartition, ou illisible : « Non réparti » sans objet (null), prévu dans son année', () => {
    expect(plannedByYear({ planned: 10000, tracked: true, split: undefined, span: Y2026 })).toEqual({ plannedByYear: [], plannedUnallocated: null, plannedSplitIssue: null, plannedSplitExcess: 0 });
    expect(plannedByYear({ planned: 10000, tracked: true, split: '2027 : 1', span: Y2026 })).toEqual({ plannedByYear: [], plannedUnallocated: null, plannedSplitIssue: 'unreadable', plannedSplitExcess: 0 });
  });

  it('réponse 23 : ligne sans date de début, « 2026 : 6 000 ; 2027 : 4 000 » sur 10 000 € — lue ; reste en « Non réparti »', () => {
    const noDate = lineSpan(null, null);
    expect(plannedByYear({ planned: 10000, tracked: true, split: '2026 : 6 000 ; 2027 : 4 000', span: noDate })).toEqual({ plannedByYear: [{ year: 2026, amount: 6000 }, { year: 2027, amount: 4000 }], plannedUnallocated: 0, plannedSplitIssue: null, plannedSplitExcess: 0 });
    expect(plannedByYear({ planned: 10000, tracked: true, split: '2026 : 6 000', span: noDate })).toMatchObject({ plannedUnallocated: 4000, plannedSplitIssue: null });
    expect(plannedByYear({ planned: 10000, tracked: true, split: '2026 : 6 000 ; 2027 : 5 000', span: noDate })).toMatchObject({ plannedUnallocated: 0, plannedSplitIssue: 'over_planned', plannedSplitExcess: 1000 });
  });

  it('ligne sans date sans répartition, ou illisible : inchangée (« Sans année »), « Non réparti » null', () => {
    const noDate = lineSpan(null, null);
    expect(plannedByYear({ planned: 10000, tracked: true, split: undefined, span: noDate })).toEqual({ plannedByYear: [], plannedUnallocated: null, plannedSplitIssue: null, plannedSplitExcess: 0 });
    expect(plannedByYear({ planned: 10000, tracked: true, split: '2026 : 8.000', span: noDate })).toEqual({ plannedByYear: [], plannedUnallocated: null, plannedSplitIssue: 'unreadable', plannedSplitExcess: 0 });
  });

  it('prévu négatif sans répartition (plusieurs années) : « Non réparti » borné à 0 (m2 c)', () => {
    expect(plannedByYear({ planned: -500, tracked: true, split: undefined, span: Y2026_2027 })).toEqual({ plannedByYear: [], plannedUnallocated: 0, plannedSplitIssue: null, plannedSplitExcess: 0 });
    expect(plannedByYear({ planned: -500, tracked: true, split: '2026 : 8.000', span: Y2026_2027 })).toEqual({ plannedByYear: [], plannedUnallocated: 0, plannedSplitIssue: 'unreadable', plannedSplitExcess: 0 });
  });

  it('égalité du prévu sur les neuf cas (R1.1, R1.4) : prévu = années + « Non réparti » (− écart si dépassée) ; sans « Non réparti », prévu dans son année ou « Sans année »', () => {
    const noDate = lineSpan(null, null);
    const cases: { span: typeof Y2026; split: string | undefined }[] = [];
    for (const span of [Y2026_2027, Y2026, noDate]) for (const split of [undefined, '2026 : 8.000', '2026 : 3 000 €', '2026 : 9 000 ; 2027 : 2 000']) cases.push({ span, split: span === Y2026 && split?.includes('2027') ? '2026 : 12 000' : split });
    for (const c of cases) {
      const r = plannedByYear({ planned: 10000, tracked: true, split: c.split, span: c.span });
      const years = r.plannedByYear.reduce((s, x) => s + x.amount, 0);
      const rest = r.plannedUnallocated ?? 0;
      const label = `${JSON.stringify(c.span)} ${c.split}`;
      if (r.plannedUnallocated === null) {
        // Sans « Non réparti » : rien n'est réparti, tout le prévu reste dans la rangée de la ligne (son année ou « Sans année »).
        expect(years, label).toBe(0);
      } else {
        expect(years + rest - r.plannedSplitExcess, label).toBe(10000);
        if (r.plannedSplitIssue === 'over_planned') expect(rest, label).toBe(0);
      }
    }
  });


  it('type qui ne suit pas le prévu : rien', () => {
    expect(plannedByYear({ planned: null, tracked: false, split: '2026 : 8000', span: Y2026_2027 })).toEqual({ plannedByYear: [], plannedUnallocated: null, plannedSplitIssue: null, plannedSplitExcess: 0 });
  });
});

const order = (amount: number, date: string | null): BudgetLinkedSource => ({ itemId: `c-${amount}`, kind: 'order', amount, date });
const invoice = (amount: number, date: string | null, paidDate: string | null): BudgetLinkedSource => ({ itemId: `f-${amount}`, kind: 'invoice', amount, date, paidDate });

describe('payé et commandé par année', () => {
  const both = { committed: true, actual: true };

  it('ligne d’une seule année sans pièce datée : réel dans son année', () => {
    expect(realByYear({ span: Y2026, committed: 5000, actual: 3000, tracked: both })).toEqual({
      committedByYear: [{ year: 2026, amount: 5000 }],
      actualByYear: [{ year: 2026, amount: 3000 }],
      datedOverLine: false,
    });
  });

  it('ligne sur deux ans sans pièce : « 6 000 € payés, année non connue »', () => {
    expect(realByYear({ span: Y2026_2027, committed: 6000, actual: 6000, tracked: both })).toEqual({
      committedByYear: [{ year: null, amount: 6000 }],
      actualByYear: [{ year: null, amount: 6000 }],
      datedOverLine: false,
    });
  });

  it('exemple de la fiche : 2026 commandé 6 000 € ; 2027 payé 2 000 € ; année non connue payé 1 000 € ; la facture non payée ne compte nulle part', () => {
    const sources = [order(6000, '2026-03-10'), invoice(2000, '2026-12-20', '2027-01-10'), invoice(1000, '2026-12-28', null)];
    expect(realByYear({ span: Y2026_2027, committed: 6000, actual: 3000, tracked: both, sources })).toEqual({
      committedByYear: [{ year: 2026, amount: 6000 }],
      actualByYear: [{ year: 2027, amount: 2000 }, { year: null, amount: 1000 }],
      datedOverLine: false,
    });
  });

  it('facture sans date de paiement sur une ligne d’une seule année : n’entre dans aucun payé (aucun écart dit)', () => {
    expect(realByYear({ span: Y2026, committed: 1000, actual: 0, tracked: both, sources: [invoice(1000, '2026-06-01', null)] })).toEqual({
      committedByYear: [{ year: 2026, amount: 1000 }],
      actualByYear: [],
      datedOverLine: false,
    });
  });

  it('date de paiement hors des années de la ligne : comptée dans son année', () => {
    expect(realByYear({ span: Y2026_2027, committed: 500, actual: 500, tracked: both, sources: [invoice(500, '2027-12-15', '2028-02-01')] }).actualByYear).toEqual([{ year: 2028, amount: 500 }]);
  });

  it('commande datée de 5 000 € sur 8 000 € commandés : 3 000 € en « année non connue »', () => {
    expect(realByYear({ span: Y2026_2027, committed: 8000, actual: null, tracked: both, sources: [order(5000, '2026-03-15')] }).committedByYear).toEqual([
      { year: 2026, amount: 5000 },
      { year: null, amount: 3000 },
    ]);
  });

  it('pièces datées supérieures aux montants de la ligne : montrées à leurs années, écart dit, non daté 0', () => {
    expect(realByYear({ span: Y2026_2027, committed: 4000, actual: 1000, tracked: both, sources: [order(5000, '2026-03-15'), invoice(1500, null, '2026-09-01')] })).toEqual({
      committedByYear: [{ year: 2026, amount: 5000 }],
      actualByYear: [{ year: 2026, amount: 1500 }],
      datedOverLine: true,
    });
  });

  it('paiement le 1er janvier 2027 sous UTC−3 : compté en 2027', () => {
    expect(realByYear({ span: Y2026_2027, committed: null, actual: 700, tracked: both, sources: [invoice(700, '2026-12-01', '2027-01-01')] }).actualByYear).toEqual([{ year: 2027, amount: 700 }]);
  });

  it('pièce sans sorte, sans montant ou à date invalide : non datée (comme avant 4c)', () => {
    const sources: BudgetLinkedSource[] = [{ itemId: 'x' }, { itemId: 'y', kind: 'order', date: '2026-03-01' }, order(100, '2026-02-30'), { itemId: 'z', amount: 50, date: '2026-01-01' }];
    expect(realByYear({ span: Y2026_2027, committed: 900, actual: null, tracked: both, sources }).committedByYear).toEqual([{ year: null, amount: 900 }]);
  });

  it('type qui ne suit pas une mesure : rien pour elle ; vide compté 0', () => {
    expect(realByYear({ span: Y2026, committed: null, actual: null, tracked: { committed: false, actual: true } })).toEqual({ committedByYear: [], actualByYear: [], datedOverLine: false });
  });

  it('payé et commandé saisis négatifs sans pièce (R1.5) : rangée de leur année (ou « année non connue ») au montant négatif, jamais `datedOverLine`', () => {
    expect(realByYear({ span: Y2026, committed: -300, actual: -100, tracked: both })).toEqual({
      committedByYear: [{ year: 2026, amount: -300 }],
      actualByYear: [{ year: 2026, amount: -100 }],
      datedOverLine: false,
    });
    expect(realByYear({ span: Y2026_2027, committed: -300, actual: null, tracked: both })).toEqual({ committedByYear: [{ year: null, amount: -300 }], actualByYear: [], datedOverLine: false });
  });

  it('avoir (facture de montant négatif, payée) : garde son signe dans le payé de son année (comportement gardé, R1.5)', () => {
    expect(realByYear({ span: Y2026_2027, committed: null, actual: 800, tracked: both, sources: [invoice(1000, null, '2026-05-01'), invoice(-200, null, '2027-02-01')] }).actualByYear).toEqual([
      { year: 2026, amount: 1000 },
      { year: 2027, amount: -200 },
    ]);
  });

  it('ligne sans année connue : réel non daté en « année non connue »', () => {
    expect(realByYear({ span: lineSpan(null, null), committed: 200, actual: null, tracked: both }).committedByYear).toEqual([{ year: null, amount: 200 }]);
  });
});

/* ------------------------------------------------------------------ configuration, méthode d'exemple, IA */

function method(over: { split?: boolean; currency?: string } = {}): MethodDefinition {
  const def = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.annees', version: '1.0.0' });
  const block = def.modules!.finance as { budget: { types: Record<string, unknown>[]; currency?: string } };
  if (over.split === false) delete block.budget.types[0]!.plannedSplitField;
  if (over.currency !== undefined) block.budget.currency = over.currency;
  return def;
}

describe('configuration : « Fin de la ligne » et « Répartition prévue »', () => {
  it('méthode d’exemple : deux champs nouveaux désignés, configuration valide', () => {
    const type = RECOMMENDED_BUDGET_TYPE.fields;
    expect(type.find((f) => f.key === 'fin_ligne')).toMatchObject({ label: 'Fin de la ligne', type: 'date' });
    expect(type.find((f) => f.key === 'repartition_prevue')).toMatchObject({ label: 'Répartition prévue', type: 'text' });
    expect(recommendedFinanceBlock(null).budget!.types[0]).toMatchObject({ endDateField: 'fin_ligne', plannedSplitField: 'repartition_prevue' });
    expect(resolveFinanceConfig(method()).issues).toEqual([]);
  });

  it('contrôles : fin de type `date`, répartition de type `text` ; champ inconnu signalé', () => {
    const def = method();
    const block = def.modules!.finance as { budget: { types: Record<string, unknown>[] } };
    block.budget.types[0]!.endDateField = 'montant_prevu';
    block.budget.types[0]!.plannedSplitField = 'date_commande';
    const issues = validateFinanceConfig(def.modules!.finance, def).issues.map((i) => [i.path, i.message]);
    expect(issues).toContainEqual(['modules.finance.budget.types.0.endDateField', 'Fin de la ligne : le champ « Montant prévu » doit être de type date (actuellement number).']);
    expect(issues).toContainEqual(['modules.finance.budget.types.0.plannedSplitField', 'Répartition prévue : le champ « Date de commande » doit être de type text (actuellement date).']);
    block.budget.types[0]!.endDateField = 'inconnu';
    expect(validateFinanceConfig(def.modules!.finance, def).issues.map((i) => i.path)).toContain('modules.finance.budget.types.0.endDateField');
  });

  it('clés hors du schéma toujours refusées (schéma strict) ; clés au mauvais format refusées', () => {
    const def = method();
    const block = def.modules!.finance as { budget: { types: Record<string, unknown>[] } };
    block.budget.types[0]!.plannedSplitField = 'Répartition';
    expect(validateFinanceConfig(def.modules!.finance, def).config).toBeNull();
  });

  it('lecture d’une ligne par la configuration : tout en un (`lineYearsOutlook`)', () => {
    const def = method();
    const type = def.objectTypes.find((t) => t.key === 'ligne_budgetaire');
    const cfg = resolveFinanceConfig(def).config!.budget!.types[0]!;
    const fields = { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000, repartition_prevue: '2026 : 8000 ; 2027 : 1000' };
    const sources = [order(6000, '2026-03-10'), invoice(2000, '2026-12-20', '2027-01-10'), invoice(1000, '2026-12-28', null)];
    expect(lineYearsOutlook({ type, cfg, fields, planned: 10000, committed: 6000, actual: 3000, sources })).toEqual({
      endDate: '2027-06-30',
      endYear: 2027,
      plannedByYear: [{ year: 2026, amount: 8000 }, { year: 2027, amount: 1000 }],
      plannedUnallocated: 1000,
      plannedSplitIssue: null,
      committedByYear: [{ year: 2026, amount: 6000 }],
      actualByYear: [{ year: 2027, amount: 2000 }, { year: null, amount: 1000 }],
      datedOverLine: false,
    });
  });
});

describe('IA : la répartition part avec la classe « montants » (CH-178)', () => {
  const fields = { date_commande: '2026-02-01', fin_ligne: '2027-06-30', montant_prevu: 10000, repartition_prevue: '2026 : 8000 ; 2027 : 1250,5' };
  const TOKEN = 'jetonfixe0123456789';

  it('une valeur de classe par entrée lisible (libellé « Répartition prévue 2026 »), et non la liste entière', () => {
    const values = classValuesOf(method(), 'ligne_budgetaire', fields).filter((v) => v.key === 'project.amounts');
    expect(values).toEqual<ClassValue[]>([
      { key: 'project.amounts', label: 'Montant prévu', value: '10000 €' },
      { key: 'project.amounts', label: 'Répartition prévue 2026', value: '8000 €' },
      { key: 'project.amounts', label: 'Répartition prévue 2027', value: '1250.5 €' },
    ]);
    expect(plannedSplitEntries(method().objectTypes.find((t) => t.key === 'ligne_budgetaire'), resolveFinanceConfig(method()).config!.budget!.types[0]!, fields)).toEqual([
      { year: 2026, amount: 8000 },
      { year: 2027, amount: 1250.5 },
    ]);
  });

  it('liste illisible ou champ non désigné : rien n’est envoyé ; jamais dans une autre classe', () => {
    const unreadable = classValuesOf(method(), 'ligne_budgetaire', { ...fields, repartition_prevue: '2026 : 8000 ; 2029 : 1' });
    expect(JSON.stringify(unreadable)).not.toContain('Répartition');
    const notDesignated = classValuesOf(method({ split: false }), 'ligne_budgetaire', fields);
    expect(JSON.stringify(notDesignated)).not.toContain('Répartition');
    expect(JSON.stringify(notDesignated)).not.toContain('8000');
  });

  function sent(allowed: readonly ('project.amounts' | 'project.people' | 'project.long-text')[]) {
    const values = new Map<string, ClassValue[]>([['i1', classValuesOf(method(), 'ligne_budgetaire', fields)]]);
    const pack = buildContextPack({
      project: { name: 'Refonte', phase: null },
      types: [{ key: 'ligne_budgetaire', label: 'Ligne budgétaire', readEntire: true, items: [{ id: 'i1', ref: 'B-1', title: 'Licences' }] }],
      question: 'Où en est le budget ?',
      token: TOKEN,
    });
    const out = applyDataClasses(pack, values, allowed);
    // Montants connus relevés comme le fait `knownData` (IA-ANON) : `Number.parseFloat` de chaque valeur de la classe.
    const amounts = [...values.values()].flat().filter((v) => v.key === 'project.amounts').map((v) => Number.parseFloat(v.value));
    return { text: out.pack.text, outcome: out.outcome, masked: maskForSend(out.pack.text, { people: [], amounts }).text, amounts };
  }

  it('classe « montants » décochée : aucune valeur de la répartition dans le contexte', () => {
    const s = sent([]);
    expect(s.text).not.toContain('Répartition prévue');
    expect(s.text).not.toContain('8000');
    expect(s.text).not.toContain('1250');
    expect(s.outcome.withheld['project.amounts']).toBe(3);
  });

  it('classe « montants » cochée : chaque montant présent, puis masqué par IA-ANON', () => {
    const s = sent(['project.amounts']);
    expect(s.text).toContain('Répartition prévue 2026 : 8000 €');
    expect(s.text).toContain('Répartition prévue 2027 : 1250.5 €');
    expect(s.amounts).toEqual([10000, 8000, 1250.5]);
    expect(s.masked).toContain('Répartition prévue 2026');
    expect(s.masked).not.toContain('8000');
    expect(s.masked).not.toContain('1250');
  });
});

/* ------------------------------------------------------------------ reprise des mineurs (D-274, session commune budget) */

describe('mineurs de l’année : prévu négatif avec répartition (fige l’existant, D-274 question 2)', () => {
  const plan = (planned: number | null, split: string | undefined) => plannedByYear({ planned, tracked: true, split, span: Y2026_2027 });

  it('quatre cas, attendus écrits à la main : la différence se fait sur le prévu signé, « Non réparti » reste borné à 0', () => {
    // Négatif sans répartition : tout le prévu borné à 0 en « Non réparti » (déjà figé plus haut, rappelé pour comparer).
    expect(plan(-500, undefined)).toEqual({ plannedByYear: [], plannedUnallocated: 0, plannedSplitIssue: null, plannedSplitExcess: 0 });
    // Négatif avec répartition lisible : −500 − 100 = −600 → répartition « supérieure au prévu » de 600 €. Fige l'existant : le résultat
    // est discutable (un prévu négatif n'a rien à répartir) mais la coordination a décidé de le garder (D-274, question 2).
    expect(plan(-500, '2026 : 100')).toEqual({ plannedByYear: [{ year: 2026, amount: 100 }], plannedUnallocated: 0, plannedSplitIssue: 'over_planned', plannedSplitExcess: 600 });
    // Zéro avec répartition : 0 − 100 = −100 → dépassée de 100 €.
    expect(plan(0, '2026 : 100')).toEqual({ plannedByYear: [{ year: 2026, amount: 100 }], plannedUnallocated: 0, plannedSplitIssue: 'over_planned', plannedSplitExcess: 100 });
    // Répartition à 0 : prévu 0 → rien à dire ; prévu 10 000 → tout en « Non réparti » ; prévu −500 → dépassée de 500 €.
    expect(plan(0, '2026 : 0')).toEqual({ plannedByYear: [{ year: 2026, amount: 0 }], plannedUnallocated: 0, plannedSplitIssue: null, plannedSplitExcess: 0 });
    expect(plan(10000, '2026 : 0')).toEqual({ plannedByYear: [{ year: 2026, amount: 0 }], plannedUnallocated: 10000, plannedSplitIssue: null, plannedSplitExcess: 0 });
    expect(plan(-500, '2026 : 0')).toEqual({ plannedByYear: [{ year: 2026, amount: 0 }], plannedUnallocated: 0, plannedSplitIssue: 'over_planned', plannedSplitExcess: 500 });
  });

  it('prévu vide d’un type suivi : compte 0 ; une ligne d’une seule année avec répartition garde la même règle', () => {
    expect(plan(null, '2026 : 100')).toMatchObject({ plannedUnallocated: 0, plannedSplitIssue: 'over_planned', plannedSplitExcess: 100 });
    expect(plannedByYear({ planned: -500, tracked: true, split: '2026 : 100', span: Y2026 })).toMatchObject({ plannedUnallocated: 0, plannedSplitIssue: 'over_planned', plannedSplitExcess: 600 });
  });
});

describe('mineurs de l’année : séparateur des milliers (tableau « écrit → lu ou illisible », D-274)', () => {
  const read = (amount: string) => readPlannedSplit(`2026 : ${amount}`, Y2026_2027);
  const OK: [string, number][] = [
    ['8 000', 8000],
    ['8 000', 8000],
    ['8 000', 8000],
    ['1 000 000', 1000000],
    ['8000 €', 8000],
    ['8 000,5', 8000.5],
    ['8 000,50 €', 8000.5],
  ];
  const KO = ['8 000', '1 0000', '10 00', '8.000', '8,000', '1,000.50', '8  000', '8 000 000 0', ' € 8 000'];

  it.each(OK)('« %j » est lu %d', (written, value) => {
    expect(read(written), written).toEqual({ entries: [{ year: 2026, amount: value }] });
  });

  it.each(KO)('« %j » est illisible, jamais lu à une autre valeur', (written) => {
    expect(read(written), written).toEqual({ unreadable: true });
  });

  it('« ; » sépare les années, l’espace ne les sépare pas', () => {
    expect(readPlannedSplit('2026 : 1 000 ; 2027 : 500', Y2026_2027)).toEqual({ entries: [{ year: 2026, amount: 1000 }, { year: 2027, amount: 500 }] });
    expect(readPlannedSplit('2026 : 1 000 2027 : 500', Y2026_2027)).toEqual({ unreadable: true });
    expect(readPlannedSplit('2026 : 1;000', Y2026_2027)).toEqual({ unreadable: true });
  });
});
