/**
 * Changements de statut annulés (D-605) : le Journal garde le passage et son annulation, mais aucun calcul ne les lit. Une durée, un motif,
 * une date de fin ou une mesure se calcule comme si le geste n'avait pas eu lieu.
 */

export interface MoveEvent {
  seq: number;
  entityId: string;
  action: string;
  data?: unknown;
}

const isUndo = (e: MoveEvent): boolean => (e.data as { undo?: unknown } | null | undefined)?.undo === true;

/** Les événements, dans l'ordre reçu, sans les passages annulés ni leurs annulations ; les autres événements restent. */
export function withoutUndoneMoves<T extends MoveEvent>(events: readonly T[]): T[] {
  if (!events.some(isUndo)) return [...events];
  const gone = new Set<T>();
  /** Annulations lues dont le passage n'est pas encore trouvé, par élément. */
  const open = new Map<string, number>();
  for (const e of [...events].sort((a, b) => b.seq - a.seq)) {
    if (e.action !== 'transitioned') continue;
    const n = open.get(e.entityId) ?? 0;
    if (isUndo(e)) open.set(e.entityId, n + 1);
    else if (n > 0) open.set(e.entityId, n - 1);
    else continue;
    gone.add(e);
  }
  return events.filter((e) => !gone.has(e));
}
