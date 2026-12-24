/** Plus grande valeur de départ du compteur d'une milliseconde : 11 bits sur 12, la moitié haute reste de la marge. */
const COUNTER_START_MAX = 0x7ff;
const COUNTER_MAX = 0xfff;
/** Plus grand horodatage sur 48 bits : au-delà, il serait tronqué et l'ordre rompu. */
const MS_MAX = 2 ** 48 - 1;

/** Dernier horodatage écrit et dernier compteur, pour ce processus (jamais persistés). */
let lastMs = -1;
let lastCounter = 0;

/**
 * Identifiants UUID v7 : 48 bits d'horodatage, 12 bits de compteur (`rand_a`), 62 bits d'aléa (`rand_b`). Triables
 * chronologiquement, générés localement sans coordination (compatible avec une future collaboration).
 *
 * Dans un même processus, deux appels successifs rendent des identifiants **strictement croissants** (RFC 9562 § 6.2,
 * méthode 1, compteur de longueur fixe) : à la première valeur d'une milliseconde le compteur part d'une valeur aléatoire
 * de 11 bits (marge avant le débordement) ; dans la même milliseconde il est incrémenté. Horloge qui recule : l'horodatage
 * de l'appel précédent est repris ; débordement du compteur : cet horodatage plus une milliseconde, compteur aléatoire.
 * Un `now` plus grand que le précédent est écrit tel quel. D'un poste à l'autre, l'ordre reste celui du temps (au hasard
 * dans une même milliseconde). Le rejeu n'appelle pas cette fonction : il reprend les identifiants imposés.
 */
export function newId(now: number = Date.now()): string {
  if (replay !== null && replay.at < replay.ids.length) return replay.ids[replay.at++]!;
  const id = freshId(now);
  if (replay !== null) replay.at = replay.ids.push(id);
  return id;
}

/** Identifiants d'un geste mené deux fois (`backend/shared/share-run.ts`) : ceux de la première fois resservent, dans le même ordre. */
let replay: { ids: string[]; at: number } | null = null;
/** Mène `work`, synchrone : les identifiants qu'il demande sont ceux d'`ids`, puis des neufs, ajoutés à `ids`. */
export function withIds<T>(ids: string[], work: () => T): T {
  const before = replay;
  replay = { ids, at: 0 };
  try {
    return work();
  } finally {
    replay = before;
  }
}

/**
 * Ordinateur d'une équipe (D-535) : douze chiffres hexadécimaux qui terminent chaque identifiant fait ici, à la place du hasard. Un collègue ne
 * peut donc pas recréer, sous un autre type ou un autre nom, une ligne qu'il a reçue. `null` : pas d'équipe, la fin reste du hasard.
 */
let maker: string | null = null;
export function setIdMaker(mark: string | null): void {
  if (mark !== null && !/^[0-9a-f]{12}$/.test(mark)) throw new Error('Marque d’ordinateur mal formée.');
  maker = mark;
}

function freshId(now: number): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const randomCounter = ((bytes[6]! << 8) | bytes[7]!) & COUNTER_START_MAX;
  const asked = Math.floor(now);
  let ms = Number.isFinite(asked) && asked > 0 ? Math.min(asked, MS_MAX) : 0;
  let counter: number;
  if (ms > lastMs) counter = randomCounter;
  else {
    ms = lastMs;
    counter = lastCounter + 1;
    if (counter > COUNTER_MAX && ms < MS_MAX) {
      ms += 1;
      counter = randomCounter;
    }
  }
  lastMs = ms;
  lastCounter = counter;
  let ts = ms;
  for (let i = 5; i >= 0; i--) {
    bytes[i] = ts & 0xff;
    ts = Math.floor(ts / 256);
  }
  bytes[6] = 0x70 | (counter >> 8);
  bytes[7] = counter & 0xff;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${maker ?? hex.slice(20)}`;
}

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
