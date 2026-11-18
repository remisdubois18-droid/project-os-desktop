/**
 * « À faire cette semaine » de « Mon travail » (UC-15, chantier MT-SEMAINE) : éléments non terminés dont l'échéance tombe dans la
 * fenêtre de la semaine de l'écran (aujourd'hui et les six jours suivants, jours civils — la même fenêtre que « Réunions de la
 * semaine »). Un élément déjà en retard (échéance avant aujourd'hui) n'y figure pas : la borne basse est aujourd'hui.
 * Réutilise `viewCardEntries` (éléments ouverts, date utile, tri) ; seuls les types qui portent un rôle « échéance » sont retenus,
 * pour ne pas confondre une date de réunion ou de début avec une échéance.
 */
import type { Item } from '../contracts/entities';
import type { MethodDefinition } from '../contracts/method';
import { viewCardEntries, type CockpitEntry } from './cockpit';

/** Éléments ouverts à échéance dans `[today, weekEnd]` (inclus), triés par échéance puis référence. */
export function dueThisWeek(def: MethodDefinition, items: Item[], today: string, weekEnd: string): CockpitEntry[] {
  const typeKeys = def.objectTypes.filter((t) => t.roles?.due).map((t) => t.key);
  if (typeKeys.length === 0) return [];
  return viewCardEntries(def, typeKeys, items, { limit: items.length }).entries.filter((e) => e.date !== null && e.date >= today && e.date <= weekEnd);
}
