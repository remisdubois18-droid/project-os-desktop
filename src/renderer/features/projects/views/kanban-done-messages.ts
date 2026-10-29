/**
 * Textes de la case « Terminé » du tableau Kanban (D3) : français clair, sans jargon interne ; aucune troncature (la référence
 * et le titre sont cités en entier). Les phrases du Journal et de l'annonce viennent du noyau (`board-done.ts`). La case est un
 * simple repère du tableau : elle ne change ni l'étape, ni l'avancement du projet.
 */
export const DONE_BOX_LABEL = 'Terminé';
/** Titre de la section de la fiche. */
export const DONE_NOTE_TITLE = 'Terminé';
/** Nom accessible de la case : le mot visible d'abord, puis la carte en entier. */
export const doneBoxName = (ref: string, title: string): string => `Terminé : ${ref} — ${title}`;
/** Écriture refusée ou perdue : la case est revenue à son état réel, la phrase le dit près de la case et à la zone d'état. */
export const doneFailed = (ref: string, message: string): string => `${ref} : la case n’a pas été enregistrée. ${message}`;
/** La carte a disparu du tableau (retirée par un autre poste) pendant que sa case avait le focus. */
export const doneCardGone = (ref: string): string => `${ref} n’est plus sur ce tableau : le focus est revenu au bouton « Filtrer ».`;
