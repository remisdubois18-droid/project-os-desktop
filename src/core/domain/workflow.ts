/**
 * Moteur de workflow déclaratif (UC-10) : une transition est autorisée si elle est déclarée
 * (ou si le workflow est libre) et si toutes ses conditions sont vraies. Sinon, les raisons
 * du blocage sont retournées pour être présentées à l'utilisateur.
 */
import type { FieldDef, TransitionDef, WorkflowDef } from '../contracts/method';
import type { TransitionOption } from '../contracts/entities';
import { evaluateAll, type ConditionSubject } from './conditions';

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

function matchingTransitions(workflow: WorkflowDef, from: string | null, to: string): TransitionDef[] {
  return (workflow.transitions ?? []).filter(
    (t) => t.to === to && (t.from === '*' || (from !== null && t.from.includes(from))),
  );
}

export function checkTransition(
  workflow: WorkflowDef,
  subject: ConditionSubject,
  to: string,
  fields: FieldDef[] = [],
): TransitionCheck {
  const labels = stateLabels(workflow);
  const target = workflow.states.find((s) => s.key === to);
  if (!target) return { allowed: false, reasons: [`État inconnu : ${to}.`], transition: null, commentRequired: false, derogable: false };
  if (subject.state === to) {
    return { allowed: false, reasons: [`L’objet est déjà à l’état « ${target.label} ».`], transition: null, commentRequired: false, derogable: false };
  }
  if (!workflow.transitions) return { allowed: true, reasons: [], transition: null, commentRequired: false, derogable: false };

  const candidates = matchingTransitions(workflow, subject.state, to);
  if (candidates.length === 0) {
    const from = subject.state ? labels[subject.state] ?? subject.state : '(aucun)';
    return {
      allowed: false,
      reasons: [`Le passage de « ${from} » à « ${target.label} » n’est pas prévu par le workflow.`],
      transition: null,
      commentRequired: false,
      derogable: false,
    };
  }
  // Plusieurs transitions peuvent mener au même état : une seule suffit.
  let firstFailure: string[] = [];
  let failed: TransitionDef | null = null;
  for (const t of candidates) {
    const r = evaluateAll(t.conditions, subject, { fields, stateLabels: labels });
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

/** Transitions présentées à l'utilisateur depuis l'état courant, autorisées ou non avec raisons. */
export function transitionOptions(workflow: WorkflowDef, subject: ConditionSubject, fields: FieldDef[] = []): TransitionOption[] {
  const options: TransitionOption[] = [];
  for (const state of workflow.states) {
    if (state.key === subject.state) continue;
    const declared = workflow.transitions ? matchingTransitions(workflow, subject.state, state.key) : [];
    if (workflow.transitions && declared.length === 0) continue; // non prévu : pas proposé
    const check = checkTransition(workflow, subject, state.key, fields);
    options.push({
      to: state.key,
      label: declared.find((t) => t.label)?.label ?? state.label,
      allowed: check.allowed,
      commentRequired: check.commentRequired || declared.some((t) => t.commentRequired),
      reasons: check.reasons,
      derogable: check.derogable,
    });
  }
  return options;
}
