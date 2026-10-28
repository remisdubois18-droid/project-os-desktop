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

/**
 * Nom d'une colonne dans une phrase du tableau (D1B) : `shown` est le nom affiché complet, déjà entre guillemets et suivi de
 * « (étape « X » de la méthode) » quand la colonne est renommée ; sans lui, le libellé entre guillemets (D1A, inchangé).
 */
const named = (label: string, shown?: string | null): string => shown ?? `« ${label} »`;

/** La carte a été créée, mais la méthode n'autorise pas de la placer directement dans la colonne visée. */
export const addedInFirstColumn = (ref: string, first: string, target: string, shown?: { first?: string | null; target?: string | null }): string =>
  `${ref} a été ajoutée dans ${named(first, shown?.first)} : votre méthode ne permet pas de la placer directement dans ${named(target, shown?.target)}.`;

export const needsFullSheet = (typeLabel: string): string => `Une carte « ${typeLabel} » demande d’autres informations : complétez la fiche.`;

/* ------------------------------------------------------------------------------------------------ Refus du tableau */
/** Passage que la méthode ne déclare pas. Les raisons d'une condition non remplie viennent de la méthode, inchangées. */
export const notAllowedTitle = (): string => 'Cette étape n’est pas permise par votre méthode';

export function notAllowedLines(ref: string, from: string, to: string, proposed: readonly string[], shown?: { from?: string | null; to?: string | null }): string[] {
  return [
    `${ref} ne peut pas passer de ${named(from, shown?.from)} à ${named(to, shown?.to)} : votre méthode ne prévoit pas ce passage.`,
    proposed.length > 0 ? `Étapes proposées depuis ${named(from, shown?.from)} : ${proposed.map((p) => `« ${p} »`).join(', ')}.` : `Votre méthode ne propose aucune autre étape depuis ${named(from, shown?.from)}.`,
  ];
}

export const NO_STEPS_MESSAGE = 'Cette vue a besoin d’étapes (colonnes) dans la méthode du projet.';

export const DEROGATE_BUTTON = 'Déroger…';
export const derogationHint = (): string => `Vous pouvez passer outre en le justifiant : bouton « ${DEROGATE_BUTTON} » sur la carte.`;
export const derogationTitle = (target: string): string => `Justification de la dérogation (« ${target} »)`;
export const DEROGATION_TRACE_NOTE = 'La dérogation et les conditions non remplies seront tracées dans l’historique.';
