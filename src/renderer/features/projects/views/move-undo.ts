/**
 * Défaire le déplacement d'une carte (D-605, UC-16) : règles et écritures, sans React, pour les essais du service. Tout ou rien, et
 * seulement si la carte est encore telle que le geste l'a laissée : un changement fait depuis n'est jamais écrasé.
 */
import type { Item } from '../../../../core/contracts/entities';
import { jsonEqual } from '../../../../core/domain/canonical';
import type { AxisChange } from '../../../../core/domain/board-axes';
import type { Atomic, CallFn } from '../../../api/atomic';
import type { StatusUndoInfo } from '../status-repeat/status-repeat-run';

/** Écrit les changements sur la carte, dans le lot du geste ; rend la carte telle qu'elle est après. `undo` : ils en défont d'autres. */
export async function writeChanges(call: CallFn, item: Item, changes: readonly AxisChange[], undo = false): Promise<Item> {
  let now = item;
  for (const c of changes) {
    if (c.fields || c.phase !== undefined) now = await call('items.update', { id: item.id, rev: now.rev, ...(c.fields ? { fields: c.fields } : {}), ...(c.phase !== undefined ? { phase: c.phase } : {}), ...(undo ? { undo } : {}) });
    if (c.detach) await call('label.detach', { itemId: item.id, labelId: c.detach });
    if (c.attach) await call('label.attach', { itemId: item.id, labelId: c.attach });
  }
  return now;
}

/** Valeurs du groupe d'arrivée (D-550) : `write` dans le même lot que le déplacement, `written` une fois le lot validé. */
export interface SideWrite {
  write: (call: CallFn, item: Item) => Promise<Item>;
  written: () => void;
  /** Les mêmes valeurs, pour les remettre si le geste est annulé (D-605). */
  changes: readonly AxisChange[];
  /** La carte sur laquelle elles ont été écrites. */
  base?: Item;
}

/**
 * Ce qu'un changement de groupe écrit. `plan` est refait sur la carte reçue : un passage de statut, ou un autre poste, vient peut-être d'y
 * ajouter une personne ; la liste lue au moment du dépôt l'effacerait (D-613).
 */
export function groupWrite(changes: readonly AxisChange[], plan: (card: Item) => { ok: true; changes: AxisChange[] } | { ok: false; reason: string }, written: (changes: readonly AxisChange[]) => void): SideWrite {
  const side: SideWrite = {
    changes,
    write: async (call, card) => {
      const now = plan(card);
      if (!now.ok) throw new Error(now.reason);
      const after = await writeChanges(call, card, now.changes);
      side.changes = now.changes;
      side.base = card;
      return after;
    },
    written: () => written(side.changes),
  };
  return side;
}

/** Un déplacement fait, avec ce qu'il faut pour le défaire. */
export interface DoneMove {
  viewKey: string;
  /** La carte telle qu'elle était avant le geste. */
  item: Item;
  /** Rangement lu avant le geste (`null` : aucun) et colonne où la carte était affichée. */
  rawColumn: string | null;
  fromColumn: { key: string; label: string } | null;
  /** Endroit de départ tel que la personne le voyait dans un tableau regroupé ; absent : la colonne. */
  fromLabel?: string | undefined;
  /** Colonne d'arrivée ; `null` : la carte a gardé la sienne. */
  toColumn: string | null;
  /** Rang et statut écrits par le geste ; `null` : inchangés. */
  rank: string | null;
  state: string | null;
  /** La carte telle qu'elle est arrivée : un automatisme l'a peut-être emmenée plus loin (D-603). Absente : telle que le geste l'écrit. */
  landed?: Pick<Item, 'state' | 'fields' | 'phase'> | undefined;
  /** Valeurs du groupe d'arrivée écrites avec le geste (D-550). */
  changes: readonly AxisChange[];
  /** La carte juste avant l'écriture de `changes`, donc après le passage de statut ; absente : `item`. */
  base?: Pick<Item, 'fields' | 'phase'> | undefined;
  /** Action suivante que le geste a fait créer (tâche qui se répète) : elle part avec lui (D-564). */
  next?: Promise<StatusUndoInfo | null> | undefined;
}

/** Changements qui remettent les valeurs de `item`, dans l'ordre inverse. */
export function invertChanges(item: Pick<Item, 'fields' | 'phase'>, changes: readonly AxisChange[]): AxisChange[] {
  return [...changes].reverse().map((c) => ({
    ...(c.fields ? { fields: Object.fromEntries(Object.keys(c.fields).map((k) => [k, item.fields[k] ?? null])) as NonNullable<AxisChange['fields']> } : {}),
    ...(c.phase !== undefined ? { phase: item.phase } : {}),
    ...(c.attach ? { detach: c.attach } : {}),
    ...(c.detach ? { attach: c.detach } : {}),
  }));
}

/** La carte est-elle encore telle que le geste l'a laissée ? */
export function untouchedSince(move: DoneMove, now: { item: Item; column: string | null; labelIds: readonly string[] }): boolean {
  const { item } = move;
  if (now.item.state !== (move.landed ? move.landed.state : (move.state ?? item.state))) return false;
  if ((now.item.rank ?? null) !== (move.rank ?? item.rank ?? null)) return false;
  // Avec un passage de statut, le rangement a pu être refusé : l'ancien reste alors en place.
  const columns = move.toColumn === null ? [move.rawColumn] : move.state !== null ? [move.toColumn, move.rawColumn] : [move.toColumn];
  if (!columns.includes(now.column)) return false;
  return move.changes.every(
    (c) =>
      Object.entries(c.fields ?? {}).every(([k, v]) => jsonEqual(now.item.fields[k] ?? null, (move.landed ? move.landed.fields[k] : v) ?? null)) &&
      (c.phase === undefined || now.item.phase === (move.landed?.phase ?? c.phase)) &&
      (!c.attach || now.labelIds.includes(c.attach)) &&
      (!c.detach || !now.labelIds.includes(c.detach)),
  );
}

/** Défait le geste dans un seul lot ; `false` : la carte a changé depuis, rien n'est écrit. */
export async function undoMove(move: DoneMove, batch: Atomic<CallFn>): Promise<boolean> {
  const { item, viewKey, rawColumn, fromColumn, toColumn } = move;
  return batch(async (inBatch) => {
    let now = await inBatch('items.get', { id: item.id });
    if (now.deletedAt) return false;
    const board = await inBatch('board.get', { projectId: item.projectId, viewKey });
    const labels = move.changes.some((c) => c.attach || c.detach) ? (await inBatch('label.get', { projectId: item.projectId })).assignments : [];
    const column = board.placements.find((p) => p.itemId === item.id)?.columnId ?? null;
    if (!untouchedSince(move, { item: now, column, labelIds: labels.filter((l) => l.itemId === item.id).map((l) => l.labelId) })) return false;
    // Dans l'ordre inverse du geste : les valeurs d'abord, puis le passage, qui rend ses propres champs (D-596).
    now = await writeChanges(inBatch, now, invertChanges(move.base ?? item, move.changes), true);
    if (move.state !== null) now = await inBatch('items.undoTransition', { id: item.id, rev: now.rev, ...(item.state === null ? {} : { to: item.state }) });
    // Un rangement ne se retire pas : une carte qui n'en avait pas est rangée dans la colonne où elle était affichée.
    // Colonne archivée depuis, ou dont le rangement ne valait plus : la carte revient là où la personne la voyait.
    const archived = toColumn === null ? [] : (await inBatch('board.getArchive', { projectId: item.projectId, viewKey })).columns.map((c) => c.columnId);
    const back = (rawColumn !== null && !archived.includes(rawColumn) ? rawColumn : fromColumn?.key) ?? null;
    if (toColumn !== null && back && column !== back) await inBatch('board.placeCard', { itemId: item.id, viewKey, columnId: back });
    if (item.rank && now.rank !== item.rank) await inBatch('items.reorder', { id: item.id, rank: item.rank });
    return true;
  });
}
