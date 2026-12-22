/**
 * BAO-8 étape 4, sous-étape 4a (D-269, D-270 ; UC-18) — coût final estimé d'une ligne, dépassement à expliquer et
 * vocabulaire. Valeurs écrites À LA MAIN d'après les exemples chiffrés de la fiche (`docs/chantiers/BAO-8-BUDGET-COMPLET.md`,
 * « Résultats attendus de l'étape 4 ») :
 * - coût final estimé = valeur saisie, sinon commandé > 0, sinon montant du devis, sinon prévu ; jamais moins que le payé ;
 * - payé au-delà du commandé (vide compté 0) : dépassement, coût calculé (payé − commandé) ou saisi ; recalé par la
 *   relance 1 (D-271) : alerte toujours, cause facultative par défaut (`paid_overrun_optional`, « dépassement de N € »),
 *   anciens champs lus en repli et tolérés orphelins (détails : `bao8-depassement-outil.test.ts`) ;
 * - « Reste à commander » et « coût final estimé » ; aucun mot « atterrissage ».
 */
import { describe, expect, it } from 'vitest';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import {
  budgetExportDocument,
  computeBudget,
  formatMoney,
  outlookColumns,
  recommendedFinanceBlock,
  resolveFinanceConfig,
  validateFinanceConfig,
  withRecommendedFinance,
  RECOMMENDED_BUDGET_TYPE,
} from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { dashboardExportPlan, dashboardPrintDocument } from '../../src/core/documents/dashboard-print';

const base: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.cout', version: '1.0.0' });

/** Champs nouveaux posés par l'essai (indépendants de la méthode d'exemple). */
const EXTRA_FIELDS = [
  { key: 'devis', label: 'Montant du devis', type: 'number' },
  { key: 'cout_saisi', label: 'Coût final estimé saisi', type: 'number' },
  { key: 'cout_dep', label: 'Coût du dépassement', type: 'number' },
  { key: 'cause_dep', label: 'Cause du dépassement', type: 'longtext' },
  { key: 'note', label: 'Note', type: 'text' },
] as const;

const FULL = { quoteAmountField: 'devis', forecastField: 'cout_saisi', overrunCostField: 'cout_dep', overrunCauseField: 'cause_dep' };

function method(cfgOver: Record<string, unknown> = FULL, drop: string[] = []): MethodDefinition {
  const def = structuredClone(base);
  const t = def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  for (const f of EXTRA_FIELDS) if (!t.fields.some((x) => x.key === f.key)) t.fields.push({ ...f });
  const cfg: Record<string, unknown> = { typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise', ...cfgOver };
  for (const k of drop) delete cfg[k];
  def.modules = { ...def.modules, finance: { budget: { types: [cfg], currency: '€', envelopeField: 'enveloppe_budgetaire' } } };
  return def;
}

function item(ref: string, fields: FieldValues, state: string | null = 'demande', title = `Objet ${ref}`): Item {
  return {
    id: `id-${ref}`,
    projectId: 'p',
    typeKey: 'ligne_budgetaire',
    ref,
    title,
    state,
    fields,
    provenance: { kind: 'manual' },
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
  } as unknown as Item;
}

const run = (def: MethodDefinition, items: Item[]): BudgetSummary => computeBudget(def, resolveFinanceConfig(def), items, {});
const one = (fields: FieldValues, def = method()) => run(def, [item('B-1', fields)]).lines[0]!;
const money = (n: number) => `${formatMoney(n)} €`;

describe('4a — la méthode d’essai et les clés nouvelles', () => {
  it('les quatre clés sont acceptées sur les bons types de champs', () => {
    expect(resolveFinanceConfig(method()).issues).toEqual([]);
  });

  it('mauvais type de champ refusé, avec le chemin ; les deux anciennes clés du dépassement tolérées (D-271, r3)', () => {
    const def = method({ ...FULL, quoteAmountField: 'note', forecastField: 'cause_dep', overrunCostField: 'note', overrunCauseField: 'devis' });
    expect(resolveFinanceConfig(def).issues.map((i) => i.path)).toEqual(['modules.finance.budget.types.0.quoteAmountField', 'modules.finance.budget.types.0.forecastField']);
  });

  it('type qui ne suit pas le payé, ou pas le commandé : les deux anciennes clés tolérées (D-271, r3)', () => {
    expect(resolveFinanceConfig(method(FULL, ['actualField'])).issues).toEqual([]);
    expect(resolveFinanceConfig(method(FULL, ['committedField'])).issues).toEqual([]);
  });

  it('quotesReceivedField refusée (clé inconnue, D-270 réponse 9)', () => {
    const def = method({ ...FULL, quotesReceivedField: 'devis' });
    expect(validateFinanceConfig(def.modules!.finance, def).issues.map((i) => i.path)).toEqual(['modules.finance.budget.types.0']);
  });
});

describe('4a — coût final estimé d’une ligne (exemples de la fiche)', () => {
  it('prévu 10 000 €, rien d’autre → 10 000 € (prévu)', () => {
    const l = one({ montant_prevu: 10000 });
    expect([l.forecast, l.estimateSource, l.forecastRaised]).toEqual([10000, 'planned', false]);
  });

  it('devis 9 000 € saisi, rien de commandé → 9 000 € (devis) ; réel : commandé et payé vides', () => {
    const l = one({ montant_prevu: 10000, devis: 9000 });
    expect([l.forecast, l.estimateSource, l.quote, l.committed, l.actual, l.toCommit]).toEqual([9000, 'quote', 9000, null, null, 10000]);
  });

  it('commandé 6 000 €, payé 3 000 € → 6 000 € (commandé) ; reste à commander 4 000 €', () => {
    const l = one({ montant_prevu: 10000, devis: 9000, montant_engage: 6000, montant_realise: 3000 });
    expect([l.forecast, l.estimateSource, l.toCommit, l.toPay, l.paidOverrun]).toEqual([6000, 'committed', 4000, 3000, null]);
  });

  it('commandé 6 000 €, payé 6 500 € → 6 500 € (relevé au payé)', () => {
    const l = one({ montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 });
    expect([l.forecast, l.estimateSource, l.forecastRaised]).toEqual([6500, 'actual', false]);
  });

  it('9 500 € saisis → 9 500 € (saisi), même avec commandé et devis', () => {
    const l = one({ montant_prevu: 10000, devis: 9000, montant_engage: 6000, montant_realise: 3000, cout_saisi: 9500 });
    expect([l.forecast, l.estimateSource, l.forecastEntered, l.forecastRaised]).toEqual([9500, 'entered', 9500, false]);
  });

  it('valeur saisie plus petite que le payé : relevée au payé (D-270, réponse 10 : 6 000 tapés, 6 500 payés → 6 500)', () => {
    const l = one({ montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500, cout_saisi: 6000 });
    expect([l.forecast, l.estimateSource, l.forecastEntered, l.forecastRaised]).toEqual([6500, 'actual', 6000, true]);
  });

  it('commandé 0 saisi et devis saisi → le devis', () => {
    const l = one({ montant_prevu: 10000, montant_engage: 0, devis: 9000 });
    expect([l.forecast, l.estimateSource]).toEqual([9000, 'quote']);
  });

  it('valeur saisie 0 → l’emporte (0)', () => {
    const l = one({ montant_prevu: 10000, devis: 9000, cout_saisi: 0 });
    expect([l.forecast, l.estimateSource]).toEqual([0, 'entered']);
  });

  it('aucun montant → null, source null', () => {
    const l = one({});
    expect([l.forecast, l.estimateSource, l.quote, l.forecastEntered, l.paidOverrun]).toEqual([null, null, null, null, null]);
  });

  it('écart au coût final estimé = prévu − coût final estimé', () => {
    expect(one({ montant_prevu: 10000, devis: 9000 }).forecastVariance).toBe(1000);
  });

  it('ligne annulée, non comptée du total du coût final estimé', () => {
    const s = run(method(), [item('B-1', { montant_prevu: 10000 }), item('B-2', { montant_prevu: 5000, devis: 4000 }, 'annulee')]);
    expect(s.outlook!.totals.forecast).toBe(10000);
  });

  it('méthode sans clé nouvelle : prévu, puis commandé, jamais moins que le payé', () => {
    const def = method({}, []);
    expect(resolveFinanceConfig(def).issues).toEqual([]);
    expect(one({ montant_prevu: 10000, devis: 9000 }, def).forecast).toBe(10000);
    expect(one({ montant_prevu: 10000, montant_engage: 6000, montant_realise: 3000 }, def).forecast).toBe(6000);
  });
});

describe('4a — dépassement du payé (recalé par la relance 1, D-271)', () => {
  it('commandé 6 000, payé 6 500 → dépassement calculé 500 €, non expliqué, alerte facultative kind paid_overrun_optional', () => {
    const s = run(method(), [item('B-3', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 }, 'demande', 'Licences')]);
    const l = s.lines[0]!;
    expect(l.paidOverrun).toEqual({ computed: 500, cost: 500, entered: false, explained: false, required: false, seen: false, causeText: null, causeSource: null, costSource: 'computed', treatedFor: null, returned: false, lapsed: false, committedCounted: 6000 });
    expect(s.alerts).toEqual([
      { level: 'warning', itemId: 'id-B-3', kind: 'paid_overrun_optional', message: `B-3 « Licences » : payé ${money(6500)} au-delà du commandé ${money(6000)} — dépassement de ${money(500)}` },
    ]);
  });

  it('coût saisi 450 € (ancien champ, lu en repli) : retenu ; le message dit le dépassement calculé (mutation 7 de 4a inversée, D-271)', () => {
    const s = run(method(), [item('B-3', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500, cout_dep: 450 }, 'demande', 'Licences')]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ computed: 500, cost: 450, entered: true, explained: false, costSource: 'method' });
    expect(s.alerts.map((a) => a.message)).toEqual([`B-3 « Licences » : payé ${money(6500)} au-delà du commandé ${money(6000)} — dépassement de ${money(500)}`]);
  });

  it('le coût du dépassement n’entre dans aucun total et ne change pas le coût final estimé', () => {
    const s = run(method(), [item('B-3', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500, cout_dep: 450 })]);
    expect([s.totals.actual, s.outlook!.totals.forecast, s.lines[0]!.forecast]).toEqual([6500, 6500, 6500]);
  });

  it('cause vide ou faite d’espaces : alerte ; ancienne cause écrite sans somme gardée : montrée, alerte gardée (D-271, réponse 8)', () => {
    const f = { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 };
    expect(run(method(), [item('B-3', { ...f, cause_dep: '' })]).alerts.map((a) => a.kind)).toEqual(['paid_overrun_optional']);
    expect(run(method(), [item('B-3', { ...f, cause_dep: '   \n ' })]).alerts.map((a) => a.kind)).toEqual(['paid_overrun_optional']);
    const s = run(method(), [item('B-3', { ...f, cause_dep: 'Supplément de licences' })]);
    expect(s.alerts.map((a) => a.kind)).toEqual(['paid_overrun_optional']);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ computed: 500, cost: 500, entered: false, explained: true, causeText: 'Supplément de licences', causeSource: 'method' });
  });

  it('payé sans commande (commandé 0 ou vide, payé 500) : coût final 500, dépassement 500 à expliquer', () => {
    for (const engage of [0, undefined]) {
      const s = run(method(), [item('B-4', { montant_realise: 500, ...(engage === undefined ? {} : { montant_engage: engage }) })]);
      const l = s.lines[0]!;
      expect([l.forecast, l.paidOverrun?.cost, l.paidOverrun?.explained]).toEqual([500, 500, false]);
      expect(s.alerts.filter((a) => a.kind === 'paid_overrun_optional').map((a) => a.itemId)).toEqual(['id-B-4']);
    }
  });

  it('type sans champ de cause : dépassement montré sur la ligne ET alerte (D-271, réponse 1 : « dans tous les cas il faut une alerte »)', () => {
    const def = method({ quoteAmountField: 'devis', overrunCostField: 'cout_dep' });
    const s = run(def, [item('B-9', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 })]);
    expect(s.lines[0]!.paidOverrun).toEqual({ computed: 500, cost: 500, entered: false, explained: false, required: false, seen: false, causeText: null, causeSource: null, costSource: 'computed', treatedFor: null, returned: false, lapsed: false, committedCounted: 6000 });
    expect(s.alerts.map((a) => [a.kind, a.itemId])).toEqual([['paid_overrun_optional', 'id-B-9']]);
  });

  it('payé égal au commandé : aucun dépassement', () => {
    const s = run(method(), [item('B-5', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6000 })]);
    expect([s.lines[0]!.paidOverrun, s.alerts]).toEqual([null, []]);
  });

  it('type qui ne suit pas le payé : aucun dépassement', () => {
    const def = method({ quoteAmountField: 'devis', forecastField: 'cout_saisi' }, ['actualField']);
    expect(resolveFinanceConfig(def).issues).toEqual([]);
    const s = run(def, [item('B-6', { montant_prevu: 100, montant_engage: 50, montant_realise: 900 })]);
    expect([s.lines[0]!.paidOverrun, s.alerts.filter((a) => a.kind === 'paid_overrun')]).toEqual([null, []]);
  });

  it('ligne annulée : aucune alerte de dépassement', () => {
    const s = run(method(), [item('B-7', { montant_engage: 6000, montant_realise: 6500 }, 'annulee')]);
    expect(s.alerts).toEqual([]);
  });

  it('titre piégé : une ligne sans dépassement dont le titre contient « dépassement à expliquer » n’a aucune alerte paid_overrun', () => {
    const s = run(method(), [item('B-8', { montant_prevu: 100, montant_engage: 300 }, 'demande', 'Ligne — dépassement à expliquer (coût 1,00 €)')]);
    expect(s.alerts.map((a) => [a.level, a.kind ?? null])).toEqual([['danger', null], ['danger', null]]);
    const doc = budgetExportDocument({ summary: s, projectName: 'P', projectCode: null, today: '2026-11-23', footer: 'f' }).doc;
    const alertes = doc.tables.find((t) => t.heading?.startsWith('Alertes'))!;
    expect(alertes.rows.map((r) => r[0])).toEqual(['Dépassement', 'Dépassement', 'Prévision : attention']);
  });

  it('export du budget : l’alerte se nomme « Dépassement à expliquer » (cause obligatoire)', () => {
    const s = run(method({ ...FULL, overrunCauseRequired: true }), [item('B-3', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 })]);
    const doc = budgetExportDocument({ summary: s, projectName: 'P', projectCode: null, today: '2026-11-23', footer: 'f' }).doc;
    const alertes = doc.tables.find((t) => t.heading?.startsWith('Alertes'))!;
    expect(alertes.rows.map((r) => r[0])).toEqual(['Dépassement à expliquer']);
  });

  it('export du tableau de bord (CH-170, CH-213) : « Dépassement à expliquer » par kind ; titre piégé : « Seuil d’alerte » inchangé', () => {
    const s = run(method({ ...FULL, overrunCauseRequired: true }), [
      item('B-3', { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 }, 'demande', 'Licences'),
      item('B-8', { montant_prevu: 100, montant_engage: 50, montant_realise: 0 }, 'demande', 'Ligne — dépassement à expliquer (coût 1,00 €)'),
      item('B-9', { montant_engage: 30 }, 'demande', 'Autre — dépassement à expliquer'),
    ]);
    const plan = dashboardExportPlan({ def: base, moduleData: {}, overlay: null, methodVersion: '1' });
    const doc = dashboardPrintDocument({
      projectName: 'P',
      projectCode: null,
      today: '2026-11-23',
      projectActive: true,
      def: base,
      cockpit: computeCockpit(base, [], '2026-11-23'),
      items: [],
      cards: plan.cards,
      omitted: plan.omitted,
      footer: 'f',
      budget: s,
    } as Parameters<typeof dashboardPrintDocument>[0]);
    const alertes = doc.tables.find((t) => t.heading?.startsWith('Alertes du budget'))!;
    expect(alertes.rows).toEqual([
      ['Dépassement à expliquer', `B-3 « Licences » : payé ${money(6500)} au-delà du commandé ${money(6000)} — dépassement à expliquer (${money(500)})`],
      ['Seuil d’alerte', 'B-9 « Autre — dépassement à expliquer » : montant commandé ou payé sans montant prévu.'],
    ]);
  });
});

describe('4a — colonnes toujours montrées et vocabulaire', () => {
  it('type qui ne suit pas le commandé : colonnes « Reste à commander » et « Reste à payer » présentes (valeur « — »)', () => {
    const def = method({}, ['committedField']);
    const s = run(def, [item('B-1', { montant_prevu: 100, montant_realise: 40 })]);
    expect(outlookColumns(s).map((c) => c.label)).toEqual(['Coût final estimé', 'Reste à commander', 'Reste à payer', 'Écart au coût final estimé']);
    const doc = budgetExportDocument({ summary: s, projectName: 'P', projectCode: null, today: '2026-11-23', footer: 'f' }).doc;
    const lignes = doc.tables.find((t) => t.heading?.startsWith('Lignes'))!;
    // Partie 11 (D-271, réponse 9) : le libellé par défaut d'un montant non suivi dit « commandé ».
    expect(lignes.columns).toEqual(expect.arrayContaining(['Montant prévu', 'Montant commandé', 'Montant payé', 'Reste à commander', 'Reste à payer']));
    const col = (name: string) => lignes.rows[0]![lignes.columns.indexOf(name)];
    expect([col('Montant commandé'), col('Reste à commander')]).toEqual(['—', '—']);
  });

  it('aucun mot « atterrissage » dans les textes rendus (explications, alertes, export)', () => {
    const s = run(method(), [item('B-1', { montant_prevu: 100, montant_engage: 600, montant_realise: 700 }), item('B-2', { devis: 50 })]);
    const doc = budgetExportDocument({ summary: s, projectName: 'P', projectCode: null, today: '2026-11-23', footer: 'f' }).doc;
    expect(JSON.stringify({ s, doc }).toLowerCase()).not.toContain('atterrissage');
    expect(s.outlook!.explanations.find((e) => e.key === 'forecast')!.label).toBe('Coût final estimé');
    expect(s.outlook!.explanations.find((e) => e.key === 'to_commit')!.label).toBe('Reste à commander');
    expect(s.outlook!.alerts.map((a) => a.message.split(' :')[0])).toEqual(['Coût final estimé au-delà du prévu']);
  });
});

describe('4a — méthode d’exemple', () => {
  it('montant du devis ajouté et désigné ; anciens champs du dépassement retirés (D-271) ; le commandé comprend le payé', () => {
    const keys = RECOMMENDED_BUDGET_TYPE.fields.map((f) => [f.key, f.type]);
    expect(keys).toEqual(expect.arrayContaining([['montant_devis', 'number']]));
    expect(keys.map(([k]) => k)).not.toContain('cout_depassement');
    const cfg = recommendedFinanceBlock(null).budget!.types[0]!;
    expect([cfg.quoteAmountField, cfg.overrunCostField, cfg.overrunCauseField, cfg.forecastField]).toEqual(['montant_devis', undefined, undefined, undefined]);
    expect(RECOMMENDED_BUDGET_TYPE.fields.find((f) => f.key === 'montant_engage')!.description).toBe('Somme commandée, déjà payée comprise. Exemple : bon de commande de 1 200 € signé, dont 400 € déjà payés : 1 200 €.');
    expect(resolveFinanceConfig(withRecommendedFinance({ ...simpleMethod, key: 'x', version: '1.0.0' })).issues).toEqual([]);
  });
});
