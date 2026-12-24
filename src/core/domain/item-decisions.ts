/**
 * Décisions d'un élément, extraites de `items.ts` (E1-METHODE-GUIDEE, choix 7) : fonctions pures, sans base ni horloge. Le service
 * (`items.create`, `items.transition`) et l'essai d'une méthode avant publication (`core/studio/trial.ts`) les appellent : une seule
 * règle, jamais recopiée. Comportement inchangé à la lettre : mêmes problèmes, **même ordre**, mêmes textes.
 *
 * Adoption limitée : seuls `items.ts` et `trial.ts` l'appellent. Les copies partielles de l'import de tableur
 * (`core/connectors/spreadsheet.ts`), du passage reçu du point (`sync/service.ts`, `passageCheck`) et des éléments de départ
 * (`core/studio/starter-items.ts`) restent à leurs responsables.
 */
import type { FieldValues } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import type { ObjectTypeDef, TransitionDef, WorkflowDef } from '../contracts/method';
import type { LinkedResolver } from './conditions';
import { isEmpty } from './empty';
import { applyFormulas } from './expressions';
import { dependentIssues, missingRequired } from './field-rules';
import { applyFieldPatch, initialFieldValues } from './fields';
import { evaluateRules } from './rules';
import { checkTransition, matchingTransitions, newlyRequired, transitionAsks } from './workflow';

/** Refuse la saisie directe d'un champ calculé. */
export function rejectComputedFields(type: ObjectTypeDef, patch: Record<string, unknown> | undefined): Issue[] {
  return Object.keys(patch ?? {})
    .map((k) => type.fields.find((f) => f.key === k))
    .filter((f): f is NonNullable<typeof f> => !!f?.formula)
    .map((f) => ({ path: `fields.${f.key}`, message: `Le champ « ${f.label} » est calculé automatiquement et ne se saisit pas.` }));
}

/* ----------------------------------------------------------------------------------------------------- Création */

export interface CreationInput {
  type: ObjectTypeDef;
  /** Flux du type, ou `undefined` s'il n'en a pas. */
  workflow: WorkflowDef | undefined;
  title: string;
  fields?: Record<string, unknown> | undefined;
  /** Contrôle des champs `reference`, qui lit la base : rendu des problèmes, à partir des valeurs calculées. */
  references: (values: FieldValues) => Issue[];
  /** Problèmes de la phase demandée (déjà résolue par l'appelant). */
  phaseIssues: Issue[];
}

export interface CreationDecision {
  /** Titre rogné. */
  title: string;
  /** État initial du flux du type, ou `null`. */
  state: string | null;
  /** Valeurs initiales, champs calculés compris. */
  values: FieldValues;
  /** Aucun problème : la création est permise. */
  issues: Issue[];
}

/**
 * Valide une création. Ordre des problèmes : champ calculé saisi, valeurs invalides, titre, champs obligatoires, références,
 * phase ; les contrôles du type ne sont évalués que s'il n'y en a eu aucun autre.
 */
export function decideCreation(input: CreationInput): CreationDecision {
  const { type } = input;
  const title = input.title.trim();
  const computedIssues = rejectComputedFields(type, input.fields);
  const initial = initialFieldValues(type.fields, input.fields ?? {});
  const issues = [...computedIssues, ...initial.issues];
  const values = applyFormulas(type.fields, initial.values, title);
  if (!title) issues.push({ path: 'title', message: 'Le titre est obligatoire.' });
  const state = input.workflow ? input.workflow.initial : null;
  issues.push(...missingRequired(type.fields, values, { title, state }), ...dependentIssues(type.fields, values, Object.keys(input.fields ?? {})), ...input.references(values));
  issues.push(...input.phaseIssues);
  if (issues.length === 0) issues.push(...evaluateRules(type, { title, state, fields: values }).errors);
  return { title, state, values, issues };
}

/* ------------------------------------------------------------------------------------------------------- Passage */

export interface TransitionInput {
  workflow: WorkflowDef;
  type: ObjectTypeDef;
  /** L'élément avant le passage. */
  item: { title: string; state: string | null; fields: FieldValues };
  to: string;
  comment?: string | undefined;
  derogation?: { reason: string } | undefined;
  /** Objets liés pour les conditions `linked` ; absent : ces conditions échouent (jamais franchies en silence). */
  linked?: LinkedResolver | undefined;
  /** Réponses aux champs demandés par le passage (D-596). */
  fields?: Record<string, unknown> | undefined;
  /** Contrôle des champs `reference` répondus, qui lit la base. */
  references?: ((values: FieldValues) => Issue[]) | undefined;
  /** Pour les mises à jour automatiques (D-596) : jour local (AAAA-MM-JJ) et nom de la personne qui change le statut. */
  today?: string | undefined;
  me?: string | undefined;
}

/** Valeurs après les mises à jour automatiques du passage ; un champ absent du type est ignoré (statuts communs à plusieurs types). */
export function applyTransitionEffects(type: ObjectTypeDef, transition: TransitionDef | null, values: FieldValues, who: Pick<TransitionInput, 'today' | 'me'>): FieldValues {
  const patch: Record<string, unknown> = {};
  for (const e of transition?.set ?? []) {
    if (!type.fields.some((f) => f.key === e.field && !f.formula)) continue;
    if (e.onlyIfEmpty && !isEmpty(values[e.field])) continue;
    patch[e.field] = e.to === 'today' ? who.today! : e.to === 'me' ? who.me! : e.to === 'clear' ? null : e.value;
  }
  // Une valeur que le champ refuserait est écartée par `applyFieldPatch` : la validation de la méthode l'a déjà interdite.
  return Object.keys(patch).length ? applyFieldPatch(type.fields, values, patch).values : values;
}

export type TransitionDecision =
  | {
      allowed: true;
      /** Commentaire rogné, ou le motif de l'exception justifiée ; `null` si aucun. */
      comment: string | null;
      /** Exception justifiée : motif et conditions non remplies, à tracer ; `null` sinon. */
      derogation: { reason: string; unmetConditions: string[] } | null;
      /** Valeurs à enregistrer avec le statut ; absent : le passage ne touche à aucun champ. */
      values?: FieldValues;
    }
  | { allowed: false; message: string; reasons: string[]; derogable: boolean };

/**
 * Décide un passage : prévu par le flux, conditions, exception justifiée (conditions non remplies d'un passage dérogeable),
 * commentaire obligatoire, puis contrôles du type sur l'état d'arrivée (jamais dérogeables).
 *
 * D-596 : les réponses aux champs demandés sont posées d'abord (une condition peut les lire), les mises à jour automatiques ensuite,
 * puis les champs que le passage ou le statut d'arrivée exige sont vérifiés, jamais dérogeables non plus.
 */
export function decideTransition(input: TransitionInput): TransitionDecision {
  const { workflow, type, to } = input;
  const refuse = (reasons: string[]): TransitionDecision => ({ allowed: false, message: reasons[0]!, reasons, derogable: false });
  const answered = answersOf(input);
  if (answered.reasons.length) return refuse(answered.reasons);
  const item = answered.values === input.item.fields ? input.item : { ...input.item, fields: answered.values };
  const check = checkTransition(workflow, item, to, type.fields, type.key, input.linked);
  const derogationReason = input.derogation?.reason.trim() || null;
  let derogation: { reason: string; unmetConditions: string[] } | null = null;
  if (!check.allowed && check.derogable && derogationReason) {
    // Exception justifiée : le passage a lieu malgré les conditions non remplies, et c'est tracé.
    derogation = { reason: derogationReason, unmetConditions: check.reasons };
    check.allowed = true;
  }
  const comment = input.comment?.trim() || derogationReason;
  if (check.allowed && check.commentRequired && !comment) {
    check.allowed = false;
    check.reasons = ['Un commentaire justifiant ce changement de statut est obligatoire.'];
  }
  if (!check.allowed) return { allowed: false, message: check.reasons[0] ?? 'Transition impossible.', reasons: check.reasons, derogable: check.derogable };
  if ((check.transition?.set ?? []).some((e) => (e.to === 'today' && !input.today) || (e.to === 'me' && !input.me))) {
    return refuse(['Ce changement de statut met à jour l’élément : faites-le depuis l’application.']);
  }
  const updated = applyTransitionEffects(type, check.transition, item.fields, input);
  const values = updated === item.fields ? updated : applyFormulas(type.fields, updated, item.title);
  const labelOf = (key: string) => type.fields.find((f) => f.key === key)?.label ?? key;
  const missing = new Set([
    ...(check.transition?.ask ?? []).filter((a) => a.required && type.fields.some((f) => f.key === a.field) && isEmpty(values[a.field])).map((a) => a.field),
    ...newlyRequired(type.fields, input.item, { title: item.title, state: to, fields: values }),
  ]);
  if (missing.size) return refuse([...missing].map((k) => `Le champ « ${labelOf(k)} » est demandé pour ce changement de statut.`));
  const ruleErrors = evaluateRules(type, { title: item.title, state: to, fields: values }).errors;
  if (ruleErrors.length) return refuse(ruleErrors.map((e) => e.message));
  return { allowed: true, comment, derogation, ...(values === input.item.fields ? {} : { values }) };
}

/** Pose les réponses aux champs demandés : seulement ceux que le passage demande, contrôlés comme une modification de l'élément. */
function answersOf(input: TransitionInput): { values: FieldValues; reasons: string[] } {
  const { type, item, to } = input;
  const keys = Object.keys(input.fields ?? {});
  if (keys.length === 0) return { values: item.fields, reasons: [] };
  const candidates = input.workflow.transitions ? matchingTransitions(input.workflow, item.state, to, type.key) : [null];
  const asked = new Set(candidates.flatMap((t) => transitionAsks(t, item, to, type.fields).map((a) => a.field)));
  const stray = keys.filter((k) => !asked.has(k));
  if (stray.length) return { values: item.fields, reasons: stray.map((k) => `Le champ « ${type.fields.find((f) => f.key === k)?.label ?? k} » n’est pas demandé pour ce changement de statut.`) };
  const computed = rejectComputedFields(type, input.fields);
  const patched = applyFieldPatch(type.fields, item.fields, input.fields!);
  const values = applyFormulas(type.fields, patched.values, item.title);
  const issues = [...computed, ...patched.issues, ...dependentIssues(type.fields, values, keys), ...(input.references?.(values) ?? [])];
  return { values, reasons: issues.map((i) => i.message) };
}
