/**
 * Condition d'une vue réglée par la méthode (D-597) : appliquée à l'ouverture, levée d'un clic pour la session. Elle cache des éléments sur
 * cet écran seulement : aucune écriture, aucun nombre du projet changé.
 */
import { useState } from 'react';
import type { FieldValue, Item } from '../../../../core/contracts/entities';
import type { ViewDef } from '../../../../core/contracts/method';
import { readsState, startFields, viewFields, viewShows, viewStates } from '../../../../core/domain/view-start';
import { describeCondition } from '../../../../core/studio/condition-builder';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { conditionLifted, liftCondition } from '../projectNavAdapter';
import type { FilterCard } from './kanban-filter';

/** Ce que la barre du filtre dit de la condition. */
export interface ViewConditionInfo {
  text: string;
  /** Éléments que la condition cache, ou cacherait. */
  hidden: number;
  /** Faux : la personne a tout montré. */
  on: boolean;
  setOn: (on: boolean) => void;
}

export interface ViewCondition {
  info: ViewConditionInfo | null;
  /** Absent : rien n'est caché. */
  onlyIf?: (card: FilterCard) => boolean;
}

export function useViewCondition(ctx: ProjectContext, view: ViewDef, items: readonly Item[]): ViewCondition {
  const [, setTick] = useState(0);
  const def = ctx.method.definition;
  const c = view.showWhen;
  // Une copie partielle ne porte pas les statuts : une condition sur le statut y cacherait tout.
  if (!c || (isCopy(ctx.project) && readsState(c))) return { info: null };
  const on = !conditionLifted(ctx.project.id, view.key);
  const shows = (card: FilterCard) => !('fields' in card) || viewShows(def, view, card as Item);
  const info: ViewConditionInfo = {
    text: describeCondition(c, { fields: viewFields(def, view), stateLabels: Object.fromEntries(viewStates(def, view).map((s) => [s.key, s.label])) }),
    hidden: items.filter((i) => !shows(i)).length,
    on,
    setOn: (next) => {
      liftCondition(ctx.project.id, view.key, !next);
      setTick((t) => t + 1);
    },
  };
  return on ? { info, onlyIf: shows } : { info };
}

/** Valeurs d'un élément créé depuis la vue pour qu'il y reste visible ; rien si la personne a tout montré. */
export const viewStartFields = (ctx: Pick<ProjectContext, 'project' | 'method'>, view: ViewDef, typeKey: string): Record<string, FieldValue> =>
  conditionLifted(ctx.project.id, view.key) ? {} : startFields(ctx.method.definition, view, typeKey);
