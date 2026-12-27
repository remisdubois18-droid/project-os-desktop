/**
 * Ce que les sprints terminés ont laissé à leur clôture (D-710), lu dans l'historique depuis le début du plus ancien. Rien n'est lu sans sprint
 * terminé, ni sur une copie partielle, qui n'a pas tout l'historique.
 */
import { useMemo } from 'react';
import { carriedOver, type CarriedItem } from '../../../core/agile/carried';
import type { AgileConfig } from '../../../core/agile/config';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType, roleDate, stateCategory } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { burndownRefresh, loadItemEvents } from './burndown-load';

/** Premier jour utile : le début du plus ancien sprint terminé, ou sa création s'il n'a pas de date. `null` : aucun sprint terminé. */
export function firstClosedDay(def: MethodDefinition, config: AgileConfig, items: readonly Item[]): string | null {
  const type = findType(def, config.sprintType);
  const days = items.filter((i) => i.typeKey === config.sprintType && stateCategory(def, i.typeKey, i.state) === 'done').map((i) => roleDate(type, i.fields, 'start') ?? i.createdAt.slice(0, 10));
  return days.length > 0 ? days.reduce((a, b) => (a < b ? a : b)) : null;
}

export function useCarried(projectId: string, copy: boolean, def: MethodDefinition, config: AgileConfig | null, items: readonly Item[]): { carried: Map<string, CarriedItem[]> | undefined; tooLong: boolean; query: QueryState<unknown> } {
  const since = useMemo(() => (config && !copy ? firstClosedDay(def, config, items) : null), [def, config, copy, items]);
  const query = useQuery(() => (since === null ? Promise.resolve(null) : loadItemEvents(projectId, since, (params) => call('history.list', params))), [projectId, since], burndownRefresh(projectId));
  const events = since === null || query.data === 'too-long' ? null : query.data;
  const carried = useMemo(() => (config && events ? carriedOver(def, config, items, events) : undefined), [def, config, items, events]);
  return { carried, tooLong: query.data === 'too-long', query };
}
