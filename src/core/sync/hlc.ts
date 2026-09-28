/**
 * Horodatage logique hybride (HLC : temps physique + compteur + nœud) pour ordonner les opérations d'un espace
 * d'équipe (UC-42, ADR-K3 ; chantier K, mission 2). Logique pure et déterministe : l'heure du poste est **fournie** par
 * l'appelant (`now`, millisecondes), l'identifiant du nœud aussi (**paramètre** : aucun identifiant de poste n'est créé
 * ni stocké ici, décision D2-5 en attendant EC-46).
 *
 * Propriétés : chaque horodatage émis par un nœud est strictement croissant, même si l'horloge recule ; un horodatage
 * reçu fait avancer l'horloge locale au-delà de lui (causalité) ; l'ordre total est (temps, compteur, nœud). Une
 * horloge distante trop en avance (dérive au-delà de `maxDriftMs`) est refusée plutôt que propagée.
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
/** Dérive maximale acceptée d'une horloge distante par défaut : 5 minutes. */
export const DEFAULT_MAX_DRIFT_MS = 5 * 60_000;
const WALL_DIGITS = 15;

export class HlcError extends Error {
  constructor(
    readonly kind: 'node' | 'drift' | 'counter' | 'format',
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
  const wall = Math.max(last.wall, now);
  const counter = wall === last.wall ? last.counter + 1 : 0;
  if (counter > MAX_COUNTER) throw new HlcError('counter', 'Trop d’événements dans la même milliseconde : compteur logique épuisé.');
  return { wall, counter, node: last.node };
}

/**
 * Réception d'un horodatage distant : l'horloge locale avance au-delà du plus grand des deux. Refus (`drift`) si
 * l'horloge distante est en avance de plus de `maxDriftMs` sur l'heure du poste.
 */
export function receive(last: Hlc, remote: Hlc, now: number, maxDriftMs = DEFAULT_MAX_DRIFT_MS): Hlc {
  checkNode(last.node);
  checkNode(remote.node);
  checkWall(now);
  checkWall(last.wall);
  checkCounter(last.counter);
  checkWall(remote.wall);
  // Compteur distant validé (revue M2-K-5) : NaN, négatif ou fractionnaire refusé avant tout calcul.
  checkCounter(remote.counter);
  if (remote.wall - now > maxDriftMs) {
    throw new HlcError('drift', `Horloge distante en avance de ${Math.round((remote.wall - now) / 1000)} s (au-delà de ${Math.round(maxDriftMs / 1000)} s) : opération refusée, vérifiez l’heure des postes.`);
  }
  const wall = Math.max(last.wall, remote.wall, now);
  let counter: number;
  if (wall === last.wall && wall === remote.wall) counter = Math.max(last.counter, remote.counter) + 1;
  else if (wall === last.wall) counter = last.counter + 1;
  else if (wall === remote.wall) counter = remote.counter + 1;
  else counter = 0;
  if (counter > MAX_COUNTER) throw new HlcError('counter', 'Compteur logique épuisé.');
  return { wall, counter, node: last.node };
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
  const m = /^(\d{15}):([0-9a-f]{4}):([A-Za-z0-9_-]{1,64})$/.exec(text);
  if (!m) throw new HlcError('format', `Horodatage illisible : « ${text} ».`);
  return { wall: Number(m[1]), counter: parseInt(m[2]!, 16), node: m[3]! };
}
