/**
 * S8 de l'audit de simplicité (D-444) — espaces et rubriques du projet affiché, publiés par la page du projet pour la fenêtre
 * « Rechercher ou demander » : elle propose alors d'aller directement à une rubrique ou à un geste de ce projet. Une seule
 * valeur à la fois, en mémoire de l'écran seulement (jamais écrite) ; la page la retire en se démontant.
 */

export interface CurrentProjectNav {
  projectId: string;
  projectName: string;
  /** Espaces du menu du projet (`projectNavGroups`), dans l'ordre. */
  groups: readonly { key: string; label: string; tabs: readonly { key: string; label: string }[] }[];
  /** Nom de la rubrique affichée : titre de la fenêtre (DSA-05, audit du 21/12/2026). */
  activeLabel?: string | undefined;
  /** Ouvre une rubrique de ce projet sur l'écran déjà affiché (la route du projet peut déjà nommer cette rubrique). */
  openTab(tab: string): void;
}

let current: CurrentProjectNav | null = null;
let signature = '';
let latestOpen: ((tab: string) => void) | null = null;
const listeners = new Set<() => void>();

/**
 * Publie le projet affiché (la page publie à chaque rendu). La valeur lue reste la même tant que le projet et son menu ne changent
 * pas (instantané stable pour `useSyncExternalStore`) ; son `openTab` appelle toujours la fonction la plus récente.
 */
export function publishProjectNav(value: CurrentProjectNav | null): void {
  latestOpen = value ? value.openTab : null;
  const next = value ? JSON.stringify([value.projectId, value.projectName, value.groups, value.activeLabel ?? null]) : '';
  if (next === signature) return;
  signature = next;
  current = value ? { ...value, openTab: (tab) => latestOpen?.(tab) } : null;
  for (const l of listeners) l();
}

/** Pour `useSyncExternalStore` : la fenêtre ouverte avant que le projet soit chargé reçoit ses gestes dès qu'il l'est. */
export function subscribeProjectNav(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Projet affiché et ses espaces ; `null` hors d'un projet. */
export function currentProjectNav(): CurrentProjectNav | null {
  return current;
}
