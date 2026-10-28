/** Textes du tableau Kanban (D1A) : français clair, sans jargon interne ; fonctions pures, essayées sans écran. */
import type { KeyEdge } from './kanban-order';

export const KEYBOARD_HINT = 'Au clavier : placez-vous sur une carte, puis Alt + flèches pour la déplacer.';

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
