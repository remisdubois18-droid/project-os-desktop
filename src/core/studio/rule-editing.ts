/**
 * Édition des règles de la méthode « Si… alors… » dans le Studio (SM-22, §18, §19, ARB-I-07) : fonctions pures sur la définition,
 * sans React ni appel au noyau. Une règle se lit en phrase : SI [question] [est / au moins / est inférieur à…] [valeur] ALORS [document, réunion,
 * question ou point] [devient obligatoire, devient facultatif, est ajouté, est retiré]. À l'écran : « règle de la méthode », jamais
 * « règle » seul. Aucune clé technique ne se montre.
 *
 * Contrôles tenus ici, comme à la vérification : un point lu par une condition n'est jamais visé (ARB-I-07) et inversement ; un point
 * ne devient ni obligatoire ni facultatif ; seul un point d'étape se vise (ni une sortie d'étape, ni la clôture) ; retirer une question
 * ou un point cité par une règle de la méthode est refusé (§40).
 */
import type { FieldDef, MethodDefinition } from '../contracts/method';
import type { ConditionalRule, MethodRuleCondition, ObligationEffect, ObligationEffectKind, PointState } from '../contracts/method-v2';
import { coerceAnswer, conditionReads, contradictionText, foldEffects } from '../domain/obligations';
import { displayValue } from '../domain/fields';
import { METHOD_WRITE_LIMITS } from '../domain/method-validation';
import { parseNumber } from '../domain/values';
import { appliesFromStart, settleAdded } from './applies';
import { methodElementIds, newMethodElementId } from './ids';

export type { ConditionalRule, MethodRuleCondition, ObligationEffect, ObligationEffectKind, PointState };
export type Refusal = { refused: string };
export type RuleTargetKind = 'deliverable' | 'meeting' | 'projectField' | 'point';

const LABEL_MAX = 120;
const spaced = (n: number): string => n.toLocaleString('fr-FR').replace(/[\u00a0\u202f]/g, ' ');

export const EFFECT_LABELS: Record<ObligationEffectKind, string> = {
  require: 'devient obligatoire',
  make_optional: 'devient facultatif',
  include: 'est ajouté',
  exclude: 'est retiré',
};
/** L'effet, accordé avec l'élément visé : « la réunion est ajoutée », « la question devient facultative ». */
export function effectLabel(effect: ObligationEffectKind, target: RuleTargetKind): string {
  if (target !== 'meeting' && target !== 'projectField') return EFFECT_LABELS[effect];
  return effect === 'require' ? EFFECT_LABELS.require : effect === 'make_optional' ? 'devient facultative' : `${EFFECT_LABELS[effect]}e`;
}
export const POINT_STATE_LABELS: Record<PointState, string> = {
  approved: 'est accordé',
  refused: 'est refusé',
  derogated: 'est passé par exception',
  undecided: 'n’est pas encore décidé',
};

/** Un élément que l'effet peut viser. `readByCondition` : un point lu par une condition ne se vise jamais (ARB-I-07). */
export interface TargetChoice {
  kind: RuleTargetKind;
  id: string;
  label: string;
  /** Effets permis sur cet élément (un point : « est ajouté » ou « est retiré » seulement). */
  effects: ObligationEffectKind[];
  readByCondition: boolean;
}

export const rulesOf = (def: MethodDefinition): ConditionalRule[] => [...(def.conditionalRules ?? [])];
/** Toute écriture des règles passe ici : « est ajouté » règle aussi l'élément visé (D-875). */
const withRules = (def: MethodDefinition, rules: ConditionalRule[]): MethodDefinition => settleAdded(def, { ...def, conditionalRules: rules });
const nameOf = (r: ConditionalRule): string => r.label?.trim() || 'sans nom';

/* ------------------------------------------------------------------ Ce que la méthode offre */

/** Points d'étape (hors sorties et clôture) : les seuls qu'une règle peut ajouter ou retirer. */
function stepPoints(def: MethodDefinition): { id: string; label: string }[] {
  return def.phases.flatMap((p) => (p.points ?? []).map((pt) => ({ id: pt.id, label: pt.label })));
}
/** Tous les points qu'une condition peut lire : points d'étape, sorties d'étape, clôture. */
function readablePoints(def: MethodDefinition): { id: string; label: string }[] {
  return [
    ...def.phases.flatMap((p) => [...(p.points ?? []).map((pt) => ({ id: pt.id, label: pt.label })), ...(p.exit?.id ? [{ id: p.exit.id, label: p.exit.label ?? `Sortie de l’étape « ${p.label} »` }] : [])]),
    ...(def.closure?.id ? [{ id: def.closure.id, label: def.closure.label ?? 'Clôture du projet' }] : []),
  ];
}
const readPointIds = (def: MethodDefinition, except?: string): Set<string> =>
  new Set(rulesOf(def).filter((r) => r.id !== except).flatMap((r) => conditionReads(r.when).points));
export const targetedPointIds = (def: MethodDefinition, except?: string): Set<string> =>
  new Set(rulesOf(def).filter((r) => r.id !== except).flatMap((r) => r.then.filter((e) => e.target.kind === 'point').map((e) => e.target.id)));

/** Questions de la méthode que la condition peut lire (et qu'une règle peut rendre obligatoires). */
export function questionChoices(def: MethodDefinition): FieldDef[] {
  return [...def.projectFields];
}
export function pointStateChoices(): { value: PointState; label: string }[] {
  return (Object.keys(POINT_STATE_LABELS) as PointState[]).map((value) => ({ value, label: POINT_STATE_LABELS[value] }));
}
export function readablePointChoices(def: MethodDefinition): { id: string; label: string }[] {
  return readablePoints(def);
}

/** Tous les éléments qu'une règle peut viser, dans l'ordre : documents, réunions, questions, points d'étape. */
export function targetChoices(def: MethodDefinition): TargetChoice[] {
  const read = readPointIds(def);
  return [
    ...(def.deliverables ?? []).map((d): TargetChoice => ({ kind: 'deliverable', id: d.id, label: d.label, effects: ['require', 'make_optional', 'include', 'exclude'], readByCondition: false })),
    ...(def.expectedMeetings ?? []).map((m): TargetChoice => ({ kind: 'meeting', id: m.id, label: m.label, effects: ['require', 'make_optional', 'include', 'exclude'], readByCondition: false })),
    ...def.projectFields.map((f): TargetChoice => ({ kind: 'projectField', id: f.key, label: f.label, effects: ['require', 'make_optional'], readByCondition: false })),
    ...stepPoints(def).map((p): TargetChoice => ({ kind: 'point', id: p.id, label: p.label, effects: ['include', 'exclude'], readByCondition: read.has(p.id) })),
  ];
}

/* ------------------------------------------------------------------ Phrases */

const labelOfTarget = (def: MethodDefinition, kind: RuleTargetKind, id: string): string | null => {
  if (kind === 'deliverable') return def.deliverables?.find((d) => d.id === id)?.label ?? null;
  if (kind === 'meeting') return def.expectedMeetings?.find((m) => m.id === id)?.label ?? null;
  if (kind === 'projectField') return def.projectFields.find((f) => f.key === id)?.label ?? null;
  return readablePoints(def).find((p) => p.id === id)?.label ?? null;
};
const quoted = (t: string | null, missing: string): string => (t === null ? missing : `« ${t} »`);
const MISSING_QUESTION = 'une question qui n’existe plus';
const SIMPLE_OPS: Record<string, string> = { eq: 'est', neq: 'n’est pas', gt: 'est supérieur à', gte: 'est supérieur ou égal à', lt: 'est inférieur à', lte: 'est inférieur ou égal à' };

/** Comparaisons d'une question date, avec leurs mots (la date s'écrit JJ/MM/AAAA). */
const DATE_OPS: Record<string, string> = { eq: 'est', lt: 'est avant le', lte: 'est au plus tard le', gt: 'est après le', gte: 'est au plus tôt le' };

/**
 * Un nombre saisi dans une règle de la méthode (« 40 000 », « 40 000 € », « 12,5 », « 1.234,5 ») : lu par la règle unique du noyau
 * (`parseNumber`) ; `null` sur un refus (« 4 0000 », texte). Le moteur, `coerceAnswer`, ne lit que « 40000 » : la valeur est enregistrée
 * comme nombre ici.
 */
export function numberFromText(text: string): number | null {
  const r = parseNumber(text);
  return r.ok ? r.value : null;
}
/** Phrase de refus du noyau pour un nombre saisi illisible, dite sous le champ ; `null` : lisible ou vide. */
export function numberRefusal(text: string): string | null {
  if (text.trim() === '') return null;
  const r = parseNumber(text);
  return r.ok ? null : r.error;
}

/** Un nombre écrit à la française (« 40 000 », « 12,5 »), sans arrondi : la phrase dit la valeur enregistrée (« 0,0005 »). */
const exactNumber = (n: number): string => n.toLocaleString('fr-FR', { maximumFractionDigits: 20 }).replace(/[\u00a0\u202f]/g, ' ');

function valueText(f: FieldDef | undefined, value: unknown): string {
  if (value === null || value === undefined) return 'vide';
  const option = f?.options?.find((o) => o.key === value);
  if (option) return `« ${option.label} »`;
  if (typeof value === 'boolean') return value ? '« Oui »' : '« Non »';
  if (typeof value === 'number') return `« ${exactNumber(value)} »`;
  if (f?.type === 'date' && typeof value === 'string') return `« ${displayValue(f, value)} »`;
  return `« ${String(value)} »`;
}
const opText = (f: FieldDef | undefined, op: string): string => (f?.type === 'date' && DATE_OPS[op] ? DATE_OPS[op]! : SIMPLE_OPS[op]!);

function conditionText(def: MethodDefinition, c: MethodRuleCondition, nested = false): string {
  const field = (key: string): FieldDef | undefined => def.projectFields.find((f) => f.key === key);
  const q = (key: string): string => (key === 'title' ? '« Titre »' : quoted(field(key)?.label ?? null, MISSING_QUESTION));
  switch (c.op) {
    case 'all':
    case 'any': {
      const joined = c.conditions.map((x) => conditionText(def, x, true)).join(c.op === 'all' ? ' et ' : ' ou ');
      return nested ? `(${joined})` : joined;
    }
    case 'not':
      if (c.condition.op === 'filled') return `${q(c.condition.field)} ${FILLED_OPS.not_filled}`;
      return `ce n’est pas vrai que ${conditionText(def, c.condition, true)}`;
    case 'filled':
      return `${q(c.field)} est renseigné`;
    case 'in':
      return `${q(c.field)} est l’un de ${c.values.map((v) => valueText(field(c.field), v)).join(', ')}`;
    case 'at_least':
      return `${q(c.field)} est au moins ${valueText(field(c.field), c.value)}`;
    case 'point':
      return `${quoted(readablePoints(def).find((p) => p.id === c.point)?.label ?? null, 'un point qui n’existe plus')} ${POINT_STATE_LABELS[c.is]}`;
    default:
      return 'otherField' in c ? `${q(c.field)} ${SIMPLE_OPS[c.op]} ${q(c.otherField)}` : `${q(c.field)} ${opText(field(c.field), c.op)} ${valueText(field(c.field), c.value)}`;
  }
}

/** La règle, en phrase : « Si … alors … », puis « En clair ». */
export function ruleSentence(def: MethodDefinition, rule: ConditionalRule): { when: string; then: string[]; inClear: string } {
  const when = conditionText(def, rule.when);
  const then = rule.then.map((e) => `${quoted(labelOfTarget(def, e.target.kind, e.target.id), 'un élément qui n’existe plus')} ${effectLabel(e.do, e.target.kind)}`);
  const effects = then.length > 1 ? `${then.slice(0, -1).join(', ')} et ${then.at(-1)}` : (then[0] ?? 'aucun effet n’est encore choisi');
  return { when, then, inClear: `Si ${when}, alors ${effects}.` };
}

/** Comparaisons d'une condition « à plat » : « est », « au moins » (liste), et « inférieur », « supérieur »… (nombre ou date). */
export type AnswerOp = 'eq' | 'at_least' | 'lt' | 'lte' | 'gt' | 'gte' | 'filled' | 'not_filled';
const FILLED_OPS = { filled: 'est renseigné', not_filled: 'n’est pas renseigné' } as const;
/** « est renseigné » et « n'est pas renseigné » ne se comparent à aucune valeur. */
export const needsValue = (op: AnswerOp): boolean => op !== 'filled' && op !== 'not_filled';
const ORDER_OPS = ['lt', 'lte', 'gt', 'gte'] as const;
type OrderOp = (typeof ORDER_OPS)[number];
const isOrderOp = (op: string): op is OrderOp => (ORDER_OPS as readonly string[]).includes(op);
/** Une comparaison à une valeur (« est », « est inférieur à »…), pas entre deux questions. */
type ValueLeaf = { op: 'eq' | OrderOp; field: string; value: string | number | boolean | null };
const valueLeaf = (c: MethodRuleCondition): c is MethodRuleCondition & ValueLeaf => (c.op === 'eq' || isOrderOp(c.op)) && 'value' in c && !('otherField' in c);
const orderLeaf = (c: MethodRuleCondition): c is MethodRuleCondition & ValueLeaf & { op: OrderOp } => valueLeaf(c) && isOrderOp(c.op);

/** Une condition simple en trois parties (question, comparaison, valeur) ou « décision d'un point » ; `null` : condition avancée, lisible mais non modifiable ici. */
export type FlatCondition = { kind: 'answer'; field: string; op: AnswerOp; value: string } | { kind: 'point'; point: string; is: PointState };
export interface FlatRule {
  combinator: 'all' | 'any';
  conditions: FlatCondition[];
}

/**
 * Comparaisons proposées pour une question, selon son type : nombre → « est », « est inférieur à », « est inférieur ou égal à », « est
 * supérieur à », « est supérieur ou égal à » ; date → « est », « est avant le », « est au plus tard le », « est après le », « est au plus
 * tôt le » ; liste d'au moins trois choix → « est », « au moins » ; toute autre question → « est ». Toutes : « est renseigné » et son contraire. Sans réponse, une comparaison est fausse (moteur).
 */
export function comparisonChoices(f: FieldDef | undefined): { value: AnswerOp; label: string }[] {
  const ordered = f?.type === 'number' || f?.type === 'date';
  // « Au moins » n'a pas de sens entre deux choix (Oui et Non).
  const ranked = f?.type === 'enum' && (f.options ?? []).length > 2;
  const ops: AnswerOp[] = ['eq', ...(ordered ? ORDER_OPS : ranked ? (['at_least'] as const) : []), 'filled', 'not_filled'];
  return ops.map((value) => ({ value, label: comparisonLabel(f, value) }));
}

/** Mots d'une comparaison pour cette question (« au moins », « est inférieur à », « est avant le »…). */
export const comparisonLabel = (f: FieldDef | undefined, op: AnswerOp): string => (op === 'at_least' ? 'au moins' : op === 'filled' || op === 'not_filled' ? FILLED_OPS[op] : opText(f, op));

const isScalar = (v: unknown): v is string | number | boolean => typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
/** Valeur écrite dans le champ : un nombre avec la virgule décimale (« 12,5 »), sans espace (le champ se relit pendant la saisie). */
const inputText = (v: string | number | boolean): string => (typeof v === 'number' ? String(v).replace('.', ',') : String(v));
const flatOf = (c: MethodRuleCondition): FlatCondition | null => {
  if (c.op === 'point') return { kind: 'point', point: c.point, is: c.is };
  if (c.op === 'at_least') return { kind: 'answer', field: c.field, op: 'at_least', value: c.value };
  if (c.op === 'filled') return { kind: 'answer', field: c.field, op: 'filled', value: '' };
  if (c.op === 'not' && c.condition.op === 'filled') return { kind: 'answer', field: c.condition.field, op: 'not_filled', value: '' };
  // Une comparaison d'ordre sans valeur (date vidée) reste modifiable : le champ est vide.
  if (orderLeaf(c) && c.value === null) return { kind: 'answer', field: c.field, op: c.op, value: '' };
  if (valueLeaf(c) && isScalar(c.value)) return { kind: 'answer', field: c.field, op: c.op, value: inputText(c.value) };
  return null;
};
/** La condition « à plat » (une ligne par condition, ET ou OU) quand elle tient dans cette forme ; `null` sinon. */
export function toFlat(c: MethodRuleCondition): FlatRule | null {
  const one = flatOf(c);
  if (one) return { combinator: 'all', conditions: [one] };
  if (c.op !== 'all' && c.op !== 'any') return null;
  const rows = c.conditions.map(flatOf);
  return rows.every((r): r is FlatCondition => r !== null) ? { combinator: c.op, conditions: rows } : null;
}
/**
 * Avec la méthode, la valeur saisie est enregistrée au type de la question : un nombre (« 40 000 » ou « 12,5 » lus ici, `numberFromText`),
 * une case à cocher ; une valeur illisible reste un texte, signalé par `ruleProblems`. Sans la méthode, en texte (le moteur la lit alors
 * au type de la question).
 */
export function fromFlat(flat: FlatRule, def?: MethodDefinition): MethodRuleCondition {
  const typed = (field: string, value: string, op: AnswerOp): string | number | boolean | null => {
    const f = def?.projectFields.find((x) => x.key === field);
    if (f?.type === 'number') return numberFromText(value) ?? value;
    // Une date vidée n'est jamais comparée au texte vide (toute date serait « après ») : sans valeur, la comparaison est fausse.
    if (f?.type === 'date' && value.trim() === '' && isOrderOp(op)) return null;
    return coerceAnswer(f, value) as string | number | boolean;
  };
  const rows: MethodRuleCondition[] = flat.conditions.map((r): MethodRuleCondition => {
    if (r.kind === 'point') return { op: 'point', point: r.point, is: r.is };
    if (r.op === 'filled') return { op: 'filled', field: r.field };
    if (r.op === 'not_filled') return { op: 'not', condition: { op: 'filled', field: r.field } };
    if (r.op === 'at_least') return { op: 'at_least', field: r.field, value: r.value };
    return { op: r.op, field: r.field, value: typed(r.field, r.value, r.op) } as MethodRuleCondition;
  });
  return rows.length === 1 ? rows[0]! : { op: flat.combinator, conditions: rows };
}
/**
 * Une condition neuve pour « Ajouter une condition » : la première question à liste égale à son premier choix, sinon la première question
 * d'une autre sorte avec une valeur d'exemple de son type, sinon un point. `null` : la méthode n'a ni question ni point à lire (jamais
 * une condition vraie pour tout projet).
 */
export function newFlatCondition(def: MethodDefinition): FlatCondition | null {
  const q = def.projectFields.find((f) => f.type === 'enum' && (f.options ?? []).length > 0);
  if (q) return { kind: 'answer', field: q.key, op: 'eq', value: q.options![0]!.key };
  const other = def.projectFields[0];
  if (other) return { kind: 'answer', field: other.key, op: 'eq', value: other.type === 'boolean' ? 'true' : other.type === 'number' ? '0' : other.type === 'date' ? '' : 'à préciser' };
  const p = readablePoints(def)[0];
  return p ? { kind: 'point', point: p.id, is: 'refused' } : null;
}

/** Première valeur proposée quand on choisit une question, ou une comparaison qui en demande une. */
export const firstValue = (f: FieldDef | undefined): string => (f?.type === 'enum' ? (f.options?.[0]?.key ?? '') : f?.type === 'boolean' ? 'true' : '');

/* ------------------------------------------------------------------ Problèmes d'une règle */

/** Phrase d'une valeur de comparaison laissée vide, selon le type de la question. */
function emptyValueText(f: FieldDef): string {
  if (f.type === 'date') return `« ${f.label} » : choisissez une date.`;
  if (f.type === 'number') return `« ${f.label} » : la valeur à comparer est vide, saisissez un nombre.`;
  if (f.type === 'boolean') return `« ${f.label} » : la valeur à comparer est vide, choisissez Oui ou Non.`;
  if (f.type === 'enum') return `« ${f.label} » : la valeur à comparer est vide, choisissez un des choix de la liste.`;
  return `« ${f.label} » : la valeur à comparer est vide, saisissez le texte attendu.`;
}

/**
 * Ce qui empêcherait d'évaluer la règle, ou de s'en servir : écrit sous la phrase. Une valeur de comparaison vide en fait partie : la
 * règle ne vaudrait jamais comme voulu. Non bloquant à l'enregistrement : la liste est dite à l'écran.
 */
export function ruleProblems(def: MethodDefinition, rule: ConditionalRule): string[] {
  const out: string[] = [];
  const reads = conditionReads(rule.when);
  for (const key of reads.fields) if (key !== 'title' && !def.projectFields.some((f) => f.key === key)) out.push(`La question « ${key} » n’existe plus dans la méthode.`);
  const atLeast: { field: string; value: string }[] = [];
  const walk = (c: MethodRuleCondition): void => {
    if (c.op === 'all' || c.op === 'any') c.conditions.forEach(walk);
    else if (c.op === 'not') walk(c.condition);
    else if (c.op === 'at_least') atLeast.push({ field: c.field, value: c.value });
  };
  walk(rule.when);
  for (const a of atLeast) {
    const f = def.projectFields.find((x) => x.key === a.field);
    if (!f) continue;
    if (f.type !== 'enum') out.push(`« ${f.label} » n’est pas une liste à choix : « au moins » ne s’applique pas.`);
    else if (!(f.options ?? []).some((o) => o.key === a.value)) out.push(`« ${f.label} » n’a pas de choix « ${a.value} ».`);
  }
  // Une comparaison « inférieur », « supérieur »… ne vaut que pour un nombre ou une date (la question a pu changer de type après coup).
  const ordered: { field: string; op: string }[] = [];
  const order = (c: MethodRuleCondition): void => {
    if (c.op === 'all' || c.op === 'any') c.conditions.forEach(order);
    else if (c.op === 'not') order(c.condition);
    else if (orderLeaf(c)) ordered.push({ field: c.field, op: c.op });
  };
  order(rule.when);
  for (const o of ordered) {
    const f = def.projectFields.find((x) => x.key === o.field);
    if (f && f.type !== 'number' && f.type !== 'date') out.push(`« ${f.label} » n’est ni un nombre ni une date : « ${SIMPLE_OPS[o.op]} » ne s’applique pas.`);
  }
  const leaves: { field: string; value: unknown }[] = [];
  const collect = (c: MethodRuleCondition): void => {
    if (c.op === 'all' || c.op === 'any') c.conditions.forEach(collect);
    else if (c.op === 'not') collect(c.condition);
    else if (c.op === 'in') c.values.forEach((value) => leaves.push({ field: c.field, value }));
    else if (c.op !== 'point' && c.op !== 'at_least' && c.op !== 'filled' && 'value' in c) leaves.push({ field: c.field, value: c.value });
  };
  collect(rule.when);
  for (const l of leaves) {
    const f = def.projectFields.find((x) => x.key === l.field);
    if (!f) continue;
    if (l.value === null && f.type === 'date') {
      out.push(`« ${f.label} » : choisissez une date.`);
      continue;
    }
    // Une valeur de comparaison vide (« est « » ») : la condition ne compare rien. 0 et « Non » sont des valeurs, pas un vide.
    if (typeof l.value === 'string' && l.value.trim() === '') {
      out.push(emptyValueText(f));
      continue;
    }
    const v = coerceAnswer(f, l.value);
    if (f.type === 'number' && typeof v !== 'number') out.push(`« ${f.label} » est un nombre : la valeur « ${String(l.value)} » n’en est pas un.`);
    else if (f.type === 'boolean' && typeof v !== 'boolean') out.push(`« ${f.label} » est une case à cocher : la valeur « ${String(l.value)} » n’est ni Oui ni Non.`);
    else if (f.type === 'date' && !(typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v))) out.push(`« ${f.label} » est une date : la valeur « ${String(l.value)} » n’en est pas une.`);
  }
  const known = new Set(readablePoints(def).map((p) => p.id));
  if (reads.points.some((id) => !known.has(id))) out.push('Le point lu par cette règle de la méthode n’existe plus.');
  if (rule.then.some((e) => labelOfTarget(def, e.target.kind, e.target.id) === null)) out.push('Un élément visé par cette règle de la méthode n’existe plus.');
  if (rule.then.length === 0) out.push('Cette règle de la méthode n’a aucun effet.');
  return out;
}

/**
 * Ce qu'il faut savoir d'une règle (non bloquant), écrit sous la phrase : sans réponse à la question, une comparaison est fausse ; une
 * question à la fois lue et visée par la règle.
 */
export function ruleNotes(def: MethodDefinition, rule: ConditionalRule): string[] {
  const out: string[] = [];
  const walk = (c: MethodRuleCondition): void => {
    if (c.op === 'all' || c.op === 'any') c.conditions.forEach(walk);
    // Sous « ce n’est pas vrai que », la phrase serait trompeuse : rien n'est dit.
    else if (orderLeaf(c)) {
      const f = def.projectFields.find((x) => x.key === c.field);
      if (f && (f.type === 'number' || f.type === 'date')) out.push(`Sans réponse à « ${f.label} », la comparaison « ${opText(f, c.op)} » est fausse.`);
    }
  };
  walk(rule.when);
  // Une question lue par la condition et rendue obligatoire ou facultative par la même règle : permis (« si elle n'est pas renseignée,
  // elle devient obligatoire »), mais souvent une erreur de choix.
  const read = new Set(conditionReads(rule.when).fields);
  for (const e of rule.then) {
    if (e.target.kind !== 'projectField' || !read.has(e.target.id)) continue;
    const f = def.projectFields.find((x) => x.key === e.target.id);
    if (f) out.push(`« ${f.label} » est à la fois lue par la condition et visée par cette règle de la méthode : vérifiez que c’est voulu.`);
  }
  for (const e of rule.then) {
    if (e.do !== 'include' || e.target.kind === 'projectField') continue;
    const label = labelOfTarget(def, e.target.kind, e.target.id);
    if (label === null) continue;
    // Une règle qui le retire : l'ajouter a un sens, même s'il est là au départ.
    if (rulesOf(def).some((r) => r.then.some((x) => x.do === 'exclude' && x.target.kind === e.target.kind && x.target.id === e.target.id))) continue;
    out.push(
      appliesFromStart(def, e.target.kind, e.target.id)
        ? `« ${label} » est déjà ${e.target.kind === 'meeting' ? 'demandée' : 'demandé'} dès le départ : l’ajouter ne change rien. Sur sa fiche, réglez « Dans le projet » sur « Seulement si une règle l’ajoute ».`
        : `« ${label} » n’est pas ${e.target.kind === 'meeting' ? 'demandée' : 'demandé'} au départ du projet : seule une règle l’ajoute.`,
    );
  }
  return [...new Set(out)];
}

/* ------------------------------------------------------------------ Écriture */

const POINT_TARGET_REFUSAL = 'Ce point est déjà lu par une règle de la méthode : il ne peut pas être ajouté ou retiré par une autre.';

function effectRefusal(def: MethodDefinition, ruleId: string, next: ConditionalRule): string | null {
  const readHere = new Set(conditionReads(next.when).points);
  const readElsewhere = readPointIds(def, ruleId);
  const known = new Set(stepPoints(def).map((p) => p.id));
  const exits = new Set(readablePoints(def).map((p) => p.id));
  for (const e of next.then) {
    if (e.target.kind !== 'point') continue;
    if (e.do === 'require' || e.do === 'make_optional') return 'Un point ne devient ni obligatoire ni facultatif : il peut seulement être ajouté ou retiré.';
    if (!known.has(e.target.id)) return exits.has(e.target.id) ? 'Seul un point de validation d’une étape peut être ajouté ou retiré, pas une sortie d’étape ni la clôture.' : 'Ce point n’existe plus.';
    if (readElsewhere.has(e.target.id)) return POINT_TARGET_REFUSAL;
    if (readHere.has(e.target.id)) return 'Ce point est lu par cette règle de la méthode : elle ne peut pas aussi l’ajouter ou le retirer.';
  }
  const targetedElsewhere = targetedPointIds(def, ruleId);
  if (readHere.size > 0 && [...readHere].some((id) => targetedElsewhere.has(id))) return 'Ce point est déjà visé par une règle de la méthode : il ne peut pas aussi être lu par une condition.';
  if (next.then.length > METHOD_WRITE_LIMITS.effectsPerRule) return `Une règle de la méthode compte ${spaced(METHOD_WRITE_LIMITS.effectsPerRule)} effets au plus.`;
  return null;
}

const takenLabel = (def: MethodDefinition, label: string, exceptId?: string): boolean =>
  rulesOf(def).some((r) => r.id !== exceptId && (r.label ?? '').trim().toLowerCase() === label.trim().toLowerCase());

/** Condition de départ d'une règle neuve : la première question à liste égale à son premier choix, sinon un point, sinon le titre renseigné. */
function startCondition(def: MethodDefinition): MethodRuleCondition | null {
  const first = newFlatCondition(def);
  return first ? fromFlat({ combinator: 'all', conditions: [first] }, def) : null;
}

export function addRule(def: MethodDefinition, label: string, from?: Pick<ConditionalRule, 'when' | 'then'>): { def: MethodDefinition; ruleId: string } | Refusal {
  const name = label.trim().slice(0, LABEL_MAX);
  if (!name) return { refused: 'Donnez un nom à la règle de la méthode.' };
  if (takenLabel(def, name)) return { refused: `Une règle de la méthode « ${name} » existe déjà.` };
  if (rulesOf(def).length >= METHOD_WRITE_LIMITS.conditionalRules) return { refused: `Une méthode compte ${spaced(METHOD_WRITE_LIMITS.conditionalRules)} règles de la méthode au plus.` };
  const when = from ? structuredClone(from.when) : startCondition(def);
  if (!when) return { refused: 'Ajoutez d’abord une question à la fiche du projet : une règle de la méthode a besoin de quelque chose à lire.' };
  const ruleId = newMethodElementId('rule', methodElementIds(def));
  const rule: ConditionalRule = { id: ruleId, label: name, when, then: from ? structuredClone(from.then) : [] };
  // Un modèle ou une copie passe par les mêmes contrôles qu'une édition (ARB-I-07 : un point lu n'est jamais visé).
  const refused = effectRefusal(def, ruleId, rule);
  if (refused) return { refused };
  return { def: withRules(def, [...rulesOf(def), rule]), ruleId };
}

export function updateRule(def: MethodDefinition, id: string, patch: { label?: string; when?: MethodRuleCondition; then?: ObligationEffect[] }): { def: MethodDefinition } | Refusal {
  const current = rulesOf(def).find((r) => r.id === id);
  if (!current) return { refused: 'Cette règle de la méthode n’existe plus.' };
  let label = current.label;
  if (patch.label !== undefined) {
    label = patch.label.trim().slice(0, LABEL_MAX);
    if (!label) return { refused: 'Donnez un nom à la règle de la méthode.' };
    if (takenLabel(def, label, id)) return { refused: `Une règle de la méthode « ${label} » existe déjà.` };
  }
  const next: ConditionalRule = { ...current, ...(label !== undefined ? { label } : {}), when: patch.when ?? current.when, then: patch.then ?? current.then };
  const refused = effectRefusal(def, id, next);
  if (refused) return { refused };
  return { def: withRules(def, rulesOf(def).map((r) => (r.id === id ? next : r))) };
}

/** « Dupliquer » (ARB-I-23) : mêmes condition et effets, identifiant et nom neufs, placée juste après l'originale. */
export function duplicateRule(def: MethodDefinition, id: string): { def: MethodDefinition; ruleId: string } | Refusal {
  const source = rulesOf(def).find((r) => r.id === id);
  if (!source) return { refused: 'Cette règle de la méthode n’existe plus.' };
  if (rulesOf(def).length >= METHOD_WRITE_LIMITS.conditionalRules) return { refused: `Une méthode compte ${spaced(METHOD_WRITE_LIMITS.conditionalRules)} règles de la méthode au plus.` };
  const base = nameOf(source);
  let label = `${base} (copie)`;
  for (let n = 2; takenLabel(def, label); n++) label = `${base} (copie ${n})`;
  const ruleId = newMethodElementId('rule', methodElementIds(def));
  const copy: ConditionalRule = { id: ruleId, label: label.slice(0, LABEL_MAX), when: structuredClone(source.when), then: structuredClone(source.then) };
  const refused = effectRefusal(def, ruleId, copy);
  if (refused) return { refused };
  const rules = rulesOf(def);
  rules.splice(rules.indexOf(source) + 1, 0, copy);
  return { def: withRules(def, rules), ruleId };
}

export function removeRule(def: MethodDefinition, id: string): MethodDefinition {
  return withRules(def, rulesOf(def).filter((r) => r.id !== id));
}

/* ------------------------------------------------------------------ Retraits refusés (§40) */

/** La règle de la méthode qui lit cette question, ou `undefined`. */
export function ruleReadingField(def: MethodDefinition, fieldKey: string): ConditionalRule | undefined {
  return rulesOf(def).find((r) => conditionReads(r.when).fields.includes(fieldKey));
}
/** Retirer une question lue ou visée par une règle de la méthode est refusé (§40). `null` : permis. */
export function fieldRemovalRefusal(def: MethodDefinition, fieldKey: string): Refusal | null {
  const reading = ruleReadingField(def, fieldKey);
  if (reading) return { refused: `Cette question est lue par la règle de la méthode « ${nameOf(reading)} » : modifiez-la d’abord.` };
  const targeting = rulesOf(def).find((r) => r.then.some((e) => e.target.kind === 'projectField' && e.target.id === fieldKey));
  return targeting ? { refused: `Cette question est visée par la règle de la méthode « ${nameOf(targeting)} » : modifiez-la d’abord.` } : null;
}
/** Retirer un point cité (lu ou visé) par une règle de la méthode est refusé. `null` : permis. */
export function pointRemovalRefusal(def: MethodDefinition, pointId: string): Refusal | null {
  const citing = rulesOf(def).find((r) => conditionReads(r.when).points.includes(pointId) || r.then.some((e) => e.target.kind === 'point' && e.target.id === pointId));
  return citing ? { refused: `Ce point est cité par la règle de la méthode « ${nameOf(citing)} » : modifiez-la d’abord.` } : null;
}
/** Documents et réunions rattachés à ce point : ce que son retrait détache (ils restent attendus, contrôlés à la sortie de l'étape). */
export function pointDetachments(def: MethodDefinition, pointId: string): { deliverables: string[]; meetings: string[] } {
  return {
    deliverables: (def.deliverables ?? []).filter((d) => d.point === pointId).map((d) => d.label),
    meetings: (def.expectedMeetings ?? []).filter((m) => m.point === pointId).map((m) => m.label),
  };
}

/* ------------------------------------------------------------------ Contradictions possibles */

/** Deux règles de la méthode qui visent le même élément en sens contraire : dit à l'écran, « obligatoire » l'emporte. */
export function possibleContradictions(def: MethodDefinition): { targetId: string; text: string }[] {
  type Acc = { kind: RuleTargetKind; id: string; requiredBy: ConditionalRule[]; optionalBy: ConditionalRule[]; includeBy: ConditionalRule[]; excludeBy: ConditionalRule[] };
  const by = new Map<string, Acc>();
  for (const rule of rulesOf(def)) {
    for (const e of rule.then) {
      const key = `${e.target.kind}:${e.target.id}`;
      let a = by.get(key);
      if (!a) by.set(key, (a = { kind: e.target.kind, id: e.target.id, requiredBy: [], optionalBy: [], includeBy: [], excludeBy: [] }));
      (e.do === 'require' ? a.requiredBy : e.do === 'make_optional' ? a.optionalBy : e.do === 'include' ? a.includeBy : a.excludeBy).push(rule);
    }
  }
  const out: { targetId: string; text: string }[] = [];
  for (const a of by.values()) {
    const fold = foldEffects({ requiredBy: a.requiredBy.map(() => ({ ruleId: '', label: '' })), optionalBy: a.optionalBy.map(() => ({ ruleId: '', label: '' })), includeBy: a.includeBy.map(() => ({ ruleId: '', label: '' })), excludeBy: a.excludeBy.map(() => ({ ruleId: '', label: '' })) });
    if (!fold.contradiction) continue;
    const involved = new Set([...a.requiredBy, ...a.optionalBy, ...a.includeBy, ...a.excludeBy].map((r) => r.id));
    const names = rulesOf(def).filter((r) => involved.has(r.id)).map(nameOf);
    out.push({ targetId: a.id, text: contradictionText(names, labelOfTarget(def, a.kind, a.id) ?? 'un élément', fold.requiredConflict ? 'required' : 'include') });
  }
  return out;
}
