/** Navigation interne de l'espace (pas d'URL : application desktop à fenêtre unique). */
import { createContext, useContext } from 'react';

export type Route =
  | { kind: 'projects' }
  | { kind: 'project'; projectId: string; tab?: string | undefined }
  | { kind: 'section'; key: string };

export interface NavigationApi {
  route: Route;
  navigate(route: Route): void;
}

export const NavigationContext = createContext<NavigationApi | null>(null);

export function useNavigation(): NavigationApi {
  const ctx = useContext(NavigationContext);
  if (!ctx) throw new Error('NavigationContext manquant');
  return ctx;
}
