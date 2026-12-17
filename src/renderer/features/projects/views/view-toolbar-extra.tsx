/**
 * Premier écran (F1, constat UI-R01 de l'audit du 2026-12-17) : les outils d'une vue tiennent sur une seule ligne, celle du bouton « Filtrer ».
 * La page du projet pose ici les actions de la vue apportées par les modules (« Exporter… ») ; la barre du filtre les montre au bout de sa
 * ligne au lieu d'une ligne à part qui ne portait qu'un bouton. Hors de la page du projet : rien.
 */
import { createContext, useContext, type ReactNode } from 'react';

export const ViewToolbarExtra = createContext<ReactNode>(null);

export function useViewToolbarExtra(): ReactNode {
  return useContext(ViewToolbarExtra);
}
