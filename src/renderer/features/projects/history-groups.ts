/**
 * Historique lisible quand chaque champ s'enregistre seul (D-478) : une série de modifications du même élément, par la même personne et
 * proches dans le temps, se lit sur une ligne (première valeur → dernière valeur de chaque champ) ; le détail reste à un clic. Affichage
 * seulement : le journal enregistré ne change pas, aucun événement n'est retiré. Fonctions pures.
 */
import type { HistoryEvent } from '../../../core/contracts/entities';
import { isPurgedEventData } from '../../../core/trash';
import { isMeetingText } from './past-texts';

/** Écart le plus long entre deux modifications d'une même série. */
export const SERIES_GAP_MS = 10 * 60_000;

export interface HistorySeries {
  /** Événements de la série, dans l'ordre de la liste (le plus récent d'abord). */
  events: HistoryEvent[];
  /** Ligne à montrer : l'événement seul, ou la série réunie en une modification. */
  shown: HistoryEvent;
  /** Champs changés puis remis à leur valeur de départ : ils n'apparaissent pas dans `shown.changes`. */
  backToStart: string[];
}

/** Modification simple des champs d'un élément : pas de geste d'un module (résumé), de lot, ni de parent ; contenu encore lisible. */
function plain(ev: HistoryEvent): boolean {
  const summary = (ev.data as { summary?: unknown } | null)?.summary;
  if (isPurgedEventData(ev.data) || ev.changes.length === 0) return false;
  return ev.entityKind === 'item' && ev.action === 'updated' && !ev.correlationId && !summary && ev.changes.every((c) => c.field !== 'parentId');
}

/** Un seul texte de réunion, enregistré seul pendant la frappe (D-1071) : le résumé est le même d'une fois à l'autre. */
const typedText = (ev: HistoryEvent): string | null => (ev.entityKind === 'meeting' && ev.changes.length === 1 && !ev.correlationId && !isPurgedEventData(ev.data) && isMeetingText(ev.changes[0]!.field) ? ev.changes[0]!.field : null);
const goTogether = (a: HistoryEvent, b: HistoryEvent): boolean => (plain(a) && plain(b)) || (typedText(a) !== null && typedText(a) === typedText(b));

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

function reunite(events: HistoryEvent[]): HistorySeries {
  const latest = events[0]!;
  if (events.length === 1) return { events, shown: latest, backToStart: [] };
  const net = new Map<string, { field: string; before: unknown; after: unknown }>();
  for (const ev of [...events].reverse()) {
    for (const c of ev.changes) net.set(c.field, { field: c.field, before: net.has(c.field) ? net.get(c.field)!.before : c.before, after: c.after });
  }
  const all = [...net.values()];
  return {
    events,
    shown: { ...latest, changes: all.filter((c) => !same(c.before, c.after)) as HistoryEvent['changes'] },
    backToStart: all.filter((c) => same(c.before, c.after)).map((c) => c.field),
  };
}

/** Regroupe les événements voisins (liste du plus récent au plus ancien). */
export function historySeries(events: readonly HistoryEvent[]): HistorySeries[] {
  const groups: HistoryEvent[][] = [];
  for (const ev of events) {
    const group = groups.at(-1);
    const previous = group?.at(-1);
    const follows =
      previous !== undefined && goTogether(previous, ev) && previous.entityId === ev.entityId && previous.actorId === ev.actorId && previous.actorName === ev.actorName && Date.parse(previous.at) - Date.parse(ev.at) <= SERIES_GAP_MS;
    if (follows) group!.push(ev);
    else groups.push([ev]);
  }
  return groups.map(reunite);
}
