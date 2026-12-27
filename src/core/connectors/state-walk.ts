/**
 * Changements de statut successifs d'une ligne importée : chaque étape passe par les mêmes décisions que `items.transition`, mises à
 * jour automatiques comprises (D-596). La première étape refusée arrête le parcours.
 */
import type { FieldValues } from '../contracts/entities';
import type { ObjectTypeDef, WorkflowDef } from '../contracts/method';
import type { LinkedResolver } from '../domain/conditions';
import { decideTransition } from '../domain/item-decisions';
import { findState } from '../domain/method-model';
import type { PassageWho } from '../domain/passage-who';
import { joinReasons } from '../domain/text';
import { checkTransition } from '../domain/workflow';

export interface StateWalk {
  workflow: WorkflowDef;
  type: ObjectTypeDef;
  title: string;
  from: string | null;
  path: readonly string[];
  fields: FieldValues;
  linked: LinkedResolver;
  /** Jour local ; absent : un passage qui écrit la date du jour est refusé avec sa raison. */
  today: string | undefined;
  /** Passages réservés (D-631) : jugés comme au moment d'écrire. */
  who?: PassageWho | undefined;
}

export function walkStates({ workflow, type, title, from, path, fields, linked, today, who }: StateWalk): { errors: string[]; fields: FieldValues } {
  const label = (k: string | null) => findState(workflow, k)?.label ?? k ?? '';
  // La règle de la méthode ne se contourne pas : la marche à suivre est dite.
  const way = from === workflow.initial ? 'Associez une colonne à chaque champ demandé, ou ce statut reçu à un autre statut.' : 'Remplissez ce qui manque dans la fiche, puis recommencez.';
  let state = from;
  let values = fields;
  for (const [i, step] of path.entries()) {
    // Dès le deuxième changement, la personne précédente est celle qui écrit (D-631).
    const judge: PassageWho | undefined = who && ((t) => who(t, i > 0));
    const check = checkTransition(workflow, { title, state, fields: values, category: findState(workflow, state)?.category ?? null }, step, type.fields, type.key, linked, judge);
    if (!check.allowed) return { errors: [`Passage de « ${label(state)} » à « ${label(step)} » impossible : ${joinReasons(check.reasons)} ${way}`], fields: values };
    // Champs demandés, mises à jour automatiques et contrôles du type : la décision du service, avec le commentaire de l'import.
    const decision = decideTransition({ workflow, type, item: { title, state, fields: values }, to: step, comment: 'Import', linked, today, me: 'Import', who: judge });
    if (!decision.allowed) return { errors: [`Passage à « ${label(step)} » impossible : ${joinReasons(decision.reasons)} ${way}`], fields: values };
    values = decision.values ?? values;
    state = step;
  }
  return { errors: [], fields: values };
}
