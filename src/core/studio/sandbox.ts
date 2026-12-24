/**
 * Simulateur interactif (UC-12) : un objet d'exemple, dont on renseigne l'état et les champs,
 * et les transitions que le moteur du noyau autoriserait ou bloquerait, avec les raisons.
 * Aucune écriture : le calcul réutilise exactement `transitionOptions` (moteur de workflow).
 */
import type { FieldValues, TransitionOption } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
import { applyFieldPatch, missingRequired } from '../domain/fields';
import { dependentIssues } from '../domain/field-rules';
import { findType, findWorkflow } from '../domain/method-model';
import { transitionOptions } from '../domain/workflow';

export interface SandboxSample {
  typeKey: string;
  state: string | null;
  title: string;
  /** Valeurs saisies (brutes) : normalisées comme lors d'un enregistrement réel. */
  fields: Record<string, unknown>;
}

export interface SandboxTarget {
  to: string;
  label: string;
  /** `allowed` : autorisée ; `blocked` : prévue mais conditions non remplies ; `undeclared` : non prévue. */
  status: 'allowed' | 'blocked' | 'undeclared';
  commentRequired: boolean;
  reasons: string[];
}

export interface SandboxResult {
  /** Problèmes de saisie de l'objet d'exemple (valeur invalide, champ obligatoire vide). */
  issues: Issue[];
  targets: SandboxTarget[];
  /** Vrai si le type n'a pas de workflow (aucune transition à simuler). */
  noWorkflow: boolean;
}

export function runSandbox(def: MethodDefinition, sample: SandboxSample): SandboxResult {
  const type = findType(def, sample.typeKey);
  if (!type) return { issues: [{ message: `Type inconnu : ${sample.typeKey}.` }], targets: [], noWorkflow: true };
  const patch = applyFieldPatch(type.fields, {}, sample.fields);
  const values: FieldValues = patch.values;
  const workflow = findWorkflow(def, type.key);
  const context = { title: sample.title, state: sample.state ?? workflow?.initial ?? null };
  const issues = [...patch.issues, ...missingRequired(type.fields, values, context), ...dependentIssues(type.fields, values, Object.keys(sample.fields))];
  if (!workflow) return { issues, targets: [], noWorkflow: true };
  const state = sample.state ?? workflow.initial;
  const options: TransitionOption[] = transitionOptions(workflow, { title: sample.title, state, fields: values }, type.fields, type.key);
  const targets: SandboxTarget[] = workflow.states
    .filter((s) => s.key !== state)
    .map((s) => {
      const o = options.find((x) => x.to === s.key);
      if (!o) {
        return { to: s.key, label: s.label, status: 'undeclared', commentRequired: false, reasons: ['Transition non prévue par les statuts.'] };
      }
      return { to: s.key, label: o.label, status: o.allowed ? 'allowed' : 'blocked', commentRequired: o.commentRequired, reasons: o.reasons };
    });
  return { issues, targets, noWorkflow: false };
}
