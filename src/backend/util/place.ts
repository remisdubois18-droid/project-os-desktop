import { lstatSync, realpathSync, statSync, type BigIntStats } from 'node:fs';
import { join } from 'node:path';

/**
 * Comparaison du contrôle de place (D229-COPIES-SANS-LIEN, D229-DOSSIER-RESERVE ; D-231) : le chemin réel relevé d'un dossier
 * est-il celui attendu (chemin réel de son parent suivi de son nom) ?
 * - identiques : oui, sur toute plate-forme ;
 * - Windows (NTFS, insensible à la casse) : à la casse près ;
 * - macOS (APFS et HFS+, insensibles à la casse et à la forme Unicode ; HFS+ rend les noms en forme décomposée, NFD) : à la
 *   casse et à la forme près (comparaison en forme composée, NFC), jamais un faux refus d'un dossier accentué ;
 * - ailleurs (Linux) : une autre casse ou une autre forme est un autre nom, donc un autre dossier.
 */
export function samePlace(actual: string, expected: string, platform: NodeJS.Platform): boolean {
  if (actual === expected) return true;
  if (platform === 'win32') return actual.toLowerCase() === expected.toLowerCase();
  if (platform === 'darwin') return actual.normalize('NFC').toLowerCase() === expected.normalize('NFC').toLowerCase();
  return false;
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Règle à deux signes (D233-DISQUE-SANS-LETTRE, point 14 de D-226, option (c), « en laissant le choix ») : une seule    */
/* définition, ici (CH-12). Aucune variable d'environnement : les relevés s'injectent par paramètre.                      */
/* ------------------------------------------------------------------------------------------------------------------ */

/**
 * Verdict de place d'un dossier créé par Project OS sous une racine :
 * - `here` : à sa place (ou rien ne permet de dire le contraire) ;
 * - `elsewhere` : son chemin réel se relève et n'est pas celui attendu (refus dur, jamais levable) ;
 * - `unletteredMount` : **les deux signes réunis** : son volume diffère de celui de son dossier parent **et** son chemin réel
 *   ne se relève pas (sous Windows, une jonction vers un disque monté sans lettre de lecteur ; hypothèse lue dans libuv, non
 *   éprouvée sous Windows). Seul refus que la personne peut lever, pour ce dossier, sur ce poste (`app/mount-permits.ts`).
 * Un seul signe ne suffit jamais : un disque ou un partage réseau monté dans un dossier (autre volume, chemin lisible et juste)
 * est à sa place ; un chemin réel illisible sur le même volume l'est aussi (comme avant D-233).
 */
export type PlaceVerdict = 'here' | 'elsewhere' | 'unletteredMount';

export interface PlaceVerdictInput {
  /** Volume du dossier parent (`dev`, `bigint`), `null` s'il n'a pas pu être relevé. */
  parentDev: bigint | null;
  /** Volume du dossier lui-même, `null` s'il n'a pas pu être relevé. */
  dev: bigint | null;
  /** Chemin attendu (chemin réel de la racine suivi du chemin relatif), `null` s'il ne se relève pas. */
  expected: string | null;
  /** Chemin réel du dossier, `null` s'il ne se relève pas. */
  actual: string | null;
  platform: NodeJS.Platform;
}

/** Table de la fiche D233-DISQUE-SANS-LETTRE (section 1) ; fonction pure. Les volumes sont comparés en `bigint`. */
export function placeVerdict(input: PlaceVerdictInput): PlaceVerdict {
  const { parentDev, dev, expected, actual, platform } = input;
  const unreadable = actual === null;
  const otherVolume = parentDev !== null && dev !== null && parentDev !== dev;
  if (unreadable && otherVolume) return 'unletteredMount';
  if (!unreadable && expected !== null && !samePlace(actual, expected, platform)) return 'elsewhere';
  return 'here';
}

/** Ce que le relevé d'un nœud donne : volume et numéro en `bigint` (jamais arrondis au-delà de 2^53) et son type. */
export type PlaceStat = Pick<BigIntStats, 'dev' | 'ino' | 'isDirectory' | 'isSymbolicLink'>;

/** Relevés du contrôle de place : ceux de Node pour le produit ; un essai les remplace (paramètres, jamais une variable d'environnement). */
export interface PlaceReads {
  /** Suit les liens : relevé du parent du premier niveau (la racine choisie peut être un lien ou une jonction). */
  stat(path: string): PlaceStat;
  /** Ne suit pas les liens : relevé de chaque niveau. */
  lstat(path: string): PlaceStat;
  /** Chemin réel ; lève s'il ne se relève pas. */
  realpath(path: string): string;
  /** Plate-forme pour la comparaison des chemins ; absente : celle du processus. */
  platform?: NodeJS.Platform | undefined;
}

/** Relevés par défaut (ceux de Node). */
export const NODE_PLACE_READS: PlaceReads = {
  stat: (path) => statSync(path, { bigint: true }),
  lstat: (path) => lstatSync(path, { bigint: true }),
  realpath: (path) => realpathSync.native(path),
};

/** Relevés d'un essai : les valeurs données remplacent celles de Node, le reste est inchangé. */
export function placeReads(over: { [K in keyof PlaceReads]?: PlaceReads[K] | undefined } = {}): PlaceReads {
  return {
    stat: over.stat ?? NODE_PLACE_READS.stat,
    lstat: over.lstat ?? NODE_PLACE_READS.lstat,
    realpath: over.realpath ?? NODE_PLACE_READS.realpath,
    platform: over.platform,
  };
}

/** Un niveau du chemin relevé sous la racine. */
export interface PlaceLevel {
  /** Chemin absolu du niveau. */
  path: string;
  /** Chemin relatif à la racine, avec des « / ». */
  rel: string;
  kind: 'link' | 'directory' | 'other';
  /** Verdict de place d'un dossier ; `here` pour un lien ou un fichier (jugés par `kind`). */
  verdict: PlaceVerdict;
  /** Volume et numéro du niveau (`lstat`, `bigint`). */
  dev: bigint;
  ino: bigint;
}

/**
 * Relève, sans rien créer, les niveaux `parts` sous `root` (marche de `requireConfinedPath`, sans la règle POSIX sur les
 * dossiers au-dessus) : `lstat` de chaque élément, arrêt au premier absent ou illisible, au premier lien et au premier élément
 * qui n'est pas un dossier (ces deux derniers sont rendus). **La racine elle-même n'est jamais contrôlée** : c'est le dossier
 * choisi par la personne. Volumes (décision 16 d'ORCH, une seule définition) :
 * - parent du **premier** niveau : `stat` en `bigint` (suit les liens : la racine peut être un lien ou une jonction) ;
 * - niveaux suivants : le volume (`lstat`) du niveau précédent, déjà relevé ;
 * - dossier lui-même : `lstat` en `bigint`.
 * Chemin attendu : chemin réel de la racine suivi du chemin relatif ; chemin illisible (racine ou dossier) : `null`.
 */
export function readPlaceSync(root: string, parts: readonly string[], reads: PlaceReads = NODE_PLACE_READS): PlaceLevel[] {
  const levels: PlaceLevel[] = [];
  const platform = reads.platform ?? process.platform;
  let parentDev: bigint | null = null;
  try {
    parentDev = reads.stat(root).dev;
  } catch {
    parentDev = null;
  }
  let realRoot: string | null = null;
  try {
    realRoot = reads.realpath(root);
  } catch {
    realRoot = null;
  }
  let cur = root;
  const done: string[] = [];
  for (const part of parts) {
    cur = join(cur, part);
    done.push(part);
    let st: PlaceStat;
    try {
      st = reads.lstat(cur);
    } catch {
      return levels; // absent (ou illisible) : rien n'est lu au-delà ; l'usage le dira
    }
    const rel = done.join('/');
    if (st.isSymbolicLink()) {
      levels.push({ path: cur, rel, kind: 'link', verdict: 'here', dev: st.dev, ino: st.ino });
      return levels;
    }
    if (!st.isDirectory()) {
      levels.push({ path: cur, rel, kind: 'other', verdict: 'here', dev: st.dev, ino: st.ino });
      return levels;
    }
    let actual: string | null;
    try {
      actual = reads.realpath(cur);
    } catch {
      actual = null;
    }
    const expected = realRoot === null ? null : join(realRoot, ...done);
    levels.push({ path: cur, rel, kind: 'directory', verdict: placeVerdict({ parentDev, dev: st.dev, expected, actual, platform }), dev: st.dev, ino: st.ino });
    parentDev = st.dev;
  }
  return levels;
}
