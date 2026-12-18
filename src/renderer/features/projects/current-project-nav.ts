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
  /** Ouvre une rubrique de ce projet sur l'écran déjà affiché (la route du projet peut déjà nommer cette rubrique). */
  openTab(tab: string): void;
}

let current: CurrentProjectNav | null = null;

export function publishProjectNav(value: CurrentProjectNav | null): void {
  current = value;
}

/** Projet affiché et ses espaces ; `null` hors d'un projet. */
export function currentProjectNav(): CurrentProjectNav | null {
  return current;
}
