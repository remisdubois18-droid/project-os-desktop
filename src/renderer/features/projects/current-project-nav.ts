/**
 * S8 de l'audit de simplicité (D-444) — espaces et rubriques du projet affiché, publiés par la page du projet pour la fenêtre
 * « Rechercher ou demander » : elle propose alors d'aller directement à une rubrique ou à un geste de ce projet. Une seule
 * valeur à la fois, en mémoire de l'écran seulement (jamais écrite) ; la page la retire en se démontant.
 */

import type { RaidPart } from '../../../core/raid/config';

/** Rubrique du menu d'un projet ; `views` : les affichages d'une rubrique réunie (D-815), le premier portant sa clé. */
export interface NavEntry {
  key: string;
  label: string;
  aliases?: string;
  views?: readonly { key: string }[];
}

export interface CurrentProjectNav {
  projectId: string;
  projectName: string;
  /** Espaces du menu du projet (`projectNavGroups`), dans l'ordre. */
  groups: readonly { key: string; label: string; tabs: readonly NavEntry[] }[];
  /** Rubrique affichée, affichage compris (« Liste », « Kanban ») : retour à la page précédente (D-1393). */
  activeKey?: string | undefined;
  /** Nom de la rubrique affichée : titre de la fenêtre (DSA-05, audit du 21/12/2026). */
  activeLabel?: string | undefined;
  /** Ouvre une rubrique de ce projet sur l'écran déjà affiché (la route du projet peut déjà nommer cette rubrique). */
  openTab(tab: string): void;
  /** Parties de RAID que la méthode du projet n'a pas (D-812) : la rubrique existe quand même. */
  raidMissing?: readonly RaidPart[] | undefined;
  /** Ouvre « Ajouter une rubrique », `space` déjà cochée (D-812) ; absent quand la personne ne peut pas changer la méthode du projet. */
  addSpace?: ((space?: string) => void) | undefined;
}

/** Clés que `openTab` sait montrer, dans l'ordre du menu : une rubrique à plusieurs affichages compte par affichage. */
export const navTabKeys = ({ groups }: Pick<CurrentProjectNav, 'groups'>): string[] => groups.flatMap((g) => g.tabs.flatMap((t) => (t.views ? t.views.map((v) => v.key) : [t.key])));

let current: CurrentProjectNav | null = null;
let signature = '';
let latestOpen: ((tab: string) => void) | null = null;
let latestAdd: CurrentProjectNav['addSpace'];
const listeners = new Set<() => void>();

/**
 * Publie le projet affiché (la page publie à chaque rendu). La valeur lue reste la même tant que le projet et son menu ne changent
 * pas (instantané stable pour `useSyncExternalStore`) ; son `openTab` et son `addSpace` appellent toujours la fonction la plus récente.
 */
export function publishProjectNav(value: CurrentProjectNav | null): void {
  latestOpen = value ? value.openTab : null;
  latestAdd = value?.addSpace;
  const next = value ? JSON.stringify([value.projectId, value.projectName, value.groups, value.activeKey ?? null, value.activeLabel ?? null, value.raidMissing ?? [], !!value.addSpace]) : '';
  if (next === signature) return;
  signature = next;
  current = value ? { ...value, openTab: (tab) => latestOpen?.(tab), ...(value.addSpace ? { addSpace: (space?: string) => latestAdd?.(space) } : {}) } : null;
  for (const l of listeners) l();
}

/** Pour `useSyncExternalStore` : la fenêtre ouverte avant que le projet soit chargé reçoit ses gestes dès qu'il l'est. */
export function subscribeProjectNav(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Ouvre « Ajouter une rubrique » dans un projet qu'on vient d'ouvrir (D-1415), dès que sa page est là ; une autre page ouverte l'annule. */
export function askAddSpace(projectId: string, space: string): void {
  const giveUp = Date.now() + 10_000;
  const stop = subscribeProjectNav(() => {
    if (!current && Date.now() < giveUp) return;
    stop();
    if (current?.projectId === projectId) setTimeout(() => currentProjectNav()?.addSpace?.(space));
  });
}

/** Projet affiché et ses espaces ; `null` hors d'un projet. */
export function currentProjectNav(): CurrentProjectNav | null {
  return current;
}
