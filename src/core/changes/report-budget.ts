/**
 * Report d'une demande de changement approuvée au budget (BAO-15, étape 4 ; UC-19, UC-18). Règles pures, sans lecture :
 * - montant reporté : l'impact sur le coût d'une demande **approuvée** (catégorie `done`), s'il est **positif** ; sinon une raison (rien n'est
 *   reporté ; un impact négatif, une économie, est montré mais jamais reporté) ;
 * - types de ligne : ceux de la configuration du budget (`modules.finance.budget.types`, résolue par l'appelant) qui désignent un champ du prévu ;
 * - ligne nouvelle : titre « Changement <réf.> : <titre de la demande> », **prévu = impact**, aucun autre montant (ni commandé, ni payé, ni devis,
 *   ni répartition, ni fin de la ligne), aucune date inventée (D-265) ; seuls les champs obligatoires du type sont demandés à la personne.
 *
 * - enveloppe (relance 1, D-274 réponse 14 : « Oui, l'enveloppe monte aussi ») : relevée du même montant que la ligne, en une seule action
 *   annulable ; cas prudents : méthode sans champ d'enveloppe, champ vide (jamais 0 + impact), compte sans `projects.update` : la ligne seule.
 *
 * Les autres lignes ne sont jamais changées : le report crée une ligne ordinaire, comptée par `finance.budget` comme toute autre.
 * Ce fichier ne lit jamais le budget (D-267) : seulement la demande (lue par le compte), la méthode et la valeur du champ d'enveloppe reçue.
 */
import type { FinanceConfigState } from '../contracts/api/finance';
import type { FieldValue, FieldValues } from '../contracts/entities';
import type { FieldDef, MethodDefinition } from '../contracts/method';
import { isEmpty } from '../domain/fields';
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
    const asked = type.fields.filter((f) => f.required === true && !f.formula && f.key !== cfg.plannedField);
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
 * Enveloppe relevée par le report (relance 1, D-274 réponse 14) : `raise` (avant, après = avant + montant, arrondi au centime), sinon le cas prudent :
 * `no_field` (budget sans `envelopeField`), `empty` (champ vide ou non numérique : jamais 0 + impact), `no_right` (compte sans `projects.update`),
 * `nothing` (montant nul ou négatif : rien n'est reporté, enveloppe comprise). Pur : la valeur du champ est reçue, jamais lue.
 */
export type EnvelopeRaise =
  | { kind: 'raise'; field: string; before: number; after: number }
  | { kind: 'no_field' }
  | { kind: 'empty' }
  | { kind: 'no_right' }
  | { kind: 'nothing' };

export function envelopeRaiseOf(field: string | null | undefined, value: FieldValue | undefined, amount: number, canUpdate: boolean): EnvelopeRaise {
  if (!(Number.isFinite(amount) && amount > 0)) return { kind: 'nothing' };
  if (!field) return { kind: 'no_field' };
  if (typeof value !== 'number' || !Number.isFinite(value)) return { kind: 'empty' };
  if (!canUpdate) return { kind: 'no_right' };
  return { kind: 'raise', field, before: value, after: Math.round((value + amount) * 100) / 100 };
}

/* ------------------------------------------------ Écarts au budget et décisions (mandat D-288, tranche x-d : EXT-D5, EXT-D3, S19) */

/**
 * Effet au budget d'une demande approuvée, **tel qu'il est posé** (rien n'est décidé ici) : `reported`, hausse reportée (lignes tracées, date de la
 * première trace) ; `not_reported`, hausse approuvée pas encore reportée ; `saving`, économie approuvée : montrée, **aucun effet au budget** (le
 * choix de son effet, libérer, réaffecter ou constater plus tard, attend une décision : Q10 du mandat, non répondue) ; `no_amount`, impact nul, non
 * chiffré ou non réglé.
 */
export type BudgetDecisionEffect =
  | { kind: 'reported'; refs: string[]; at: string | null }
  | { kind: 'not_reported' }
  | { kind: 'saving' }
  | { kind: 'no_amount'; status: 'unset' | 'unrated' | 'zero' };

export interface BudgetDecision {
  id: string;
  ref: string;
  title: string;
  /** Impact sur le coût signé, tel que saisi ; `null` sans montant. */
  amount: number | null;
  effect: BudgetDecisionEffect;
}

/** Trace d'un report au budget : référence de la ligne (ou « élément non lu ») et date de la trace (`Link.createdAt`). */
export interface BudgetTrace {
  ref: string;
  at: string;
}

/**
 * Décisions approuvées et leur effet posé, dans l'ordre reçu. Une même règle que le report (`budgetReportAmount`) : une économie n'a jamais d'effet
 * posé par ce parcours (EXT-D3 : aucun montant négatif écrit) ; une trace existante l'emporte (prudence : ce qui est posé est dit).
 */
export function budgetDecisions(rows: readonly { id: string; ref: string; title: string; cost: ImpactValue }[], tracesOf: (changeId: string) => readonly BudgetTrace[]): BudgetDecision[] {
  return rows.map((r) => {
    const amount = r.cost.kind === 'value' ? r.cost.value : null;
    const traces = tracesOf(r.id);
    const base = { id: r.id, ref: r.ref, title: r.title, amount };
    if (traces.length > 0) {
      const dates = traces.map((t) => t.at).filter((d) => d !== '').sort();
      return { ...base, effect: { kind: 'reported', refs: traces.map((t) => t.ref), at: dates[0] ?? null } };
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
 * référence** (chaque report crée une ligne dont le prévu égale l'impact) et `unexplained` = écart − cette somme (modifications à la main,
 * lignes créées sans décision) ; `null` ailleurs : l'enveloppe peut ne pas avoir été relevée (droit, champ vide) et rien ne le prouve ici.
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

export const BUDGET_VARIANCE_LABELS: Record<BudgetVarianceMeasure, string> = {
  planned: 'Prévu',
  envelope: 'Enveloppe',
  committed: 'Engagé',
  actual: 'Réalisé',
};

const cents = (n: number) => Math.round(n * 100);

/**
 * Écarts entre une référence (montants initiaux) et aujourd'hui (montants révisés et réalisés), expliqués par les hausses reportées après la
 * référence. Une mesure absente des deux côtés n'a pas de rangée. Pur : reçoit la comparaison de `baselines.compare` (même calcul que l'onglet des
 * références) et les décisions.
 */
export function budgetVariances(
  cmp: { baseline: BudgetSnapshotLike | null; current: BudgetSnapshotLike | null; currencyChanged: boolean },
  capturedAt: string,
  decisions: readonly BudgetDecision[],
): BudgetVarianceRow[] {
  const raisedAfter = decisions.reduce((sum, d) => (d.effect.kind === 'reported' && d.amount !== null && d.amount > 0 && d.effect.at !== null && d.effect.at > capturedAt ? sum + cents(d.amount) : sum), 0);
  const valueOf = (s: BudgetSnapshotLike | null, m: BudgetVarianceMeasure) => (s === null ? null : m === 'envelope' ? (s.envelope?.value ?? null) : s[m]);
  const out: BudgetVarianceRow[] = [];
  for (const m of ['planned', 'envelope', 'committed', 'actual'] as const) {
    const initial = valueOf(cmp.baseline, m);
    const revised = valueOf(cmp.current, m);
    if (initial === null && revised === null) continue;
    const delta = initial !== null && revised !== null && !cmp.currencyChanged ? (cents(revised) - cents(initial)) / 100 : null;
    const byDecisions = m === 'planned' && delta !== null ? raisedAfter / 100 : null;
    const unexplained = byDecisions !== null && delta !== null ? (cents(delta) - raisedAfter) / 100 : null;
    out.push({ measure: m, label: BUDGET_VARIANCE_LABELS[m], initial, revised, delta, byDecisions, unexplained });
  }
  return out;
}

/** Forme lue d'un budget capturé (`BaselineBudgetSnapshot`) : seuls les montants servent ici. */
export interface BudgetSnapshotLike {
  planned: number | null;
  committed: number | null;
  actual: number | null;
  envelope: { value: number | null } | null;
}
