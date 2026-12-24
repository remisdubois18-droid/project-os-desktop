/** Textes du tableau Kanban (D1A) : français clair, sans jargon interne ; fonctions pures, essayées sans écran. */
import type { KeyEdge } from './kanban-order';

export const KEYBOARD_HINT = 'Au clavier : les flèches passent d’une carte à l’autre, Alt + flèches déplace la carte.';
export const LANES_HINT = 'Alt + Maj + haut ou bas change la carte de ligne.';
export const CARD_KEYS_HINT = 'Sur une carte : e modifie, d déplace, l ouvre les étiquettes.';

export function announcePosition(ref: string, position: number, total: number, column: string): string {
  return `${ref} est maintenant en position ${position} sur ${total} dans « ${column} ».`;
}

export function announceEdge(edge: KeyEdge, ref: string, column: string): string {
  switch (edge) {
    case 'first':
      return `${ref} est déjà la première carte de « ${column} ».`;
    case 'last':
      return `${ref} est déjà la dernière carte de « ${column} ».`;
    case 'left':
      return `${ref} est déjà dans la première colonne.`;
    case 'right':
      return `${ref} est déjà dans la dernière colonne.`;
  }
}

/* ------------------------------------------------------------------------------------------------ Ajout rapide */
export const QUICK_ADD_OPEN = '+ Ajouter une carte';
export const QUICK_ADD_FIELD = 'Titre de la carte';
export const QUICK_ADD_SUBMIT = 'Ajouter';
export const QUICK_ADD_CANCEL = 'Annuler';
export const QUICK_ADD_FULL = 'Fiche complète…';
export const QUICK_ADD_TYPE = 'Type de carte';

export const titleTooLong = (max: number): string => `Le titre est trop long (${max} signes au plus).`;

export const needsFullSheet = (typeLabel: string): string => `Une carte « ${typeLabel} » demande d’autres informations : complétez la fiche.`;
