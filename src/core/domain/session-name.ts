/**
 * Nom de session du poste : proposé, **confirmé** au premier geste de partage, puis modifiable **une seule fois** (F2, UC-37 ;
 * D-61 interprété, non appliqué mot pour mot : le verrou commence à la confirmation, pas à la première ouverture — proposé, à
 * ratifier). Règle pure, sans accès au disque : les réglages du poste (`app/settings.ts`) en gardent l'état.
 *
 * Le verrou protège la **traçabilité**, pas la sécurité : une personne qui édite à la main les réglages du poste le lève.
 */

import type { NameHistoryEntry, NameStatus } from '../contracts/api/core';

export type { NameHistoryEntry, NameStatus };

/** Longueur maximale d'un nom, comme le contrat de `profile.update`. */
export const NAME_MAX = 120;
/** Nom d'une personne qui n'a rien dit, sur un ordinateur dont le compte n'en donne pas. */
export const NO_NAME = 'Utilisateur';
/** Anciens noms gardés dans les réglages du poste. */
export const NAME_HISTORY_MAX = 10;

export interface NameLock {
  /** Date de la confirmation (renseignée = confirmé). */
  confirmedAt: string;
  /** 0 : la modification unique n'est pas utilisée ; 1 : utilisée (verrouillé). */
  changesUsed: 0 | 1;
}
/** Phrases vraies des deux refus : prouvées par l'essai et par la lecture de `updateProfile`. */
export const NAME_PHRASES = {
  name_confirmed: 'Pour changer votre nom, ouvrez la rubrique Partage de projets : vous ne pourrez le faire qu’une fois.',
  name_locked: 'Votre nom a déjà été changé une fois : il ne peut plus l’être. Les actions déjà faites gardent leur nom dans l’historique.',
} as const;

export type NameDecision =
  | { kind: 'invalid' }
  /** Pas encore confirmé : le nom se change librement, comme aujourd'hui. */
  | { kind: 'free'; name: string }
  /** Confirmé, même nom : aucun effet, rien de consommé. */
  | { kind: 'same' }
  /** Confirmé, autre nom, avertissement montré : consomme l'unique modification. */
  | { kind: 'consume'; name: string }
  | { kind: 'refuse'; reason: keyof typeof NAME_PHRASES };

export interface NameChangeInput {
  lock: NameLock | null;
  current: string;
  requested: string;
  /** Vrai seulement si l'écran a montré l'avertissement « ce sera la seule fois » (`NameDialog`). */
  acknowledged?: boolean | undefined;
}

/** Décide d'un changement de nom. Comparaison après `trim`, casse comprise. */
export function decideNameChange(input: NameChangeInput): NameDecision {
  const name = input.requested.trim();
  if (name === '' || name.length > NAME_MAX) return { kind: 'invalid' };
  if (input.lock === null) return { kind: 'free', name };
  if (name === input.current.trim()) return { kind: 'same' };
  if (input.lock.changesUsed >= 1) return { kind: 'refuse', reason: 'name_locked' };
  if (input.acknowledged !== true) return { kind: 'refuse', reason: 'name_confirmed' };
  return { kind: 'consume', name };
}

/** Confirmation, sans saisie : garde la première date et ne consomme rien. */
export function confirmLock(lock: NameLock | null, at: string): NameLock {
  return lock ?? { confirmedAt: at, changesUsed: 0 };
}

export function nameStatusOf(name: string, lock: NameLock | null, history: readonly NameHistoryEntry[]): NameStatus {
  const locked = lock !== null && lock.changesUsed >= 1;
  return { name, confirmed: lock !== null, locked, changesLeft: locked ? 0 : 1, history: history.map((h) => ({ ...h })) };
}

/** Ajoute un ancien nom à l'historique, borné aux `NAME_HISTORY_MAX` plus récents. */
export function appendNameHistory(history: readonly NameHistoryEntry[], entry: NameHistoryEntry): NameHistoryEntry[] {
  return [...history, entry].slice(-NAME_HISTORY_MAX);
}
