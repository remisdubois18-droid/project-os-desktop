/**
 * CONTRAT PARTAGÉ (interface) — points d'extension de l'interface par module.
 * Un module apporte des sections d'espace (menu latéral) et des onglets de projet.
 * Chaque module ne modifie que son dossier `features/<module>/` ; l'agrégation est dans registry.ts.
 */
import type { ReactNode } from 'react';
import type { Item, MethodVersionRecord, Project } from '../../core/contracts/entities';

export interface WorkspaceSection {
  key: string;
  label: string;
  /** Ordre dans le menu latéral (Projets = 0). */
  order: number;
  render: () => ReactNode;
}

export interface ProjectContext {
  project: Project;
  method: MethodVersionRecord;
  /** Objets non supprimés du projet (rechargés automatiquement après chaque écriture). */
  items: Item[];
  /** Ouvre la fiche d'un objet existant. */
  openItem(id: string): void;
  /** Ouvre le formulaire de création d'un objet du type donné, avec valeurs initiales facultatives. */
  createItem(typeKey: string, preset?: { title?: string; fields?: Record<string, unknown> }): void;
}

/**
 * Groupes d'onglets de la page projet : pilotage (tableau de bord, jalons, risques, budget…), vues de la méthode,
 * suivi (réunions, documents…) et projet (fiche, historique). Un module choisit son groupe ; défaut : `suivi`.
 */
export type ProjectTabGroup = 'pilotage' | 'vues' | 'suivi' | 'projet';

export interface ProjectTab {
  key: string;
  label: string;
  order: number;
  /** Groupe d'affichage de l'onglet (défaut : `suivi`). */
  group?: ProjectTabGroup;
  /** Onglet affiché seulement si la méthode du projet le permet (ex. un type de trait `meeting`). */
  isAvailable(ctx: ProjectContext): boolean;
  render(ctx: ProjectContext): ReactNode;
}

export interface FeatureModule {
  id: string;
  sections?: WorkspaceSection[];
  projectTabs?: ProjectTab[];
}
