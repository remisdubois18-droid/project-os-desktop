/**
 * Choix « Liste | Arbre | Galerie » d'une vue Liste (BAO-2), gardé pour la session de l'application, par projet et par vue, comme
 * « Frise | Gantt » (BAO-3) : mémoire du module seulement, jamais écrite ni envoyée ; la liste est le choix par défaut.
 */
export type ListMode = 'list' | 'tree' | 'gallery';

const modes = new Map<string, ListMode>();
const keyOf = (projectId: string, viewKey: string): string => `${projectId}\u0000${viewKey}`;

export function listMode(projectId: string, viewKey: string): ListMode {
  return modes.get(keyOf(projectId, viewKey)) ?? 'list';
}

export function rememberListMode(projectId: string, viewKey: string, mode: ListMode): void {
  if (mode === 'list') modes.delete(keyOf(projectId, viewKey));
  else modes.set(keyOf(projectId, viewKey), mode);
}
