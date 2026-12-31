/**
 * BAO-8 — prévision du budget (UC-18) : coût final estimé, reste à commander, reste à payer, écart au coût final estimé
 * et dépassement du payé au-delà du commandé par ligne, puis totaux du projet, ventilations par année et par nature,
 * alertes de prévision et leurs explications.
 * Fonctions pures, appelées par `computeBudget` : les montants, l'exclusion des lignes annulées et l'arrondi sont ceux
 * de `budget.ts` (aucune seconde façon de compter). Règles écrites dans `docs/chantiers/BAO-8-BUDGET-COMPLET.md`
 * (étape 1, puis étape 4 : règles du propriétaire de D-269 et D-270 pour le coût final estimé et le dépassement).
 */
import type { FieldValues } from '../contracts/entities';
import { BUDGET_LINE_TOOL_FIELDS } from '../contracts/api/finance';
import type {
  BudgetAmounts,
  BudgetExplanation,
  BudgetLine,
  BudgetOutlook,
  BudgetOutlookAlert,
  BudgetOutlookAmounts,
  BudgetOutlookGroup,
  BudgetOutlookResources,
  BudgetResourceAmounts,
  BudgetSummary,
  BudgetTypeConfig,
  VatRoundings,
} from '../contracts/api/finance';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../contracts/method';
import { isIsoDate } from '../domain/dates';
import { findType, roleDate } from '../domain/method-model';
import { plural } from '../domain/text';
import type { ResourceCost } from '../resources/cost';
import { exceeds, remainder, slackBetween, vatSlack } from '../vat/convert';
import { totalsSlack } from './budget-transfers';
import { resolveFinanceConfig } from './config';
import { formatAmount, formatMoney, roundAmount } from './format';

/** Champs de prévision d'une ligne (ajoutés à `BudgetLine`). */
export interface BudgetLineOutlook {
  date: string | null;
  year: number | null;
  nature: string | null;
  natureLabel: string | null;
  forecast: number | null;
  toCommit: number | null;
  toPay: number | null;
  forecastVariance: number | null;
  /* Étape 4 (D-269, D-270). */
  quote: number | null;
  forecastEntered: number | null;
  estimateSource: 'entered' | 'committed' | 'quote' | 'planned' | 'actual' | null;
  forecastRaised: boolean;
  paidOverrun: BudgetPaidOverrun | null;
}

/** Dépassement du payé au-delà du commandé d'une ligne (forme du contrat, `BudgetLine.paidOverrun`). */
export type BudgetPaidOverrun = NonNullable<BudgetLine['paidOverrun']>;

/** Paramètres d'une ligne (un seul objet : l'étape 3 y ajoutera ses entrées). */
export interface LineOutlookInput {
  type: ObjectTypeDef | undefined;
  cfg: BudgetTypeConfig;
  fields: FieldValues;
  planned: number | null;
  committed: number | null;
  actual: number | null;
  /** La ligne est écrite dans l'autre base de TVA que celle du suivi. */
  own?: boolean;
  /** D-1216 : voir `BudgetLine.converted`. */
  converted?: VatRoundings;
  /** D-1215 : part du commandé que les avoirs retirent de ce qui reste attendu. */
  credited?: number;
}

/** Date de la ligne : champ désigné seul s'il l'est (sans repli), sinon rôle `date` puis rôle `due` ; valide ou `null`. */
export function budgetLineDate(type: ObjectTypeDef | undefined, cfg: BudgetTypeConfig, fields: FieldValues): string | null {
  if (cfg.dateField) {
    const v = fields[cfg.dateField];
    return isIsoDate(v) ? v : null;
  }
  return roleDate(type, fields, 'date', 'due');
}

/** « Paiement prévu le » d'une ligne (`plannedDateField`, D-571) ; `null` si le champ est vide, invalide ou non désigné. */
export function enteredPlannedDate(cfg: BudgetTypeConfig, fields: FieldValues): string | null {
  const v = cfg.plannedDateField ? fields[cfg.plannedDateField] : undefined;
  return isIsoDate(v) ? v : null;
}

/**
 * Date qui place le prévu et le coût final estimé d'une ligne (D-571) : le paiement prévu, sinon la date de la ligne. Règle unique de la
 * courbe, des rangées « Par année » et de la colonne « Année » ; le commandé et le payé gardent la date de la ligne ou de leurs pièces.
 */
export const budgetPlannedDate = (l: Pick<BudgetLine, 'plannedDate' | 'date'>): string | null => l.plannedDate ?? l.date ?? null;

/** Année civile d'une date AAAA-MM-JJ, lue sur ses quatre premiers caractères (jamais par `Date` : pas de fuseau). */
export const yearOf = (date: string | null): number | null => (date === null ? null : Number(date.slice(0, 4)));

const numberIn = (fields: FieldValues, key: string | undefined): number | null => {
  if (!key) return null;
  const v = fields[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
};

/* ------------------------------------------------------------------ Relance 1 de 4a (D-271) : données de l'outil */

const TOOL = BUDGET_LINE_TOOL_FIELDS;

/**
 * Libellés et types des six clés de l'outil (une seule liste, lue par l'écran, l'export, l'historique et les essais).
 * Relance 2 (m1) : coût et somme gardée jamais négatifs à l'écriture (`min: 0`) ; la lecture n'applique pas la borne
 * (`budgetToolReadFields`). Relance 2 (réponse 15) : marque « dépassement disparu ». Relance 3 (réponse 17) : commandé
 * compté au moment du geste.
 */
const TOOL_FIELD_DEFS: FieldDef[] = [
  { key: TOOL.cause, label: 'Cause du dépassement', type: 'longtext' },
  { key: TOOL.cost, label: 'Coût du dépassement', type: 'number', min: 0 },
  { key: TOOL.seen, label: 'Dépassement vu', type: 'boolean' },
  { key: TOOL.treated, label: 'Dépassement traité pour', type: 'number', min: 0 },
  { key: TOOL.gone, label: 'Dépassement disparu', type: 'boolean' },
  { key: TOOL.committed, label: 'Commandé au geste', type: 'number', min: 0 },
];

/** Définition d'une clé de l'outil (libellé et type), copie ; `undefined` pour une autre clé. Repli des libellés de l'historique (CH-232). */
export function budgetToolFieldDef(key: string): FieldDef | undefined {
  const f = TOOL_FIELD_DEFS.find((x) => x.key === key);
  return f ? { ...f } : undefined;
}

/** Définition sans borne (lecture : une valeur déjà écrite hors borne se relit). */
const unbounded = (f: FieldDef): FieldDef => {
  const { min: _min, max: _max, ...rest } = f;
  return rest;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Définitions des données de l'outil d'une ligne (D-271, point 1 de la fiche) : les clés de l'outil pour un type nommé par un
 * `typeKey` de la partie budget du bloc Finance **lue telle qu'écrite** (sans le contrôle croisé : une ligne qui porte déjà
 * ces clés doit rester lisible) ; une liste vide pour tout autre type. Ne lève jamais : un bloc mal formé (entré par le relais
 * ou le rejeu) donne une liste vide, une entrée mal formée est ignorée. Une clé que le type déclare déjà (méthode refusée par
 * le contrôle) n'est pas redonnée.
 */
export function budgetToolFields(def: MethodDefinition | undefined, typeKey: string): FieldDef[] {
  const finance = isRecord(def?.modules) ? def.modules.finance : undefined;
  const budget = isRecord(finance) ? finance.budget : undefined;
  const types = isRecord(budget) ? budget.types : undefined;
  if (!Array.isArray(types)) return [];
  if (!types.some((t) => isRecord(t) && typeof t.typeKey === 'string' && t.typeKey === typeKey)) return [];
  return notDeclared(def, typeKey).map((f) => ({ ...f }));
}

/** Définitions de l'outil qu'un type ne déclare pas déjà (la dernière définition d'une clé l'emporterait, `applyFieldPatch`). */
function notDeclared(def: MethodDefinition | undefined, typeKey: string): FieldDef[] {
  const declared = new Set((def?.objectTypes ?? []).find((t) => t.key === typeKey)?.fields.map((f) => f.key) ?? []);
  return TOOL_FIELD_DEFS.filter((f) => !declared.has(f.key));
}

/**
 * Définitions de lecture des données de l'outil (`readItem`, relance 2 : m1 et demande BAO-8-D20) ; ne lève jamais :
 * (a) type budgétaire : celles de `budgetToolFields`, sans borne ; (b) bloc Finance présent mais mal formé (bloc, partie
 * budget, `types` ou une de ses entrées) et type non lisible par (a) : les définitions de l'outil sans borne, pour **tout**
 * type (on ne sait plus lesquels sont budgétaires), une clé que le type déclare déjà exceptée ; (c) sinon, liste vide.
 * Jamais pour l'écriture : `update` garde `budgetToolFields` (bornes comprises).
 */
export function budgetToolReadFields(def: MethodDefinition | undefined, typeKey: string): FieldDef[] {
  const strict = budgetToolFields(def, typeKey);
  if (strict.length) return strict.map(unbounded);
  return financeBlockMalformed(def) ? notDeclared(def, typeKey).map(unbounded) : [];
}

function financeBlockMalformed(def: MethodDefinition | undefined): boolean {
  if (!isRecord(def?.modules) || def.modules.finance === undefined) return false;
  const finance = def.modules.finance;
  if (!isRecord(finance)) return true;
  if (finance.budget === undefined) return false;
  if (!isRecord(finance.budget)) return true;
  const types = finance.budget.types;
  return !Array.isArray(types) || types.some((t) => !isRecord(t) || typeof t.typeKey !== 'string');
}

/** Champ ancien (`overrunCauseField`, `overrunCostField`) lu seulement s'il existe encore avec le bon type (sinon ignoré, r3). */
function oldField(type: ObjectTypeDef | undefined, key: string | undefined, want: FieldDef['type']): string | undefined {
  if (!key) return undefined;
  return type?.fields.some((f) => f.key === key && f.type === want) ? key : undefined;
}

const textIn = (fields: FieldValues, key: string | undefined): string | null => {
  if (!key) return null;
  const v = fields[key];
  return typeof v === 'string' && v.trim() !== '' ? v : null;
};

/** Coût, somme gardée ou commandé au geste de l'outil : une valeur négative (écrite avant la borne, m1) est lue comme absente. */
const toolAmount = (fields: FieldValues, key: string): number | null => {
  const n = numberIn(fields, key);
  return n !== null && n >= 0 ? n : null;
};

/**
 * Étape 4 (D-270) puis relance 1 (D-271) : dépassement du payé au-delà du commandé (vide compté 0), pour un type qui suit
 * les deux. Coût = coût de l'outil, sinon ancien champ, sinon payé − commandé. Cause = cause de l'outil, sinon ancien champ
 * (lu et montré ; sans somme gardée, il ne compte pas comme traité). Partagé avec le portefeuille (CH-12).
 * `slack` : écart que l'arrondi de la TVA explique (D-1216), entre le payé et le commandé comme avec la somme gardée.
 */
export function linePaidOverrun(cfg: BudgetTypeConfig, fields: FieldValues, committed: number | null, actual: number | null, type?: ObjectTypeDef, slack = 0): BudgetLineOutlook['paidOverrun'] {
  if (!cfg.committedField || !cfg.actualField || actual === null || !exceeds(actual, committed ?? 0, slack)) return null;
  const computed = roundAmount(actual - (committed ?? 0));
  /* Relance 2 (réponses 13 et 15) : marque posée → le geste d'avant ne vaut plus ; ses valeurs restent sur la ligne. */
  const lapsed = fields[TOOL.gone] === true;
  const toolCost = lapsed ? null : toolAmount(fields, TOOL.cost);
  const methodCost = numberIn(fields, oldField(type, cfg.overrunCostField, 'number'));
  const toolCause = lapsed ? null : textIn(fields, TOOL.cause);
  const methodCause = lapsed ? null : textIn(fields, oldField(type, cfg.overrunCauseField, 'longtext'));
  const required = cfg.overrunCauseRequired === true;
  const seen = !lapsed && !required && fields[TOOL.seen] === true;
  const kept = toolAmount(fields, TOOL.treated);
  const treatedFor = kept !== null && slack > 0 && Math.abs(computed - kept) < slack + 0.001 ? computed : kept;
  const gesture = !lapsed && treatedFor !== null && (toolCause !== null || seen);
  return {
    computed,
    cost: toolCost ?? methodCost ?? computed,
    entered: toolCost !== null || methodCost !== null,
    explained: (toolCause ?? methodCause) !== null,
    required,
    seen,
    causeText: toolCause ?? methodCause,
    causeSource: toolCause !== null ? 'tool' : methodCause !== null ? 'method' : null,
    costSource: toolCost !== null ? 'tool' : methodCost !== null ? 'method' : 'computed',
    treatedFor,
    returned: gesture && computed > treatedFor,
    lapsed,
    committedCounted: committed ?? 0,
  };
}

/**
 * Le dépassement est-il traité : geste de l'outil (cause de l'outil, ou « vu » qui vaut) avec une somme gardée au moins
 * égale, et qui vaut encore (aucune marque « dépassement disparu » depuis, relance 2).
 */
export function paidOverrunTreated(paid: BudgetPaidOverrun): boolean {
  return !paid.lapsed && paid.treatedFor !== null && (paid.causeSource === 'tool' || paid.seen) && paid.computed <= paid.treatedFor;
}

/**
 * Relance 2 de 4a (D-271, réponses 13, 15 et 16) puis relance 3 (réponses 17 et 18) : marque « dépassement disparu » que
 * l'outil pose ou retire avec une modification de la ligne (`items.update`, CH-233, même opération). Rend **les valeurs à
 * écrire** : celles reçues, telles quelles, sauf dans deux cas.
 * Conditions communes : le type est budgétaire dans une configuration valide qui suit le commandé et le payé ; le
 * correctif n'envoie pas lui-même la clé ; le correctif change le payé ou le commandé (valeur après correctif et formules
 * différente de celle d'avant, m5) ; après le correctif, un geste est posé (somme gardée et cause de l'outil ou « vu », lus
 * bruts, sans `required`, m6).
 * - **Pose** (`outil_depassement_disparu: true` ajoutée) : aucune marque, et il n'y a plus de dépassement (payé vide, ou
 *   payé ≤ commandé, vide compté 0).
 * - **Retrait** (clé retirée des valeurs, jamais écrite à `null`) : marque posée, commandé au geste gardé, et la ligne
 *   revient **exactement** aux montants du geste : commandé compté = commandé au geste et dépassement calculé = somme
 *   gardée, au centime. Le geste vaut alors de nouveau pleinement (règle ordinaire : rien ne revient s'il baisse). Tout
 *   autre montant, ou un geste sans commandé gardé (ligne d'avant la relance 3) : la marque reste (choix prudent).
 * Ne lève jamais ; ne modifie pas les valeurs reçues. L'annulation, la suppression et la migration ne passent pas par ici
 * (réponse 16 : pas de marque).
 */
export function paidOverrunGoneMark(def: MethodDefinition, typeKey: string, before: FieldValues, values: FieldValues, patch: Record<string, unknown>): FieldValues {
  if (Object.prototype.hasOwnProperty.call(patch, TOOL.gone)) return values;
  let cfg: BudgetTypeConfig | undefined;
  try {
    cfg = resolveFinanceConfig(def).config?.budget?.types.find((c) => c.typeKey === typeKey);
  } catch {
    return values;
  }
  if (!cfg?.committedField || !cfg.actualField) return values;
  const { committedField, actualField } = cfg;
  if (numberIn(before, committedField) === numberIn(values, committedField) && numberIn(before, actualField) === numberIn(values, actualField)) return values;
  const treated = toolAmount(values, TOOL.treated);
  const gesture = treated !== null && (textIn(values, TOOL.cause) !== null || values[TOOL.seen] === true);
  if (treated === null || !gesture) return values;
  const actual = numberIn(values, actualField);
  const committed = numberIn(values, committedField) ?? 0;
  const overrun = actual !== null && actual > committed;
  if (values[TOOL.gone] === true) {
    const atGesture = toolAmount(values, TOOL.committed);
    if (atGesture === null || !overrun) return values;
    if (roundAmount(committed) !== roundAmount(atGesture) || roundAmount(actual - committed) !== roundAmount(treated)) return values;
    const { [TOOL.gone]: _gone, ...rest } = values;
    return rest;
  }
  return overrun ? values : { ...values, [TOOL.gone]: true };
}

/**
 * Sorte de l'alerte d'un dépassement (D-271, réponses 1 et 2) : toujours une alerte tant qu'il n'est pas traité ;
 * `paid_overrun` si la cause est obligatoire, `paid_overrun_optional` sinon ; `null` sans alerte. Partagé avec le portefeuille.
 */
export function paidOverrunAlertKind(paid: BudgetLineOutlook['paidOverrun'] | undefined): 'paid_overrun' | 'paid_overrun_optional' | null {
  if (!paid || paidOverrunTreated(paid)) return null;
  return paid.required ? 'paid_overrun' : 'paid_overrun_optional';
}

/** Message de l'alerte (montant : dépassement calculé du moment), partagé avec le portefeuille (même texte). */
export function paidOverrunMessage(l: { ref: string; title: string; committed: number | null; actual: number | null }, paid: Pick<BudgetPaidOverrun, 'computed' | 'required'>, money: (n: number) => string): string {
  const head = `${l.ref} « ${l.title} » : payé ${money(l.actual ?? 0)} au-delà du commandé ${money(l.committed ?? 0)}`;
  return paid.required ? `${head} — dépassement à expliquer (${money(paid.computed)})` : `${head} — dépassement de ${money(paid.computed)}`;
}

/**
 * Dépassement d'un élément relu (boîte de dialogue de l'onglet Budget, après `items.get`) : mêmes montants et même aide que
 * `computeBudget` (aucun second calcul) ; `null` si l'élément n'est pas une ligne d'un type budgétaire valide ou sans dépassement.
 */
export function itemPaidOverrun(
  def: MethodDefinition,
  cfgs: readonly BudgetTypeConfig[],
  item: { typeKey: string; fields: FieldValues },
  counted?: CountedFromPieces,
  slack = 0,
): BudgetLineOutlook['paidOverrun'] {
  const cfg = cfgs.find((c) => c.typeKey === item.typeKey);
  if (!cfg) return null;
  // Audit US-036 (D-335) : mêmes montants comptés que la ligne du budget (pièces liées à la place de la saisie).
  const committed = counted && 'committed' in counted ? counted.committed ?? null : numberIn(item.fields, cfg.committedField);
  const actual = counted && 'actual' in counted ? counted.actual ?? null : numberIn(item.fields, cfg.actualField);
  return linePaidOverrun(cfg, item.fields, committed, actual, findType(def, item.typeKey), slack);
}

/** Montants comptés d'après les pièces liées (clé absente : la saisie compte). */
export interface CountedFromPieces {
  committed?: number | null;
  actual?: number | null;
}

/** Montants que les pièces liées imposent à une ligne du budget (`BudgetLine.linked.counted`), pour `itemPaidOverrun`. */
export function countedFromLine(line: Pick<BudgetLine, 'linked'>): CountedFromPieces {
  const x = line.linked;
  const out: CountedFromPieces = {};
  if (x?.counted?.committed) out.committed = x.committed;
  if (x?.counted?.paid) out.actual = x.paid ?? null;
  return out;
}

/** Geste de la boîte de dialogue : écrire la cause (coût facultatif), ou marquer « vu » (cause facultative seulement). */
export type PaidOverrunGesture = { kind: 'cause'; cause: string; cost: number | null } | { kind: 'seen' };

/**
 * Valeurs à écrire par `items.update` pour un geste (une seule façon de garder la somme : le dépassement calculé du
 * moment). Lève si la cause est vide ou si « vu » est demandé pour une cause obligatoire (jamais proposé par l'écran).
 * Relance 2 : chaque geste remet à vide la marque « dépassement disparu » ; sur un dépassement nouveau (`lapsed`), il remet
 * aussi à vide les valeurs de l'outil qu'il n'écrit pas (cause et coût pour « vu », « vu » pour la cause), qui
 * appartenaient au dépassement disparu ; l'historique garde l'ancienne et la nouvelle valeur (réponse 12).
 * Relance 3 (réponse 17) : chaque geste garde aussi le commandé compté du moment (vide compté 0), remis à jour à chaque geste.
 */
export function paidOverrunGesture(paid: BudgetPaidOverrun, gesture: PaidOverrunGesture): FieldValues {
  if (gesture.kind === 'seen') {
    if (paid.required) throw new Error('La cause de ce dépassement est obligatoire : « vu » ne vaut pas.');
    return { [TOOL.seen]: true, [TOOL.treated]: paid.computed, [TOOL.committed]: paid.committedCounted, [TOOL.gone]: null, ...(paid.lapsed ? { [TOOL.cause]: null, [TOOL.cost]: null } : {}) } as FieldValues;
  }
  const cause = gesture.cause.trim();
  if (!cause) throw new Error('La cause du dépassement est vide.');
  return { [TOOL.cause]: cause, [TOOL.cost]: gesture.cost, [TOOL.treated]: paid.computed, [TOOL.committed]: paid.committedCounted, [TOOL.gone]: null, ...(paid.lapsed ? { [TOOL.seen]: null } : {}) } as FieldValues;
}

/**
 * Coût final estimé d'une ligne (D-269, D-270) : (1) valeur saisie ; (2) sinon le commandé s'il est supérieur à 0 ; (3)
 * sinon le montant du devis ; (4) sinon le prévu ; puis jamais moins que le payé (une valeur saisie plus petite est
 * « relevée au payé »). `due` : commandé encore attendu, avoirs déduits (D-1215).
 */
export function lineEstimate(p: { quote: number | null; entered: number | null; planned: number | null; committed: number | null; due?: number | null; actual: number | null; slack?: number }): Pick<BudgetLineOutlook, 'forecast' | 'estimateSource' | 'forecastRaised'> {
  let forecast: number | null = null;
  let estimateSource: BudgetLineOutlook['estimateSource'] = null;
  if (p.entered !== null) [forecast, estimateSource] = [p.entered, 'entered'];
  else if (p.committed !== null && p.committed > 0) [forecast, estimateSource] = [p.due ?? p.committed, 'committed'];
  else if (p.quote !== null) [forecast, estimateSource] = [p.quote, 'quote'];
  else if (p.planned !== null) [forecast, estimateSource] = [p.planned, 'planned'];
  if (p.actual !== null && (forecast === null || p.actual > forecast)) {
    return { forecast: p.actual, estimateSource: 'actual', forecastRaised: p.entered !== null && exceeds(p.actual, forecast ?? 0, p.slack) };
  }
  return { forecast, estimateSource, forecastRaised: false };
}

/** D-1216 : arrondis du coût final estimé, ceux du montant dont il vient. */
export function forecastRoundings(source: BudgetLine['estimateSource'], own: boolean, r: VatRoundings | undefined, credited: boolean): number {
  if (source === 'committed') return (r?.committed ?? 0) + (credited ? (r?.credited ?? 0) : 0);
  if (source === 'planned' || source === 'actual') return r?.[source] ?? 0;
  return source && own ? 1 : 0;
}

export function lineOutlook(p: LineOutlookInput): BudgetLineOutlook {
  const { cfg, planned, committed, actual } = p;
  const date = budgetLineDate(p.type, cfg, p.fields);
  const natureDef = cfg.natureField ? p.type?.fields.find((f) => f.key === cfg.natureField) : undefined;
  const raw = natureDef ? p.fields[natureDef.key] : undefined;
  const nature = typeof raw === 'string' && raw !== '' ? raw : null;
  const quote = numberIn(p.fields, cfg.quoteAmountField);
  const forecastEntered = numberIn(p.fields, cfg.forecastField);
  // D-1215 : ce qu'un avoir a rendu n'est plus attendu ; le commandé montré, lui, ne change pas.
  const due = p.credited && committed !== null ? roundAmount(committed - p.credited) : committed;
  const own = p.own === true;
  const r = p.converted;
  const estimate = lineEstimate({ quote, entered: forecastEntered, planned, committed, due, actual, slack: vatSlack((own ? 1 : 0) + (r?.actual ?? 0)) });
  const forecast = estimate.forecast;
  const roundingsOf = (source: BudgetLine['estimateSource']) => forecastRoundings(source, own, r, !!p.credited);
  const both = (a: string | undefined, b: string | undefined) => !!a && !!b;
  // D-1216 : une ligne entièrement commandée ou payée n'a pas un centime de reste.
  const rest = (from: number | null, less: number | null, slack: number): number => (exceeds(from ?? 0, less ?? 0, slack) ? roundAmount((from ?? 0) - (less ?? 0)) : 0);
  return {
    date,
    year: yearOf(budgetPlannedDate({ plannedDate: enteredPlannedDate(cfg, p.fields), date })),
    nature,
    natureLabel: nature === null ? null : natureDef?.options?.find((o) => o.key === nature)?.label ?? nature,
    forecast,
    toCommit: both(cfg.plannedField, cfg.committedField) ? rest(planned, committed, slackBetween(r, 'planned', 'committed')) : null,
    toPay: both(cfg.committedField, cfg.actualField) ? rest(due, actual, vatSlack(roundingsOf('committed') + (r?.actual ?? 0))) : null,
    forecastVariance: cfg.plannedField ? remainder(roundAmount((planned ?? 0) - (forecast ?? 0)), vatSlack((r?.planned ?? 0) + roundingsOf(estimate.estimateSource))) : null,
    quote,
    forecastEntered,
    estimateSource: estimate.estimateSource,
    forecastRaised: estimate.forecastRaised,
    paidOverrun: linePaidOverrun(cfg, p.fields, committed, actual, p.type, slackBetween(r, 'committed', 'actual')),
  };
}

/** Paramètres de la prévision du projet (un seul objet : l'étape 3 y ajoutera le coût des ressources et le réalisé valorisé). */
export interface BudgetOutlookInput {
  def: MethodDefinition;
  cfgs: BudgetTypeConfig[];
  /** Toutes les lignes (les annulées portent `excluded`). */
  lines: BudgetLine[];
  /** Totaux prévu, commandé, payé de `computeBudget`. */
  totals: BudgetAmounts;
  hasPlanned: boolean;
  envelope: { label: string; value: number | null } | null;
  /** Arrondis de TVA des lignes comptées et de l'enveloppe (`BudgetSummary.converted`, D-1216). */
  converted?: VatRoundings;
  currency: string;
  /** Addition des montants d'une ligne de `budget.ts` (même arrondi, une seule façon de compter). */
  addAmounts: (totals: BudgetAmounts, line: BudgetLine) => void;
}

const NONE = '__none__';
/** Rangées « Par année » nées de la sous-étape 4c (D-269 à D-271) ; clés jamais égales à une année. */
const UNALLOCATED = '__unallocated__';
const UNKNOWN_YEAR = '__unknown_year__';

/**
 * Rangée « Par année » qui porte une ligne entière (B1.1, choix de la coordination, D-273) : son compte, son coût final estimé,
 * ses restes, son écart et le reste de son prévu. L'année de son paiement prévu s'il est donné (D-571) ; sinon son année si elle n'en
 * a qu'une ; « Année non connue » si elle en a plusieurs, ou si elle est sans date avec une répartition lisible ; « Sans année » sinon.
 */
export function budgetLineYearRow(l: Pick<BudgetLine, 'year' | 'endYear' | 'plannedByYear' | 'plannedDate'>): { key: string; label: string; kind?: 'year' | 'unknown_year' } {
  const year = l.year ?? null;
  if (year !== null && l.plannedDate) return { key: String(year), label: String(year), kind: 'year' };
  if (year !== null) return l.endYear != null && l.endYear > year ? { key: UNKNOWN_YEAR, label: 'Année non connue', kind: 'unknown_year' } : { key: String(year), label: String(year), kind: 'year' };
  return (l.plannedByYear?.length ?? 0) > 0 ? { key: UNKNOWN_YEAR, label: 'Année non connue', kind: 'unknown_year' } : { key: NONE, label: 'Sans année' };
}

/** Rangée de son commandé et de son payé non datés : même règle, par la seule date de la ligne (jamais par son paiement prévu). */
const spentYearRow = (l: BudgetLine) => budgetLineYearRow({ year: yearOf(l.date ?? null), endYear: l.endYear ?? null, plannedByYear: l.plannedByYear ?? [] });

/** Écart d'une répartition supérieure au prévu (somme de la répartition − prévu, vide = 0) ; 0 sinon. */
export function plannedSplitExcessOf(l: Pick<BudgetLine, 'planned' | 'plannedByYear' | 'plannedSplitIssue'>): number {
  if (l.plannedSplitIssue !== 'over_planned') return 0;
  let t = 0;
  for (const e of l.plannedByYear ?? []) t = roundAmount(t + e.amount);
  return roundAmount(t - (l.planned ?? 0));
}

/** Signal de la répartition d'une ligne, mêmes mots à l'écran et à l'export (CH-12) ; `null` sans signal. */
export function plannedSplitSignal(l: Pick<BudgetLine, 'planned' | 'plannedByYear' | 'plannedSplitIssue'>, money: (n: number) => string): string | null {
  if (l.plannedSplitIssue === 'unreadable') return 'Répartition illisible';
  if (l.plannedSplitIssue === 'over_planned') return `Répartition supérieure au prévu de ${money(plannedSplitExcessOf(l))}`;
  return null;
}

/** « dont 8 000,00 € pour des lignes de 2027 » (D-1412), mêmes mots à l'écran et à l'export ; sans somme quand tout en vient ; `null` sans rien à dire. */
export function elsewhereText(g: Pick<BudgetOutlookGroup, 'elsewhere' | 'totals'>, measure: string, money: (n: number) => string): string | null {
  const e = measure === 'committed' || measure === 'actual' ? g.elsewhere?.[measure] : undefined;
  if (!e) return null;
  const lines = e.in === null ? 'd’autres années' : e.in === UNKNOWN_YEAR ? 'd’année non connue' : e.in === NONE ? 'sans date' : `de ${e.in}`;
  // Un avoir peut rendre cette part plus grande que le total : « dont » serait faux.
  const total = g.totals[measure as 'committed' | 'actual'];
  return `${e.amount === total ? '' : `${e.amount > total ? 'y compris' : 'dont'} ${money(e.amount)} `}pour des lignes ${lines}`;
}

/** Années d'une ligne, telles qu'écrites à l'écran : celle de son paiement prévu, sinon « 2026 », « 2026–2027 », ou `null` sans date. */
export function budgetLineYearsText(l: Pick<BudgetLine, 'year' | 'endYear' | 'plannedDate'>): string | null {
  const year = l.year ?? null;
  if (year === null) return null;
  return !l.plannedDate && l.endYear != null && l.endYear > year ? `${year}–${l.endYear}` : String(year);
}

function sumOf(lines: BudgetLine[], key: 'forecast' | 'toCommit' | 'toPay' | 'forecastVariance', measurable: boolean): number | null {
  if (!measurable) return null;
  let t = 0;
  for (const l of lines) t = roundAmount(t + (l[key] ?? 0));
  return t;
}

export function computeBudgetOutlook(p: BudgetOutlookInput): BudgetOutlook {
  const money = (n: number) => `${formatMoney(n)} ${p.currency}`;
  const counted = p.lines.filter((l) => !l.excluded);
  const excluded = p.lines.length - counted.length;
  const can = {
    toCommit: p.cfgs.some((c) => c.plannedField && c.committedField),
    toPay: p.cfgs.some((c) => c.committedField && c.actualField),
    variance: p.cfgs.some((c) => c.plannedField),
  };
  const amounts = (ls: BudgetLine[]): BudgetOutlookAmounts => ({
    forecast: sumOf(ls, 'forecast', true)!,
    toCommit: sumOf(ls, 'toCommit', can.toCommit),
    toPay: sumOf(ls, 'toPay', can.toPay),
    variance: sumOf(ls, 'forecastVariance', can.variance),
  });
  const totals = amounts(counted);

  const group = (key: string, label: string, ls: BudgetLine[]): BudgetOutlookGroup => {
    const t: BudgetAmounts = { planned: 0, committed: 0, actual: 0 };
    for (const l of ls) p.addAmounts(t, l);
    return { key, label, count: ls.length, totals: t, ...amounts(ls) };
  };

  /*
   * Par année (4c) : années croissantes, puis « Non réparti », « Année non connue », « Sans année ». Une ligne entière (compte,
   * coût final estimé, restes, écart) est dans la rangée qui la porte (`budgetLineYearRow`) ; son prévu va aux années de sa
   * répartition, en « Non réparti » pour le reste, et ce qui en reste (prévu sans répartition, prévu négatif, écart d'une
   * répartition dépassée) dans la rangée qui la porte ; son commandé et son payé à leurs années (`committedByYear`,
   * `actualByYear`), la part non datée dans la rangée de sa date (`spentYearRow`). Pour chaque colonne, la somme des rangées égale les totaux.
   * `away` : ce qu'une rangée montre pour une ligne portée par une autre (D-1412), par rangée d'origine.
   */
  type YearRow = { key: string; label: string; kind?: BudgetOutlookGroup['kind']; lines: BudgetLine[]; t: BudgetAmounts; away: Record<'committed' | 'actual', Map<string, number>> };
  const rows = new Map<string, YearRow>();
  const rowOf = (r: { key: string; label: string; kind?: BudgetOutlookGroup['kind'] }): YearRow => {
    let x = rows.get(r.key);
    if (!x) rows.set(r.key, (x = { ...r, lines: [], t: { planned: 0, committed: 0, actual: 0 }, away: { committed: new Map(), actual: new Map() } }));
    return x;
  };
  const yearRow = (y: number) => rowOf({ key: String(y), label: String(y), kind: 'year' });
  for (const l of counted) {
    const carrier = budgetLineYearRow(l);
    const home = rowOf(carrier);
    home.lines.push(l);
    const spend = (r: YearRow, m: 'committed' | 'actual', amount: number) => {
      r.t[m] = roundAmount(r.t[m] + amount);
      if (r !== home) r.away[m].set(home.key, roundAmount((r.away[m].get(home.key) ?? 0) + amount));
    };
    /* Créée seulement si elle reçoit un montant : pas de rangée vide née d'une date de commande. */
    const addSpent = (m: 'committed' | 'actual', amount: number) => {
      if (amount !== 0) spend(rowOf(spentYearRow(l)), m, amount);
    };
    const own: BudgetAmounts = { planned: 0, committed: 0, actual: 0 };
    p.addAmounts(own, l);
    let placed = 0;
    for (const e of l.plannedByYear ?? []) {
      const r = yearRow(e.year);
      r.t.planned = roundAmount(r.t.planned + e.amount);
      placed = roundAmount(placed + e.amount);
    }
    if (l.plannedUnallocated != null) {
      const r = rowOf({ key: UNALLOCATED, label: 'Non réparti', kind: 'unallocated' });
      r.t.planned = roundAmount(r.t.planned + l.plannedUnallocated);
      placed = roundAmount(placed + l.plannedUnallocated);
    }
    home.t.planned = roundAmount(home.t.planned + roundAmount(own.planned - placed));
    for (const m of ['committed', 'actual'] as const) {
      const parts = m === 'committed' ? l.committedByYear : l.actualByYear;
      if (!parts) {
        addSpent(m, own[m]);
        continue;
      }
      for (const e of parts) {
        if (e.year === null) {
          addSpent(m, e.amount);
          continue;
        }
        spend(yearRow(e.year), m, e.amount);
      }
      /* Pièces datées supérieures à la ligne (`datedOverLine`) : montrées à leurs années, l'écart retiré de la rangée de sa date. */
      let shown = 0;
      for (const e of parts) shown = roundAmount(shown + e.amount);
      addSpent(m, roundAmount(own[m] - shown));
    }
  }
  /* Un payé plus grand que le coût final de sa rangée se lit comme un dépassement : la rangée dit d'où vient l'écart. */
  const elsewhere = (r: YearRow, forecast: number): Pick<BudgetOutlookGroup, 'elsewhere'> => {
    const out: NonNullable<BudgetOutlookGroup['elsewhere']> = {};
    for (const m of ['committed', 'actual'] as const) {
      const from = [...r.away[m]].filter(([, n]) => n > 0);
      if (from.length > 0 && r.t[m] > forecast) out[m] = { amount: from.reduce((n, [, a]) => roundAmount(n + a), 0), in: from.length === 1 ? from[0]![0] : null };
    }
    return out.committed || out.actual ? { elsewhere: out } : {};
  };
  const rank = (r: YearRow) => (r.kind === 'year' ? 0 : r.kind === 'unallocated' ? 1 : r.kind === 'unknown_year' ? 2 : 3);
  const byYear: BudgetOutlookGroup[] = [...rows.values()]
    .sort((a, b) => rank(a) - rank(b) || Number(a.key) - Number(b.key))
    .map((r) => {
      const own = amounts(r.lines);
      return { key: r.key, label: r.label, count: r.lines.length, totals: r.t, ...own, ...(r.kind ? { kind: r.kind } : {}), ...elsewhere(r, own.forecast) };
    });

  /* Par nature : options des champs de nature, puis clés inconnues, puis « Sans nature ». */
  const natureLabels = new Map<string, string>();
  for (const c of p.cfgs) {
    const f = c.natureField ? findType(p.def, c.typeKey)?.fields.find((x) => x.key === c.natureField) : undefined;
    for (const o of f?.options ?? []) if (!natureLabels.has(o.key)) natureLabels.set(o.key, o.label);
  }
  /* Valeur retirée des options de la méthode : dite « hors liste », jamais écrite telle quelle en libellé. */
  for (const l of counted) if (l.nature && !natureLabels.has(l.nature)) natureLabels.set(l.nature, 'Valeur hors liste');
  const byNature = [...natureLabels].map(([k, label]) => group(k, label, counted.filter((l) => l.nature === k))).filter((g) => g.count > 0);
  const unnatured = counted.filter((l) => (l.nature ?? null) === null);
  if (unnatured.length) byNature.push(group(NONE, 'Sans nature', unnatured));

  /* Explications. */
  const base = plural(counted.length, 'ligne non annulée', 'lignes non annulées');
  const excl = excluded ? [plural(excluded, 'ligne annulée, non comptée', 'lignes annulées, non comptées')] : [];
  const explanations: BudgetExplanation[] = [];
  const empty = counted.filter((l) => l.forecast === null).length;
  const raised = counted.filter((l) => l.forecastRaised).length;
  // D-1215 : dit seulement là où un avoir compte.
  const credited = counted.reduce((n, l) => roundAmount(n + (l.credited ?? 0)), 0);
  const creditText = credited > 0 ? [`le commandé y compte sans les avoirs reçus (${money(credited)})`] : [];
  explanations.push({
    key: 'forecast',
    label: 'Coût final estimé',
    value: totals.forecast,
    text: [
      `Montant attendu à la fin : pour chaque ligne, la valeur saisie si elle existe, sinon le montant commandé s’il est supérieur à 0, sinon le montant du devis, sinon le montant prévu, et jamais moins que le montant payé ; somme de ${base}`,
      ...creditText,
      ...(raised ? [plural(raised, 'ligne dont la valeur saisie est relevée au payé', 'lignes dont la valeur saisie est relevée au payé')] : []),
      ...(empty ? [`${plural(empty, 'ligne sans aucun montant comptée', 'lignes sans aucun montant comptées')} pour 0`] : []),
      ...excl,
    ].join(' ; ') + ` = ${money(totals.forecast)}.`,
  });
  const restText = (key: 'toCommit' | 'toPay') => {
    const isCommit = key === 'toCommit';
    const value = totals[key];
    const notMeasured = counted.filter((l) => l[key] === null).length;
    const over = counted.filter((l) => l[key] !== null && (isCommit ? exceeds(l.committed ?? 0, l.planned ?? 0, slackBetween(l.converted, 'planned', 'committed')) : exceeds(l.actual ?? 0, l.committed ?? 0, slackBetween(l.converted, 'committed', 'actual')))).length;
    const parts = [
      isCommit
        ? `Montant prévu pas encore commandé : pour chaque ligne, prévu − commandé, ramené à 0 s’il est négatif (un montant vide compte 0) ; somme des valeurs par ligne de ${base}`
        : `Montant commandé pas encore payé : pour chaque ligne, commandé − payé, ramené à 0 s’il est négatif (un montant vide compte 0) ; somme des valeurs par ligne de ${base}`,
    ];
    if (!isCommit) parts.push(...creditText);
    if (over) {
      parts.push(
        isCommit
          ? `${plural(over, 'ligne commandée au-delà du prévu, ramenée à 0', 'lignes commandées au-delà du prévu, ramenées à 0')} (le dépassement d’une ligne ne se compense pas avec une autre)`
          : `${plural(over, 'ligne dont le payé dépasse le commandé, ramenée à 0', 'lignes dont le payé dépasse le commandé, ramenées à 0')} (non compensé par une autre ligne)`,
      );
    }
    if (notMeasured) {
      parts.push(
        plural(
          notMeasured,
          `ligne dont le type ne suit pas à la fois ${isCommit ? 'le prévu et le commandé' : 'le commandé et le payé'}, non comptée`,
          `lignes dont le type ne suit pas à la fois ${isCommit ? 'le prévu et le commandé' : 'le commandé et le payé'}, non comptées`,
        ),
      );
    }
    parts.push(...excl);
    return value === null
      ? `Aucun type de ligne ne suit à la fois ${isCommit ? 'le prévu et le commandé' : 'le commandé et le payé'} : non calculé.`
      : `${parts.join(' ; ')} = ${money(value)}.`;
  };
  explanations.push({ key: 'to_commit', label: 'Reste à commander', value: totals.toCommit, text: restText('toCommit') });
  explanations.push({ key: 'to_pay', label: 'Reste à payer', value: totals.toPay, text: restText('toPay') });
  /* Ligne dont le type ne suit pas le prévu : son coût final estimé est dans le total, son écart compte 0 (dit, comme les restes). */
  const noPlanned = counted.filter((l) => l.forecastVariance === null).length;
  const noPlannedText = noPlanned
    ? plural(noPlanned, 'ligne dont le type ne suit pas le prévu, non comptée', 'lignes dont le type ne suit pas le prévu, non comptées')
    : '';
  explanations.push({
    key: 'forecast_variance',
    label: 'Écart au coût final estimé',
    value: totals.variance,
    text:
      totals.variance === null
        ? 'Aucun type de ligne ne suit le montant prévu : écart non calculé.'
        : [`Pour chaque ligne, prévu (vide = 0) − coût final estimé ; somme de ${base}`, ...(noPlanned ? [noPlannedText] : []), ...excl].join(' ; ') +
          ` = ${money(totals.variance)}${totals.variance < 0 ? ' (négatif : dépassement attendu)' : noPlanned ? '' : ' (marge attendue)'}.`,
  });
  const splitUnreadable = counted.filter((l) => l.plannedSplitIssue === 'unreadable').length;
  const splitOver = counted.filter((l) => l.plannedSplitIssue === 'over_planned').length;
  /* D-571 : dit avec le nom du champ de la méthode ; une méthode sans ce champ garde sa phrase. */
  const payDates = [...new Set(p.cfgs.flatMap((c) => (c.plannedDateField && findType(p.def, c.typeKey)?.fields.find((f) => f.key === c.plannedDateField)?.label) || []))];
  const payRule = payDates.length
    ? `${payDates.map((x) => `« ${x} »`).join(' ou ')} donne l’année du prévu et du coût final estimé. Le commandé et le payé gardent la date de la ligne. Quand ce champ est vide, la date de la ligne sert pour tout. `
    : '';
  explanations.push({
    key: 'by_year',
    label: 'Ventilation par année',
    value: null,
    text: payRule + [
      `Chaque ligne compte${payRule ? ' alors' : ''} pour l’année civile de sa date (champ désigné par la méthode, sinon date ou échéance du type) ; une ligne qui a une « Fin de la ligne » couvre les années de sa date à sa fin`,
      'son prévu va aux années de sa « Répartition prévue » (liste « année : montant »), le reste en « Non réparti », jamais partagé à parts égales ; sans répartition, le prévu d’une ligne d’une seule année reste dans son année et celui d’une ligne sur plusieurs années va en « Non réparti »',
      'son commandé et son payé restent dans son année si elle n’en a qu’une, sinon en « Année non connue » ; les pièces d’achat liées et datées vont à leur année : une commande à l’année de sa date, une facture au payé de l’année de sa date de paiement, une facture sans date de paiement dans aucune année',
      'sans date : « Sans année », ou les années de sa répartition si elle est lisible (commandé et payé en « Année non connue »)',
      ...(splitUnreadable ? [`${plural(splitUnreadable, 'ligne à répartition illisible, non devinée', 'lignes à répartition illisible, non devinées')}`] : []),
      ...(splitOver ? [`${plural(splitOver, 'ligne dont la répartition dépasse le prévu (écart dit sur la ligne)', 'lignes dont la répartition dépasse le prévu (écart dit sur chaque ligne)')}`] : []),
    ].join(' ; ') + '. Pour chaque colonne, la somme des rangées égale les totaux.' + (byYear.some((g) => g.elsewhere) ? ' Le coût final estimé et les restes d’une ligne sont dans l’année de la ligne, même quand elle est commandée ou payée une autre année.' : ''),
  });
  const natureConfigured = p.cfgs.some((c) => !!c.natureField);
  explanations.push({
    key: 'by_nature',
    label: 'Ventilation par nature',
    value: null,
    text: natureConfigured
      ? 'Sommes par option du champ de nature désigné par la méthode (ex. investissement, fonctionnement) ; sans valeur : « Sans nature ». La somme des natures égale les totaux.'
      : 'La méthode ne désigne pas de champ de nature : toutes les lignes sont « Sans nature ».',
  });

  /* Alertes de prévision (projet seulement, aucun élément cité, aucun seuil). */
  const alerts: BudgetOutlookAlert[] = [];
  if (p.hasPlanned && exceeds(totals.forecast, p.totals.planned, totalsSlack(counted, 'planned', 'forecast'))) {
    alerts.push({
      level: 'warning',
      message: `Coût final estimé au-delà du prévu : le coût final estimé (${money(totals.forecast)}) dépasse le total prévu (${money(p.totals.planned)}) de ${money(roundAmount(totals.forecast - p.totals.planned))}.`,
    });
  }
  if (p.envelope && p.envelope.value !== null && exceeds(totals.forecast, p.envelope.value, slackBetween(p.converted, 'forecast', 'envelope'))) {
    alerts.push({
      level: 'warning',
      message: `Coût final estimé au-delà de l’enveloppe : le coût final estimé (${money(totals.forecast)}) dépasse « ${p.envelope.label} » (${money(p.envelope.value)}) de ${money(roundAmount(totals.forecast - p.envelope.value))}.`,
    });
  }

  return { totals, byYear, byNature, natureConfigured, alerts, explanations };
}

/* ------------------------------------------------------------------ Étape 3 : coût des ressources (totaux seulement) */

/**
 * Ce que le budget prend du coût des ressources de BAO-5 (`ResourceCost`, rendu par `resources.project`) : les deux totaux
 * et l'unité, **rien d'autre** — ni `people`, ni `items`, ni `notApplied`, ni les explications (elles citent des taux).
 */
export type ResourceCostTotals = Pick<ResourceCost, 'configured' | 'unit' | 'total' | 'remaining'> & { hidden?: true };

export interface ResourcesOutlookInput {
  /** Coût pris de `resources.project` (`resourceCostForBudget`) ; `null` : sa lecture a échoué. */
  cost: ResourceCostTotals | null;
  /** Devise du budget (celle du coût : `budgetCurrencyOf`). */
  currency: string;
  /** Sous-étape 4b : somme des coûts finaux estimés des lignes comptées (`outlook.totals.forecast`) ; toujours un nombre. */
  forecast: number;
  /** Sous-étape 4b : enveloppe du projet (`summary.envelope`, aucune lecture nouvelle) ; absente ou vide : aucune alerte. */
  envelope?: { label: string; value: number | null } | null;
  /** Arrondis de TVA des lignes et de l'enveloppe (`summary.converted`, D-1216). */
  converted?: VatRoundings;
}

/** Ce coût ne compte que les charges saisies ; le temps passé valorisé se lit dans la section « Valeur acquise ». */
export const VALUED_ACTUAL_ELSEWHERE = 'Les temps passés ne sont pas comptés ici. Leur coût se lit dans « Valeur acquise », si la méthode la suit.';

/** Ce que le budget prend de `resources.project` : les deux totaux et l’unité ; méthode sans charge : « non configuré ». */
export function resourceCostForBudget(r: { configured: boolean; cost: ResourceCostTotals | null; ratesHidden?: true }): ResourceCostTotals {
  const zero = (): BudgetResourceAmounts => ({ cost: 0, load: 0, unratedLoad: 0 });
  const c = r.cost;
  if (!r.configured || !c) return { configured: false, unit: '', total: zero(), remaining: zero() };
  if (r.ratesHidden) return { configured: c.configured, unit: '', total: zero(), remaining: zero(), hidden: true };
  return { configured: c.configured, unit: c.unit, total: { ...zero(), cost: c.total.cost, load: c.total.load, unratedLoad: c.total.unratedLoad }, remaining: { ...zero(), cost: c.remaining.cost, load: c.remaining.load, unratedLoad: c.remaining.unratedLoad } };
}

/**
 * Coût des ressources montré au budget (D-269, D-270) : totaux seuls, phrase et explications, jamais l’objet reçu.
 * Lecture en échec, aucune charge ou aucun taux : aucun montant (`null`), jamais 0.
 * Le budget complet et son alerte restent dans ce bloc, à l’état `shown` seulement.
 */
export function resourcesOutlook(p: ResourcesOutlookInput): BudgetOutlookResources {
  const money = (n: number) => `${formatMoney(n)} ${p.currency}`;
  const valuedActual = { value: null, message: VALUED_ACTUAL_ELSEWHERE };
  const valuedExplanation: BudgetExplanation = {
    key: 'valued_actual',
    label: 'Coût des temps passés',
    value: null,
    text: VALUED_ACTUAL_ELSEWHERE,
  };
  const none = (status: BudgetOutlookResources['status'], message: string, text: string): BudgetOutlookResources => ({
    status,
    message,
    unit: null,
    total: null,
    remaining: null,
    complete: null,
    valuedActual,
    explanations: [{ key: 'resources_cost', label: 'Coût des ressources', value: null, text }, valuedExplanation],
  });
  const c = p.cost;
  if (!c) {
    return none(
      'unavailable',
      'Coût des ressources non lu : sa lecture a échoué.',
      'La lecture du coût des ressources a échoué : aucun montant n’est montré (ce n’est pas un coût de 0). Le reste du budget est lu normalement ; rouvrez le budget pour relire ce coût.',
    );
  }
  if (!c.configured) {
    return none('not_configured', 'Coût des ressources non calculé : la méthode de ce projet ne configure pas la charge.', 'La méthode de ce projet ne configure pas la charge : aucun coût des ressources n’est calculé.');
  }
  if (c.hidden) {
    return none(
      'restricted',
      'Coût des ressources non montré : les taux de ce projet se voient par ses responsables.',
      'Ce projet est partagé et vous n’en êtes pas responsable : ses taux ne sont pas ouverts sur cet ordinateur. Aucun montant n’est montré (ce n’est pas un coût de 0).',
    );
  }
  if (c.total.load <= 0) {
    return none('no_load', 'Coût des ressources non calculé (aucune charge saisie).', 'Aucun élément ne porte de charge : aucun coût des ressources n’est calculé (ce n’est pas un coût de 0).');
  }
  if (c.total.cost === 0 && c.total.unratedLoad >= c.total.load) {
    return none(
      'no_rate',
      'Coût des ressources non calculé (aucun taux).',
      'Aucun taux n’est appliqué à la charge de ce projet (taux non saisi, ou saisi dans une autre unité ou une autre devise) : le coût des ressources n’est pas calculé (ce n’est pas un coût de 0).',
    );
  }
  const amounts = (a: BudgetResourceAmounts): BudgetResourceAmounts => ({ cost: roundAmount(a.cost), load: roundAmount(a.load), unratedLoad: roundAmount(a.unratedLoad) });
  const total = amounts(c.total);
  const remaining = amounts(c.remaining);
  const load = (n: number) => `${formatAmount(n)} ${c.unit}`;
  const unrated = (a: BudgetResourceAmounts) => (a.unratedLoad > 0 ? `, dont ${load(a.unratedLoad)} sans taux appliqué, qui n’entrent dans aucun coût` : '');
  const complete = roundAmount(p.forecast + total.cost);
  const alerts: BudgetOutlookAlert[] = [];
  const envelope = p.envelope;
  if (envelope && envelope.value !== null && exceeds(complete, envelope.value, slackBetween(p.converted, 'forecast', 'envelope'))) {
    alerts.push({
      level: 'warning',
      message: `Budget complet au-delà de l’enveloppe : le budget complet (${money(complete)}) dépasse « ${envelope.label} » (${money(envelope.value)}) de ${money(roundAmount(complete - envelope.value))}.`,
    });
  }
  return {
    status: 'shown',
    message: `Coût prévu des ressources : ${money(total.cost)} ; coût restant : ${money(remaining.cost)}.`,
    unit: c.unit,
    total,
    remaining,
    complete,
    alerts,
    valuedActual,
    explanations: [
      {
        key: 'resources_cost',
        label: 'Coût prévu des ressources',
        value: total.cost,
        text: `Charge des éléments × part × taux de chaque personne, éléments terminés compris, annulés exclus : ${money(total.cost)} pour ${load(total.load)} de charge${unrated(total)}. Un seul total est montré, sans personne ni taux.`,
      },
      {
        key: 'resources_remaining',
        label: 'Coût restant des ressources',
        value: remaining.cost,
        text: `Même calcul sur les seuls éléments non terminés : ${money(remaining.cost)} pour ${load(remaining.load)} de charge${unrated(remaining)}.`,
      },
      {
        key: 'budget_complete',
        label: 'Budget complet (lignes + ressources)',
        value: complete,
        text: `Somme des coûts finaux estimés des lignes + coût prévu des ressources : ${money(p.forecast)} + ${money(total.cost)} = ${money(complete)}. Montré à part : les totaux des lignes, le coût final estimé et les alertes du budget ne changent pas. Si des lignes du budget comptent déjà le coût de personnes, il est compté deux fois ici.`,
      },
      valuedExplanation,
    ],
  };
}

/**
 * Résumé du budget avec le coût des ressources (`outlook.resources`, seul champ ajouté) ; `null` : lecture du coût en échec.
 * Budget non configuré : rendu tel quel. `summary.alerts` et `outlook.alerts` ne changent jamais.
 */
export function withResourcesOutlook(summary: BudgetSummary, cost: ResourceCostTotals | null): BudgetSummary {
  if (!summary.configured || !summary.outlook) return summary;
  const envelope = summary.envelope ? { label: summary.envelope.label, value: summary.envelope.value } : null;
  return { ...summary, outlook: { ...summary.outlook, resources: resourcesOutlook({ cost, currency: summary.currency, forecast: summary.outlook.totals.forecast, envelope, ...(summary.converted ? { converted: summary.converted } : {}) }) } };
}
