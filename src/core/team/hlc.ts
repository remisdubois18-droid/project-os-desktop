/**
 * Horloge logique du mode équipe (D-531) : temps du poste, compteur, ordinateur. Pure et déterministe : l'heure et l'ordinateur sont
 * donnés par l'appelant.
 *
 * Chaque date émise par un ordinateur dépasse la précédente, même si l'heure du poste recule ; une date reçue fait avancer
 * l'horloge au-delà d'elle ; l'ordre total est (temps, compteur, ordinateur).
 *
 * L'avance d'une date (`isAhead`) dépend de l'heure de qui regarde : elle fait **attendre** un lot, jamais le refuser.
 */
export interface Hlc {
  /** Temps physique retenu, en millisecondes depuis l'époque Unix. */
  wall: number;
  /** Compteur logique pour départager des événements de même temps physique. */
  counter: number;
  /** Identifiant du nœud émetteur (paramètre, jamais généré ici). */
  node: string;
}

/** Nœud : lettres, chiffres, `-` et `_`, 1 à 64 caractères (sans séparateur `:` de la forme texte). */
export const NODE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
export const MAX_COUNTER = 0xffff;
/** Avance tolérée sur l'heure du poste. */
export const MAX_AHEAD_MS = 5 * 60_000;
const WALL_DIGITS = 15;
/** Forme texte d'une date logique (`formatHlc`). */
export const HLC_PATTERN = /^(\d{15}):([0-9a-f]{4}):([A-Za-z0-9_-]{1,64})$/;

export class HlcError extends Error {
  constructor(
    readonly kind: 'node' | 'format',
    message: string,
  ) {
    super(message);
    this.name = 'HlcError';
  }
}

function checkNode(node: string): void {
  if (!NODE_PATTERN.test(node)) throw new HlcError('node', `Identifiant de nœud invalide : « ${node} ».`);
}

function checkCounter(counter: number): void {
  if (!Number.isInteger(counter) || counter < 0 || counter > MAX_COUNTER) throw new HlcError('format', `Compteur invalide : ${counter}.`);
}

function checkWall(wall: number): void {
  if (!Number.isSafeInteger(wall) || wall < 0 || String(wall).length > WALL_DIGITS) throw new HlcError('format', `Temps physique invalide : ${wall}.`);
}

/** Horloge initiale d'un nœud (aucun événement). */
export function initialHlc(node: string): Hlc {
  checkNode(node);
  return { wall: 0, counter: 0, node };
}

/** Horodatage d'un événement local : strictement supérieur au précédent, même si l'horloge du poste recule. */
export function tick(last: Hlc, now: number): Hlc {
  checkNode(last.node);
  checkWall(last.wall);
  checkCounter(last.counter);
  checkWall(now);
  return now > last.wall ? { wall: now, counter: 0, node: last.node } : after(last.wall, last.counter, last.node);
}

/** Date suivante ; un compteur plein passe à la milliseconde d'après. */
function after(wall: number, counter: number, node: string): Hlc {
  return counter < MAX_COUNTER ? { wall, counter: counter + 1, node } : { wall: wall + 1, counter: 0, node };
}

/**
 * La date est-elle trop en avance sur l'heure de ce poste ? À la réception : le lot attend (l'un des deux postes est mal réglé). À l'envoi : la
 * saisie est gardée ici, sans date ni numéro, et la personne est prévenue. Un lot parti par erreur avec une date lointaine se répare en
 * retirant l'ordinateur, coupure juste avant ce lot, puis en le faisant revenir sous une identité neuve.
 */
export function isAhead(h: Hlc, now: number, maxAheadMs = MAX_AHEAD_MS): boolean {
  return h.wall - now > maxAheadMs;
}

/** Réception d'une date : l'horloge du poste avance au-delà des deux. Ne juge pas l'avance (`isAhead`). */
export function receive(last: Hlc, remote: Hlc, now: number): Hlc {
  checkNode(last.node);
  checkNode(remote.node);
  checkWall(now);
  checkWall(last.wall);
  checkCounter(last.counter);
  checkWall(remote.wall);
  checkCounter(remote.counter);
  if (now > last.wall && now > remote.wall) return { wall: now, counter: 0, node: last.node };
  const top = last.wall === remote.wall ? { wall: last.wall, counter: Math.max(last.counter, remote.counter) } : last.wall > remote.wall ? last : remote;
  return after(top.wall, top.counter, last.node);
}

/** Ordre total : temps, puis compteur, puis nœud. */
export function compareHlc(a: Hlc, b: Hlc): number {
  if (a.wall !== b.wall) return a.wall < b.wall ? -1 : 1;
  if (a.counter !== b.counter) return a.counter < b.counter ? -1 : 1;
  return a.node < b.node ? -1 : a.node > b.node ? 1 : 0;
}

/** Forme texte triable dans l'ordre de `compareHlc` (`000001727000000000:0001:noeud`). */
export function formatHlc(h: Hlc): string {
  checkNode(h.node);
  checkWall(h.wall);
  checkCounter(h.counter);
  return `${String(h.wall).padStart(WALL_DIGITS, '0')}:${h.counter.toString(16).padStart(4, '0')}:${h.node}`;
}

export function parseHlc(text: string): Hlc {
  const m = HLC_PATTERN.exec(text);
  if (!m) throw new HlcError('format', `Horodatage illisible : « ${text} ».`);
  return { wall: Number(m[1]), counter: parseInt(m[2]!, 16), node: m[3]! };
}
