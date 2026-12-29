/**
 * Écran où l'on était quand l'espace s'est verrouillé (D-888) : rouvert après le mot de passe. En mémoire seulement, sans aucun texte :
 * l'identité de l'espace, son dossier et la page. Un espace fermé ou changé par la personne s'ouvre comme d'habitude sur « Mon travail ».
 */
import type { WorkspaceInfo } from '../../../core/contracts/entities';
import type { PosErrorData } from '../../../core/contracts/errors';
import type { Route } from '../navigation';

type Of = Pick<WorkspaceInfo, 'id' | 'directory'>;
let last: { of: string; route: Route } | null = null;
let locked = false;
const key = (w: Of): string => `${w.id}\u0000${w.directory}`;

export function keepPlace(workspace: Of, route: Route): void {
  last = { of: key(workspace), route };
  locked = false;
}

/** Espace fermé : la page n'est gardée que si c'est un verrouillage. */
export function placeAfterClose(error: PosErrorData | null): void {
  locked = (error?.details as { locked?: unknown } | undefined)?.locked !== undefined;
}

/** Page à rouvrir ; `null` : l'écran d'arrivée habituel. */
export function placeToReopen(workspace: Of): Route | null {
  return locked && last?.of === key(workspace) ? last.route : null;
}
