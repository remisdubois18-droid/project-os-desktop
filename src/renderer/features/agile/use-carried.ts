/**
 * Ce que les sprints terminés ont laissé à leur clôture (D-710), et ce qui est entré en cours de route dans un sprint ou une version (D-1066),
 * lus une seule fois dans l'historique, depuis le début du plus ancien sprint terminé, ou à défaut du plus ancien en cours. Rien n'est lu sans l'un ni l'autre, ni sur
 * une copie partielle, qui n'a pas tout l'historique.
 */
import { localDay } from '../../../core/domain/dates';
import { useMemo } from 'react';
import type { BurndownEvent } from '../../../core/agile/burndown';
import { carriedOver, type CarriedItem } from '../../../core/agile/carried';
import type { AgileConfig } from '../../../core/agile/config';
import type { Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType, roleDate, stateCategory } from '../../../core/domain/method-model';
import { call } from '../../api/client';
import { useQuery, type QueryState } from '../../api/hooks';
import { burndownRefresh, loadItemEvents } from './burndown-load';

/**
 * Premier jour utile : le début du plus ancien sprint terminé, ou sa création s'il n'a pas de date ; sans sprint terminé, du plus ancien en cours.
 * Un sprint en cours ne recule jamais la lecture dont les sprints terminés ont besoin. `null` : aucun sprint commencé.
 */
export function firstUsefulDay(def: MethodDefinition, config: AgileConfig, items: readonly Item[]): string | null {
  const type = findType(def, config.sprintType);
  const daysOf = (category: 'done' | 'active') => items.filter((i) => i.typeKey === config.sprintType && stateCategory(def, i.typeKey, i.state) === category).map((i) => roleDate(type, i.fields, 'start') ?? localDay(i.createdAt));
  const closed = daysOf('done');
  const days = closed.length > 0 ? closed : daysOf('active');
  return days.length > 0 ? days.reduce((a, b) => (a < b ? a : b)) : null;
}

export function useCarried(projectId: string, copy: boolean, def: MethodDefinition, config: AgileConfig | null, items: readonly Item[]): { carried: Map<string, CarriedItem[]> | undefined; events: readonly BurndownEvent[] | null; since: string | null; tooLong: boolean; query: QueryState<unknown> } {
  const since = useMemo(() => (config && !copy ? firstUsefulDay(def, config, items) : null), [def, config, copy, items]);
  const query = useQuery(() => (since === null ? Promise.resolve(null) : loadItemEvents(projectId, since, (params) => call('history.list', params))), [projectId, since], burndownRefresh(projectId));
  const events = since === null || query.data === 'too-long' ? null : (query.data ?? null);
  const carried = useMemo(() => (config && events ? carriedOver(def, config, items, events) : undefined), [def, config, items, events]);
  return { carried, events, since, tooLong: query.data === 'too-long', query };
}
