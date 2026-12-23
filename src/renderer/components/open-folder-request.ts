/**
 * « Ouvrir le projet d'un dossier… » (D-485), demandé depuis l'accueil ou la liste des projets : tenu en mémoire de la fenêtre. Demandé avant
 * qu'un Espace de travail soit ouvert, le geste reprend dès qu'il l'est.
 */
import { useSyncExternalStore } from 'react';

export const OPEN_FOLDER = 'Ouvrir le projet d’un dossier…';

let asked = false;
const listeners = new Set<() => void>();

export function askOpenFolder(wanted: boolean): void {
  asked = wanted;
  for (const l of listeners) l();
}

export function useOpenFolderAsked(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => asked,
    () => false,
  );
}
