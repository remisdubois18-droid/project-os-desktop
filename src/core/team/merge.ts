/**
 * Réunion des écritures de plusieurs ordinateurs (D-531). Chaque case garde les écritures qu'aucune autre n'avait vues ; la plus récente
 * se montre, les autres sont des valeurs écartées, à vérifier par une personne.
 *
 * Le résultat ne dépend pas de l'ordre d'arrivée, à une condition que tient l'appelant : un lot ne s'applique qu'après ceux que son
 * auteur avait vus (`isReady`), et `seen` d'un lot comprend tout ce que comprenait celui de chaque lot vu.
 */
import type { TeamSeen } from '../contracts/team';

/** Un lot : son ordinateur et son numéro. */
export interface OpRef {
  deviceId: string;
  seq: number;
}

/** Écriture d'une case par un lot. `stamp` : date logique en texte (`formatHlc`), triable telle quelle. */
export interface CellWrite<V> extends OpRef {
  stamp: string;
  seen: TeamSeen;
  value: V;
}

/** Écritures d'une case qu'aucune autre n'avait vues, la plus récente d'abord. Jamais vide une fois la case écrite. */
export type Cell<V> = readonly CellWrite<V>[];

/** Vrai si l'auteur de `a` avait déjà reçu (ou écrit) le lot `b`. */
export function sawOp(a: OpRef & { seen: TeamSeen }, b: OpRef): boolean {
  return a.deviceId === b.deviceId ? a.seq > b.seq : (a.seen[b.deviceId] ?? 0) >= b.seq;
}

const sameOp = (a: OpRef, b: OpRef): boolean => a.deviceId === b.deviceId && a.seq === b.seq;
const byStampDown = (a: { stamp: string }, b: { stamp: string }): number => (a.stamp < b.stamp ? 1 : a.stamp > b.stamp ? -1 : 0);

/** Ajoute une écriture. Rend la case d'origine si l'écriture est déjà là ou déjà dépassée. */
export function writeCell<V>(cell: Cell<V>, write: CellWrite<V>): Cell<V> {
  if (cell.some((w) => sameOp(w, write) || sawOp(w, write))) return cell;
  return [...cell.filter((w) => !sawOp(write, w)), write].sort(byStampDown);
}

export interface CellView<V> {
  shown: CellWrite<V>;
  /** Valeurs écartées et différentes de celle montrée : un conflit si la liste n'est pas vide. */
  setAside: CellWrite<V>[];
}

export function viewCell<V>(cell: Cell<V>, equal: (a: V, b: V) => boolean = Object.is): CellView<V> | null {
  const [shown, ...others] = cell;
  return shown ? { shown, setAside: others.filter((w) => !equal(w.value, shown.value)) } : null;
}

/* ------------------------------------------------------------------ Présence d'une ligne */

/**
 * `present` : écrit par toute création ou modification de la ligne ; `gone` : retirée ; `purged` : suppression définitive, sans retour.
 */
export type Presence = 'present' | 'gone' | 'purged';

/** Comme `writeCell`, mais une suppression définitive l'emporte sur tout ; entre deux, la plus ancienne reste. */
export function writePresence(cell: Cell<Presence>, write: CellWrite<Presence>): Cell<Presence> {
  const purged = cell.find((w) => w.value === 'purged');
  if (write.value === 'purged') return purged && purged.stamp <= write.stamp ? cell : [write];
  return purged ? cell : writeCell(cell, write);
}

export interface PresenceView {
  presence: Presence;
  /** Une ligne modifiée par l'un pendant qu'un autre la retirait : elle reste, et le retrait est à vérifier. */
  removalSetAside: CellWrite<Presence> | null;
}

export function viewPresence(cell: Cell<Presence>): PresenceView | null {
  if (cell.length === 0) return null;
  if (cell.some((w) => w.value === 'purged')) return { presence: 'purged', removalSetAside: null };
  if (cell.every((w) => w.value === 'gone')) return { presence: 'gone', removalSetAside: null };
  return { presence: 'present', removalSetAside: cell.find((w) => w.value === 'gone') ?? null };
}

/* ------------------------------------------------------------------ Ordre de réception */

export type Readiness = 'ready' | 'already' | 'waiting';

/**
 * Le lot peut-il s'appliquer ici ? `applied` et `teamApplied` : derniers numéros appliqués dans sa portée et dans celle de l'équipe.
 * `waiting` : il manque un lot du même ordinateur ou un lot que l'auteur avait vu.
 */
export function readiness(op: OpRef & { seen: TeamSeen; teamSeen: TeamSeen }, applied: TeamSeen, teamApplied: TeamSeen): Readiness {
  const mine = applied[op.deviceId] ?? 0;
  if (op.seq <= mine) return 'already';
  if (op.seq !== mine + 1) return 'waiting';
  return covers(applied, op.seen) && covers(teamApplied, op.teamSeen) ? 'ready' : 'waiting';
}

/** Vrai si `have` comprend tout `wanted`. */
export function covers(have: TeamSeen, wanted: TeamSeen): boolean {
  return Object.entries(wanted).every(([deviceId, seq]) => (have[deviceId] ?? 0) >= seq);
}

/**
 * Un lot est-il au-delà de la coupure posée par un retrait d'accès ? `cut` : dernier numéro retenu de chaque ordinateur visé, dans la portée du
 * lot ; un ordinateur visé dont rien n'avait été reçu y vaut 0 et n'est pas cité, d'où `targets`.
 */
export function beyondCut(op: OpRef, targets: ReadonlySet<string>, cut: TeamSeen): boolean {
  return targets.has(op.deviceId) && op.seq > (cut[op.deviceId] ?? 0);
}
