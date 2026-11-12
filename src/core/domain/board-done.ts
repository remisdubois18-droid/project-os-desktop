/**
 * Case « Terminé » d'une carte du tableau Kanban (D3, UC-16, UC-37, UC-42) : fonctions pures, sans importation hors du noyau.
 * La marque est un **repère du tableau** (D-66) : aucune de ces fonctions ne lit une étape, une échéance ou un avancement, et
 * aucun calcul du projet ne les appelle. Elle n'existe que sur les cartes sans étapes (D-65) d'un type présent dans une vue
 * Kanban de la méthode. Les phrases sont en français clair ; aucune n'est tronquée (la référence seule, jamais le titre).
 */
import type { MethodDefinition } from '../contracts/method';
import { formatDateFr, isIsoDate, toIsoDate } from './dates';
import { findType } from './method-model';
import { plural } from './text';

export const DONE_NOT_ON_BOARD = 'Cette carte n’est sur aucun tableau de ce projet.';
export const DONE_ON_STEPS = 'Cette carte suit les statuts de la méthode : elle se termine en changeant de statut.';
export const DONE_DELETED = 'Cet élément est supprimé : restaurez-le avant de le marquer.';
/** Promesse faite à la personne (fiche de la carte) : vraie parce que l'essai de non-effet la prouve. */
export const DONE_NOTE = 'Repère sur le tableau : cela ne change ni le statut, ni l’avancement du projet.';

/** Une marque lue de la table du tableau : la carte et l'instant où elle a été cochée (valeur reçue, jamais lue par un calcul). */
export interface BoardDoneRecord {
  itemId: string;
  doneAt: string;
}

/** La carte peut-elle porter la case : type sans étapes **et** présent dans une vue Kanban de la méthode du projet. */
export function cardHasDoneBox(def: MethodDefinition, typeKey: string): boolean {
  const type = findType(def, typeKey);
  if (!type || type.workflow) return false;
  return def.views.some((v) => v.kind === 'kanban' && v.typeKeys.includes(typeKey));
}

/** Phrase du Journal : la référence, l'ancien et le nouvel état. */
export function doneSummary(ref: string, done: boolean): string {
  return done ? `${ref} : case « Terminé » cochée (non → oui)` : `${ref} : case « Terminé » décochée (oui → non)`;
}

/** Annonce de la zone d'état après le geste. */
export function doneAnnouncement(ref: string, done: boolean): string {
  return done ? `${ref} : marquée terminée.` : `${ref} : n’est plus marquée terminée.`;
}

/** Cartes terminées **de ce tableau** : l'intersection des marques lues et des cartes réellement affichées. */
export function markedOnBoard(rows: readonly BoardDoneRecord[], shownIds: Iterable<string>): Set<string> {
  const shown = new Set(shownIds);
  return new Set(rows.filter((r) => shown.has(r.itemId)).map((r) => r.itemId));
}

/** Cartes comptées pour la limite d'une colonne : les cartes terminées ne comptent pas. */
export function countedCards(columnItemIds: readonly string[], done: ReadonlySet<string>): number {
  return columnItemIds.filter((id) => !done.has(id)).length;
}

/** « dont 2 terminées » (vide sans carte terminée). */
export function columnDoneNote(n: number): string {
  return n > 0 ? `dont ${plural(n, 'terminée', 'terminées')}` : '';
}

/** « 2 cartes terminées sur 5 ». */
export function boardDoneSentence(done: number, total: number): string {
  return `${plural(done, 'carte terminée', 'cartes terminées')} sur ${total}`;
}

const STRICT_INSTANT = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-](\d{2}):(\d{2}))$/;

/** Forme ISO stricte d'un instant : `new Date` accepte « 12 » ou « Jan 1 2000 », l'écran ne les accepte pas. */
export function isStrictIsoInstant(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 40) return false;
  const m = STRICT_INSTANT.exec(value);
  if (!m || !isIsoDate(m[1])) return false;
  if (Number(m[2]) > 23 || Number(m[3]) > 59 || Number(m[4]) > 59) return false;
  if (m[7] !== undefined && (Number(m[7]) > 23 || Number(m[8]) > 59)) return false;
  return !Number.isNaN(new Date(value).getTime());
}

/** « Terminée le 12/10/2026 » (jour civil local de l'instant) ; instant illisible ou forgé : le mot « Terminée » seul. */
export function doneDateSentence(doneAt: string | null | undefined): string {
  if (!isStrictIsoInstant(doneAt)) return 'Terminée';
  const day = formatDateFr(toIsoDate(new Date(doneAt)));
  return day === '' ? 'Terminée' : `Terminée le ${day}`;
}
