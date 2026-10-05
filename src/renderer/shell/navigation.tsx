/** Navigation interne de l'espace (pas d'URL : application desktop à fenêtre unique). */
import { createContext, useContext } from 'react';

export type Route =
  | { kind: 'projects' }
  /** `itemId` : fiche d'un objet à ouvrir à l'arrivée (panneaux des modules, P3-7), si l'objet appartient au projet. */
  | { kind: 'project'; projectId: string; tab?: string | undefined; itemId?: string | undefined }
  | { kind: 'section'; key: string };

export interface NavigationApi {
  route: Route;
  navigate(route: Route): void;
  /**
   * Nombre de clics sur l'entrée du menu de la rubrique déjà ouverte (R12 du chantier U ; ajout, facultatif). Une
   * rubrique peut le suivre pour revenir à son écran de départ **en gardant ses propres confirmations** (saisie non
   * enregistrée) ; le cadre de l'espace ne recharge jamais la rubrique (revue MC69-U-1). Compteur unique de l'espace,
   * jamais remis à zéro : une rubrique compare la valeur courante à celle lue **à son montage** et ignore celle-ci
   * (MC71-UA-3).
   */
  reselected?: number;
}

export const NavigationContext = createContext<NavigationApi | null>(null);

export function useNavigation(): NavigationApi {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('NavigationContext manquant');
  return ctx;
}
