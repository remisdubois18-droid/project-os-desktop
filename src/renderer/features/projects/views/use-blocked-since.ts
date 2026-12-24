/**
 * Depuis quand une carte est bloquée (Frise, D-514) : date du dernier changement vers son statut actuel, lue dans l'historique du projet.
 * Une seule lecture par tableau, et seulement s'il a une carte bloquée. Historique non lu, ou changement plus ancien que la lecture :
 * la carte dit « Bloquée », sans durée. Un passage annulé ne compte pas (D-605).
 */
import type { HistoryEvent, Item } from '../../../../core/contracts/entities';
import { dayNumber, toIsoDate } from '../../../../core/domain/dates';
import { withoutUndoneMoves } from '../../../../core/domain/undone-moves';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';

const HISTORY_READ = 1000;

/** Jours depuis l'entrée dans le statut actuel, par élément ; absent : on ne sait pas. */
export function daysInState(items: readonly Pick<Item, 'id' | 'state'>[], events: readonly HistoryEvent[], today: string): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  const states = new Map(items.map((i) => [i.id, i.state]));
  const seen = new Set<string>();
  for (const ev of withoutUndoneMoves(events).sort((a, b) => b.seq - a.seq)) {
    if (ev.action !== 'transitioned' || !states.has(ev.entityId) || seen.has(ev.entityId)) continue;
    seen.add(ev.entityId);
    if (ev.changes[0]?.after === states.get(ev.entityId)) out.set(ev.entityId, Math.max(0, dayNumber(today) - dayNumber(toIsoDate(new Date(ev.at)))));
  }
  return out;
}

/** Motif écrit au passage dans le statut actuel, s'il y en a un, et depuis combien de jours. */
export function blockedReason(item: Pick<Item, 'id' | 'state'>, events: readonly HistoryEvent[], today: string): { text: string | null; at: string | null; days: number | null } {
  const last = withoutUndoneMoves(events.filter((e) => e.action === 'transitioned' && e.entityId === item.id)).sort((a, b) => b.seq - a.seq)[0];
  if (!last || last.changes[0]?.after !== item.state) return { text: null, at: null, days: null };
  const data = last.data as { comment?: string; derogation?: { reason: string } } | null;
  return { text: data?.comment ?? data?.derogation?.reason ?? null, at: last.at, days: daysInState([item], events, today).get(item.id) ?? null };
}

export function useBlockedSince(projectId: string, blocked: readonly Item[], skip: boolean): ReadonlyMap<string, number> {
  const active = !skip && blocked.length > 0;
  const events = useQuery<HistoryEvent[]>(
    () => (active ? call('history.list', { projectId, kinds: ['item'], limit: HISTORY_READ }) : Promise.resolve([])),
    [projectId, active],
    (n) => active && n.some((x) => x.entityKind === 'item' && x.projectId === projectId && x.action === 'transitioned'),
  ).data;
  return daysInState(blocked, events ?? [], toIsoDate(new Date()));
}
