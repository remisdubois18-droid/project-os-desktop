/** Phrases de l'annulation d'un déplacement (D-605). */
export const UNDO_MOVE = 'Annuler';
export const UNDO_HINT = 'Ctrl + Z annule le dernier déplacement.';
export const UNDO_GONE = 'Aucun déplacement à annuler.';
export const UNDO_CHANGED_SINCE = (ref: string): string => `${ref} a changé depuis : rien n’est annulé.`;
export const movedBack = (ref: string, column: string | null): string => (column ? `${ref} est revenue dans « ${column} ».` : `${ref} est revenue à sa place.`);
