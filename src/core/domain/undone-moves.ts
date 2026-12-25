/**
 * Changements de statut annulés (D-605) : le Journal garde le passage et son annulation, mais aucun calcul ne les lit. Une durée, un motif,
 * une date de fin ou une mesure se calcule comme si le geste n'avait pas eu lieu.
 */

export interface MoveEvent {
  seq: number;
  entityId: string;
  action: string;
  data?: unknown;
  /** Changements de l'événement, lus ou encore en texte. */
  changes?: unknown;
}

interface StateChange {
  before: unknown;
  after: unknown;
}

/** Changement de statut de l'événement, ou `undefined` (non lu). */
function stateChange({ changes }: MoveEvent): StateChange | undefined {
  let list = changes;
  try {
    if (typeof changes === 'string') list = JSON.parse(changes);
  } catch {
    return undefined;
  }
  return Array.isArray(list) ? (list as (StateChange & { field?: unknown })[]).find((c) => c?.field === 'state') : undefined;
}

/** `move` est-il le passage que défait l'annulation `undo` ? Avec des événements de plusieurs postes, ce n'est pas toujours le précédent. */
const undoes = (undo: StateChange | undefined, move: StateChange | undefined): boolean => !undo || !move || (undo.before === move.after && undo.after === move.before);

const isUndo = (e: MoveEvent): boolean => (e.data as { undo?: unknown } | null | undefined)?.undo === true;

/** Les événements, dans l'ordre reçu, sans les passages annulés ni leurs annulations ; les autres événements restent. */
export function withoutUndoneMoves<T extends MoveEvent>(events: readonly T[]): T[] {
  if (!events.some(isUndo)) return [...events];
  const gone = new Set<T>();
  /** Annulations lues dont le passage n'est pas encore trouvé, par élément. */
  const open = new Map<string, (StateChange | undefined)[]>();
  for (const e of [...events].sort((a, b) => b.seq - a.seq)) {
    if (e.action !== 'transitioned') continue;
    const waiting = open.get(e.entityId) ?? [];
    if (waiting.length === 0 && !isUndo(e)) continue;
    const change = stateChange(e);
    const at = isUndo(e) ? -1 : waiting.findLastIndex((undo) => undoes(undo, change));
    if (!isUndo(e) && at < 0) continue;
    open.set(e.entityId, isUndo(e) ? [...waiting, change] : waiting.toSpliced(at, 1));
    gone.add(e);
  }
  return events.filter((e) => !gone.has(e));
}
