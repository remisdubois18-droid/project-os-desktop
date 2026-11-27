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
