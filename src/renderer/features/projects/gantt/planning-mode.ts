/**
 * Choix « Frise | Gantt | Réseau | Équipe » d'une vue Planning (BAO-3), gardé pour la session de l'application, par projet et par vue. Mémoire du module seulement :
 * jamais écrit, jamais envoyé ; la frise est le choix par défaut.
 */
export type PlanningMode = 'timeline' | 'gantt' | 'network' | 'team';

const modes = new Map<string, PlanningMode>();
const keyOf = (projectId: string, viewKey: string): string => `${projectId}\u0000${viewKey}`;

export function planningMode(projectId: string, viewKey: string): PlanningMode {
  return modes.get(keyOf(projectId, viewKey)) ?? 'timeline';
}

export function rememberPlanningMode(projectId: string, viewKey: string, mode: PlanningMode): void {
  if (mode === 'timeline') modes.delete(keyOf(projectId, viewKey));
  else modes.set(keyOf(projectId, viewKey), mode);
}
