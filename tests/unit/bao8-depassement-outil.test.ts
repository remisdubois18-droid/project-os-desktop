/**
 * BAO-8, relance 1 de la sous-étape 4a (D-271 ; UC-18, UC-15, UC-21) — cause, coût et marque « vu » du dépassement du payé
 * au-delà du commandé, données DE L'OUTIL portées par la ligne. Valeurs écrites À LA MAIN d'après la fiche
 * (`docs/chantiers/BAO-8-BUDGET-COMPLET.md`, « Étape 4a, relance 1 », points 1 à 4) :
 * - une ligne payée au-delà du commandé est TOUJOURS en alerte, champ de cause désigné ou non (réponse 1) ;
 * - cause obligatoire (`overrunCauseRequired`) : « dépassement à expliquer (N €) », `paid_overrun`, seul le geste « cause »
 *   vaut ; facultative (défaut, réponse 4) : « dépassement de N € », `paid_overrun_optional`, la cause ou « vu » valent ;
 * - un geste garde la somme (payé − commandé du moment) ; l'alerte revient si le dépassement grandit, rien à la baisse
 *   (réponses 3 et 6) ; un geste sans somme gardée ne vaut pas ;
 * - ancien champ de cause : lu et montré, mais sans somme gardée l'alerte facultative reste (réponses 7 et 8) ; clé ancienne
 *   orpheline tolérée et ignorée (réserve r3).
 */
import { describe, expect, it } from 'vitest';
import { BUDGET_LINE_TOOL_FIELDS, type BudgetSummary } from '../../src/core/contracts/api/finance';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import {
  budgetExportDocument,
  budgetToolFieldDef,
  budgetToolFields,
  budgetToolReadFields,
  computeBudget,
  formatMoney,
  paidOverrunGesture,
  paidOverrunGoneMark,
  paidOverrunLabel,
  resolveFinanceConfig,
  withRecommendedFinance,
} from '../../src/core/finance';
import { simpleMethod_1_3_0 as simpleMethod } from '../../src/core/methods/builtin';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { dashboardExportPlan, dashboardPrintDocument } from '../../src/core/documents/dashboard-print';
import { computeProjectRow } from '../../src/core/portfolio/indicators';

const T = BUDGET_LINE_TOOL_FIELDS;
const base: MethodDefinition = withRecommendedFinance({ ...simpleMethod, key: 'test.bao8.outil', version: '1.0.0' });

const OLD_FIELDS = [
  { key: 'cout_dep', label: 'Ancien coût', type: 'number' },
  { key: 'cause_dep', label: 'Ancienne cause', type: 'longtext' },
] as const;

function method(cfgOver: Record<string, unknown> = {}, drop: string[] = [], withOld = true): MethodDefinition {
  const def = structuredClone(base);
  const t = def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!;
  if (withOld) for (const f of OLD_FIELDS) if (!t.fields.some((x) => x.key === f.key)) t.fields.push({ ...f });
  const cfg: Record<string, unknown> = { typeKey: 'ligne_budgetaire', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise', ...cfgOver };
  for (const k of drop) delete cfg[k];
  def.modules = { ...def.modules, finance: { budget: { types: [cfg], currency: '€' } } };
  return def;
}

function item(ref: string, fields: FieldValues, state: string | null = 'demande', title = 'Licences'): Item {
  return {
    id: `id-${ref}`,
    projectId: 'p',
    typeKey: 'ligne_budgetaire',
    ref,
    title,
    state,
    fields,
    rev: 1,
    createdAt: '2026-01-01T00:00:00Z',
    createdBy: 't',
    updatedAt: '2026-01-01T00:00:00Z',
    updatedBy: 't',
    deletedAt: null,
  } as unknown as Item;
}

const run = (def: MethodDefinition, items: Item[]): BudgetSummary => computeBudget(def, resolveFinanceConfig(def), items, {});
const money = (n: number) => `${formatMoney(n)} €`;
const F = { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 };
const OPT = (n: number, paid = 6000 + n) => `LB-3 « Licences » : payé ${money(paid)} au-delà du commandé ${money(6000)} — dépassement de ${money(n)}`;
const REQ = (n: number, paid = 6000 + n) => `LB-3 « Licences » : payé ${money(paid)} au-delà du commandé ${money(6000)} — dépassement à expliquer (${money(n)})`;
const alertsOf = (s: BudgetSummary) => s.alerts.filter((a) => a.itemId === 'id-LB-3').map((a) => [a.kind ?? null, a.message]);
const line = (def: MethodDefinition, fields: FieldValues) => run(def, [item('LB-3', fields)]);
const REQUIRED = { overrunCauseRequired: true };

describe('relance 1 — alerte toujours présente (D-271, réponse 1) et ses deux sortes', () => {
  it('méthode qui ne dit rien (aucun champ de cause, aucune clé) : facultative, alerte « dépassement de 500 € »', () => {
    const s = line(method({}, [], false), F);
    expect(alertsOf(s)).toEqual([['paid_overrun_optional', OPT(500)]]);
    expect(s.alerts.find((a) => a.itemId === 'id-LB-3')!.level).toBe('warning');
    expect(s.lines[0]!.paidOverrun).toEqual({
      computed: 500,
      cost: 500,
      entered: false,
      explained: false,
      required: false,
      seen: false,
      causeText: null,
      causeSource: null,
      costSource: 'computed',
      treatedFor: null,
      returned: false,
      lapsed: false,
      committedCounted: 6000,
    });
  });

  it('cause obligatoire : « dépassement à expliquer (500 €) », kind paid_overrun', () => {
    const s = line(method(REQUIRED), F);
    expect(alertsOf(s)).toEqual([['paid_overrun', REQ(500)]]);
    expect(s.lines[0]!.paidOverrun!.required).toBe(true);
  });

  it('overrunCauseRequired accepté ; sans effet sur un type qui ne suit pas les deux (aucun dépassement, aucun refus)', () => {
    expect(resolveFinanceConfig(method(REQUIRED)).issues).toEqual([]);
    const def = method(REQUIRED, ['actualField']);
    expect(resolveFinanceConfig(def).issues).toEqual([]);
    const s = line(def, F);
    expect([s.lines[0]!.paidOverrun, alertsOf(s)]).toEqual([null, []]);
  });

  it('payé égal au commandé : aucun dépassement ; ligne annulée : aucune alerte', () => {
    expect(alertsOf(line(method(), { ...F, montant_realise: 6000 }))).toEqual([]);
    expect(run(method(), [item('LB-3', F, 'annulee')]).alerts.filter((a) => a.kind)).toEqual([]);
  });

  it('le montant du message est le dépassement calculé, pas un coût saisi plus petit ; un coût saisi n’éteint pas l’alerte', () => {
    const s = line(method(), { ...F, [T.cost]: 120 });
    expect(alertsOf(s)).toEqual([['paid_overrun_optional', OPT(500)]]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ cost: 120, entered: true, costSource: 'tool' });
  });

  it('titre piégé : une ligne sans dépassement dont le titre contient les deux textes ne reçoit aucune alerte de kind', () => {
    const s = run(method(), [item('LB-8', { montant_prevu: 100, montant_engage: 50 }, 'demande', 'dépassement de 500,00 € — dépassement à expliquer (500,00 €)')]);
    expect(s.alerts.filter((a) => a.kind)).toEqual([]);
  });
});

describe('relance 1 — gestes de l’outil et somme gardée (réponses 3 et 6)', () => {
  it('« vu » sur une cause facultative : plus d’alerte, la somme gardée est le dépassement du moment', () => {
    const paid = line(method(), F).lines[0]!.paidOverrun!;
    const patch = paidOverrunGesture(paid, { kind: 'seen' });
    expect(patch).toEqual({ [T.seen]: true, [T.treated]: 500, [T.committed]: 6000, [T.gone]: null });
    const s = line(method(), { ...F, ...patch });
    expect(alertsOf(s)).toEqual([]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ seen: true, treatedFor: 500, returned: false, explained: false });
    expect(paidOverrunLabel(s.lines[0]!, money)).toBe('Dépassement vu');
  });

  it('cause écrite dans l’outil : plus d’alerte, cause rendue avec la ligne (sous son droit), coût saisi gardé', () => {
    const paid = line(method(REQUIRED), F).lines[0]!.paidOverrun!;
    const patch = paidOverrunGesture(paid, { kind: 'cause', cause: '  Licences en plus  ', cost: 450 });
    expect(patch).toEqual({ [T.cause]: 'Licences en plus', [T.cost]: 450, [T.treated]: 500, [T.committed]: 6000, [T.gone]: null });
    const s = line(method(REQUIRED), { ...F, ...patch });
    expect(alertsOf(s)).toEqual([]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ explained: true, causeText: 'Licences en plus', causeSource: 'tool', cost: 450, costSource: 'tool', treatedFor: 500 });
    expect(paidOverrunLabel(s.lines[0]!, money)).toBe('Dépassement expliqué');
  });

  it('cause sans coût : le coût de l’outil est effacé (null), le coût revient au calcul', () => {
    const paid = line(method(), { ...F, [T.cost]: 99 }).lines[0]!.paidOverrun!;
    expect(paidOverrunGesture(paid, { kind: 'cause', cause: 'x', cost: null })).toEqual({ [T.cause]: 'x', [T.cost]: null, [T.treated]: 500, [T.committed]: 6000, [T.gone]: null });
  });

  it('retour à la hausse : vu pour 500 €, puis payé 6 800 € → alerte de 800 €, « revenue : traitée pour 500 € »', () => {
    const s = line(method(), { ...F, montant_realise: 6800, [T.seen]: true, [T.treated]: 500 });
    expect(alertsOf(s)).toEqual([['paid_overrun_optional', OPT(800)]]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ returned: true, treatedFor: 500 });
    expect(paidOverrunLabel(s.lines[0]!, money)).toBe(`Dépassement de ${money(800)} — revenue : traitée pour ${money(500)}`);
  });

  it('retour à la hausse aussi pour une cause écrite (obligatoire) : « dépassement à expliquer (800 €) »', () => {
    const s = line(method(REQUIRED), { ...F, montant_realise: 6800, [T.cause]: 'Licences', [T.treated]: 500 });
    expect(alertsOf(s)).toEqual([['paid_overrun', REQ(800)]]);
    expect(paidOverrunLabel(s.lines[0]!, money)).toBe(`Dépassement à expliquer (${money(800)}) — revenue : traitée pour ${money(500)}`);
  });

  it('rien à la baisse : vu pour 500 €, puis 300 € → aucune alerte, la somme gardée ne change pas', () => {
    const s = line(method(), { ...F, montant_realise: 6300, [T.seen]: true, [T.treated]: 500 });
    expect(alertsOf(s)).toEqual([]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ computed: 300, treatedFor: 500, returned: false });
  });

  it('un geste nouveau remet la somme au dépassement du moment', () => {
    const paid = line(method(), { ...F, montant_realise: 6800, [T.seen]: true, [T.treated]: 500 }).lines[0]!.paidOverrun!;
    expect(paidOverrunGesture(paid, { kind: 'seen' })).toEqual({ [T.seen]: true, [T.treated]: 800, [T.committed]: 6000, [T.gone]: null });
    expect(alertsOf(line(method(), { ...F, montant_realise: 6800, [T.seen]: true, [T.treated]: 800 }))).toEqual([]);
  });

  it('« vu » sans effet pour une cause obligatoire (même avec une somme gardée), et refusé par l’aide', () => {
    const s = line(method(REQUIRED), { ...F, [T.seen]: true, [T.treated]: 500 });
    expect(alertsOf(s)).toEqual([['paid_overrun', REQ(500)]]);
    expect(s.lines[0]!.paidOverrun!.seen).toBe(false);
    expect(() => paidOverrunGesture(s.lines[0]!.paidOverrun!, { kind: 'seen' })).toThrow();
  });

  it('geste de l’outil sans somme gardée (écrit par un autre chemin) : ne vaut pas, alerte gardée', () => {
    expect(alertsOf(line(method(), { ...F, [T.seen]: true }))).toEqual([['paid_overrun_optional', OPT(500)]]);
    expect(alertsOf(line(method(), { ...F, [T.cause]: 'Écrite ailleurs' }))).toEqual([['paid_overrun_optional', OPT(500)]]);
  });

  it('cause faite d’espaces : refusée par l’aide, et ne vaut pas à la lecture', () => {
    const paid = line(method(), F).lines[0]!.paidOverrun!;
    expect(() => paidOverrunGesture(paid, { kind: 'cause', cause: '   ', cost: null })).toThrow();
    expect(alertsOf(line(method(), { ...F, [T.cause]: '  ', [T.treated]: 500 }))).toEqual([['paid_overrun_optional', OPT(500)]]);
  });
});

describe('relance 1 — anciennes données (réponses 7 et 8) et clés orphelines (r3)', () => {
  const OLD = { overrunCauseField: 'cause_dep', overrunCostField: 'cout_dep' };

  it('ancienne méthode qui désigne le champ de cause : facultative ; cause lue et montrée ; sans somme gardée l’alerte reste', () => {
    const s = line(method(OLD), { ...F, cause_dep: 'Écrite pour 500 €' });
    expect(alertsOf(s)).toEqual([['paid_overrun_optional', OPT(500)]]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ explained: true, causeText: 'Écrite pour 500 €', causeSource: 'method', required: false, treatedFor: null });
  });

  it('réponse 8 : cause écrite pour 500 € sans montant gardé, puis payé 6 800 € → « dépassement de 800 € »', () => {
    expect(alertsOf(line(method(OLD), { ...F, montant_realise: 6800, cause_dep: 'Écrite pour 500 €' }))).toEqual([['paid_overrun_optional', OPT(800)]]);
  });

  it('confirmée dans l’outil (cause préremplie) : la somme est gardée, plus d’alerte, puis retour à la hausse', () => {
    const paid = line(method(OLD), { ...F, cause_dep: 'Écrite pour 500 €' }).lines[0]!.paidOverrun!;
    const patch = paidOverrunGesture(paid, { kind: 'cause', cause: paid.causeText!, cost: null });
    expect(alertsOf(line(method(OLD), { ...F, cause_dep: 'Écrite pour 500 €', ...patch }))).toEqual([]);
    const after = line(method(OLD), { ...F, montant_realise: 6900, cause_dep: 'Écrite pour 500 €', ...patch });
    expect(alertsOf(after)).toEqual([['paid_overrun_optional', OPT(900)]]);
    expect(after.lines[0]!.paidOverrun!.causeSource).toBe('tool');
  });

  it('« vu » sur une ancienne cause : vaut (facultative), la cause de l’ancien champ reste montrée', () => {
    const s = line(method(OLD), { ...F, cause_dep: 'Ancienne', [T.seen]: true, [T.treated]: 500 });
    expect(alertsOf(s)).toEqual([]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ causeText: 'Ancienne', causeSource: 'method', seen: true });
  });

  it('cause de l’outil : l’emporte sur l’ancien champ', () => {
    const s = line(method(OLD), { ...F, cause_dep: 'Ancienne', [T.cause]: 'Nouvelle', [T.treated]: 500 });
    expect(s.lines[0]!.paidOverrun).toMatchObject({ causeText: 'Nouvelle', causeSource: 'tool' });
  });

  it('ancien coût lu en repli tant que le coût de l’outil est vide ; l’outil l’emporte ensuite', () => {
    expect(line(method(OLD), { ...F, cout_dep: 450 }).lines[0]!.paidOverrun).toMatchObject({ cost: 450, entered: true, costSource: 'method' });
    expect(line(method(OLD), { ...F, cout_dep: 450, [T.cost]: 300 }).lines[0]!.paidOverrun).toMatchObject({ cost: 300, costSource: 'tool' });
  });

  it('clé orpheline (champ absent) : méthode acceptée, clé ignorée (ni lue ni montrée)', () => {
    const def = method({ overrunCauseField: 'disparu', overrunCostField: 'disparu_aussi' });
    expect(resolveFinanceConfig(def).issues).toEqual([]);
    expect(line(def, F).lines[0]!.paidOverrun).toMatchObject({ causeText: null, costSource: 'computed' });
  });

  it('clé orpheline (mauvais type) : acceptée et ignorée', () => {
    const def = method({ overrunCauseField: 'cout_dep', overrunCostField: 'cause_dep' });
    expect(resolveFinanceConfig(def).issues).toEqual([]);
    expect(line(def, { ...F, cout_dep: 12, cause_dep: 'texte' }).lines[0]!.paidOverrun).toMatchObject({ causeText: null, causeSource: null, costSource: 'computed', cost: 500 });
  });

  it('clé orpheline (champ texte court, valeur texte) : acceptée et ignorée — seul le texte long vaut cause (mutation 7b)', () => {
    const def = method({ overrunCauseField: 'note_courte' });
    def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!.fields.push({ key: 'note_courte', label: 'Note courte', type: 'text' });
    expect(resolveFinanceConfig(def).issues).toEqual([]);
    expect(line(def, { ...F, note_courte: 'Écrite ici' }).lines[0]!.paidOverrun).toMatchObject({ causeText: null, causeSource: null, explained: false });
  });

  it('clé orpheline (type qui ne suit plus commandé et payé) : acceptée, aucun dépassement', () => {
    const def = method(OLD, ['committedField']);
    expect(resolveFinanceConfig(def).issues).toEqual([]);
    expect(line(def, { ...F, cause_dep: 'x' }).lines[0]!.paidOverrun).toBeNull();
  });

  it('clé orpheline : ni dans l’export (colonnes « — »)', () => {
    const def = method({ overrunCauseField: 'cout_dep' });
    const doc = budgetExportDocument({ summary: line(def, { ...F, cout_dep: 12 }), projectName: 'P', projectCode: null, today: '2026-11-24', footer: 'f' }).doc;
    const t = doc.tables.find((x) => x.heading?.startsWith('Lignes'))!;
    expect(t.rows[0]![t.columns.indexOf('Cause du dépassement')]).toBe('—');
  });
});

describe('relance 1 — clés de l’outil dans la méthode (point 1)', () => {
  it('budgetToolFields : six définitions pour un type budgétaire (relance 2 : marque « dépassement disparu » ; relance 3 : « commandé au geste »), aucune pour un autre', () => {
    const defs = budgetToolFields(method(), 'ligne_budgetaire');
    expect(defs.map((d) => [d.key, d.type, d.label])).toEqual([
      [T.cause, 'longtext', 'Cause du dépassement'],
      [T.cost, 'number', 'Coût du dépassement'],
      [T.seen, 'boolean', 'Dépassement vu'],
      [T.treated, 'number', 'Dépassement traité pour'],
      [T.gone, 'boolean', 'Dépassement disparu'],
      [T.committed, 'number', 'Commandé au geste'],
    ]);
    expect(budgetToolFields(method(), 'tache')).toEqual([]);
  });

  it('budgetToolFields : six aussi quand le bloc Finance ne passe plus le contrôle croisé', () => {
    const def = method({ plannedField: 'inconnu' });
    expect(resolveFinanceConfig(def).issues.length).toBeGreaterThan(0);
    expect(budgetToolFields(def, 'ligne_budgetaire')).toHaveLength(6);
  });

  it('budgetToolFields ne lève jamais (bloc mal formé : liste vide ou entrée ignorée)', () => {
    const bad = (finance: unknown) => ({ ...method(), modules: { finance } }) as MethodDefinition;
    for (const b of [undefined, null, 3, 'x', { budget: 'x' }, { budget: null }, { budget: { types: 'x' } }, { budget: { types: { typeKey: 'ligne_budgetaire' } } }, { budget: { types: [null, 3, { typeKey: 7 }] } }]) {
      expect(budgetToolFields(bad(b), 'ligne_budgetaire')).toEqual([]);
    }
    expect(budgetToolFields(bad({ budget: { types: [null, { typeKey: 7 }, { typeKey: 'ligne_budgetaire' }] } }), 'ligne_budgetaire')).toHaveLength(6);
    expect(budgetToolFields({ ...method(), modules: undefined } as MethodDefinition, 'ligne_budgetaire')).toEqual([]);
  });

  it('clé de l’outil déclarée comme champ d’un type budgétaire : méthode refusée, avec un message qui le dit', () => {
    const def = method();
    def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!.fields.push({ key: T.seen, label: 'Vu', type: 'boolean' });
    const issues = resolveFinanceConfig(def).issues;
    expect(issues.map((i) => i.message).join(' ')).toContain('réservée');
    expect(issues.map((i) => i.message).join(' ')).toContain(T.seen);
  });
});

describe('relance 1 — export du budget (m1, m7) et du tableau de bord (CH-213)', () => {
  const exportOf = (s: BudgetSummary) => budgetExportDocument({ summary: s, projectName: 'P', projectCode: null, today: '2026-11-24', footer: 'f' });
  const COLS = ['Dépassement du commandé', 'Cause du dépassement', 'Coût du dépassement', 'Origine du coût du dépassement', 'Dépassement vu'];

  it('colonnes de l’outil, coût en vraie cellule nombre au format de la devise, origine en texte', () => {
    const { doc, typed } = exportOf(line(method(), { ...F, [T.cause]: 'Licences en plus', [T.cost]: 450, [T.treated]: 500 }));
    const ti = doc.tables.findIndex((x) => x.heading?.startsWith('Lignes'));
    const t = doc.tables[ti]!;
    const col = (n: string) => t.columns.indexOf(n);
    expect(COLS.every((c) => col(c) >= 0)).toBe(true);
    expect(COLS.map((c) => t.rows[0]![col(c)])).toEqual(['Dépassement expliqué', 'Licences en plus', money(450), 'Saisi dans l’outil', '—']);
    expect(typed.tables[ti]![0]![col('Coût du dépassement')]).toEqual({ kind: 'amount', value: 450 });
    expect(typed.tables[ti]![0]![col('Origine du coût du dépassement')]).toBeNull();
  });

  it('« vu » : « Oui » ; calculé : origine « Calculé »', () => {
    const { doc } = exportOf(line(method(), { ...F, [T.seen]: true, [T.treated]: 500 }));
    const t = doc.tables.find((x) => x.heading?.startsWith('Lignes'))!;
    const col = (n: string) => t.columns.indexOf(n);
    expect(COLS.map((c) => t.rows[0]![col(c)])).toEqual(['Dépassement vu', '—', money(500), 'Calculé', 'Oui']);
  });

  it('m1 : ligne annulée → « — » dans les cinq colonnes', () => {
    const { doc, typed } = exportOf(run(method(), [item('LB-3', { ...F, [T.cause]: 'x', [T.cost]: 1, [T.seen]: true, [T.treated]: 500 }, 'annulee')]));
    const ti = doc.tables.findIndex((x) => x.heading?.startsWith('Lignes'));
    const t = doc.tables[ti]!;
    expect(COLS.map((c) => t.rows[0]![t.columns.indexOf(c)])).toEqual(['—', '—', '—', '—', '—']);
    expect(typed.tables[ti]![0]![t.columns.indexOf('Coût du dépassement')]).toBeNull();
  });

  it('titre piégé dans l’export du budget : une alerte sans kind garde « Attention », même si son texte dit « dépassement de » (mutation 11a)', () => {
    const s = run(method(), [item('LB-9', { montant_engage: 30 }, 'demande', 'Autre — dépassement de 5,00 €')]);
    const rows = exportOf(s).doc.tables.find((x) => x.heading?.startsWith('Alertes'))!.rows;
    expect(rows.find((r) => r[1]!.includes('Autre — dépassement de 5,00 €'))![0]).toBe('Attention');
  });

  it('libellé de l’alerte par kind : « Dépassement à expliquer » (obligatoire), « Dépassement du commandé » (facultative)', () => {
    const lab = (def: MethodDefinition) => exportOf(line(def, F)).doc.tables.find((x) => x.heading?.startsWith('Alertes'))!.rows.map((r) => r[0]);
    expect(lab(method(REQUIRED))[0]).toBe('Dépassement à expliquer');
    expect(lab(method())[0]).toBe('Dépassement du commandé');
  });

  it('export du tableau de bord : les deux sortes nommées par kind ; titre piégé : « Seuil d’alerte »', () => {
    const def = method();
    const s = run(def, [item('LB-3', F), item('LB-9', { montant_engage: 30 }, 'demande', 'Autre — dépassement de 5,00 €')]);
    const plan = dashboardExportPlan({ def: base, moduleData: {}, overlay: null, methodVersion: '1' });
    const doc = dashboardPrintDocument({
      projectName: 'P',
      projectCode: null,
      today: '2026-11-24',
      projectActive: true,
      def: base,
      cockpit: computeCockpit(base, [], '2026-11-24'),
      items: [],
      cards: plan.cards,
      omitted: plan.omitted,
      footer: 'f',
      budget: s,
    } as Parameters<typeof dashboardPrintDocument>[0]);
    const rows = doc.tables.find((t) => t.heading?.startsWith('Alertes du budget'))!.rows;
    expect(rows.map((r) => r[0])).toEqual(['Dépassement du commandé', 'Seuil d’alerte']);
    expect(rows[0]![1]).toBe(OPT(500));
  });
});

/* ------------------------------------------------------------------ Relance 2 de 4a (D-271, réponses 12, 13, 15, 16 ; m1, m2, BAO-8-D20) */

/** Correctif appliqué comme `applyFieldPatch` : `null` efface la clé. */
const patched = (fields: FieldValues, patch: FieldValues): FieldValues => {
  const out: FieldValues = { ...fields };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else out[k] = v;
  }
  return out;
};
/** Modification de la ligne par `items.update` : correctif, puis marque de l'outil (même ordre que CH-233). */
const edit = (def: MethodDefinition, before: FieldValues, patch: FieldValues): FieldValues =>
  paidOverrunGoneMark(def, 'ligne_budgetaire', before, patched(before, patch), patch);
/** Ce que l'aide change aux valeurs du correctif (relance 3 : elle rend les valeurs à écrire) : rien, marque posée, ou marque retirée. */
const markOf = (def: MethodDefinition, typeKey: string, before: FieldValues, patch: FieldValues): FieldValues | 'retirée' => {
  const values = patched(before, patch);
  const out = paidOverrunGoneMark(def, typeKey, before, values, patch);
  const { [T.gone]: was, ...rest } = values;
  const { [T.gone]: now, ...restOut } = out;
  expect(restOut).toEqual(rest);
  if (Object.prototype.hasOwnProperty.call(out, T.gone) === Object.prototype.hasOwnProperty.call(values, T.gone) && was === now) return {};
  return Object.prototype.hasOwnProperty.call(out, T.gone) ? { [T.gone]: now ?? null } : 'retirée';
};
const mark = (before: FieldValues, patch: FieldValues, def = method()) => markOf(def, 'ligne_budgetaire', before, patch);
const SEEN500 = { ...F, [T.seen]: true, [T.treated]: 500 };
const MSG = (n: number, committed: number, paid: number, required = false) =>
  `LB-3 « Licences » : payé ${money(paid)} au-delà du commandé ${money(committed)} — ${required ? `dépassement à expliquer (${money(n)})` : `dépassement de ${money(n)}`}`;

describe('relance 2 — m1 : coût et somme gardée jamais négatifs', () => {
  it('définitions d’écriture : coût et somme gardée à min 0 ; les autres sans borne', () => {
    const defs = budgetToolFields(method(), 'ligne_budgetaire');
    expect(defs.map((d) => [d.key, d.min])).toEqual([
      [T.cause, undefined],
      [T.cost, 0],
      [T.seen, undefined],
      [T.treated, 0],
      [T.gone, undefined],
      [T.committed, 0],
    ]);
  });

  it('aide de lecture : mêmes définitions, sans min (une ligne qui porte déjà −5 se relit)', () => {
    const defs = budgetToolReadFields(method(), 'ligne_budgetaire');
    expect(defs.map((d) => d.key)).toEqual([T.cause, T.cost, T.seen, T.treated, T.gone, T.committed]);
    expect(defs.every((d) => d.min === undefined)).toBe(true);
  });

  it('coût négatif lu comme absent : coût calculé (ou ancien champ)', () => {
    expect(line(method(), { ...F, [T.cost]: -5 }).lines[0]!.paidOverrun).toMatchObject({ cost: 500, entered: false, costSource: 'computed' });
    expect(line(method({ overrunCostField: 'cout_dep' }), { ...F, [T.cost]: -5, cout_dep: 450 }).lines[0]!.paidOverrun).toMatchObject({ cost: 450, costSource: 'method' });
  });

  it('somme gardée négative lue comme absente : geste sans somme, non traité, l’alerte reste une fois', () => {
    const s = line(method(), { ...F, [T.seen]: true, [T.treated]: -1 });
    expect(alertsOf(s)).toEqual([['paid_overrun_optional', OPT(500)]]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ treatedFor: null, returned: false });
  });

  it('0 reste admis : coût saisi 0 ; somme gardée 0 avec un dépassement plus grand → revenue', () => {
    expect(line(method(), { ...F, [T.cost]: 0 }).lines[0]!.paidOverrun).toMatchObject({ cost: 0, costSource: 'tool' });
    expect(line(method(), { ...F, [T.seen]: true, [T.treated]: 0 }).lines[0]!.paidOverrun).toMatchObject({ treatedFor: 0, returned: true });
  });
});

describe('relance 2 — m2 : cause de l’ancien champ, « vu » pour 500 €, puis cause rendue obligatoire', () => {
  it('« vu » vaut sous une cause facultative, puis la méthode rend la cause obligatoire : « dépassement à expliquer (500 €) »', () => {
    const OLD = { overrunCauseField: 'cause_dep' };
    const fields = { ...SEEN500, cause_dep: 'Écrite dans l’ancien champ' };
    expect(alertsOf(line(method(OLD), fields))).toEqual([]);
    const s = line(method({ ...OLD, ...REQUIRED }), fields);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ causeSource: 'method', seen: false, treatedFor: 500 });
    expect(alertsOf(s)).toEqual([['paid_overrun', REQ(500)]]);
  });
});

describe('relance 2 — marque « dépassement disparu » (réponses 13 et 15) : paidOverrunGoneMark', () => {

  it('exemple 13 : commande relevée à 7 000 € (plus de dépassement) → marque', () => {
    expect(mark(SEEN500, { montant_engage: 7000 })).toEqual({ [T.gone]: true });
  });

  it('exemple 15 : un avoir fait redescendre le payé à 5 900 € → marque ; payé vidé → marque', () => {
    expect(mark(SEEN500, { montant_realise: 5900 })).toEqual({ [T.gone]: true });
    expect(mark(SEEN500, { montant_realise: null })).toEqual({ [T.gone]: true });
    expect(mark(SEEN500, { montant_realise: 6000 })).toEqual({ [T.gone]: true });
  });

  it('cause de l’outil comme geste : marque de même', () => {
    expect(mark({ ...F, [T.cause]: 'Licences', [T.treated]: 500 }, { montant_engage: 7000 })).toEqual({ [T.gone]: true });
  });

  it('pas de disparition → rien : commande relevée en partie, payé qui monte, commande et payé relevés ensemble', () => {
    expect(mark(SEEN500, { montant_engage: 6200 })).toEqual({});
    expect(mark(SEEN500, { montant_realise: 6800 })).toEqual({});
    expect(mark(SEEN500, { montant_engage: 6500, montant_realise: 7000 })).toEqual({});
  });

  it('rien sans geste, sans somme gardée, avec la marque déjà posée, ou avec la clé envoyée dans le correctif', () => {
    expect(mark(F, { montant_engage: 7000 })).toEqual({});
    expect(mark({ ...F, [T.seen]: true }, { montant_engage: 7000 })).toEqual({});
    expect(mark({ ...SEEN500, [T.treated]: -1 }, { montant_engage: 7000 })).toEqual({});
    expect(mark({ ...SEEN500, [T.gone]: true }, { montant_engage: 7000 })).toEqual({});
    expect(mark(SEEN500, { montant_engage: 7000, [T.gone]: null })).toEqual({});
    expect(mark(SEEN500, { montant_engage: 7000, [T.gone]: false })).toEqual({});
  });

  it('rien pour un type non budgétaire, un type qui ne suit pas le payé, une configuration refusée', () => {
    const def = method();
    expect(markOf(def, 'tache', SEEN500, { montant_engage: 7000 })).toEqual({});
    expect(mark(SEEN500, { montant_engage: 7000 }, method({}, ['actualField']))).toEqual({});
    expect(mark(SEEN500, { montant_engage: 7000 }, method({ plannedField: 'inconnu' }))).toEqual({});
  });

  it('m5 : un correctif qui ne change ni le payé ni le commandé n’écrit rien (titre seul, même valeur, autre champ)', () => {
    const gone = { ...SEEN500, montant_engage: 7000 }; /* dépassement déjà disparu, sans marque (donnée d'avant cette relance) */
    expect(mark(gone, {})).toEqual({});
    expect(mark(gone, { montant_engage: 7000 })).toEqual({});
    expect(mark(gone, { montant_prevu: 12000 })).toEqual({});
  });

  it('ne lève jamais (méthode sans bloc Finance, bloc mal formé)', () => {
    const bad = { ...method(), modules: { finance: { budget: { types: 'x' } } } } as MethodDefinition;
    expect(mark(SEEN500, { montant_engage: 7000 }, bad)).toEqual({});
    expect(mark(SEEN500, { montant_engage: 7000 }, { ...method(), modules: undefined } as MethodDefinition)).toEqual({});
  });
});

describe('relance 2 — un nouveau dépassement, après la disparition du précédent, donne une alerte', () => {
  it('exemple 13 : « vu » pour 500 €, commande relevée à 7 000 €, payé 7 300 € → alerte de 300 €, « nouveau »', () => {
    const def = method();
    const raised = edit(def, SEEN500, { montant_engage: 7000 });
    expect(raised[T.gone]).toBe(true);
    expect(alertsOf(line(def, raised))).toEqual([]);
    const after = edit(def, raised, { montant_realise: 7300 });
    const s = line(def, after);
    expect(alertsOf(s)).toEqual([['paid_overrun_optional', MSG(300, 7000, 7300)]]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ computed: 300, lapsed: true, seen: false, causeText: null, causeSource: null, explained: false, returned: false, treatedFor: 500, costSource: 'computed' });
    expect(paidOverrunLabel(s.lines[0]!, money)).toBe(`Dépassement de ${money(300)} — nouveau : le précédent, traité pour ${money(500)}, a disparu ; sa trace reste dans l’historique de la ligne`);
  });

  it('exemple 15 : même « vu », avoir (payé 5 900 €), puis payé 6 300 € → alerte de 300 €', () => {
    const def = method();
    const after = edit(def, edit(def, SEEN500, { montant_realise: 5900 }), { montant_realise: 6300 });
    expect(after[T.gone]).toBe(true);
    expect(alertsOf(line(def, after))).toEqual([['paid_overrun_optional', OPT(300)]]);
  });

  it('cause obligatoire : « à expliquer (300 €) » ; la cause et le coût d’avant ne sont plus montrés', () => {
    const def = method(REQUIRED);
    const treated = { ...F, [T.cause]: 'Licences en plus', [T.cost]: 450, [T.treated]: 500 };
    const after = edit(def, edit(def, treated, { montant_engage: 7000 }), { montant_realise: 7300 });
    const s = line(def, after);
    expect(alertsOf(s)).toEqual([['paid_overrun', MSG(300, 7000, 7300, true)]]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ causeText: null, explained: false, cost: 300, costSource: 'computed', lapsed: true });
    expect(paidOverrunLabel(s.lines[0]!, money)).toBe(`Dépassement à expliquer (${money(300)}) — nouveau : le précédent, traité pour ${money(500)}, a disparu ; sa trace reste dans l’historique de la ligne`);
    expect(after[T.cause]).toBe('Licences en plus');
  });

  it('les règles confirmées restent : commande relevée en partie (rien) ; payé qui monte (revenue, 800 €) ; commande et payé ensemble (rien)', () => {
    const def = method();
    const partial = edit(def, SEEN500, { montant_engage: 6200 });
    expect([partial[T.gone], alertsOf(line(def, partial))]).toEqual([undefined, []]);
    const up = edit(def, SEEN500, { montant_realise: 6800 });
    expect(alertsOf(line(def, up))).toEqual([['paid_overrun_optional', OPT(800)]]);
    expect(paidOverrunLabel(line(def, up).lines[0]!, money)).toBe(`Dépassement de ${money(800)} — revenue : traitée pour ${money(500)}`);
    const both = edit(def, SEEN500, { montant_engage: 6500, montant_realise: 7000 });
    expect([both[T.gone], alertsOf(line(def, both))]).toEqual([undefined, []]);
  });

  it('m6 : geste lu sur les valeurs brutes (« vu », cause rendue obligatoire, commande relevée, cause facultative, nouveau dépassement → alerte)', () => {
    const optional = method();
    const required = method(REQUIRED);
    const raised = edit(required, SEEN500, { montant_engage: 7000 });
    expect(raised[T.gone]).toBe(true);
    const after = edit(optional, raised, { montant_realise: 7300 });
    expect(alertsOf(line(optional, after))).toEqual([['paid_overrun_optional', MSG(300, 7000, 7300)]]);
  });

  it('réponse 16 : ligne traitée, annulée puis rétablie sans changer les montants → ni marque ni alerte', () => {
    const def = method();
    expect(run(def, [item('LB-3', SEEN500, 'annulee')]).alerts.filter((a) => a.kind)).toEqual([]);
    const back = run(def, [item('LB-3', SEEN500, 'demande')]);
    expect(alertsOf(back)).toEqual([]);
    expect(back.lines[0]!.paidOverrun).toMatchObject({ lapsed: false, seen: true });
  });

  it('marque posée et aucun dépassement : rien n’est montré', () => {
    expect(line(method(), { ...SEEN500, montant_engage: 7000, [T.gone]: true }).lines[0]!.paidOverrun).toBeNull();
  });

  it('la marque ne vaut que posée à vrai (false ou absente : le geste vaut)', () => {
    expect(alertsOf(line(method(), { ...SEEN500, [T.gone]: false }))).toEqual([]);
  });
});

describe('relance 2 — geste sur un dépassement nouveau', () => {
  const def = method();
  const lapsedFields = { ...F, montant_engage: 7000, montant_realise: 7300, [T.cause]: 'Ancienne', [T.cost]: 450, [T.seen]: true, [T.treated]: 500, [T.gone]: true };
  const paid = () => line(def, lapsedFields).lines[0]!.paidOverrun!;

  it('« vu » : la marque est remise à vide, la cause et le coût du dépassement disparu aussi ; somme = dépassement du moment', () => {
    const patch = paidOverrunGesture(paid(), { kind: 'seen' });
    expect(patch).toEqual({ [T.seen]: true, [T.treated]: 300, [T.committed]: 7000, [T.gone]: null, [T.cause]: null, [T.cost]: null });
    const s = line(def, edit(def, lapsedFields, patch));
    expect(alertsOf(s)).toEqual([]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ lapsed: false, seen: true, treatedFor: 300, causeText: null });
  });

  it('cause : la marque et le « vu » du dépassement disparu sont remis à vide', () => {
    const patch = paidOverrunGesture(paid(), { kind: 'cause', cause: 'Nouvelle', cost: null });
    expect(patch).toEqual({ [T.cause]: 'Nouvelle', [T.cost]: null, [T.treated]: 300, [T.committed]: 7000, [T.gone]: null, [T.seen]: null });
    const s = line(def, edit(def, lapsedFields, patch));
    expect(alertsOf(s)).toEqual([]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ lapsed: false, seen: false, causeText: 'Nouvelle', causeSource: 'tool' });
  });

  it('export : « — » pour la cause et « Dépassement vu » d’un geste qui ne vaut plus', () => {
    const { doc } = budgetExportDocument({ summary: line(def, lapsedFields), projectName: 'P', projectCode: null, today: '2026-11-25', footer: 'f' });
    const t = doc.tables.find((x) => x.heading?.startsWith('Lignes'))!;
    const col = (n: string) => t.columns.indexOf(n);
    expect(t.rows[0]![col('Cause du dépassement')]).toBe('—');
    expect(t.rows[0]![col('Dépassement vu')]).toBe('—');
    expect(t.rows[0]![col('Coût du dépassement')]).toBe(money(300));
    expect(t.rows[0]![col('Dépassement du commandé')]).toContain('nouveau : le précédent, traité pour');
  });
});

describe('relance 2 — demande BAO-8-D20 : budgetToolReadFields (lecture tolérante) et budgetToolFieldDef', () => {
  const withFinance = (finance: unknown) => ({ ...method(), modules: { finance } }) as MethodDefinition;
  const keys = (defs: { key: string }[]) => defs.map((d) => d.key);
  const ALL = [T.cause, T.cost, T.seen, T.treated, T.gone, T.committed];

  it('(a) type budgétaire : les six, sans min', () => {
    expect(keys(budgetToolReadFields(method(), 'ligne_budgetaire'))).toEqual(ALL);
  });

  it('(b) bloc présent mais mal formé : les six sans min, pour tout type, sauf une clé que le type déclare déjà', () => {
    for (const b of [3, 'x', { budget: 'x' }, { budget: null }, { budget: {} }, { budget: { types: 'x' } }, { budget: { types: { typeKey: 'ligne_budgetaire' } } }, { budget: { types: [null] } }, { budget: { types: [{ typeKey: 7 }] } }]) {
      const defs = budgetToolReadFields(withFinance(b), 'ligne_budgetaire');
      expect(keys(defs)).toEqual(ALL);
      expect(defs.every((d) => d.min === undefined)).toBe(true);
      expect(keys(budgetToolReadFields(withFinance(b), 'tache'))).toEqual(ALL);
    }
    const def = withFinance({ budget: { types: 'x' } });
    def.objectTypes.find((x) => x.key === 'ligne_budgetaire')!.fields.push({ key: T.seen, label: 'Vu', type: 'boolean' });
    expect(keys(budgetToolReadFields(def, 'ligne_budgetaire'))).toEqual([T.cause, T.cost, T.treated, T.gone, T.committed]);
  });

  it('(c) sinon liste vide : bloc bien formé et type non budgétaire, aucun bloc Finance, bloc sans partie budget', () => {
    expect(budgetToolReadFields(method(), 'tache')).toEqual([]);
    expect(budgetToolReadFields({ ...method(), modules: undefined } as MethodDefinition, 'ligne_budgetaire')).toEqual([]);
    expect(budgetToolReadFields(withFinance({ workload: { period: 'month' } }), 'ligne_budgetaire')).toEqual([]);
    expect(budgetToolReadFields(undefined, 'ligne_budgetaire')).toEqual([]);
  });

  it('(b) une entrée mal formée à côté du type : le type reste lisible par (a)', () => {
    expect(keys(budgetToolReadFields(withFinance({ budget: { types: [null, { typeKey: 'ligne_budgetaire' }] } }), 'ligne_budgetaire'))).toEqual(ALL);
  });

  it('budgetToolFieldDef : les six clés, libellé et type ; une autre clé : undefined', () => {
    expect(ALL.map((k) => [budgetToolFieldDef(k)?.label, budgetToolFieldDef(k)?.type])).toEqual([
      ['Cause du dépassement', 'longtext'],
      ['Coût du dépassement', 'number'],
      ['Dépassement vu', 'boolean'],
      ['Dépassement traité pour', 'number'],
      ['Dépassement disparu', 'boolean'],
      ['Commandé au geste', 'number'],
    ]);
    expect(budgetToolFieldDef('montant_prevu')).toBeUndefined();
    const d = budgetToolFieldDef(T.cause)!;
    d.label = 'changé';
    expect(budgetToolFieldDef(T.cause)!.label).toBe('Cause du dépassement');
  });
});

/* ------------------------------------------------------------------ Relance 3 de 4a (D-271, réponses 17 et 18 ; m2, m3 ; R1, R2) */

/** « Vu » pour 500 € à 6 000 / 6 500, commandé du geste gardé (relance 3). */
const SEEN = { ...F, [T.seen]: true, [T.treated]: 500, [T.committed]: 6000 };
const toolOf = (f: FieldValues) => [T.cause, T.cost, T.seen, T.treated, T.committed].map((k) => f[k]);

describe('relance 3 — le geste garde le commandé compté du moment', () => {
  it('linePaidOverrun rend committedCounted (vide compté 0) ; paidOverrunGesture l’écrit, « vu » comme cause', () => {
    const def = method();
    const paid = line(def, F).lines[0]!.paidOverrun!;
    expect(paid.committedCounted).toBe(6000);
    expect(paidOverrunGesture(paid, { kind: 'seen' })[T.committed]).toBe(6000);
    expect(paidOverrunGesture(paid, { kind: 'cause', cause: 'x', cost: null })[T.committed]).toBe(6000);
    const empty = line(def, { montant_prevu: 10000, montant_realise: 500 }).lines[0]!.paidOverrun!;
    expect(empty.committedCounted).toBe(0);
    expect(paidOverrunGesture(empty, { kind: 'seen' })).toEqual({ [T.seen]: true, [T.treated]: 500, [T.committed]: 0, [T.gone]: null });
    expect(paidOverrunGesture(empty, { kind: 'cause', cause: 'x', cost: null })[T.committed]).toBe(0);
  });

  it('remis à jour à chaque geste : geste à 6 000 / 6 500, puis geste à 6 200 / 6 900 → commandé au geste 6 200', () => {
    const def = method();
    const moved = edit(def, SEEN, { montant_engage: 6200, montant_realise: 6900 });
    const patch = paidOverrunGesture(line(def, moved).lines[0]!.paidOverrun!, { kind: 'seen' });
    expect([patch[T.treated], patch[T.committed]]).toEqual([700, 6200]);
    const cause = paidOverrunGesture(line(def, moved).lines[0]!.paidOverrun!, { kind: 'cause', cause: 'x', cost: null });
    expect([cause[T.treated], cause[T.committed]]).toEqual([700, 6200]);
  });

  it('définition : « Commandé au geste », nombre, min 0 à l’écriture', () => {
    expect(budgetToolFields(method(), 'ligne_budgetaire').find((d) => d.key === T.committed)).toEqual({ key: 'outil_depassement_commande', label: 'Commandé au geste', type: 'number', min: 0 });
  });
});

describe('relance 3 — réponse 17 : retour exact aux montants du geste', () => {
  it('exemple 17 : commandé 7 000 € (marque posée), corrigé à 6 000 € (marque retirée, pas d’alerte), payé 6 400 € (il baisse : rien), payé 6 800 € (alerte de 800 €, « revenue : traitée pour 500 € »)', () => {
    const def = method();
    const wrong = edit(def, SEEN, { montant_engage: 7000 });
    expect(wrong[T.gone]).toBe(true);
    const fixed = edit(def, wrong, { montant_engage: 6000 });
    expect(Object.prototype.hasOwnProperty.call(fixed, T.gone)).toBe(false);
    expect(fixed).toEqual(SEEN);
    const s = line(def, fixed);
    expect(alertsOf(s)).toEqual([]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ computed: 500, lapsed: false, seen: true, treatedFor: 500, returned: false });
    expect(paidOverrunLabel(s.lines[0]!, money)).toBe('Dépassement vu');
    const lower = edit(def, fixed, { montant_realise: 6400 });
    expect([lower[T.gone], alertsOf(line(def, lower))]).toEqual([undefined, []]);
    const higher = edit(def, lower, { montant_realise: 6800 });
    const h = line(def, higher);
    expect(alertsOf(h)).toEqual([['paid_overrun_optional', OPT(800)]]);
    expect(paidOverrunLabel(h.lines[0]!, money)).toBe(`Dépassement de ${money(800)} — revenue : traitée pour ${money(500)}`);
  });

  it('cause de l’outil comme geste : retour exact reconnu de même', () => {
    const def = method(REQUIRED);
    const treated = { ...F, [T.cause]: 'Licences en plus', [T.cost]: 450, [T.treated]: 500, [T.committed]: 6000 };
    const fixed = edit(def, edit(def, treated, { montant_engage: 7000 }), { montant_engage: 6000 });
    expect(fixed).toEqual(treated);
    expect(alertsOf(line(def, fixed))).toEqual([]);
    expect(paidOverrunLabel(line(def, fixed).lines[0]!, money)).toBe('Dépassement expliqué');
  });

  it('retour exact par le payé (avoir de trop, corrigé) et au centime (6 000,004 compté 6 000,00)', () => {
    const def = method();
    const fixed = edit(def, edit(def, SEEN, { montant_realise: 5900 }), { montant_realise: 6500 });
    expect(fixed).toEqual(SEEN);
    const cents = edit(def, edit(def, SEEN, { montant_engage: 7000 }), { montant_engage: 6000.004, montant_realise: 6500.004 });
    expect(Object.prototype.hasOwnProperty.call(cents, T.gone)).toBe(false);
  });

  it('(64) retour à 6 000 € avec un payé de 6 501 € : marque gardée, alerte de 501 €', () => {
    const def = method();
    const after = edit(def, edit(def, SEEN, { montant_engage: 7000 }), { montant_engage: 6000, montant_realise: 6501 });
    expect(after[T.gone]).toBe(true);
    expect(alertsOf(line(def, after))).toEqual([['paid_overrun_optional', OPT(501)]]);
  });

  it('R2 (72) : sous la marque, commandé 6 200 € et payé 6 700 € (500 € = somme gardée, autre commandé) : marque gardée, alerte', () => {
    const def = method();
    const after = edit(def, edit(def, SEEN, { montant_engage: 7000 }), { montant_engage: 6200, montant_realise: 6700 });
    expect(after[T.gone]).toBe(true);
    expect(alertsOf(line(def, after))).toEqual([['paid_overrun_optional', MSG(500, 6200, 6700)]]);
  });

  it('(70) correctif sans changement du payé ni du commandé, ligne marquée aux montants du geste : rien (la marque reste)', () => {
    const marked = { ...SEEN, [T.gone]: true };
    expect(mark(marked, {})).toEqual({});
    expect(mark(marked, { montant_prevu: 12000 })).toEqual({});
    expect(mark(marked, { montant_engage: 6000, montant_realise: 6500 })).toEqual({});
    expect(alertsOf(line(method(), edit(method(), marked, { montant_prevu: 12000 })))).toEqual([['paid_overrun_optional', OPT(500)]]);
  });

  it('clé de la marque envoyée dans le correctif : elle l’emporte (gardée à vrai, ou écrite à faux, telle quelle)', () => {
    const def = method();
    const wrong = edit(def, SEEN, { montant_engage: 7000 });
    expect(edit(def, wrong, { montant_engage: 6000, [T.gone]: true })[T.gone]).toBe(true);
    expect(edit(def, wrong, { montant_engage: 6000, [T.gone]: false })[T.gone]).toBe(false);
    expect(mark(wrong, { montant_engage: 6000, [T.gone]: true })).toEqual({});
  });

  it('réponse 15 inchangée : avoir (5 900 €) puis 300 € → marque gardée, alerte de 300 €', () => {
    const def = method();
    const after = edit(def, edit(def, SEEN, { montant_realise: 5900 }), { montant_realise: 6300 });
    expect(after[T.gone]).toBe(true);
    expect(alertsOf(line(def, after))).toEqual([['paid_overrun_optional', OPT(300)]]);
    expect(line(def, after).lines[0]!.paidOverrun).toMatchObject({ lapsed: true, treatedFor: 500 });
  });

  it('(65) geste sans commandé gardé (ligne d’avant la relance 3), montants exacts sous la marque : marque gardée, alerte de 500 € (choix prudent)', () => {
    const def = method();
    const after = edit(def, edit(def, SEEN500, { montant_engage: 7000 }), { montant_engage: 6000 });
    expect(after[T.gone]).toBe(true);
    expect(alertsOf(line(def, after))).toEqual([['paid_overrun_optional', OPT(500)]]);
    const negative = edit(def, edit(def, { ...SEEN500, [T.committed]: -1 }, { montant_engage: 7000 }), { montant_engage: 6000 });
    expect(negative[T.gone]).toBe(true);
  });

  it('commandé vide au geste (compté 0) : retour exact reconnu avec un commandé de nouveau vide', () => {
    const def = method();
    const seen0 = { montant_prevu: 10000, montant_realise: 500, [T.seen]: true, [T.treated]: 500, [T.committed]: 0 };
    const wrong = edit(def, seen0, { montant_engage: 900 });
    expect(wrong[T.gone]).toBe(true);
    const fixed = edit(def, wrong, { montant_engage: null });
    expect(fixed).toEqual(seen0);
  });

  /* La question 18 dit « payé à 6 400 € : il reste 100 € » ; à 6 000 / 6 400 le dépassement calculé est 400 € (écart d'écriture
     signalé au journal). La règle est la même pour les deux lectures : seuls les montants exacts du geste sont reconnus. */
  it.each([
    [6100, 100],
    [6400, 400],
  ])('réponse 18 : avoir partiel (payé %i €, rien : il baisse), erreur 7 000,00 € (marque), corrigée à 6 000,00 € → marque gardée, alerte de %i €', (paidNow, left) => {
    const def = method();
    const partial = edit(def, SEEN, { montant_realise: paidNow });
    expect([partial[T.gone], alertsOf(line(def, partial))]).toEqual([undefined, []]);
    const wrong = edit(def, partial, { montant_engage: 7000 });
    expect(wrong[T.gone]).toBe(true);
    const fixed = edit(def, wrong, { montant_engage: 6000 });
    expect(fixed[T.gone]).toBe(true);
    const s = line(def, fixed);
    expect(alertsOf(s)).toEqual([['paid_overrun_optional', OPT(left)]]);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ computed: left, lapsed: true, seen: false, treatedFor: 500 });
  });

  it('R1 (73) : avoir 5 900 € (marque), payé 6 300 € (alerte de 300 €, non traitée), payé 6 500 € → marque retirée, plus d’alerte', () => {
    const def = method();
    const credit = edit(def, SEEN, { montant_realise: 5900 });
    expect(credit[T.gone]).toBe(true);
    const fresh = edit(def, credit, { montant_realise: 6300 });
    expect(alertsOf(line(def, fresh))).toEqual([['paid_overrun_optional', OPT(300)]]);
    const back = edit(def, fresh, { montant_realise: 6500 });
    expect(back).toEqual(SEEN);
    expect(alertsOf(line(def, back))).toEqual([]);
  });

  it('R1, suite : le dépassement de 300 € a reçu un « vu » (dernier geste) ; payé 6 500 € → alerte de 500 €, « revenue : traitée pour 300 € »', () => {
    const def = method();
    const fresh = edit(def, edit(def, SEEN, { montant_realise: 5900 }), { montant_realise: 6300 });
    const seen300 = edit(def, fresh, paidOverrunGesture(line(def, fresh).lines[0]!.paidOverrun!, { kind: 'seen' }));
    expect(toolOf(seen300)).toEqual([undefined, undefined, true, 300, 6000]);
    expect(Object.prototype.hasOwnProperty.call(seen300, T.gone)).toBe(false);
    const up = line(def, edit(def, seen300, { montant_realise: 6500 }));
    expect(alertsOf(up)).toEqual([['paid_overrun_optional', OPT(500)]]);
    expect(paidOverrunLabel(up.lines[0]!, money)).toBe(`Dépassement de ${money(500)} — revenue : traitée pour ${money(300)}`);
  });

  it('(67) le retrait ne touche aucune autre clé de l’outil (cause, « vu », coût, somme, commandé au geste)', () => {
    const def = method();
    const full = { ...F, [T.cause]: 'Licences en plus', [T.cost]: 450, [T.seen]: true, [T.treated]: 500, [T.committed]: 6000 };
    const wrong = edit(def, full, { montant_engage: 7000 });
    const fixed = edit(def, wrong, { montant_engage: 6000 });
    expect(toolOf(fixed)).toEqual(['Licences en plus', 450, true, 500, 6000]);
    expect(Object.keys(fixed).sort()).toEqual(Object.keys(full).sort());
  });

  it('(71) la marque est retirée des valeurs, jamais écrite à null ; l’aide ne modifie pas les valeurs reçues', () => {
    const def = method();
    const wrong = edit(def, SEEN, { montant_engage: 7000 });
    const values = patched(wrong, { montant_engage: 6000 });
    const frozen = structuredClone(values);
    const out = paidOverrunGoneMark(def, 'ligne_budgetaire', wrong, values, { montant_engage: 6000 });
    expect(values).toEqual(frozen);
    expect(Object.keys(out)).not.toContain(T.gone);
    expect(mark(wrong, { montant_engage: 6000 })).toBe('retirée');
  });

  it('rien sans changement : l’aide rend les valeurs reçues telles quelles', () => {
    const def = method();
    const values = patched(SEEN, { montant_prevu: 12000 });
    expect(paidOverrunGoneMark(def, 'ligne_budgetaire', SEEN, values, { montant_prevu: 12000 })).toEqual(values);
    expect(paidOverrunGoneMark(def, 'tache', SEEN, values, { montant_engage: 1 })).toEqual(values);
  });

  it('pas de retrait pour un type non budgétaire, une configuration refusée, un bloc mal formé (ne lève jamais)', () => {
    const marked = { ...SEEN, montant_engage: 7000, [T.gone]: true };
    expect(markOf(method(), 'tache', marked, { montant_engage: 6000 })).toEqual({});
    expect(mark(marked, { montant_engage: 6000 }, method({ plannedField: 'inconnu' }))).toEqual({});
    expect(mark(marked, { montant_engage: 6000 }, { ...method(), modules: { finance: { budget: { types: 'x' } } } } as MethodDefinition)).toEqual({});
  });
});

describe('relance 3 — m2 : geste et montant dans le même correctif (geste lu sur les valeurs d’après)', () => {
  it('« vu », somme gardée 500 € et payé 5 900 € ensemble, sur une ligne sans geste : la marque se pose tout de suite', () => {
    expect(mark(F, { [T.seen]: true, [T.treated]: 500, montant_realise: 5900 })).toEqual({ [T.gone]: true });
  });

  it('inverse : « vu » retiré et avoir ensemble, sur une ligne traitée : pas de marque', () => {
    expect(mark(SEEN500, { [T.seen]: null, montant_realise: 5900 })).toEqual({});
    expect(mark(SEEN, { [T.seen]: null, montant_realise: 5900 })).toEqual({});
  });
});

describe('relance 3 — m3 : cause d’un ancien champ sous la marque', () => {
  it('ancienne méthode, cause dans l’ancien champ, « vu » pour 500 €, marque posée, nouveau dépassement de 300 € : ni cause ni origine, « — » à l’export', () => {
    const def = method({ overrunCauseField: 'cause_dep', overrunCostField: 'cout_dep' });
    const treated = { ...F, cause_dep: 'Écrite pour 500 €', [T.seen]: true, [T.treated]: 500, [T.committed]: 6000 };
    expect(line(def, treated).lines[0]!.paidOverrun).toMatchObject({ causeText: 'Écrite pour 500 €', causeSource: 'method', seen: true });
    const fresh = edit(def, edit(def, treated, { montant_realise: 5900 }), { montant_realise: 6300 });
    expect(fresh[T.gone]).toBe(true);
    expect(fresh.cause_dep).toBe('Écrite pour 500 €');
    const s = line(def, fresh);
    expect(s.lines[0]!.paidOverrun).toMatchObject({ computed: 300, lapsed: true, causeText: null, causeSource: null, explained: false });
    const { doc } = budgetExportDocument({ summary: s, projectName: 'P', projectCode: null, today: '2026-11-25', footer: 'f' });
    const t = doc.tables.find((x) => x.heading?.startsWith('Lignes'))!;
    expect(t.rows[0]![t.columns.indexOf('Cause du dépassement')]).toBe('—');
  });
});

describe('relance 3 — égalité budget ↔ portefeuille du retour exact', () => {
  it('après le retour exact : aucune alerte de dépassement, au budget comme au portefeuille ; après 6 800 € : le même message', () => {
    const def = method();
    const fixed = edit(def, edit(def, SEEN, { montant_engage: 7000 }), { montant_engage: 6000 });
    const project = { id: 'p', name: 'P', code: 'P', status: 'active', fields: {}, methodKey: def.key, methodVersion: '1.0.0' } as never;
    const rowOf = (fields: FieldValues) => computeProjectRow({ project, methodName: 'M', def, items: [item('LB-3', fields)], phases: null, lastEvent: null, dependencyConflicts: 0 }, '2026-11-25');
    const paidAlerts = (fields: FieldValues) => run(def, [item('LB-3', fields)]).alerts.filter((a) => a.kind).map((a) => a.message);
    const portfolioAlerts = (fields: FieldValues) => (rowOf(fields).budget as { value: { alerts: string[] } }).value.alerts.filter((m) => m.includes('au-delà du commandé'));
    expect(paidAlerts(fixed)).toEqual([]);
    expect(portfolioAlerts(fixed)).toEqual([]);
    const up = edit(def, fixed, { montant_realise: 6800 });
    expect(paidAlerts(up)).toEqual([OPT(800)]);
    expect(portfolioAlerts(up)).toEqual([OPT(800)]);
    const wrong = edit(def, SEEN500, { montant_engage: 7000 });
    const lapsedBack = edit(def, wrong, { montant_engage: 6000 });
    expect(portfolioAlerts(lapsedBack)).toEqual(paidAlerts(lapsedBack));
    expect(paidAlerts(lapsedBack)).toEqual([OPT(500)]);
  });
});
