/** Phrases de l'annulation d'un déplacement (D-605). */
import { plural } from '../../../components/text';

export const UNDO_MOVE = 'Annuler';
export const UNDO_HINT = 'Ctrl + Z annule le dernier déplacement.';
export const UNDO_GONE = 'Aucun déplacement à annuler.';
/** Projet clôturé ou droit retiré depuis le geste. */
export const UNDO_LOCKED = 'Le tableau est en lecture seule : rien n’est annulé.';
export const UNDO_CHANGED_SINCE = (ref: string): string => `${ref} a changé depuis : rien n’est annulé.`;
/** Déplacement de plusieurs cartes : ce qui est revenu, puis ce qui a changé depuis et n'est pas touché. */
export const groupBack = ({ back, changed }: { back: number; changed: number }): string =>
  back === 0
    ? `${changed > 1 ? 'Les cartes ont' : 'La carte a'} changé depuis : rien n’est annulé.`
    : `${plural(back, 'carte est revenue à sa place', 'cartes sont revenues à leur place')}.${changed > 0 ? ` ${plural(changed, 'carte a changé depuis et reste où elle est', 'cartes ont changé depuis et restent où elles sont')}.` : ''}`;
export const movedBack = (ref: string, column: string | null): string => (column ? `${ref} est revenue dans « ${column} ».` : `${ref} est revenue à sa place.`);
