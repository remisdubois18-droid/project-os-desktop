/** Relecture sur les jours de travail (`workcal.*`) et toute écriture du projet. */
export const planRefresh =
  (projectId: string) =>
  (notices: readonly { action: string; entityKind: string; projectId: string | null }[]): boolean =>
    notices.some((n) => n.action.startsWith('workcal.') || n.projectId === projectId);
