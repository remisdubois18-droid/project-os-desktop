/**
 * Règles de la copie de réunion pour un invité (R-48, mission 4 de K ; fichier nommé par la réponse C-1). Lot L0 :
 * intitulé neutre seulement ; la construction du document (`GuestMeetingDocument`) vient au lot L4.
 *
 * Q-21 (b) (`docs/coordination/reponses/REP-20261006-1347-R-48-Q21.md`) : l'intitulé neutre remplace le titre d'un point
 * repris d'un élément **seulement dans la liste des points** remise à l'invité ; le compte rendu et le brouillon sont
 * remis tels quels, titres compris.
 */

/** Intitulé neutre d'un point de l'ordre du jour repris d'un élément (choix réversible R-42 n° 9 de l'ADR-K11 v4). */
export function neutralAgendaTitle(position: number): string {
  return `Point ${position} — élément du projet`;
}

/** Titre d'un point tel que l'invité le lit dans la liste des points : neutre s'il vise un élément, sinon inchangé. */
export function guestAgendaTitle(point: { position: number; title: string; itemId: string | null }): string {
  return point.itemId ? neutralAgendaTitle(point.position) : point.title;
}
