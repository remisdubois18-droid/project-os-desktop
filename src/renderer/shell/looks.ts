/**
 * Présentations au choix (D-757) : quand un écran a plusieurs présentations, la personne choisit la sienne dans Paramètres, rubrique
 * « Apparence ». La première de chaque liste est celle de départ (« Groupes à ouvrir » pour le menu, D-885). Gardé **par poste**, comme le thème (`theme.ts`) : jamais dans
 * l'espace de travail, donc sans effet sur les autres membres d'une équipe.
 */
import { useSyncExternalStore } from 'react';

export const LOOKS = {
  menu: ['groups', 'full', 'short', 'columns'],
  item: ['center', 'side'],
  rows: ['normal', 'tight'],
  network: ['card', 'compact', 'detail'],
  templates: ['cards', 'kinds', 'gallery'],
  editor: ['zones', 'ribbon', 'page'],
  comments: ['side', 'bubble'],
  form: ['sheet', 'cards', 'columns'],
} as const;
export type LookKey = keyof typeof LOOKS;
export type Look<K extends LookKey> = (typeof LOOKS)[K][number];

export const lookStorageKey = (key: LookKey): string => `projectos.ui.look.${key}`;

/** Une valeur absente ou inconnue (version plus récente) donne la présentation de départ. */
export function parseLook<K extends LookKey>(key: K, value: unknown): Look<K> {
  const known: readonly Look<K>[] = LOOKS[key];
  return known.find((l) => l === value) ?? known[0]!;
}

const listeners = new Set<() => void>();
/** Choix refusés par le stockage : ils valent pour la session. */
const session = new Map<LookKey, string>();

export function getLook<K extends LookKey>(key: K): Look<K> {
  if (session.has(key)) return parseLook(key, session.get(key));
  try {
    return parseLook(key, localStorage.getItem(lookStorageKey(key)));
  } catch {
    return parseLook(key, null);
  }
}

export function setLook<K extends LookKey>(key: K, look: Look<K>): void {
  try {
    localStorage.setItem(lookStorageKey(key), look);
    session.delete(key);
  } catch {
    session.set(key, look);
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Une autre fenêtre du même poste a changé le choix.
  globalThis.addEventListener?.('storage', listener);
  return () => {
    listeners.delete(listener);
    globalThis.removeEventListener?.('storage', listener);
  };
}

export function useLook<K extends LookKey>(key: K): Look<K> {
  const read = () => getLook(key);
  return useSyncExternalStore(subscribe, read, read);
}
