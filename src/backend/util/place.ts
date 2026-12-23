import { lstatSync, mkdirSync, realpathSync, statSync, type BigIntStats } from './fs';
import { isAbsolute, join, posix, relative, sep, win32 } from 'node:path';

/**
 * Comparaison du contrôle de place (D229-COPIES-SANS-LIEN, D229-DOSSIER-RESERVE ; D-231) : le chemin réel relevé d'un dossier
 * est-il celui attendu (chemin réel de son parent suivi de son nom) ?
 * - identiques : oui, sur toute plate-forme ;
 * - Windows (NTFS, insensible à la casse) : à la casse près ;
 * - macOS (APFS et HFS+, insensibles à la casse et à la forme Unicode ; HFS+ rend les noms en forme décomposée, NFD) : à la
 *   casse et à la forme près (comparaison en forme composée, NFC), jamais un faux refus d'un dossier accentué ;
 * - ailleurs (Linux) : une autre casse ou une autre forme est un autre nom, donc un autre dossier.
 *
 * Avenant D-240 de D233-DISQUE-SANS-LETTRE (quatrième recette Windows : un disque monté par `mountvol` dans un dossier rend pour
 * chemin réel le point de montage tel qu'il a été donné, suivi d'une barre) :
 * - une barre finale ne compte pas, d'aucun côté, sauf celle de la racine d'un volume (`/`, `C:\`, `\\?\Volume{…}\`) ;
 * - `reached`, s'il est donné, est le chemin par lequel le dossier a été atteint (le chemin relevé) : un dossier dont le chemin
 *   réel est ce chemin même (même comparaison : barre finale, casse, forme) est à sa place, même si le chemin réel de son parent
 *   est écrit sous une autre forme (nom court ou long sous Windows). C'est le cas d'un point de montage posé à cet endroit ; une
 *   jonction vers un autre dossier ou vers un disque avec lettre rend le chemin de sa cible, jamais celui par lequel on l'atteint.
 * Limite : un point de montage donné sous une forme qui n'est ni celle du chemin relevé ni celle du chemin réel du parent reste
 * « ailleurs ». Non éprouvé sous Windows réel avant la cinquième recette.
 */
export function samePlace(actual: string, expected: string, platform: NodeJS.Platform, reached?: string | null): boolean {
  const a = withoutEndBar(actual, platform);
  if (sameWriting(a, withoutEndBar(expected, platform), platform)) return true;
  return typeof reached === 'string' && sameWriting(a, withoutEndBar(reached, platform), platform);
}

/** Deux écritures du même chemin, selon la plate-forme (casse sous Windows ; casse et forme Unicode sous macOS). */
function sameWriting(a: string, b: string, platform: NodeJS.Platform): boolean {
  if (a === b) return true;
  if (platform === 'win32') return a.toLowerCase() === b.toLowerCase();
  if (platform === 'darwin') return a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();
  return false;
}

/**
 * Le chemin sans sa barre finale ; une racine au sens de `path.parse` garde la sienne (`C:\`, `/`, `\\server\share\`, `\\?\Volume{…}\` :
 * `C:` seul désignerait un autre dossier que `C:\`). Pour `\\?\UNC\…` et `\\?\GLOBALROOT\…`, la racine que rend `parse` est plus
 * courte : la barre de la racine du partage ou du volume est retirée, ce qui désigne le même lieu (relecture de D-240).
 */
function withoutEndBar(path: string, platform: NodeJS.Platform): string {
  const bar = platform === 'win32' ? /[\\/]$/ : /\/$/;
  if (!bar.test(path)) return path;
  if (path === (platform === 'win32' ? win32 : posix).parse(path).root) return path;
  return path.slice(0, -1);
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
  /** Chemin par lequel le dossier a été atteint (chemin relevé) ; absent : seule l'attente compte (`samePlace`, avenant D-240). */
  reached?: string | null | undefined;
}

/** Table de la fiche D233-DISQUE-SANS-LETTRE (section 1) ; fonction pure. Les volumes sont comparés en `bigint`. */
export function placeVerdict(input: PlaceVerdictInput): PlaceVerdict {
  const { parentDev, dev, expected, actual, platform, reached } = input;
  const unreadable = actual === null;
  const otherVolume = parentDev !== null && dev !== null && parentDev !== dev;
  if (unreadable && otherVolume) return 'unletteredMount';
  if (!unreadable && expected !== null && !samePlace(actual, expected, platform, reached)) return 'elsewhere';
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

/**
 * Relevés du contrôle de place des dossiers d'un document (`copyLink`, D229-COPIES-SANS-LIEN (5)) : chemin réel de Node et
 * plate-forme du processus pour le produit ; un essai les remplace pour jouer une jonction que Node ne voit pas comme un
 * lien (Windows, chemin de volume `\\?\Volume{…}\…`) ou la casse d'un autre système (paramètres, jamais une variable
 * d'environnement).
 */
export const COPY_PLACE: { realpath(path: string): string; platform?: NodeJS.Platform; stat?: (path: string) => PlaceStat; lstat?: (path: string) => PlaceStat } = { realpath: (path) => realpathSync.native(path) };

/**
 * Relevés du contrôle de place des dossiers d'un document (`util/place.ts`, une seule définition du relevé du volume, D233) :
 * ceux de Node, remplacés par ceux de `COPY_PLACE` quand un essai en injecte (chemin réel, volume du parent suivi et du dossier).
 */
export const copyReads = (): PlaceReads => placeReads({ realpath: COPY_PLACE.realpath, stat: COPY_PLACE.stat, lstat: COPY_PLACE.lstat, platform: COPY_PLACE.platform });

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
 * dossiers au-dessus) : `lstat` de chaque élément, arrêt au premier absent ou illisible, au premier lien, au premier élément
 * qui n'est pas un dossier, et au premier dossier dont le chemin réel mène ailleurs (verdict `elsewhere` ; décision d'ORCH, D-235,
 * étape 2 de D233 : rien n'est relevé, ni par `lstat` ni par le chemin réel, à travers une jonction hors de sa place). Ces trois
 * derniers sont rendus. Un disque monté sans lettre (`unletteredMount`) n'arrête pas le relevé : l'appelant peut l'admettre.
 * **La racine elle-même n'est jamais contrôlée** : c'est le dossier
 * choisi par la personne. Volumes (décision 16 d'ORCH, une seule définition) :
 * - parent du **premier** niveau : `stat` en `bigint` (suit les liens : la racine peut être un lien ou une jonction) ;
 * - niveaux suivants : le volume (`lstat`) du niveau précédent, déjà relevé ;
 * - dossier lui-même : `lstat` en `bigint`.
 * Chemin attendu d'un niveau (une seule définition ; correctif c2 de la session 1c, demande de l'étape 2 de D233, décision d'ORCH, D-234) :
 * - racine au chemin réel **lisible** : le chemin réel de la racine suivi du chemin relatif (inchangé) ;
 * - racine au chemin réel **illisible** : le chemin réel du **niveau précédent** suivi du nom du niveau, si ce chemin réel a été lu ;
 *   sinon aucune attente (`null`). Le premier niveau sous une telle racine reste donc sans attente (jamais `elsewhere`), mais une
 *   jonction plus bas qui mène ailleurs est rendue `elsewhere` (la réception la refusait déjà avant de passer sur cette marche,
 *   étape 2 de D233 : `foldersInPlace` de `sync/contents.ts`).
 * Chemin réel du dossier illisible : `null` (le niveau suivant, sous une racine illisible, n'a alors pas d'attente non plus).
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
  // Chemin réel du niveau précédent (`null` : premier niveau, ou chemin réel illisible) : l'attente quand la racine est illisible.
  let previousActual: string | null = null;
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
    const expected = realRoot !== null ? join(realRoot, ...done) : previousActual !== null ? join(previousActual, part) : null;
    const verdict = placeVerdict({ parentDev, dev: st.dev, expected, actual, platform, reached: cur });
    levels.push({ path: cur, rel, kind: 'directory', verdict, dev: st.dev, ino: st.ino });
    // Dossier qui mène ailleurs (refus dur, jamais levable) : rendu, et rien n'est relevé à travers lui. Un disque monté sans lettre
    // (`unletteredMount`) peut être admis par l'appelant : le relevé continue sous lui.
    if (verdict === 'elsewhere') return levels;
    parentDev = st.dev;
    previousActual = actual;
  }
  return levels;
}

/* ------------------------------------------------------------------------------------------------------------------ */
/* Marche commune « relever, créer un niveau, relever de nouveau » (D233-DISQUE-SANS-LETTRE, session 1c, avenant D-234 ;  */
/* demande P-9 n° 2 de D234-CHANGEMENT-DOSSIER) : une seule définition, ici (CH-12). Aucune variable d'environnement.      */
/* ------------------------------------------------------------------------------------------------------------------ */

/**
 * Pourquoi un niveau n'est pas un dossier ordinaire à sa place :
 * - `link` : un lien (vu par `lstat`) ;
 * - `elsewhere` : un dossier dont le chemin réel se relève et mène ailleurs (jonction hors de sa place) ;
 * - `unletteredMount` : un disque monté sans lettre de lecteur (règle à deux signes de `placeVerdict`) que l'appelant n'admet pas ;
 * - `other` : autre chose qu'un dossier (un fichier, par exemple).
 */
export type PlaceWalkCause = 'link' | 'elsewhere' | 'unletteredMount' | 'other';

/** Verdict de `walkPlaceSync` : le premier niveau qui n'est pas un dossier ordinaire à sa place, et pourquoi. */
export interface PlaceWalkVerdict {
  cause: PlaceWalkCause;
  /** Le niveau en cause, tel que relevé (chemin absolu, chemin relatif à la racine, volume et numéro en `bigint`). */
  level: PlaceLevel;
}

export interface PlaceWalkOptions {
  /** Relevés : ceux de Node par défaut ; un essai les remplace (`placeReads`). */
  reads?: PlaceReads | undefined;
  /**
   * Admission d'un disque monté sans lettre : l'appelant dit si ce niveau est admis (autorisation du poste, par exemple). Elle
   * n'est consultée **que** pour le verdict `unletteredMount`, jamais pour un lien, un dossier qui mène ailleurs ni autre chose
   * qu'un dossier. Elle peut l'être plus d'une fois pour un même niveau (chaque relevé refait après une création la consulte de
   * nouveau). Absente : rien n'est admis.
   */
  admits?: ((level: PlaceLevel) => boolean) | undefined;
  /**
   * Création demandée : `true`, celle de Node (`mkdirSync(path)`, jamais `recursive`) ; une fonction, celle de l'appelant ou d'un
   * essai, appelée avec le seul chemin du niveau à créer (elle crée **un** dossier dont le parent existe). Absente ou `false` :
   * rien n'est créé.
   */
  create?: boolean | ((path: string) => void) | undefined;
}

/**
 * Une partie que `walkPlaceSync` accepte : le **nom d'un seul niveau**. Jamais vide, ni `.`, ni `..`, ni avec « / », « \ » ou le
 * caractère nul, sur toute plate-forme (une telle partie ferait sortir la marche de la racine, ou en désignerait un autre niveau).
 * Pour un appelant qui trie ses parties avant la marche.
 */
export function isPlacePart(part: string): boolean {
  return typeof part === 'string' && part !== '' && part !== '.' && part !== '..' && !/[/\\\u0000]/.test(part);
}

/**
 * Marche des niveaux `parts` sous `root`, par `readPlaceSync` (relevés et règle de place : une seule définition). Elle rend, pour
 * le **premier niveau qui n'est pas un dossier ordinaire à sa place**, un verdict typé (`PlaceWalkCause`) ; sinon `null`.
 * **C'est l'appelant qui décide** de ce qu'un verdict veut dire pour lui (refus, message, ou rien : `refusalOf` du service des
 * documents tient `other` pour « aucun refus de place ») ; aucun appelant ne réinterprète un niveau lui-même.
 *
 * - **Condition sur les parties** (correctif de la revue de la session 1c, décision d'ORCH) : chaque partie est le nom d'un seul
 *   niveau (`isPlacePart` : jamais vide, `.`, `..`, ni avec « / », « \ » ou le caractère nul), et le chemin `root` suivi des parties
 *   est strictement sous `root`. Sinon la marche **lève une erreur de code `EINVAL`, avant tout relevé et toute création** : jamais
 *   un verdict, jamais `null`, rien de créé hors de la racine. Le message nomme la partie fautive, jamais le chemin complet.
 * - La racine n'est jamais jugée (dossier choisi par la personne) ; aucun niveau (`parts` vide) : `null`, rien relevé ni créé.
 * - Sans création : rien n'est créé ; le premier niveau absent (ou illisible) arrête la marche, sans verdict.
 * - Avec la création (`create`) : le premier niveau absent est créé seul, sans `recursive` (`EEXIST` toléré : quelqu'un d'autre
 *   vient de le créer) ; puis **tous** les niveaux sont relevés de nouveau, depuis le premier, et ainsi de suite jusqu'au dernier.
 *   Ce qui a pris la place d'un niveau juste créé (un lien, par exemple) est donc jugé avant toute création dessous. Un verdict
 *   arrête la marche : rien n'est créé sous un niveau refusé.
 * - Une erreur de création autre qu'`EEXIST` remonte telle quelle. Si un niveau reste absent après sa création (création sans
 *   effet, dossier retiré aussitôt, relevé refusé), l'erreur de son relevé remonte : jamais une boucle sans fin.
 *
 * Limite (celle de D-229 et D-231) : un échange du dossier entre ce relevé et l'usage du chemin reste traversé (Node n'offre pas
 * `openat`).
 */
export function walkPlaceSync(root: string, parts: readonly string[], options: PlaceWalkOptions = {}): PlaceWalkVerdict | null {
  for (const part of parts) {
    if (!isPlacePart(part)) throw Object.assign(new Error(`Partie de chemin refusée par la marche des dossiers : ${JSON.stringify(part)}`), { code: 'EINVAL' });
  }
  if (parts.length > 0) {
    // Filet : aucune partie acceptée ci-dessus ne fait sortir de la racine ; si le chemin n'était pas dessous, rien ne serait relevé ni créé.
    const rel = relative(root, join(root, ...parts));
    if (rel === '' || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
      throw Object.assign(new Error('Chemin refusé par la marche des dossiers : il n’est pas sous la racine.'), { code: 'EINVAL' });
    }
  }
  const reads = options.reads ?? NODE_PLACE_READS;
  const create = options.create === true ? (path: string): void => void mkdirSync(path) : options.create || null;
  let created = -1;
  for (;;) {
    const levels = readPlaceSync(root, parts, reads);
    for (const level of levels) {
      if (level.kind === 'link') return { cause: 'link', level };
      if (level.kind === 'other') return { cause: 'other', level };
      if (level.verdict === 'elsewhere') return { cause: 'elsewhere', level };
      if (level.verdict === 'unletteredMount' && !(options.admits?.(level) ?? false)) return { cause: 'unletteredMount', level };
    }
    if (levels.length >= parts.length || create === null) return null;
    const missing = join(root, ...parts.slice(0, levels.length + 1));
    if (levels.length <= created) {
      // Le niveau créé au tour précédent n'est toujours pas relevé : son relevé dit pourquoi (il lève), jamais un tour de plus.
      reads.lstat(missing);
      throw Object.assign(new Error(`Dossier créé puis introuvable : ${missing}`), { code: 'ENOENT' });
    }
    created = levels.length;
    try {
      create(missing);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
  }
}
