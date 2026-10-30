/**
 * Filtre commun des vues d'un projet (TL3, UC-16 ; D-66, D-84) : un seul état par projet, gardé dans la mémoire de l'écran
 * (`projectNavAdapter.ts`) tant que l'application reste ouverte et que la personne reste dans le projet, sous le même compte.
 * Il ne change aucune donnée, n'envoie rien, n'écrit rien, et n'entre dans aucun nombre du projet.
 *
 * `computeFilterContext` (pur) construit ce que le filtre lit d'un élément, **à un seul endroit** : le retard est celui du
 * tableau (échéance du noyau, plus l'échéance dépassée d'une carte sans étapes de TL1), la marque « Terminé » n'est lue que si elle
 * est lisible (sinon « terminé » ne masque rien), la personne de l'écran vient de `use-current-person.ts`.
 */
import { useEffect, useRef, useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { cardHasDoneBox, markedOnBoard, type BoardDoneRecord } from '../../../../core/domain/board-done';
import { cardDatePassedIds } from '../../../../core/domain/card-dates';
import { toIsoDate } from '../../../../core/domain/dates';
import { overdueIds } from '../../../components/overdue';
import { rememberFilter, rememberedFilter } from '../projectNavAdapter';
import { EMPTY_FILTER, isFilterActive, makeFilterEnv, pruneLabelIds, type FilterEnv, type KanbanFilter } from './kanban-filter';
import { useCurrentPerson } from './use-current-person';

export interface FilterContext {
  /** Retard du noyau (`overdueIds`) : celui que les cartes marquent. */
  late: ReadonlySet<string>;
  /** Échéance dépassée d'une carte sans étapes (TL1) : une indication du tableau, jamais un retard du projet. */
  datePassed: ReadonlySet<string>;
  /** « En retard » du filtre : `late` ∪ `datePassed`, le même pour toutes les vues. */
  lateOnBoard: ReadonlySet<string>;
  /** Cartes terminées parmi celles qui portent la case dans CETTE vue ; vide si la marque n'est pas lue. */
  doneIds: ReadonlySet<string>;
  /** Cartes de la vue qui peuvent porter la marque. */
  boxCards: number;
  env: FilterEnv;
}

export interface FilterContextArgs {
  def: MethodDefinition;
  /** Éléments de la vue. */
  items: readonly Item[];
  /** Tous les éléments du projet (le retard du noyau se calcule sur eux). */
  allItems: readonly Item[];
  assignments: readonly { itemId: string; labelId: string }[];
  today: string;
  me: string | null;
  doneRows: readonly BoardDoneRecord[];
  /** Le compte ne lit pas la marque (ou copie partielle). */
  doneLimited: boolean;
  /** La marque est chargée. */
  doneReady: boolean;
}

export function computeFilterContext(a: FilterContextArgs): FilterContext {
  const late = overdueIds(a.def, a.allItems as Item[], a.today);
  const withBox = a.items.filter((i) => cardHasDoneBox(a.def, i.typeKey));
  const doneReadable = !a.doneLimited && a.doneReady;
  const doneIds: ReadonlySet<string> = a.doneLimited ? new Set<string>() : markedOnBoard(a.doneRows, withBox.map((i) => i.id));
  const datePassed = cardDatePassedIds(a.def, a.items, a.today, doneIds, doneReadable, late);
  const lateOnBoard: ReadonlySet<string> = datePassed.size === 0 ? late : new Set([...late, ...datePassed]);
  const env: FilterEnv = makeFilterEnv({ def: a.def, items: a.allItems, assignments: a.assignments, late: lateOnBoard, today: a.today, me: a.me });
  // « Terminé » ne masque rien quand la marque n'est pas lisible ici (refusée, en chargement, ou aucun type de la vue ne la porte).
  if (doneReadable && withBox.length > 0) env.doneIds = doneIds;
  return { late, datePassed, lateOnBoard, doneIds, boxCards: withBox.length, env };
}

export interface SharedFilter {
  /** Filtre en vigueur (étiquettes disparues retirées). */
  filter: KanbanFilter;
  setFilter: (next: KanbanFilter) => void;
  clear: () => void;
  active: boolean;
  /** Étiquettes retirées du filtre parce qu'elles n'existent plus (pour l'annonce). */
  removedLabelIds: string[];
  /** Personne de l'écran (« Mes cartes ») ; `null` : inconnue. */
  me: string | null;
}

/**
 * État du filtre du projet. `knownLabelIds` : les étiquettes qui existent (`null` : non lues, le filtre est laissé tel quel).
 * Le compte est lu une fois ; tant qu'il n'est pas lu, le filtre est vide.
 */
export function useSharedFilter(projectId: string, knownLabelIds: readonly string[] | null): SharedFilter {
  const scope = useCurrentPerson();
  const [, setTick] = useState(0);
  const key = scope.accountKey;
  const stored = rememberedFilter(projectId, key);
  const { filter, removed } = pruneLabelIds(stored, knownLabelIds);
  const setFilter = (next: KanbanFilter) => {
    rememberFilter(projectId, key, next);
    setTick((t) => t + 1);
  };
  const removedKey = removed.join(',');
  const latest = useRef({ filter, setFilter });
  latest.current = { filter, setFilter };
  useEffect(() => {
    if (removedKey !== '') latest.current.setFilter(latest.current.filter);
  }, [removedKey]);
  return { filter, setFilter, clear: () => setFilter(EMPTY_FILTER), active: isFilterActive(filter), removedLabelIds: removed, me: scope.me };
}
