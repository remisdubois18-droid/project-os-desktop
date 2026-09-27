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
  /**
   * Modules qui ont des données pour ce projet (écart EC-21) : `isAvailable` peut afficher l'onglet d'un module
   * même si la méthode ne le configure plus.
   */
  moduleData: Readonly<Record<string, boolean>>;
  /** Ouvre la fiche d'un objet existant. */
  openItem(id: string): void;
  /** Ouvre le formulaire de création d'un objet du type donné, avec valeurs initiales facultatives. */
  createItem(typeKey: string, preset?: { title?: string; fields?: Record<string, unknown> }): void;
  /** Affiche l'onglet de module de clé donnée (`ProjectTab.key`), s'il est disponible pour le projet. */
  showTab(tabKey: string): void;
  /** Affiche une vue de la méthode du projet (clé de la vue) : encarts de liste du tableau de bord (EC-13). */
  showView(viewKey: string): void;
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

/** Encart ajouté par un module au tableau de bord du projet (UC-15), après les encarts du noyau. */
export interface CockpitCard {
  key: string;
  order: number;
  /** Encart affiché seulement si la méthode du projet le permet. */
  isAvailable(ctx: ProjectContext): boolean;
  render(ctx: ProjectContext): ReactNode;
}

export interface FeatureModule {
  id: string;
  sections?: WorkspaceSection[];
  projectTabs?: ProjectTab[];
  cockpitCards?: CockpitCard[];
}
