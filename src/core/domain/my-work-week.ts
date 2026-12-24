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
import { findType, roleDate } from './method-model';
import { dueDate, isFreeCard, isSetAside, type BoardMarks } from './work-due';

/**
 * Éléments ouverts à échéance dans `[today, weekEnd]` (inclus), triés par échéance puis référence. `viewCardEntries` donne les
 * éléments ouverts triés, mais sa date d'affichage retombe sur le début quand l'échéance manque : la fenêtre est donc lue sur le
 * seul rôle « échéance » (comme « En retard », `computeCockpit`). Pour un élément retenu, la date d'affichage EST l'échéance (le
 * rôle « échéance » passe en premier), donc l'ordre reçu reste juste.
 */
export function dueThisWeek(def: MethodDefinition, items: Item[], today: string, weekEnd: string): CockpitEntry[] {
  // Définition partielle (méthode réduite, double d'essai) : aucun type, donc rien à montrer, sans planter le chargement.
  const typeKeys = (def.objectTypes ?? []).filter((t) => t.roles?.due).map((t) => t.key);
  if (typeKeys.length === 0) return [];
  const byId = new Map(items.map((i) => [i.id, i]));
  return viewCardEntries(def, typeKeys, items, { limit: items.length }).entries.filter((e) => {
    const item = byId.get(e.id);
    const due = item ? roleDate(findType(def, item.typeKey), item.fields, 'due') : null;
    return due !== null && due >= today && due <= weekEnd;
  });
}

/**
 * « Tous mes éléments ouverts » de « Mon travail » (constat UX-N11, D-422) : tous les éléments ouverts des types qui portent un rôle
 * « échéance », quelle que soit leur date (en retard, à venir, sans échéance), dans l'ordre de `viewCardEntries` (date utile puis
 * référence). Mêmes types que « À faire cette semaine » : ce sont les éléments de travail datés par la méthode.
 */
export function openWithDue(def: MethodDefinition, items: Item[]): CockpitEntry[] {
  const typeKeys = (def.objectTypes ?? []).filter((t) => t.roles?.due).map((t) => t.key);
  if (typeKeys.length === 0) return [];
  return viewCardEntries(def, typeKeys, items, { limit: items.length }).entries;
}

/**
 * Cartes ouvertes d'un tableau sans statuts, avec leur échéance (`null` sans date), par date puis référence. Elles entrent dans les listes de
 * la personne ; les nombres du projet ne les comptent pas (D-69).
 */
export function openFreeCards(def: MethodDefinition, items: Item[], marks: BoardMarks): CockpitEntry[] {
  const typeKeys = (def.objectTypes ?? []).filter((t) => isFreeCard(def, t.key)).map((t) => t.key);
  const open = items.filter((i) => typeKeys.includes(i.typeKey) && !isSetAside(def, i, marks));
  const due = new Map(open.map((i) => [i.id, dueDate(def, i)]));
  return viewCardEntries(def, typeKeys, open, { limit: open.length })
    .entries.map((e) => ({ ...e, date: due.get(e.id) ?? null }))
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));
}
