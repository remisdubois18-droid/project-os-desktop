/**
 * Réunion des écritures de plusieurs ordinateurs (D-531). Chaque case garde les écritures qu'aucune autre n'avait vues ; la plus récente
 * se montre, les autres sont des valeurs écartées, à vérifier par une personne.
 *
 * Le résultat ne dépend que de l'**ensemble des lots acceptés**, à deux conditions que tient l'appelant : un lot n'est jugé qu'après ceux que
 * son auteur avait reçus (`readiness`), et `seen` d'un lot comprend tout ce que comprenait celui de chaque lot reçu. Un lot refusé compte comme reçu.
 *
 * Une écriture dépassée ne revient pas d'elle-même. Quand un lot déjà appliqué devient refusé (retrait d'accès reçu plus tard), ses cases
 * se recalculent avec `cellFrom` sur les lots gardés. On garde donc un lot, même dépassé ou effacé, tant qu'un ordinateur actif ne l'a pas reçu.
 */
import type { TeamHeads, TeamSeen } from '../contracts/team';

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

/**
 * De même, pour juger `a` ou réunir les saisies : un lot daté d'après lui n'a pas servi à l'écrire. C'est l'autre version d'un lot cité, ou l'auteur a antidaté le sien. Un verdict ne dépend ainsi que de
 * lots plus anciens, et tous les calculent dans le même ordre.
 */
export const knewOp = (a: OpRef & { seen: TeamSeen; stamp: string }, b: OpRef & { stamp: string }): boolean => b.stamp < a.stamp && sawOp(a, b);

const sameOp = (a: OpRef, b: OpRef): boolean => a.deviceId === b.deviceId && a.seq === b.seq;
const byStampDown = (a: { stamp: string }, b: { stamp: string }): number => (a.stamp < b.stamp ? 1 : a.stamp > b.stamp ? -1 : 0);

/** Ajoute une écriture. Rend la case d'origine si l'écriture est déjà là ou déjà dépassée. */
export function writeCell<V>(cell: Cell<V>, write: CellWrite<V>): Cell<V> {
  if (cell.some((w) => sameOp(w, write) || knewOp(w, write))) return cell;
  return [...cell.filter((w) => !knewOp(write, w)), write].sort(byStampDown);
}

/** Case recalculée depuis toutes les écritures acceptées, dans n'importe quel ordre. */
export const cellFrom = <V>(writes: Iterable<CellWrite<V>>): Cell<V> => [...writes].reduce<Cell<V>>(writeCell, []);
export const presenceFrom = (writes: Iterable<CellWrite<Presence>>): Cell<Presence> => [...writes].reduce<Cell<Presence>>(writePresence, []);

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
 * Le lot peut-il être jugé ici ? `received` et `teamReceived` : derniers numéros reçus et jugés, **acceptés ou non**, dans sa portée et dans celle de
 * l'équipe. `waiting` : il manque un lot du même ordinateur ou un lot que l'auteur avait reçu.
 */
export function readiness(op: OpRef & { seen: TeamSeen; teamSeen: TeamSeen }, received: TeamSeen, teamReceived: TeamSeen): Readiness {
  const mine = received[op.deviceId] ?? 0;
  if (op.seq <= mine) return 'already';
  if (op.seq !== mine + 1) return 'waiting';
  return covers(received, op.seen) && covers(teamReceived, op.teamSeen) ? 'ready' : 'waiting';
}

/**
 * Liste entière de ce que l'auteur avait reçu : celle de son lot d'avant, avancée par l'en-tête du lot. `null` : un numéro n'avance pas, le lot
 * est mal formé.
 */
export function extendHeads(before: TeamHeads, news: TeamHeads): TeamHeads | null {
  return Object.entries(news).every(([deviceId, { seq }]) => seq > (before[deviceId]?.seq ?? 0)) ? { ...before, ...news } : null;
}
/** Les seuls numéros, pour comparer. */
export const seqsOf = (heads: TeamHeads): TeamSeen => Object.fromEntries(Object.entries(heads).map(([deviceId, { seq }]) => [deviceId, seq]));

/**
 * La date d'un lot dépasse celle du lot d'avant du même ordinateur. Sinon le lot est refusé : il a été antidaté. La date des lots qu'il cite ne compte pas : deux
 * ordinateurs peuvent en tenir deux versions, et diraient l'un oui, l'autre non. Qui antidate un lot ne connaît, pour le juger, que des lots plus anciens (`knewOp`).
 */
export const isWellDated = (stamp: string, previous: string | null): boolean => previous === null || previous < stamp;

/**
 * Ordinateurs dont l'auteur du lot a reçu un **autre** contenu que ce poste, sous le même numéro. Le lot attend, sauf si le double est déjà
 * écarté (`isOut`) : acte `device-forked` ou coupure. `sha256Of` : empreinte gardée ici, `undefined` si le ménage l'a retirée.
 */
export function forkedDevices(news: TeamHeads, sha256Of: (op: OpRef) => string | undefined, isOut: (op: OpRef) => boolean): string[] {
  return Object.entries(news)
    .filter(([deviceId, { seq, sha256 }]) => {
      const here = sha256Of({ deviceId, seq });
      return here !== undefined && here !== sha256 && !isOut({ deviceId, seq });
    })
    .map(([deviceId]) => deviceId);
}

/** Vrai si `have` comprend tout `wanted`. */
export function covers(have: TeamSeen, wanted: TeamSeen): boolean {
  return Object.entries(wanted).every(([deviceId, seq]) => (have[deviceId] ?? 0) >= seq);
}
