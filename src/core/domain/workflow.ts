/**
 * Moteur de workflow déclaratif (UC-10) : une transition est autorisée si elle est déclarée
 * (ou si le workflow est libre) et si toutes ses conditions sont vraies. Sinon, les raisons
 * du blocage sont retournées pour être présentées à l'utilisateur.
 */
import type { FieldDef, TransitionDef, WorkflowDef } from '../contracts/method';
import type { TransitionOption } from '../contracts/entities';
import { conditionFields, evaluateAll, type ConditionSubject, type LinkedResolver } from './conditions';
import { missingRequired } from './field-rules';

export interface TransitionCheck {
  allowed: boolean;
  reasons: string[];
  transition: TransitionDef | null;
  commentRequired: boolean;
  /** Vrai si la transition est prévue, bloquée par ses conditions, et déclarée dérogeable. */
  derogable: boolean;
}

export function stateLabels(workflow: WorkflowDef): Record<string, string> {
  return Object.fromEntries(workflow.states.map((s) => [s.key, s.label]));
}

/**
 * Vrai si la transition s'applique au type d'objet (EC-11) : sans `typeKeys`, à tous les types du workflow. Sans
 * type connu (appelant qui ne le précise pas), la portée n'est pas restreinte.
 */
export function appliesToType(t: TransitionDef, typeKey: string | undefined): boolean {
  return !t.typeKeys || typeKey === undefined || t.typeKeys.includes(typeKey);
}

export function matchingTransitions(workflow: WorkflowDef, from: string | null, to: string, typeKey?: string): TransitionDef[] {
  return (workflow.transitions ?? []).filter(
    (t) => t.to === to && (t.from === '*' || (from !== null && t.from.includes(from))) && appliesToType(t, typeKey),
  );
}

export function checkTransition(
  workflow: WorkflowDef,
  subject: ConditionSubject,
  to: string,
  fields: FieldDef[] = [],
  typeKey?: string,
  /** Objets liés à l'objet évalué, pour les conditions `linked` (fournis par l'appelant). */
  linked?: LinkedResolver,
): TransitionCheck {
  const labels = stateLabels(workflow);
  const target = workflow.states.find((s) => s.key === to);
  if (!target) return { allowed: false, reasons: [`État inconnu : ${to}.`], transition: null, commentRequired: false, derogable: false };
  if (subject.state === to) {
    return { allowed: false, reasons: [`L’élément est déjà à l’état « ${target.label} ».`], transition: null, commentRequired: false, derogable: false };
  }
  if (!workflow.transitions) return { allowed: true, reasons: [], transition: null, commentRequired: false, derogable: false };

  const candidates = matchingTransitions(workflow, subject.state, to, typeKey);
  if (candidates.length === 0) {
    const from = subject.state ? labels[subject.state] ?? subject.state : '(aucun)';
    // Transition prévue pour d'autres types du workflow seulement : le dire (EC-11).
    const forOthers = matchingTransitions(workflow, subject.state, to).length > 0;
    return {
      allowed: false,
      reasons: [`Le passage de « ${from} » à « ${target.label} » n’est pas prévu ${forOthers ? 'pour ce type d’élément' : 'par les statuts du type'}.`],
      transition: null,
      commentRequired: false,
      derogable: false,
    };
  }
  // Plusieurs transitions peuvent mener au même état : une seule suffit.
  let firstFailure: string[] = [];
  let failed: TransitionDef | null = null;
  for (const t of candidates) {
    const r = evaluateAll(t.conditions, subject, { fields, stateLabels: labels, ...(linked ? { linked } : {}) });
    if (r.ok) return { allowed: true, reasons: [], transition: t, commentRequired: t.commentRequired ?? false, derogable: false };
    if (firstFailure.length === 0) {
      firstFailure = r.reasons;
      failed = t;
    }
  }
  const derogableTransition = candidates.find((t) => t.derogable) ?? null;
  return {
    allowed: false,
    reasons: firstFailure,
    transition: derogableTransition ?? failed,
    commentRequired: false,
    derogable: derogableTransition !== null,
  };
}

/** Champs que le statut d'arrivée rend obligatoires et qui manquent (D-595) ; ceux qui manquaient déjà ne bloquent pas le passage. */
export function newlyRequired(fields: readonly FieldDef[], before: ConditionSubject, after: ConditionSubject): string[] {
  const keys = (x: ConditionSubject) => missingRequired(fields, x.fields, x).map((i) => i.path!.slice('fields.'.length));
  const already = new Set(keys(before));
  return keys(after).filter((k) => !already.has(k));
}

/** Champs à demander pour ce passage (D-596) : ceux de la transition que le type possède, puis ceux que le statut d'arrivée exige. */
export function transitionAsks(t: TransitionDef | null, subject: ConditionSubject, to: string, fields: readonly FieldDef[]): NonNullable<TransitionOption['ask']> {
  const declared = (t?.ask ?? []).filter((a) => fields.some((f) => f.key === a.field)).map((a) => ({ field: a.field, required: a.required === true }));
  const required = newlyRequired(fields, subject, { ...subject, state: to }).filter((k) => !(t?.set ?? []).some((e) => e.field === k));
  return [
    ...declared.map((a) => (required.includes(a.field) ? { ...a, required: true } : a)),
    ...required.filter((k) => !declared.some((a) => a.field === k)).map((field) => ({ field, required: true })),
  ];
}

/** Passage bloqué seulement par des conditions qui lisent un champ demandé : la réponse peut les remplir (D-596). */
function answerable(candidates: readonly TransitionDef[], subject: ConditionSubject, ctx: Parameters<typeof evaluateAll>[2]): TransitionDef | null {
  return (
    candidates.find((t) => {
      const asked = new Set(t.ask?.map((a) => a.field));
      return asked.size > 0 && evaluateAll((t.conditions ?? []).filter((c) => !conditionFields(c).some((k) => asked.has(k))), subject, ctx).ok;
    }) ?? null
  );
}

/** Passage qui se fait d'un clic : permis, sans commentaire ni champ à demander. */
export const isDirectTransition = (o: TransitionOption): boolean => o.allowed && !o.commentRequired && !o.ask?.length;

/** Transitions présentées à l'utilisateur depuis l'état courant, autorisées ou non avec raisons. */
export function transitionOptions(workflow: WorkflowDef, subject: ConditionSubject, fields: FieldDef[] = [], typeKey?: string, linked?: LinkedResolver): TransitionOption[] {
  const options: TransitionOption[] = [];
  for (const state of workflow.states) {
    if (state.key === subject.state) continue;
    const declared = workflow.transitions ? matchingTransitions(workflow, subject.state, state.key, typeKey) : [];
    if (workflow.transitions && declared.length === 0) continue; // non prévu (pour ce type) : pas proposé
    const check = checkTransition(workflow, subject, state.key, fields, typeKey, linked);
    const open = check.allowed ? null : answerable(declared, subject, { fields, stateLabels: stateLabels(workflow), ...(linked ? { linked } : {}) });
    const ask = transitionAsks(open ?? check.transition, subject, state.key, fields);
    options.push({
      to: state.key,
      label: declared.find((t) => t.label)?.label ?? state.label,
      allowed: check.allowed || open !== null,
      commentRequired: check.commentRequired || declared.some((t) => t.commentRequired),
      reasons: open ? [] : check.reasons,
      derogable: open ? false : check.derogable,
      ...(ask.length ? { ask } : {}),
    });
  }
  return options;
}
