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
import type { ObjectTypeDef, WorkflowDef } from '../contracts/method';
import type { LinkedResolver } from './conditions';
import { applyFormulas } from './expressions';
import { initialFieldValues, missingRequired } from './fields';
import { evaluateRules } from './rules';
import { checkTransition } from './workflow';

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
  issues.push(...missingRequired(type.fields, values), ...input.references(values));
  const state = input.workflow ? input.workflow.initial : null;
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
}

export type TransitionDecision =
  | {
      allowed: true;
      /** Commentaire rogné, ou le motif de l'exception justifiée ; `null` si aucun. */
      comment: string | null;
      /** Exception justifiée : motif et conditions non remplies, à tracer ; `null` sinon. */
      derogation: { reason: string; unmetConditions: string[] } | null;
    }
  | { allowed: false; message: string; reasons: string[]; derogable: boolean };

/**
 * Décide un passage : prévu par le flux, conditions, exception justifiée (conditions non remplies d'un passage dérogeable),
 * commentaire obligatoire, puis contrôles du type sur l'état d'arrivée (jamais dérogeables).
 */
export function decideTransition(input: TransitionInput): TransitionDecision {
  const { workflow, type, item } = input;
  const check = checkTransition(workflow, item, input.to, type.fields, type.key, input.linked);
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
  const ruleErrors = evaluateRules(type, { title: item.title, state: input.to, fields: item.fields }).errors;
  if (ruleErrors.length) return { allowed: false, message: ruleErrors[0]!.message, reasons: ruleErrors.map((e) => e.message), derogable: false };
  return { allowed: true, comment, derogation };
}
