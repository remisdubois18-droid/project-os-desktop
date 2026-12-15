/**
 * Place du menu du projet dans la barre de gauche (D-348) : l'espace « Projet » n'a pas de menu fixe, le projet ouvert y
 * pose le sien (`ProjectPage`, par un portail). Hors du cadre de l'espace (essais de composants), pas de place : le
 * projet affiche son menu en tête de page.
 */
import { createContext, useContext } from 'react';

export interface ProjectMenuSlot {
  /** Élément de la barre de gauche qui reçoit le menu du projet ; `null` tant qu'il n'est pas en page. */
  element: HTMLElement | null;
  /** Replie la barre de gauche (petite fenêtre) après un choix dans le menu du projet. */
  closeNav(): void;
}

export const ProjectMenuSlotContext = createContext<ProjectMenuSlot | null>(null);

export function useProjectMenuSlot(): ProjectMenuSlot | null {
  return useContext(ProjectMenuSlotContext);
}
