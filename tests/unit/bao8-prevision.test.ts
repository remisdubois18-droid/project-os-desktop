/**
 * BAO-8 étape 1 — prévision du budget (UC-18) : coût final estimé, reste à commander, reste à payer, écart au coût final estimé,
 * ventilations par année et par nature, alertes de prévision, paramètre `extra` (demande BAO-10-1).
 * Valeurs écrites À LA MAIN d'après les cas chiffrés de la fiche (`docs/chantiers/BAO-8-BUDGET-COMPLET.md`) ; recalées à
 * l'étape 4 (D-269, D-270) : coût final estimé = valeur saisie, sinon commandé > 0, sinon devis, sinon prévu, jamais
 * moins que le payé (A : 600, et non plus 1 000).
 *
 * Fuseau forcé à UTC−3 le temps de l'essai (restauré ensuite) : une année lue par `new Date('2027-01-01').getFullYear()`
 * y donnerait 2026 (mutation à tuer).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BudgetSummary } from '../../src/core/contracts/api/finance';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { computeBudget, formatAmount, resolveFinanceConfig, validateFinanceConfig, withRecommendedFinance } from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';

let savedTz: string | undefined;
beforeAll(() => {
  savedTz = process.env.TZ;
  process.env.TZ = 'America/Sao_Paulo';
});
afterAll(() => {
  if (savedTz === undefined) delete process.env.TZ;
  else process.env.TZ = savedTz;
});

const base: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8', version: '1.0.0' });

/** Méthode d'essai : le champ de nature est posé ici (indépendant de l'exemple de `recommended.ts`). */
function method(over: { nature?: boolean; dateField?: string; second?: boolean } = {}): MethodDefinition {
  const def = structuredClone(base);
  const t = def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  if (!t.fields.some((f) => f.key === 'nature')) {
    t.fields.push({ key: 'nature', label: 'Nature', type: 'enum', options: [{ key: 'investissement', label: 'Investissement' }, { key: 'fonctionnement', label: 'Fonctionnement' }] });
  }
  t.fields.push({ key: 'date_prevue', label: 'Date prévue', type: 'date' });
  const cfg = { typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise', categoryField: 'categorie' };
  const types: Record<string, unknown>[] = [{ ...cfg, ...(over.nature === false ? {} : { natureField: 'nature' }), ...(over.dateField ? { dateField: over.dateField } : {}) }];
  if (over.second) {
    const frais: ObjectTypeDef = {
      key: 'frais',
      label: 'Frais',
      pluralLabel: 'Frais',
      refPrefix: 'F',
      traits: ['cost'],
      fields: [
        { key: 'prevu', label: 'Prévu', type: 'number' },
        { key: 'paye', label: 'Payé', type: 'number' },
        { key: 'echeance', label: 'Échéance', type: 'date' },
      ],
      roles: { due: 'echeance' },
    };
    def.objectTypes.push(frais);
    types.push({ typeKey: 'frais', plannedField: 'prevu', actualField: 'paye' });
  }
  def.modules = { ...def.modules, finance: { budget: { types, currency: '€', warningRatio: 0.9, envelopeField: 'enveloppe_budgetaire' } } };
  return def;
}

function item(typeKey: string, ref: string, fields: FieldValues, state: string | null = 'demande'): Item {
  return {
    id: `id-${ref}`,
    projectId: 'p',
    typeKey,
    ref,
    title: `Objet ${ref}`,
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

const A = item('ligne_budgetaire', 'B-1', { montant_prevu: 1000, montant_engage: 600, montant_realise: 200, date_commande: '2026-12-31', nature: 'investissement' });
const B = item('ligne_budgetaire', 'B-2', { montant_prevu: 500, montant_engage: 700, montant_realise: 750, date_commande: '2027-01-01', nature: 'fonctionnement' });
const C = item('ligne_budgetaire', 'B-3', { montant_engage: 300 });
const D = item('ligne_budgetaire', 'B-4', {});
const E = item('ligne_budgetaire', 'B-5', { montant_prevu: 1000, montant_engage: 600, montant_realise: 200, date_commande: '2026-12-31', nature: 'investissement' }, 'annulee');
const F = item('frais', 'F-1', { prevu: 100, paye: 40, echeance: '2027-03-05' }, null);

const run = (def: MethodDefinition, items: Item[], envelope: number | null = 2000): BudgetSummary =>
  computeBudget(def, resolveFinanceConfig(def), items, envelope === null ? {} : { enveloppe_budgetaire: envelope });

const line = (s: BudgetSummary, ref: string) => s.lines.find((l) => l.ref === ref)!;
const money = (n: number) => `${formatAmount(n)} €`;

describe('BAO-8 — prévision par ligne (cas A à E de la fiche)', () => {
  const def = method();
  let s!: BudgetSummary;
  beforeAll(() => {
    s = run(def, [A, B, C, D, E]);
  });

  it('la méthode d’essai est valide (dateField et natureField acceptés)', () => {
    expect(resolveFinanceConfig(def).issues).toEqual([]);
  });

  it('A : coût final estimé 600 (commandé), reste à commander 400, reste à payer 400, écart 400, année 2026, Investissement', () => {
    const l = line(s, 'B-1');
    expect([l.forecast, l.toCommit, l.toPay, l.forecastVariance, l.date, l.year, l.nature, l.natureLabel]).toEqual([600, 400, 400, 400, '2026-12-31', 2026, 'investissement', 'Investissement']);
  });

  it('B : coût final estimé 750 (relevé au payé), restes ramenés à 0, écart −250, année 2027 (lue sans fuseau)', () => {
    const l = line(s, 'B-2');
    expect([l.forecast, l.toCommit, l.toPay, l.forecastVariance, l.year, l.natureLabel]).toEqual([750, 0, 0, -250, 2027, 'Fonctionnement']);
  });

  it('C : prévu vide → coût final estimé 300 (commandé), reste à commander 0, reste à payer 300, écart −300, sans année ni nature', () => {
    const l = line(s, 'B-3');
    expect([l.forecast, l.toCommit, l.toPay, l.forecastVariance, l.date, l.year, l.nature, l.natureLabel]).toEqual([300, 0, 300, -300, null, null, null, null]);
  });

  it('D : aucun montant → coût final estimé null, restes 0, écart 0', () => {
    const l = line(s, 'B-4');
    expect([l.forecast, l.toCommit, l.toPay, l.forecastVariance]).toEqual([null, 0, 0, 0]);
  });

  it('E : annulée → exclue des totaux et des ventilations', () => {
    expect(line(s, 'B-5').excluded).toBe(true);
    expect(s.outlook!.byYear.find((g) => g.key === '2026')!.count).toBe(1);
  });
});

describe('BAO-8 — prévision du projet (A + B + C + D, E annulée)', () => {
  let s!: BudgetSummary;
  let o!: NonNullable<BudgetSummary['outlook']>;
  beforeAll(() => {
    s = run(method(), [A, B, C, D, E]);
    o = s.outlook!;
  });

  it('totaux : somme des valeurs par ligne déjà ramenées à 0 (reste à payer 700, et non 1 600 − 950 = 650)', () => {
    expect(s.totals).toEqual({ planned: 1500, committed: 1600, actual: 950 });
    expect(o.totals).toEqual({ forecast: 1650, toCommit: 400, toPay: 700, variance: -150 });
  });

  it('par année : 2026 → 600, 2027 → 750, Sans année → 300 (dans cet ordre)', () => {
    expect(o.byYear.map((g) => [g.label, g.count, g.forecast, g.totals.planned])).toEqual([
      ['2026', 1, 600, 1000],
      ['2027', 1, 750, 500],
      ['Sans année', 2, 300, 0],
    ]);
  });

  it('par nature : Investissement 600, Fonctionnement 750, Sans nature 300', () => {
    expect(o.natureConfigured).toBe(true);
    expect(o.byNature.map((g) => [g.label, g.count, g.forecast, g.toCommit, g.toPay, g.variance])).toEqual([
      ['Investissement', 1, 600, 400, 400, 400],
      ['Fonctionnement', 1, 750, 0, 0, -250],
      ['Sans nature', 2, 300, 0, 300, -300],
    ]);
  });

  it('alertes de prévision dans outlook seulement : au-delà du prévu, au-delà de l’enveloppe', () => {
    // Enveloppe de 2 000 € : le coût final estimé (1 650 €) ne la dépasse plus ; enveloppe de 1 600 € : dépassée de 50 €.
    expect(o.alerts.map((a) => a.message.split(' :')[0])).toEqual(['Coût final estimé au-delà du prévu']);
    expect(run(method(), [A, B, C, D, E], 1600).outlook!.alerts).toEqual([
      { level: 'warning', message: `Coût final estimé au-delà du prévu : le coût final estimé (${money(1650)}) dépasse le total prévu (${money(1500)}) de ${money(150)}.` },
      { level: 'warning', message: `Coût final estimé au-delà de l’enveloppe : le coût final estimé (${money(1650)}) dépasse « Enveloppe budgétaire » (${money(1600)}) de ${money(50)}.` },
    ]);
    expect(s.alerts.some((a) => a.message.includes('oût final estimé'))).toBe(false);
    // Enveloppe non renseignée : seule l'alerte du prévu.
    expect(run(method(), [A, B, C, D, E], null).outlook!.alerts.map((a) => a.message.split(' :')[0])).toEqual(['Coût final estimé au-delà du prévu']);
  });

  it('explications écrites : vides comptés 0, annulée exclue, dépassements ramenés à 0 et dits', () => {
    const ex = (key: string) => o.explanations.find((e) => e.key === key)!;
    expect(o.explanations.map((e) => e.key)).toEqual(['forecast', 'to_commit', 'to_pay', 'forecast_variance', 'by_year', 'by_nature']);
    expect(ex('forecast').value).toBe(1650);
    expect(ex('forecast').text).toContain('1 ligne sans aucun montant comptée pour 0');
    expect(ex('forecast').text).toContain('1 ligne annulée, non comptée');
    expect(ex('forecast').text).toContain(`= ${money(1650)}.`);
    expect(ex('to_commit').text).toContain('2 lignes commandées au-delà du prévu, ramenées à 0');
    expect(ex('to_pay').value).toBe(700);
    expect(ex('to_pay').text).toContain('1 ligne dont le payé dépasse le commandé, ramenée à 0');
    expect(ex('forecast_variance').value).toBe(-150);
  });

  it('les totaux, alertes, ventilations et explications existants ne bougent pas (méthode sans date ni nature désignées)', () => {
    const sans = run(method({ nature: false }), [A, B, C, D, E]);
    // Valeurs écrites à la main (cas A à E) : les mêmes avec ou sans nature désignée.
    for (const x of [s, sans]) {
      expect(x.totals).toEqual({ planned: 1500, committed: 1600, actual: 950 });
      // Relance 1 de 4a (D-271, réponse 1) : B-2, payé au-delà du commandé, est toujours en alerte (sans champ de cause).
      expect(x.alerts.map((a) => [a.level, a.itemId ?? null])).toEqual([['danger', null], ['danger', 'id-B-2'], ['danger', 'id-B-2'], ['warning', 'id-B-2'], ['warning', 'id-B-3']]);
    }
    expect(sans.alerts).toEqual(s.alerts);
    expect(sans.explanations).toEqual(s.explanations);
    expect(sans.byCategory).toEqual(s.byCategory);
    expect(sans.byState).toEqual(s.byState);
    expect(sans.variances).toEqual({ committed: -100, actual: 550 });
    expect(sans.outlook!.natureConfigured).toBe(false);
    expect(sans.outlook!.byNature.map((g) => [g.label, g.count])).toEqual([['Sans nature', 4]]);
    expect(sans.lines.map((l) => l.nature)).toEqual([null, null, null, null, null]);
  });
});

describe('BAO-8 — deux types, date désignée', () => {
  it('type sans engagé : restes null, compté seulement dans le coût final estimé et l’écart ; année par le rôle « due »', () => {
    const s = run(method({ second: true }), [A, B, C, D, E, F]);
    const f = line(s, 'F-1');
    expect([f.forecast, f.toCommit, f.toPay, f.forecastVariance, f.year, f.nature]).toEqual([100, null, null, 0, 2027, null]);
    expect(s.outlook!.totals).toEqual({ forecast: 1750, toCommit: 400, toPay: 700, variance: -150 });
    expect(s.outlook!.byYear.map((g) => [g.label, g.count, g.forecast])).toEqual([
      ['2026', 1, 600],
      ['2027', 2, 850],
      ['Sans année', 2, 300],
    ]);
    expect(s.outlook!.byNature.map((g) => [g.label, g.count, g.forecast])).toEqual([
      ['Investissement', 1, 600],
      ['Fonctionnement', 1, 750],
      ['Sans nature', 3, 400],
    ]);
    expect(s.outlook!.explanations.find((e) => e.key === 'to_commit')!.text).toContain('1 ligne dont le type ne suit pas à la fois le prévu et le commandé, non comptée');
  });

  it('seules des lignes de frais : restes à 0 si un autre type les mesure, null si aucun type ne les mesure', () => {
    const def = method({ second: true });
    const s = run(def, [F]);
    expect(s.outlook!.totals).toEqual({ forecast: 100, toCommit: 0, toPay: 0, variance: 0 });
    // Un type qui ne suit pas l'engagé n'empêche pas la mesure des autres types configurés : 0 ici, pas null.
    const solo = structuredClone(def);
    (solo.modules!.finance as { budget: { types: unknown[] } }).budget.types.splice(0, 1);
    expect(run(solo, [F]).outlook!.totals).toEqual({ forecast: 100, toCommit: null, toPay: null, variance: 0 });
  });

  it('dateField désigné : seul ce champ est lu, sans repli sur le rôle quand il est vide', () => {
    const def = method({ dateField: 'date_prevue' });
    const s = run(def, [item('ligne_budgetaire', 'B-9', { montant_prevu: 10, date_commande: '2026-05-01', date_prevue: '2028-02-29' }), item('ligne_budgetaire', 'B-10', { montant_prevu: 10, date_commande: '2026-05-01' })]);
    expect([line(s, 'B-9').year, line(s, 'B-10').year]).toEqual([2028, null]);
  });

  it('date invalide ignorée (pas d’année inventée)', () => {
    const s = run(method(), [item('ligne_budgetaire', 'B-11', { montant_prevu: 10, date_commande: '2026-02-30' })]);
    expect([line(s, 'B-11').date, line(s, 'B-11').year]).toEqual([null, null]);
  });
});

describe('BAO-8 — validation du bloc', () => {
  const block = (extra: Record<string, unknown>) => ({
    budget: { types: [{ typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', ...extra }] },
  });
  const def = method();

  it('champ inconnu et mauvais type refusés, avec le chemin', () => {
    expect(validateFinanceConfig(block({ natureField: 'inconnu' }), def).issues).toEqual([
      { path: 'modules.finance.budget.types.0.natureField', message: 'Nature : champ « inconnu » inconnu dans le type « Ligne budgétaire ».' },
    ]);
    expect(validateFinanceConfig(block({ natureField: 'montant_prevu', dateField: 'categorie' }), def).issues).toEqual([
      { path: 'modules.finance.budget.types.0.dateField', message: 'Date de la ligne : le champ « Catégorie » doit être de type date (actuellement enum).' },
      { path: 'modules.finance.budget.types.0.natureField', message: 'Nature : le champ « Montant prévu » doit être de type enum (actuellement number).' },
    ]);
    expect(validateFinanceConfig(block({ dateField: 'date_prevue', natureField: 'nature' }), def).issues).toEqual([]);
  });

  it('le coût final estimé saisi (forecastField) est livré à l’étape 4 : clé acceptée sur un champ number, refusée sur un autre type', () => {
    expect(validateFinanceConfig(block({ forecastField: 'montant_prevu' }), def).issues).toEqual([]);
    expect(validateFinanceConfig(block({ forecastField: 'categorie' }), def).issues.map((i) => i.path)).toEqual(['modules.finance.budget.types.0.forecastField']);
  });
});

describe('BAO-8 — paramètre extra (demande BAO-10-1)', () => {
  const def = method();
  const st = resolveFinanceConfig(def);
  const items = [A, B, C, D, E];

  it('absent, undefined ou sans lignes : résultat identique (BudgetSummary complet)', () => {
    const without = computeBudget(def, st, items, { enveloppe_budgetaire: 2000 });
    expect(computeBudget(def, st, items, { enveloppe_budgetaire: 2000 }, undefined)).toEqual(without);
    expect(computeBudget(def, st, items, { enveloppe_budgetaire: 2000 }, {})).toEqual(without);
    expect(without.lines.some((l) => 'linked' in l)).toBe(false);
  });

  it('présent : montré à côté de la ligne, jamais une valeur saisie remplacée, rien d’autre ne change', () => {
    const without = computeBudget(def, st, items, { enveloppe_budgetaire: 2000 });
    const withExtra = computeBudget(def, st, items, { enveloppe_budgetaire: 2000 }, {
      lines: { [A.id]: { committed: 900, sources: [{ itemId: 'cmd-1' }, { itemId: 'cmd-2' }] }, 'id-inconnu': { actual: 5, sources: [] } },
    });
    // Sources sans sorte (ni commande ni facture) : rien n'est compté à la place de la saisie (audit US-036, D-335).
    expect(line(withExtra, 'B-1').linked).toMatchObject({ committed: 900, actual: null, counted: { committed: false, paid: false }, sources: [{ itemId: 'cmd-1' }, { itemId: 'cmd-2' }] });
    expect(line(withExtra, 'B-1').committed).toBe(600);
    const strip = (x: BudgetSummary) => ({ ...x, lines: x.lines.map(({ linked: _l, ...l }) => l) });
    expect(strip(withExtra)).toEqual(without);
  });
});

describe('BAO-8 — type qui ne suit pas le prévu (écart non compté, dit)', () => {
  /** Deux types : « ligne_budgetaire » (prévu, engagé, réalisé) et « frais » qui ne suit que le payé (K sans `plannedField`). */
  const twoTypes = () => {
    const def = method({ second: true });
    const types = (def.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget.types;
    delete types[1]!.plannedField;
    return def;
  };
  const K = item('frais', 'F-2', { paye: 40, echeance: '2027-03-05' }, null);

  it('le coût final estimé de la ligne entre dans le total, son écart compte 0 : l’explication dit la ligne non comptée', () => {
    const s = run(twoTypes(), [A, B, C, D, K]);
    const l = line(s, 'F-2');
    expect([l.forecast, l.forecastVariance]).toEqual([40, null]);
    expect(s.outlook!.totals.forecast).toBe(1690);
    expect(s.outlook!.totals.variance).toBe(-150);
    const text = s.outlook!.explanations.find((e) => e.key === 'forecast_variance')!.text;
    expect(text).toContain('1 ligne dont le type ne suit pas le prévu, non comptée');
    expect(text).toContain(`= ${money(-150)}`);
  });

  it('« marge attendue » n’est pas affirmée quand une ligne est non comptée ; elle l’est sinon', () => {
    const avec = run(twoTypes(), [A, K]).outlook!;
    // A (coût final estimé 600, prévu 1 000) + K (40, sans prévu) : écart 400, aucune alerte (640 € ≤ 1 000 €).
    expect(avec.totals.variance).toBe(400);
    expect(avec.alerts).toEqual([]);
    const t = avec.explanations.find((e) => e.key === 'forecast_variance')!.text;
    expect(t).toContain('1 ligne dont le type ne suit pas le prévu, non comptée');
    expect(t).not.toContain('marge attendue');
    const sans = run(method(), [A]).outlook!.explanations.find((e) => e.key === 'forecast_variance')!.text;
    expect(sans).toContain('(marge attendue)');
    expect(sans).not.toContain('non comptée');
  });
});

describe('BAO-8 — nature hors liste', () => {
  it('une valeur absente de la liste prend le libellé « Valeur hors liste », jamais la valeur brute', () => {
    const s = run(method(), [item('ligne_budgetaire', 'B-20', { montant_prevu: 10, nature: 'secret-interne' })]);
    expect(s.outlook!.byNature.map((g) => [g.key, g.label, g.count])).toEqual([['secret-interne', 'Valeur hors liste', 1]]);
    expect(JSON.stringify(s.outlook)).not.toContain('Secret');
  });
});
