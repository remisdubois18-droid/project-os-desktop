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

/* ------------------------------------------------------------------------------------------------ Ajout rapide */
export const QUICK_ADD_OPEN = '+ Ajouter une carte';
export const QUICK_ADD_FIELD = 'Titre de la carte';
export const QUICK_ADD_SUBMIT = 'Ajouter';
export const QUICK_ADD_CANCEL = 'Annuler';
export const QUICK_ADD_FULL = 'Fiche complète…';
export const QUICK_ADD_TYPE = 'Type de carte';

export const titleTooLong = (max: number): string => `Le titre est trop long (${max} signes au plus).`;

export const needsFullSheet = (typeLabel: string): string => `Une carte « ${typeLabel} » demande d’autres informations : complétez la fiche.`;

/* ------------------------------------------------------------------------------------------------ Fenêtre de justification */
// K-LIBRE : le tableau ne refuse plus rien et ne propose plus de dérogation (le glisser ne change jamais l'étape, D-66). Ces deux
// phrases ne servent plus qu'à `KanbanReason.tsx`, devenu inutilisé par le tableau (« Demandes » 6).
export const derogationTitle = (target: string): string => `Justification de la dérogation (« ${target} »)`;
export const DEROGATION_TRACE_NOTE = 'La dérogation et les conditions non remplies seront tracées dans l’historique.';
