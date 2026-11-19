/**
 * Aide du Studio « Type Jalon » (chantier BAO-26, étape 2 ; UC-09, UC-15, UC-16). Fonction pure : elle rend un brouillon
 * complet modifié, sans rien enregistrer ; le Studio l'applique comme une modification ordinaire.
 *
 * Ajoute au brouillon un type de trait `milestone` (trait réservé « jalons », `method.ts`) : un titre, un champ date de rôle
 * `date`, un responsable facultatif (rôle `assignee`), et un workflow propre à deux états « Prévu » (à faire) et « Atteint »
 * (terminé). Les vues choisies (`viewKeys`) reçoivent le type. Rien ne change pour les jalons d'étape (UC-20) : ce type est
 * un élément ponctuel du projet, sans prérequis ni décision.
 */
import type { MethodDefinition, ObjectTypeDef, WorkflowDef } from '../contracts/method';
import { validateMethodDefinition } from '../domain/method-validation';
import { uniqueFieldKey, uniqueKey, uniqueRefPrefix } from '../studio/editing';

export const MILESTONE_TYPE_LABEL = 'Jalon';
export const MILESTONE_TYPE_PLURAL = 'Jalons';
export const MILESTONE_STATES = { planned: 'Prévu', reached: 'Atteint' } as const;

/** Ce qu'il faut savoir avant d'ajouter le type (montré dans l'aide et repris au guide). */
export const MILESTONE_TYPE_NOTE =
  'Un jalon est rappelé dans le groupe « Jalons » des rappels quand sa date approche ou est dépassée ; il ne figure ni parmi les échéances proches, ni parmi les rappels des cartes du Kanban. Le tableau de bord montre le prochain jalon prévu.';

export interface MilestoneTypeKeys {
  type: string;
  workflow: string;
  date: string;
  assignee: string;
}

export interface MilestoneTypeResult {
  definition: MethodDefinition | null;
  issues: string[];
  keys: MilestoneTypeKeys | null;
}

/** Vues qui peuvent recevoir le type et celles proposées cochées (frise et calendrier). */
export function milestoneViewChoices(draft: MethodDefinition): { key: string; label: string; suggested: boolean }[] {
  return draft.views.map((v) => ({ key: v.key, label: v.label, suggested: v.kind === 'timeline' || v.kind === 'calendar' }));
}

/** Ajoute un type « Jalon » au brouillon ; `viewKeys` : vues qui montreront ce type (clés inconnues ignorées). */
export function addMilestoneType(draft: MethodDefinition, viewKeys: readonly string[] = []): MilestoneTypeResult {
  const workflow: WorkflowDef = {
    key: uniqueKey('jalon', draft.workflows.map((w) => w.key)),
    label: MILESTONE_TYPE_PLURAL,
    initial: 'prevu',
    states: [
      { key: 'prevu', label: MILESTONE_STATES.planned, category: 'todo' },
      { key: 'atteint', label: MILESTONE_STATES.reached, category: 'done' },
    ],
  };
  const date = uniqueFieldKey('Date', []);
  const assignee = uniqueFieldKey('Responsable', [{ key: date, label: 'Date', type: 'date' }]);
  const type: ObjectTypeDef = {
    key: uniqueKey('jalon', draft.objectTypes.map((t) => t.key)),
    label: MILESTONE_TYPE_LABEL,
    pluralLabel: MILESTONE_TYPE_PLURAL,
    description: 'Point de repère daté du projet (date ponctuelle), distinct des jalons d’étape.',
    refPrefix: uniqueRefPrefix(MILESTONE_TYPE_LABEL, draft.objectTypes.map((t) => t.refPrefix)),
    traits: ['milestone'],
    workflow: workflow.key,
    fields: [
      { key: date, label: 'Date', type: 'date' },
      { key: assignee, label: 'Responsable', type: 'person' },
    ],
    roles: { date, assignee },
  };
  const wanted = new Set(viewKeys);
  const next: MethodDefinition = {
    ...draft,
    workflows: [...draft.workflows, workflow],
    objectTypes: [...draft.objectTypes, type],
    views: draft.views.map((v) => (wanted.has(v.key) && !v.typeKeys.includes(type.key) ? { ...v, typeKeys: [...v.typeKeys, type.key] } : v)),
  };
  const before = new Set(validateMethodDefinition(draft).issues.map((i) => `${i.path}|${i.message}`));
  const fresh = validateMethodDefinition(next).issues.filter((i) => !before.has(`${i.path}|${i.message}`));
  return fresh.length
    ? { definition: null, issues: fresh.map((i) => i.message), keys: null }
    : { definition: next, issues: [], keys: { type: type.key, workflow: workflow.key, date, assignee } };
}
