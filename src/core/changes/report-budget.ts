/**
 * Report d'une demande de changement approuvée au budget (BAO-15, étape 4 ; UC-19, UC-18). Règles pures, sans lecture :
 * - montant reporté : l'impact sur le coût d'une demande **approuvée** (catégorie `done`), s'il est **positif** ; sinon une raison (rien n'est
 *   reporté ; un impact négatif, une économie, est montré mais jamais reporté) ;
 * - types de ligne : ceux de la configuration du budget (`modules.finance.budget.types`, résolue par l'appelant) qui désignent un champ du prévu ;
 * - ligne nouvelle : titre « Changement <réf.> : <titre de la demande> », **prévu = impact**, aucun autre montant (ni commandé, ni payé, ni devis,
 *   ni répartition, ni fin de la ligne), aucune date inventée (D-265) ; seuls les champs obligatoires du type sont demandés à la personne.
 *
 * - enveloppe (relance 1, D-274 réponse 14 : « Oui, l'enveloppe monte aussi ») : relevée du même montant que la ligne, en une seule action
 *   annulable ; cas prudents : méthode sans champ d'enveloppe, champ vide (jamais 0 + impact) : la ligne seule.
 *
 * Les autres lignes ne sont jamais changées : le report crée une ligne ordinaire, comptée par `finance.budget` comme toute autre.
 * Ce fichier ne lit jamais le budget (D-267) : seulement la demande, la méthode et la valeur du champ d'enveloppe reçue.
 *
 * Mandat D-288, tranche x-d2 (EXT-D2 ; décision D-290, Q10 « au choix de la personne ») : effet d'une **économie** approuvée, trois issues
 * choisies par la personne — libérer (baisse de l'enveloppe ; la baisse du prévu de la ligne choisie, qui porte la trace, est facultative et
 * décochée par défaut : choix de la session, à confirmer), réaffecter (d'une ligne vers une autre ligne existante), constater plus tard
 * (défaut : aucun montant changé). Règles pures ici : montant de l'économie (même règle du signe que le report), enveloppe libérée et ses cas prudents,
 * lignes qui peuvent porter ou recevoir l'économie, prévu changé ; jamais de montant négatif (EXT-D3), jamais de ligne de recette.
 */
import type { FinanceConfigState } from '../contracts/api/finance';
import type { FieldValue, FieldValues, Item } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { isRequiredNow } from '../domain/field-rules';
import { initialFieldValues, isEmpty } from '../domain/fields';
import { findWorkflow, stateCategory } from '../domain/method-model';
import type { ImpactValue } from './impacts';

/** Raisons pour lesquelles rien n'est reporté au budget. */
export type BudgetRefusal = 'not_approved' | 'unset' | 'unrated' | 'zero' | 'negative';

/** Montant reporté : l'impact positif d'une demande approuvée, sinon la raison. */
export function budgetReportAmount(approved: boolean, cost: ImpactValue): { ok: true; amount: number } | { ok: false; status: BudgetRefusal } {
  if (!approved) return { ok: false, status: 'not_approved' };
  if (cost.kind === 'unset') return { ok: false, status: 'unset' };
  if (cost.kind === 'empty') return { ok: false, status: 'unrated' };
  if (cost.value === 0) return { ok: false, status: 'zero' };
  if (cost.value < 0) return { ok: false, status: 'negative' };
  return { ok: true, amount: cost.value };
}

/** Type de ligne où le report peut créer une ligne. */
export interface BudgetLineType {
  typeKey: string;
  label: string;
  plannedField: string;
  /** Champs obligatoires du type demandés à la personne (ni le prévu, ni un champ calculé). */
  asked: FieldDef[];
}

/** Types de ligne du budget configuré qui suivent le prévu ; aucun sans budget valide. */
export function budgetLineTypes(def: MethodDefinition, finance: FinanceConfigState): BudgetLineType[] {
  const out: BudgetLineType[] = [];
  for (const cfg of finance.config?.budget?.types ?? []) {
    if (!cfg.plannedField) continue;
    const type = def.objectTypes.find((t) => t.key === cfg.typeKey);
    if (!type) continue;
    const start = initialFieldValues(type.fields, {}).values;
    const state = findWorkflow(def, type.key)?.initial ?? null;
    const required = type.fields.filter((f) => isRequiredNow(f, type.fields, start, { state }));
    // Une liste dépendante (D-595) se remplit après celle dont elle dépend : les deux sont demandées.
    const asked = type.fields.filter((f) => (required.includes(f) || required.some((r) => r.optionsFrom === f.key)) && !f.formula && f.key !== cfg.plannedField);
    out.push({ typeKey: type.key, label: type.label, plannedField: cfg.plannedField, asked });
  }
  return out;
}

const TITLE_MAX = 500;

/** Titre de la ligne nouvelle, borné à la longueur permise d'un titre. */
export function budgetLineTitle(change: { ref: string; title: string }): string {
  return `Changement ${change.ref} : ${change.title}`.slice(0, TITLE_MAX);
}

/** Champs demandés encore vides. */
export function missingAsked(type: BudgetLineType, answers: FieldValues): FieldDef[] {
  return type.asked.filter((f) => isEmpty(answers[f.key]));
}

/** Paramètres de `items.create` de la ligne nouvelle : prévu = impact, puis les seuls champs demandés et remplis. */
export function budgetLineParams(
  projectId: string,
  change: { ref: string; title: string },
  type: BudgetLineType,
  amount: number,
  answers: FieldValues,
): { projectId: string; typeKey: string; title: string; fields: FieldValues } {
  const fields: FieldValues = { [type.plannedField]: amount };
  for (const f of type.asked) {
    const v = answers[f.key];
    if (v !== undefined && !isEmpty(v)) fields[f.key] = v;
  }
  return { projectId, typeKey: type.typeKey, title: budgetLineTitle(change), fields };
}

/**
 * Enveloppe relevée par le report (D-274) : `raise` (arrondi au centime) ; `no_field`, budget sans `envelopeField` ;
 * `empty`, champ vide ou non numérique (jamais 0 + impact) ; `nothing`, montant nul ou négatif.
 */
export type EnvelopeRaise =
  | { kind: 'raise'; field: string; before: number; after: number }
  | { kind: 'no_field' }
  | { kind: 'empty' }
  | { kind: 'nothing' };

export function envelopeRaiseOf(field: string | null | undefined, value: FieldValue | undefined, amount: number): EnvelopeRaise {
  if (!(Number.isFinite(amount) && amount > 0)) return { kind: 'nothing' };
  const e = envelopeOrCaution(field, value);
  if (e.kind !== 'ok') return e;
  return { kind: 'raise', field: e.field, before: e.before, after: roundCents(e.before + amount) };
}

/** Arrondi au centime (règle unique des montants écrits par le report et par l'effet d'une économie). */
const roundCents = (n: number) => Math.round(n * 100) / 100;

/** Cas prudents communs à la hausse et à la baisse de l’enveloppe : budget sans `envelopeField`, champ vide ou non numérique. */
function envelopeOrCaution(
  field: string | null | undefined,
  value: FieldValue | undefined,
): { kind: 'no_field' } | { kind: 'empty' } | { kind: 'ok'; field: string; before: number } {
  if (!field) return { kind: 'no_field' };
  if (typeof value !== 'number' || !Number.isFinite(value)) return { kind: 'empty' };
  return { kind: 'ok', field, before: value };
}

/* ------------------------------------------------ Effet d'une économie approuvée (mandat D-288, tranche x-d2 : EXT-D2 ; D-290, Q10) */

/**
 * Montant d'une économie approuvée : l'impact négatif, en valeur positive (500 pour −500), lu par la même règle que le report
 * (`budgetReportAmount`, statut `negative`) ; sinon `null` (hausse, impact nul, non chiffré, non réglé, demande non approuvée).
 */
export function savingAmount(approved: boolean, cost: ImpactValue): number | null {
  const a = budgetReportAmount(approved, cost);
  if (a.ok || a.status !== 'negative' || cost.kind !== 'value') return null;
  return -cost.value;
}

/**
 * Enveloppe libérée par une économie (D-290) : `release` (arrondi au centime) ; `no_field` et `empty` comme pour la hausse ;
 * `insufficient`, enveloppe inférieure à l’économie (jamais de montant négatif) ; `nothing`, montant nul ou négatif.
 */
export type EnvelopeRelease =
  | { kind: 'release'; field: string; before: number; after: number }
  | { kind: 'no_field' }
  | { kind: 'empty' }
  | { kind: 'insufficient'; field: string; before: number }
  | { kind: 'nothing' };

export function envelopeReleaseOf(field: string | null | undefined, value: FieldValue | undefined, amount: number): EnvelopeRelease {
  if (!(Number.isFinite(amount) && amount > 0)) return { kind: 'nothing' };
  const e = envelopeOrCaution(field, value);
  if (e.kind !== 'ok') return e;
  const after = roundCents(e.before - amount);
  if (after < 0) return { kind: 'insufficient', field: e.field, before: e.before };
  return { kind: 'release', field: e.field, before: e.before, after };
}

/** Ligne du budget qui peut porter (source) ou recevoir (cible) une économie, avec son prévu et le `rev` lu. */
export interface SavingLine {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  plannedField: string;
  planned: number;
  rev: number;
  /** D-571 : solde des virements validés de la ligne (absent : aucun). `planned` reste le montant saisi, le seul qui s'écrit. */
  transferred?: number;
  /** D-571 : ce qui peut être retiré, virements validés compris : jamais plus que le prévu saisi, ni que le prévu actuel. */
  available: number;
  /** Peut porter l'économie : `available` ≥ montant (la baisse ne rend jamais le prévu négatif). */
  canGive: boolean;
}

/** Prévu à montrer pour un montant saisi : celui de l'onglet Budget, virements validés compris. */
export const plannedShown = (entered: number, l: { transferred?: number | undefined }): number => roundCents(entered + (l.transferred ?? 0));

/**
 * Lignes qui peuvent porter ou recevoir une économie, dans l'ordre reçu : lignes des types budgétaires qui suivent le prévu (`setup.types`,
 * préparés par l'appelant avec `budgetLineTypes`), non supprimées, dont le prévu est un nombre saisi (ni vide, ni calculé par une formule) et
 * dont l'état n'est pas de catégorie « annulé » (la règle d'exclusion des totaux du budget). Pur : seulement les éléments reçus.
 */
export function savingLineCandidates(
  def: MethodDefinition,
  setup: { types: readonly BudgetLineType[] },
  items: readonly Pick<Item, 'id' | 'ref' | 'title' | 'typeKey' | 'state' | 'fields' | 'rev' | 'deletedAt'>[],
  amount: number,
  transferred: ReadonlyMap<string, number> = new Map(),
): SavingLine[] {
  const out: SavingLine[] = [];
  for (const i of items) {
    if (i.deletedAt) continue;
    const t = setup.types.find((x) => x.typeKey === i.typeKey);
    if (!t) continue;
    const field = def.objectTypes.find((o) => o.key === t.typeKey)?.fields.find((f) => f.key === t.plannedField);
    if (!field || field.formula) continue;
    const planned = i.fields[t.plannedField];
    if (typeof planned !== 'number' || !Number.isFinite(planned)) continue;
    if (stateCategory(def, i.typeKey, i.state) === 'cancelled') continue;
    const moved = transferred.get(i.id);
    const available = roundCents(Math.min(planned, plannedShown(planned, { transferred: moved })));
    out.push({ id: i.id, ref: i.ref, title: i.title, typeKey: i.typeKey, plannedField: t.plannedField, planned, rev: i.rev, ...(moved === undefined ? {} : { transferred: moved }), available, canGive: available >= amount });
  }
  return out;
}

/** Prévu d'une ligne changé de `delta` (arrondi au centime) ; refusé si le prévu deviendrait négatif. */
export function plannedChangeOf(line: { planned: number }, delta: number): { ok: true; before: number; after: number } | { ok: false; before: number } {
  const after = roundCents(line.planned + delta);
  if (after < 0) return { ok: false, before: line.planned };
  return { ok: true, before: line.planned, after };
}

/* ------------------------------------------------ Écarts au budget et décisions (mandat D-288, tranche x-d : EXT-D5, EXT-D3, S19) */

/**
 * Effet au budget d'une demande approuvée, **tel qu'il est posé** (rien n'est décidé ici) : `reported`, hausse reportée (lignes tracées, date de la
 * première trace) ; `not_reported`, hausse approuvée pas encore reportée ; `saving`, économie approuvée sans effet posé : **aucun effet au
 * budget, à constater plus tard** (le défaut de D-290) ; `released`, économie libérée : enveloppe baissée (ligne ancre de la trace, date de la
 * première trace), `planned` vrai si le prévu de cette ligne a aussi baissé ; `reallocated`, économie réaffectée (lignes source et cible ; une
 * cible absente dit une réaffectation interrompue, la source seule baissée) ; `no_amount`, impact nul, non chiffré ou non réglé.
 * `gone` (`fromGone`, `toGone`) : la ligne changée est supprimée, son montant n'est plus dans le prévu et ne compte pas dans les écarts.
 */
export type BudgetDecisionEffect =
  | { kind: 'reported'; refs: string[]; at: string | null; gone?: true }
  | { kind: 'not_reported' }
  | { kind: 'saving' }
  | { kind: 'released'; refs: string[]; at: string | null; planned: boolean; gone?: true }
  | { kind: 'reallocated'; from: string[]; to: string[]; at: string | null; fromGone?: true; toGone?: true }
  | { kind: 'no_amount'; status: 'unset' | 'unrated' | 'zero' };

export interface BudgetDecision {
  id: string;
  ref: string;
  title: string;
  /** Impact sur le coût signé, tel que saisi ; `null` sans montant. */
  amount: number | null;
  effect: BudgetDecisionEffect;
}

/** Trace d'un report au budget : référence de la ligne, date de la trace (`Link.createdAt`), `gone` si la ligne n'est plus au budget (supprimée ou non lue). */
export interface BudgetTrace {
  ref: string;
  at: string;
  gone?: boolean;
}

/**
 * Traces de l'effet d'une économie, une par écriture : `released` (enveloppe baissée ; la ligne choisie en est l'ancre), `releasedPlanned` (prévu
 * de cette ligne baissé), `reallocated` (prévu de la source baissé), `reallocatedTo` (prévu de la cible monté).
 */
export interface SavingTraces {
  released: readonly BudgetTrace[];
  releasedPlanned: readonly BudgetTrace[];
  reallocated: readonly BudgetTrace[];
  reallocatedTo: readonly BudgetTrace[];
}

/** Date de la première trace datée, sinon `null`. */
const firstAt = (traces: readonly BudgetTrace[]) => traces.map((t) => t.at).filter((d) => d !== '').sort()[0] ?? null;
/** Des lignes ont porté l'effet, et aucune n'est restée au budget. */
const allGone = (traces: readonly BudgetTrace[]) => traces.length > 0 && traces.every((t) => t.gone);

/**
 * Décisions approuvées et leur effet posé, dans l'ordre reçu. Une même règle que le report (`budgetReportAmount`) : une économie n'est jamais
 * reportée (EXT-D3 : aucun montant négatif écrit) ; une trace existante l'emporte (prudence : ce qui est posé est dit) : d'abord celle du report
 * (`tracesOf`), puis celles de l'effet d'une économie (`savingTracesOf`, facultatif : libérée, puis réaffectée), enfin la règle du montant.
 */
export function budgetDecisions(
  rows: readonly { id: string; ref: string; title: string; cost: ImpactValue }[],
  tracesOf: (changeId: string) => readonly BudgetTrace[],
  savingTracesOf?: (changeId: string) => SavingTraces,
): BudgetDecision[] {
  return rows.map((r) => {
    const amount = r.cost.kind === 'value' ? r.cost.value : null;
    const traces = tracesOf(r.id);
    const base = { id: r.id, ref: r.ref, title: r.title, amount };
    if (traces.length > 0) {
      const gone = allGone(traces);
      return { ...base, effect: { kind: 'reported', refs: traces.map((t) => t.ref), at: firstAt(gone ? traces : traces.filter((t) => !t.gone)), ...(gone ? { gone } : {}) } };
    }
    const s = savingTracesOf?.(r.id);
    if (s && s.released.length + s.releasedPlanned.length > 0) {
      const all = [...s.released, ...s.releasedPlanned];
      return { ...base, effect: { kind: 'released', refs: [...new Set(all.map((t) => t.ref))], at: firstAt(all), planned: s.releasedPlanned.length > 0, ...(allGone(s.releasedPlanned) ? { gone: true } : {}) } };
    }
    if (s && s.reallocated.length + s.reallocatedTo.length > 0) {
      const gone = { ...(allGone(s.reallocated) ? { fromGone: true as const } : {}), ...(allGone(s.reallocatedTo) ? { toGone: true as const } : {}) };
      return { ...base, effect: { kind: 'reallocated', from: s.reallocated.map((t) => t.ref), to: s.reallocatedTo.map((t) => t.ref), at: firstAt([...s.reallocated, ...s.reallocatedTo]), ...gone } };
    }
    const a = budgetReportAmount(true, r.cost);
    if (a.ok) return { ...base, effect: { kind: 'not_reported' } };
    if (a.status === 'negative') return { ...base, effect: { kind: 'saving' } };
    return { ...base, effect: { kind: 'no_amount', status: a.status === 'not_approved' ? 'unset' : a.status } };
  });
}

export type BudgetVarianceMeasure = 'planned' | 'envelope' | 'committed' | 'actual';

/**
 * Rangée « initial, révisé, écart » d'une mesure du budget : `initial` (référence choisie), `revised` (aujourd'hui), `delta` (révisé − initial ;
 * `null` si un montant manque ou si la devise a changé) ; pour le prévu seulement, `byDecisions` = somme des hausses **reportées après la
 * référence** (chaque report crée une ligne dont le prévu égale l'impact) + effet au prévu des économies **posées après la référence** (lu
 * des traces, une par écriture : libérée avec le prévu, − montant ; libérée sur l'enveloppe seule, 0 ; réaffectée, 0 ; réaffectation
 * interrompue, source seule baissée, − montant) et `unexplained` = écart − cette somme (modifications à la main, lignes créées sans décision) ;
 * `null` ailleurs : l'enveloppe peut ne pas avoir été relevée (champ vide) et rien ne le prouve ici.
 */
export interface BudgetVarianceRow {
  measure: BudgetVarianceMeasure;
  label: string;
  initial: number | null;
  revised: number | null;
  delta: number | null;
  byDecisions: number | null;
  unexplained: number | null;
}

/** Mots du reste du budget (« Montant commandé », « Total payé »), registres-14. */
export const BUDGET_VARIANCE_LABELS: Record<BudgetVarianceMeasure, string> = {
  planned: 'Prévu',
  envelope: 'Enveloppe',
  committed: 'Commandé',
  actual: 'Payé',
};

const cents = (n: number) => Math.round(n * 100);

/**
 * Écarts entre une référence (montants initiaux) et aujourd'hui, expliqués par les hausses reportées et les
 * économies libérées après la référence. Une mesure absente des deux côtés n'a pas de rangée. Pur : reçoit la comparaison de `baselines.compare` (même calcul que l'onglet des
 * références) et les décisions.
 */
export function budgetVariances(
  cmp: { baseline: BudgetSnapshotLike | null; current: BudgetSnapshotLike | null; currencyChanged: boolean },
  capturedAt: string,
  decisions: readonly BudgetDecision[],
): BudgetVarianceRow[] {
  const raisedAfter = decisions.reduce((sum, d) => (d.effect.kind === 'reported' && !d.effect.gone && d.amount !== null && d.amount > 0 && d.effect.at !== null && d.effect.at > capturedAt ? sum + cents(d.amount) : sum), 0);
  const savingAfter = decisions.reduce((sum, d) => (d.amount !== null && d.amount < 0 && savingAt(d.effect) > capturedAt ? sum + savingPlannedCents(d.effect, cents(-d.amount)) : sum), 0);
  const byPlanned = raisedAfter + savingAfter;
  const valueOf = (s: BudgetSnapshotLike | null, m: BudgetVarianceMeasure) => (s === null ? null : m === 'envelope' ? (s.envelope?.value ?? null) : s[m]);
  const out: BudgetVarianceRow[] = [];
  for (const m of ['planned', 'envelope', 'committed', 'actual'] as const) {
    const initial = valueOf(cmp.baseline, m);
    const revised = valueOf(cmp.current, m);
    if (initial === null && revised === null) continue;
    const delta = initial !== null && revised !== null && !cmp.currencyChanged ? (cents(revised) - cents(initial)) / 100 : null;
    const byDecisions = m === 'planned' && delta !== null ? byPlanned / 100 : null;
    const unexplained = byDecisions !== null && delta !== null ? (cents(delta) - byPlanned) / 100 : null;
    out.push({ measure: m, label: BUDGET_VARIANCE_LABELS[m], initial, revised, delta, byDecisions, unexplained });
  }
  return out;
}

/** Date de l'effet posé d'une économie (vide sans effet daté). */
const savingAt = (e: BudgetDecisionEffect) => ((e.kind === 'released' || e.kind === 'reallocated') && e.at !== null ? e.at : '');

/**
 * Effet au prévu d'une économie posée, en centimes, lu de ses traces (une par écriture) : libérée avec le prévu, −montant ; libérée sur
 * l'enveloppe seule, 0 ; réaffectée, −montant (source) + montant (cible), donc 0 ; interrompue (source seule), −montant. Une ligne supprimée
 * emporte son effet : elle ne compte pas.
 */
function savingPlannedCents(e: BudgetDecisionEffect, amount: number): number {
  if (e.kind === 'released') return e.planned && !e.gone ? -amount : 0;
  if (e.kind === 'reallocated') return (e.to.length > 0 && !e.toGone ? amount : 0) - (e.from.length > 0 && !e.fromGone ? amount : 0);
  return 0;
}

/** Forme lue d'un budget capturé (`BaselineBudgetSnapshot`) : seuls les montants servent ici. */
export interface BudgetSnapshotLike {
  planned: number | null;
  committed: number | null;
  actual: number | null;
  envelope: { value: number | null } | null;
}
