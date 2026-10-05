/**
 * Magasin des contenus de l'espace (C5, `docs/CONTRACTS.md` §9.1 points 3 et 9 ; implémentation de K de `FilesPort`,
 * `src/backend/modules/types.ts`) : contenus rangés à plat sous `CONTENTS_DIR` (`files/.contents/<sha256>`), adressés
 * par empreinte, en lecture seule.
 * - `stage` : copie d'un fichier du poste (chemin absolu), empreinte calculée pendant la copie, `fsync`, renommage
 *   atomique d'un temporaire du magasin (même volume) ; le contenu rangé est **toujours** remplacé par la copie vérifiée
 *   (un rangé altéré à taille égale est ainsi réparé, revue MC48-K-6 ; un lien rangé à l'empreinte est remplacé, jamais
 *   suivi) ; source ouverte puis décrite par son descripteur (une FIFO ne bloque pas) ; le dépôt n'est **pas** une
 *   opération.
 * - `materialize` : copie d'un contenu du magasin vers `files/…` (segments portables seulement, jamais sous
 *   `CONTENTS_DIR` ni ses alias reconnus, jamais dans un dossier propre au poste) ; dossiers parents contrôlés un à un
 *   (vrais dossiers, aucun lien) **avant** toute création ; temporaire ouvert dans le magasin (jamais dans `files/…`,
 *   donc jamais transmis par la sauvegarde ni l'état initial), empreinte et taille vérifiées, `fsync` ; chemin réel du
 *   parent contrôlé (identité de chaque dossier) juste avant **et** après le renommage, fichier retiré s'il est sorti de
 *   `files/` ; jamais de `chmod`
 *   sur la cible (revue MC48-K-1 ; sous Windows seulement, cible ordinaire à lien unique rendue inscriptible avant le
 *   remplacement) ; le temporaire n'est touché que par le descripteur de son écriture (`fsync`, `fchmod`, `fstat`),
 *   puis relu par `lstat` juste avant le renommage (fichier ordinaire, même `dev`/`ino`, revue MC49-K-1) ; la cible est
 *   relue **après** le renommage (revue MC50-K-3). Modes (revue MC50-K-6) : contenu rangé en 400, sortie en 644 ou 444.
 * - **Dossiers sûrs (revues MC49-K-2, MC50-K-1, MC50-K-2 ; choix R-42 révisé de la coordination)** : sous POSIX, chaque
 *   dossier par lequel le magasin écrit — le magasin, `files/`, leurs parents (par le chemin donné **et** par le chemin
 *   réel), et chaque dossier traversé ou créé par `materialize` — doit appartenir à l'utilisateur ou à l'administrateur
 *   et ne pas être inscriptible par tous sans bit collant ; un lien dans les parents n'est **jamais** refusé en soi
 *   (macOS `/var`, `/tmp`, Fedora Atomic `/home`). L'écriture par le **groupe** est admise (umask 002, groupe privé,
 *   dossier `2775`). Le chemin est résolu **pas à pas** : chaque lien rencontré pendant la résolution (chemin donné,
 *   cible absolue ou relative, chaîne) doit appartenir à l'utilisateur ou à root (revue MC52-K-1), une cible de lien
 *   doit être de l'UTF-8 exact (MC53-L-2) ; un refus de lecture dit « accès refusé » (MC52-K-5) ; une marche
 *   **incomplète** (élément absent, lien sans cible) n'admet jamais une lecture par le chemin donné : contenu absent, ou
 *   « Dossier de l’espace introuvable » quand c'est l'espace qui manque, jamais un `ENOENT` brut (MC52-K-3, MC53-L-1,
 *   L-4) ; `files/` et le magasin sont créés par le chemin réel de la marche ; les gardes de `stage` et `materialize`
 *   comparent l'**identité** des dossiers (`dev`, `ino`, `lstat` sans suivi : espace, `files/`, magasin, parents de la
 *   cible), jamais des chaînes de chemin (revue MC54-L-1, choix R-42 de la coordination : sous macOS, `realpath(3)` rend
 *   les noms du disque, casse ou forme NFD, que la marche ne connaît pas).
 * - **Limite écrite (revue MC52-K-4, M7)** : `O_NOCTTY` à l'ouverture de la source n'est couvert par aucun test (aucun
 *   terminal de contrôle dans l'essai).
 * - **Limite écrite, telle que constatée (revues MC48-K-3, MC49-K-2, MC50-K-2)** : Node n'offre ni `openat` ni
 *   `renameat`. Un acteur qui agit sous le **même compte**, ou un **membre du groupe** d'un dossier inscriptible par le
 *   groupe, ou un compte nommé par une **ACL** (revue MC54-L-4 : sous Linux, le masque de l'ACL paraît dans les bits du
 *   groupe, que le contrôle admet ; sous macOS, une ACL `chmod +a` n'y paraît pas du tout), et remplace un dossier entre
 *   la marche et l'usage peut faire écrire hors de `files/` **ou faire lire un contenu substitué** (mesuré : 2 à 4 sur
 *   2 000), y compris pour un appel accepté ; le retrait d'après renommage se fait **par chemin** : un nouveau remplacement entre la relecture
 *   (`dev`/`ino`) et le retrait peut faire retirer un homonyme dehors, y compris par **réemploi du numéro d'inode** de
 *   notre fichier retiré (observé sous Linux) ; de même, un parent vide retiré puis recréé par un tel acteur peut
 *   recevoir le même numéro d'inode, que la garde par identité ne distingue pas (revue MC55-K-5). Sens inverse, faux refus
 *   théorique : un numéro d'inode qui change entre deux `lstat` (FAT sous Linux, overlayfs `xino=off` sur deux systèmes de
 *   fichiers, CIFS `noserverino`) fait refuser l'opération, sans rien écrire à tort. Sous Windows : contrôles de propriété absents,
 *   limite écrite seulement. Les sauvegardes et l'état initial refusent les liens : rien de tel n'arrive d'un autre
 *   poste.
 * - **Faux positifs écrits (revue MC51-K-7)** : un espace sur un disque NTFS monté sous Linux sans gestion des droits
 *   (ntfs-3g sans l'option `permissions`) ou sur `/mnt/c` de WSL (drvfs sans métadonnées) voit tous ses dossiers en 777 :
 *   toutes les écritures du magasin y sont refusées (« inscriptible par tous les comptes ») ; l'ouverture reste possible.
 *   De même (revue MC53-L-8) : partage CIFS monté avec `dir_mode=0777` ; NFSv4 sans correspondance des noms (dossiers
 *   vus à `nobody`, « d’un autre compte ») ; sous-dossier d'un dossier de groupe créé par un collègue (autre compte) ;
 *   lien posé par un compte de service (ni l'utilisateur ni root) ; [hypothèse] clé FAT/exFAT sous macOS (777). Lectures
 *   comprises.
 * - fichiers temporaires d'un arrêt brutal : retirés par `cleanTemporaries()`, appelée explicitement à l'ouverture
 *   (jamais par le constructeur, qui ne touche pas au disque : revue MC48-K-7) ; seuls les noms `.pos-tmp-…` du magasin
 *   sont visés, jamais un contenu.
 * - aucune dépendance au réseau : la présence au point et avant le rejeu relève de `sync` (§9.1 point 9).
 */
import { createHash, randomBytes } from 'node:crypto';
import fs, { chmodSync, closeSync, constants, createReadStream, fchmodSync, fstatSync, fsyncSync, lstatSync, openSync, readdirSync, readlinkSync, rmSync, statSync, unlinkSync, writeSync, type BigIntStats, type Stats } from 'node:fs';
import { basename, dirname, isAbsolute, join, parse, posix, resolve, sep, win32 } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { fileRefSchema, isSafeFileRefName, SHA256_HEX, withoutInvisibleChars, type FileRef } from '../../core/contracts/capture';
import { portableFileName } from '../../core/domain/archive-paths';
import type { BackendModule, FilesPort } from '../modules/types';
import { CONTENTS_DIR_NAME, isReservedFilesEntry, isShortNameAlias, isUnderContentsDir, resolvedFilesSegment, workspacePaths } from '../workspace/layout';

const TMP_PREFIX = '.pos-tmp-';
/** Longueur bornée d'un chemin relatif donné à `materialize` (caractères). */
export const MATERIALIZE_PATH_MAX = 1024;
/** Mode d'un contenu rangé (revue MC50-K-6, choix R-42 de la coordination) : lisible par l'utilisateur seul. */
export const STORED_MODE = 0o400;
/** Modes d'un fichier écrit dans `files/` : ordinaire, ou en lecture seule (`readOnly`). */
export const OUTPUT_MODE = 0o644;
export const OUTPUT_READONLY_MODE = 0o444;
/** Caractères échappés dans un message (revues MC49-K-7, MC50-K-5) : contrôle, sens d'écriture, ignorables. */
const ESCAPED_IN_MESSAGE = /[\p{Cc}\p{Default_Ignorable_Code_Point}\u061c\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu;
/** Lecture d'une source sans blocage (une FIFO n'attend pas d'écrivain) ni suivi de lien, quand le système l'offre. */
const READ_NONBLOCK = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0) | (constants.O_NOCTTY ?? 0);
const READ_NOFOLLOW = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0) | (constants.O_NOCTTY ?? 0);

function validRef(ref: FileRef): FileRef {
  const r = fileRefSchema.safeParse(ref);
  if (!r.success) throw new PosError('VALIDATION', 'Référence de fichier invalide (empreinte, taille ou nom).');
  return r.data;
}

function escaped(text: string): string {
  return JSON.stringify(text).replace(ESCAPED_IN_MESSAGE, (c) => {
    const cp = c.codePointAt(0)!;
    return cp > 0xffff ? `\\u{${cp.toString(16)}}` : `\\u${cp.toString(16).padStart(4, '0')}`;
  });
}

/** Segment montré dans un message : tel que reçu, **tronqué avant d'être échappé** (revues MC48-K-12, MC50-K-5). */
function shown(segment: string): string {
  const cps = [...segment];
  return cps.length > 60 ? `${escaped(cps.slice(0, 60).join(''))}…` : escaped(segment);
}

/** Chemin montré dans un message : entier, ou sa **fin** s'il est long, jamais coupé au milieu (revue MC50-K-2). */
function shownPath(path: string): string {
  const cps = [...path];
  return cps.length > 120 ? `…${escaped(cps.slice(-119).join(''))}` : escaped(path);
}

/**
 * Nom affiché conforme à `fileRefSchema`, quel que soit le nom du fichier du poste : caractères invisibles retirés par
 * la fonction du contrat (`withoutInvisibleChars`, seule source de cette règle, revue MC50-CO-3), puis
 * `portableFileName` ; `fichier` en dernier recours.
 */
export function displayName(name: string): string {
  if (name.length <= 255 && isSafeFileRefName(name)) return name;
  const cleaned = portableFileName(withoutInvisibleChars(name), 'fichier', 255);
  return cleaned.length <= 255 && isSafeFileRefName(cleaned) ? cleaned : 'fichier';
}

const COMPONENT_TOO_LONG = Symbol('composant trop long');
/** Refus d'un composant trop long du chemin de l'espace (revue MC66-K-1) : la règle et le remède, même texte partout. */
export const COMPONENT_TOO_LONG_MESSAGE =
  'un nom de dossier du chemin de l’espace dépasse la longueur admise par le système (255 caractères sous Windows, 255 octets ailleurs) ; raccourcissez ce nom.';

/** Erreur du système de fichiers rendue au contrat (revue MC48-K-8) : jamais une erreur Node brute. */
export function fsError(e: unknown, what: string): PosError {
  if (PosError.is(e)) return e;
  const code = (e as { code?: string } | null)?.code;
  if (code === 'EEXIST' || code === 'ENOTDIR' || code === 'EISDIR') return new PosError('VALIDATION', `${what} : un fichier ou un dossier occupe déjà ce chemin.`);
  if (code === 'ENOENT') return new PosError('NOT_FOUND', `${what} : élément disparu pendant l’opération.`);
  // Revue MC53-L-4 : refus du système expliqué, jamais un code brut seul.
  if (code === 'EACCES') return new PosError('VALIDATION', `${what} : accès refusé par le système (droits d’un dossier du chemin).`);
  // Revue MC54-L-5 : sous Windows, `EPERM` et `EBUSY` viennent d'ordinaire d'un fichier ouvert par un autre programme.
  if (code === 'EPERM' || code === 'EBUSY') return new PosError('VALIDATION', `${what} : opération refusée par le système (fichier ou dossier peut-être ouvert par un autre programme, ou droits insuffisants).`);
  if (code === 'EROFS') return new PosError('VALIDATION', `${what} : système de fichiers en lecture seule.`);
  if (code === 'ENAMETOOLONG' && (e as { [COMPONENT_TOO_LONG]?: boolean })[COMPONENT_TOO_LONG]) return new PosError('VALIDATION', `${what} : ${COMPONENT_TOO_LONG_MESSAGE}`);
  if (code === 'ENAMETOOLONG') return new PosError('VALIDATION', `${what} : nom ou chemin trop long pour le système.`);
  return new PosError('INTERNAL', `${what} : erreur du système de fichiers${code ? ` (${code})` : ''}.`);
}

/** Temporaire écrit : identité relevée **sur le descripteur** de l'écriture (revue MC49-K-1), en `bigint` (MC50-K-6). */
interface WrittenTemp {
  sha256: string;
  size: number;
  dev: bigint;
  ino: bigint;
}

/**
 * Copie le descripteur ouvert `fromFd` vers `to` (création exclusive, jamais à travers un lien) en calculant empreinte
 * et taille ; tout ce qui suit l'écriture passe par le **descripteur** (revue MC49-K-1) : `fsync` (MC48-K-11), mode final
 * (`fchmod`), identité (`fstat`) ; jamais un `chmod`, `stat` ni une réouverture par chemin.
 */
async function copyHashing(fromFd: number, to: string, limit: number | null, finalMode: number): Promise<WrittenTemp> {
  const hash = createHash('sha256');
  let size = 0;
  const fd = openSync(to, 'wx', 0o600);
  try {
    for await (const chunk of createReadStream('', { fd: fromFd, autoClose: false }) as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (limit !== null && size > limit) throw new PosError('VALIDATION', `Fichier trop volumineux (au-delà de ${limit} octets) : rien n’est copié.`);
      hash.update(chunk);
      let off = 0;
      while (off < chunk.length) off += writeSync(fd, chunk, off, chunk.length - off);
    }
    fsyncSync(fd);
    fchmodSync(fd, finalMode);
    const st = fstatSync(fd, { bigint: true });
    return { sha256: hash.digest('hex'), size, dev: st.dev, ino: st.ino };
  } finally {
    closeSync(fd);
  }
}

function lstatOrNull(path: string): Stats | null {
  try {
    return lstatSync(path);
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return null;
    throw e;
  }
}

function lstatBig(path: string): BigIntStats | null {
  try {
    return lstatSync(path, { bigint: true });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return null;
    throw e;
  }
}

/** Notre fichier ordinaire (même `dev`/`ino` que l'écriture), jamais un lien ni un autre fichier. */
function isOurs(st: BigIntStats | null, written: WrittenTemp): boolean {
  return !!st && !st.isSymbolicLink() && st.isFile() && st.dev === written.dev && st.ino === written.ino;
}

/** Juste avant le renommage : le temporaire est toujours **notre** fichier ordinaire (revue MC49-K-1). */
function requireOurTemp(tmp: string, written: WrittenTemp): void {
  if (!isOurs(lstatBig(tmp), written)) throw new PosError('VALIDATION', 'Fichier temporaire du magasin remplacé pendant la copie : refusé.');
}

/**
 * Juste après le renommage (revue MC50-K-3) : la cible est **notre** fichier ; sinon (lien ou autre fichier posé entre la
 * relecture et le renommage) un lien est retiré (jamais sa cible), un autre fichier est laissé, et l'appel est refusé.
 */
function requireOurPlaced(target: string, written: WrittenTemp): void {
  const st = lstatBig(target);
  if (isOurs(st, written)) return;
  if (st?.isSymbolicLink()) unlinkSync(target);
  throw new PosError('VALIDATION', 'Fichier remplacé au moment du renommage : refusé.');
}

/** Objet d'un contrôle : un refus de lecture dit « accès refusé », jamais « écriture refusée » (revue MC52-K-5). */
export type Purpose = 'write' | 'read';
const REFUSED: Record<Purpose, string> = {
  write: 'écriture refusée (un autre compte pourrait la détourner)',
  read: 'accès refusé (un autre compte pourrait substituer le contenu)',
};
/** Liens suivis au plus pendant la résolution d'un chemin (comme `MAXSYMLINKS` de Linux). */
const MAX_LINKS = 40;

/**
 * POSIX (revues MC49-K-2, MC50-K-1, MC50-K-2 ; choix R-42 révisé de la coordination) : un dossier par lequel le magasin
 * écrit ou lit est **sûr** s'il appartient à l'utilisateur ou à l'administrateur (`uid` 0) et n'est pas inscriptible par
 * tous sans bit collant. L'écriture par le **groupe** est admise (umask 002, groupe privé, dossier de groupe `2775`) :
 * limite écrite (un membre du groupe peut détourner une écriture). Sous Windows : limite écrite seulement.
 */
function requireTrustedDir(path: string, purpose: Purpose, st: Stats | BigIntStats = statSync(path)): void {
  if (process.platform === 'win32' || typeof process.getuid !== 'function') return;
  const uid = Number(st.uid);
  const mode = Number(st.mode);
  if (uid !== process.getuid() && uid !== 0) throw new PosError('VALIDATION', `Dossier ${shownPath(path)} d’un autre compte : ${REFUSED[purpose]}.`);
  if ((mode & 0o002) !== 0 && (mode & 0o1000) === 0) throw new PosError('VALIDATION', `Dossier ${shownPath(path)} inscriptible par tous les comptes : ${REFUSED[purpose]}.`);
}

/** Identité d'un élément du chemin, **sans suivre** de lien (revue MC54-L-1) : `dev`, `ino`, et s'il est un dossier. */
interface Ident {
  dev: bigint;
  ino: bigint;
  dir: boolean;
}

function identOf(path: string): Ident | null {
  const st = lstatBig(path);
  return st ? identOfStat(st) : null;
}

function identOfStat(st: BigIntStats): Ident {
  return { dev: st.dev, ino: st.ino, dir: st.isDirectory() };
}

/**
 * Chaque élément est toujours **le même** (même `dev`/`ino`, même nature) : un dossier remplacé par un lien, déplacé ou
 * recréé est vu, sans jamais comparer des chaînes de chemin (revue MC54-L-1).
 */
function sameIdents(paths: readonly string[], ids: readonly Ident[]): boolean {
  try {
    return paths.every((p, i) => {
      const now = identOf(p);
      const was = ids[i]!;
      return !!now && now.dev === was.dev && now.ino === was.ino && now.dir === was.dir;
    });
  } catch {
    return false;
  }
}

/**
 * Résultat de la marche : chemin réel atteint ; si elle est **incomplète** (élément absent ou qui n'est pas un dossier),
 * l'indice, dans le chemin donné, de l'élément dont la résolution s'est arrêtée (`stoppedAt`), et si l'arrêt est venu
 * de la cible d'un lien (`inLink`).
 */
export interface Walk {
  real: string;
  stoppedAt: number | null;
  inLink: boolean;
  /** Arrêt sur un élément qui existe mais n'est pas un dossier (fichier ordinaire, par exemple). */
  notDir: boolean;
  /** Nombre d'éléments du chemin donné. */
  given: number;
  /**
   * Identité de chaque élément du chemin donné, relevée par le **même** `lstat` que son contrôle (revue MC55-K-1) ;
   * `null` pour un élément non atteint.
   */
  idents: (Ident | null)[];
}

/**
 * Le chemin `dir` résolu **pas à pas** comme le fait le système (revue MC52-K-1, choix R-42 de la coordination) : chaque
 * **lien rencontré pendant la résolution** — du chemin donné, de la cible d'un lien (absolue ou relative), d'une chaîne
 * de liens — doit appartenir à l'utilisateur ou à l'administrateur (un lien posé par un autre compte, même caché derrière
 * un lien de l'utilisateur ou de root, pourrait être rebasculé à tout moment), et chaque **vrai dossier** traversé doit
 * être sûr (`requireTrustedDir`, sur le `lstat` déjà fait, revue MC53-L-7) : ainsi le chemin donné **et** le chemin réel
 * sont contrôlés (revue MC50-K-2). Un lien n'est **jamais** refusé en soi (macOS `/var`, `/tmp`, Fedora Atomic `/home` :
 * liens de root). Une cible de lien est lue en **octets** : une cible qui n'est pas de l'UTF-8 exact est refusée (revue
 * MC53-L-2 : décodée avec perte, elle ferait croire l'élément absent). Au-delà de `MAX_LINKS` liens : refus. La marche
 * s'arrête au premier élément absent (lien sans cible compris) et le **rend** : une marche incomplète n'admet jamais une
 * lecture par le chemin donné (revue MC53-L-1, choix R-42 de la coordination). Rend `null` sous Windows (aucun contrôle).
 * `uid` : compte dont les liens sont admis (avec root) ; `process.getuid()` par défaut, lu une fois ; paramètre exposé
 * pour l'essai hors root (revue MC54-L-3). Les dossiers restent comparés au compte du processus.
 */
export function requireTrustedAncestry(dir: string, purpose: Purpose = 'write', uid: number | null = typeof process.getuid === 'function' ? process.getuid() : null): Walk | null {
  if (process.platform === 'win32' || uid === null) return null;
  const full = resolve(dir);
  const given = full.split(sep).filter((p) => p.length > 0);
  const pending = given.map((part, at) => ({ part, at, inLink: false })).reverse();
  let real = parse(full).root;
  requireTrustedDir(real, purpose);
  const idents: (Ident | null)[] = given.map(() => null);
  const stop = (at: number, inLink: boolean, notDir: boolean): Walk => ({ real, stoppedAt: at, inLink, notDir, given: given.length, idents });
  let links = 0;
  while (pending.length > 0) {
    const { part, at, inLink } = pending.pop()!;
    if (part === '.') continue;
    if (part === '..') {
      real = dirname(real);
      continue;
    }
    const next = join(real, part);
    const l = lstatBig(next);
    if (!l) return stop(at, inLink, false);
    if (!inLink) idents[at] = identOfStat(l);
    if (l.isSymbolicLink()) {
      if (Number(l.uid) !== uid && Number(l.uid) !== 0) throw new PosError('VALIDATION', `Lien ${shownPath(next)} d’un autre compte dans le chemin de l’espace : ${REFUSED[purpose]}.`);
      links += 1;
      if (links > MAX_LINKS) throw new PosError('VALIDATION', `Chemin de l’espace : plus de ${MAX_LINKS} liens enchaînés, refusé.`);
      const raw = readlinkSync(next, { encoding: 'buffer' });
      const target = raw.toString('utf8');
      if (!Buffer.from(target, 'utf8').equals(raw)) throw new PosError('VALIDATION', `Lien ${shownPath(next)} : nom de lien illisible (cible hors UTF-8), ${REFUSED[purpose]}.`);
      if (isAbsolute(target)) real = parse(target).root;
      pending.push(...target.split(sep).filter((p) => p.length > 0).map((p) => ({ part: p, at, inLink: true })).reverse());
      continue;
    }
    if (!l.isDirectory()) return stop(at, inLink, true);
    real = next;
    requireTrustedDir(real, purpose, l);
  }
  return { real, stoppedAt: null, inLink: false, notDir: false, given: given.length, idents };
}

/** La marche s'est arrêtée **au-dessus** de `files/` : c'est le dossier de l'espace (ou un parent) qui manque. */
function workspaceMissing(w: Walk | null): boolean {
  return !!w && w.stoppedAt !== null && w.stoppedAt < w.given - 2;
}

const WORKSPACE_MISSING = 'Dossier de l’espace introuvable (déplacé, retiré, ou lien sans cible) : rien n’est lu ni écrit.';
const WORKSPACE_NOT_DIR = 'Le chemin de l’espace mène à un fichier, pas à un dossier : rien n’est lu ni écrit.';

/** Erreur d'un espace introuvable : absent (`NOT_FOUND`) ou fichier à sa place (`VALIDATION`, revue MC54-L-5). */
function workspaceError(w: { notDir: boolean } | null): PosError {
  return w?.notDir ? new PosError('VALIDATION', WORKSPACE_NOT_DIR) : new PosError('NOT_FOUND', WORKSPACE_MISSING);
}

/**
 * Marche éteinte (Windows) : l'espace absent, ou un fichier à sa place (lien suivi pour la nature), dit tel quel (revues
 * MC54-L-5, MC55-K-4, MC56-K-4) ; `null` si c'est bien un dossier.
 */
function workspaceOffError(workspace: string): PosError | null {
  try {
    return statSync(workspace).isDirectory() ? null : workspaceError({ notDir: true });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return workspaceError(null);
    // Boucle de liens à la place de l'espace (revue MC57-K-3) : refus dit, jamais `INTERNAL (ELOOP)`.
    if (code === 'ELOOP') return new PosError('VALIDATION', `Chemin de l’espace : boucle de liens, refusé.`);
    throw e;
  }
}

/**
 * Borne d'un composant du chemin de l'espace, celle du système (revue MC66-K-1) : sous Windows, 255 unités UTF-16
 * (NTFS, FAT, exFAT ; `String.length`) ; ailleurs, 255 octets UTF-8 (ext4, xfs, btrfs, tmpfs). Plateforme en paramètre
 * pour un essai de la règle de chaque système depuis un seul. Limite écrite (revue MC66-K-6) : un volume monté sous Linux
 * qui compte en UTF-16 (vfat, exfat, ntfs3, CIFS) peut admettre un nom de plus de 255 octets ; le magasin le refuse.
 */
export function componentTooLong(component: string, platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'win32' ? component.length > 255 : Buffer.byteLength(component, 'utf8') > 255;
}

/**
 * Un composant du chemin dépasse la borne du système ? Chemin découpé selon le système (revue MC67-K-1) : `\` n'est un
 * séparateur que sous Windows ; ailleurs c'est un caractère du nom, compté dans son composant.
 */
export function pathComponentTooLong(path: string, platform: NodeJS.Platform = process.platform): boolean {
  const parts = platform === 'win32' ? win32.resolve(path).split(/[\\/]+/) : posix.resolve(path).split('/');
  return parts.some((c) => componentTooLong(c, platform));
}

/**
 * Composants du chemin de l'espace contrôlés avant tout accès au disque (recette Windows RW2-K-4) : même `VALIDATION`
 * sur tous les systèmes, exactement quand le système refuserait (revue MC66-K-1), y compris quand un dossier du chemin
 * est absent (le système rendrait alors « absent », revue MC66-K-3). Message par `fsError`.
 */
function requireComponentLengths(path: string): void {
  if (pathComponentTooLong(path)) {
    throw Object.assign(new Error('Composant du chemin de l’espace trop long.'), { code: 'ENAMETOOLONG', [COMPONENT_TOO_LONG]: true });
  }
}

function removeQuietly(path: string): void {
  try {
    rmSync(path, { force: true, recursive: true });
  } catch {
    /* temporaire : retiré au nettoyage suivant */
  }
}

/** Vrai dossier (jamais un lien) ; sinon `VALIDATION`. */
function requireRealDir(path: string, label: string): void {
  const st = lstatOrNull(path);
  if (!st) return;
  if (st.isSymbolicLink()) throw new PosError('VALIDATION', `${label} est un lien : refusé (jamais d’écriture hors de l’espace).`);
  if (!st.isDirectory()) throw new PosError('VALIDATION', `${label} : un fichier occupe ce chemin.`);
}

export class WorkspaceContentStore implements FilesPort {
  private readonly files: string;
  private readonly root: string;
  private readonly stationDirs: Set<string>;

  /** Ne touche pas au disque (revue MC48-K-7, MC48-K-8) : le nettoyage est `cleanTemporaries()`, appelée à l'ouverture. */
  constructor(directory: string, modules: readonly BackendModule[] = []) {
    const paths = workspacePaths(directory);
    this.files = paths.files;
    this.root = paths.contents;
    // Refus **large** des dossiers propres au poste (revue MC50-C-1) : comparaison après résolution des alias.
    this.stationDirs = new Set(modules.flatMap((m) => m.replication?.stationFileDirs ?? []).map((d) => resolvedFilesSegment(d)));
  }

  /**
   * Retire les fichiers temporaires d'un arrêt brutal (`.pos-tmp-…` du magasin, fichiers ou dossiers) ; jamais un
   * contenu. À appeler à l'ouverture de l'espace, avant tout dépôt. Rend le nombre d'éléments retirés.
   */
  cleanTemporaries(): number {
    try {
      requireComponentLengths(this.root);
      // Marche d'abord (revue MC53-K-6 : une boucle de liens rend `VALIDATION`, comme les autres opérations).
      const walk = requireTrustedAncestry(this.root);
      if (workspaceMissing(walk)) return 0;
      // Marche éteinte (Windows) : espace absent ou fichier à sa place, rien à nettoyer ; boucle de liens : refus dit
      // (revue MC58-K-2), jamais `INTERNAL (ELOOP)`.
      const off = walk ? null : workspaceOffError(dirname(this.files));
      if (off) {
        if (off.code === 'NOT_FOUND' || off.message === WORKSPACE_NOT_DIR) return 0;
        throw off;
      }
      this.requireRoot(false);
      if ((walk && walk.stoppedAt !== null) || !lstatOrNull(this.root)) return 0;
      let n = 0;
      for (const name of readdirSync(this.root)) {
        if (!name.startsWith(TMP_PREFIX)) continue;
        removeQuietly(join(this.root, name));
        n += 1;
      }
      return n;
    } catch (e) {
      throw fsError(e, 'Nettoyage du magasin des contenus');
    }
  }

  /**
   * `files/` et `files/.contents` : vrais dossiers (jamais des liens ni des fichiers, revues MC48-K-14, MC50-BR-1),
   * contrôlés par **chaque** opération, lectures comprises ; créés au besoin (`files/` au plus en 755, le magasin au plus en
   * 700 : l'umask s'applique, revue MC54-L-8). Sous POSIX, ils sont créés **par le chemin réel contrôlé** que rend la marche (revue MC53-L-1, choix
   * R-42 de la coordination), jamais par une nouvelle résolution du chemin donné.
   */
  private requireRoot(create: boolean, walk: Walk | null = null): void {
    requireRealDir(this.files, '« files/ »');
    requireRealDir(this.root, `« files/${CONTENTS_DIR_NAME} »`);
    if (!create) return;
    try {
      if (walk) {
        if (walk.stoppedAt === walk.given - 2 && !walk.inLink) {
          const files = join(walk.real, basename(this.files));
          fs.mkdirSync(files, { mode: 0o755 });
          fs.mkdirSync(join(files, CONTENTS_DIR_NAME), { mode: 0o700 });
        } else if (walk.stoppedAt === walk.given - 1 && !walk.inLink) {
          fs.mkdirSync(join(walk.real, CONTENTS_DIR_NAME), { mode: 0o700 });
        }
      } else {
        if (!lstatOrNull(this.files)) fs.mkdirSync(this.files, { mode: 0o755 });
        if (!lstatOrNull(this.root)) fs.mkdirSync(this.root, { mode: 0o700 });
      }
    } catch (e) {
      // Dossier de l'espace absent, lien sans cible compris (revue MC52-K-3) : jamais un `ENOENT` brut.
      if ((e as { code?: string }).code === 'ENOENT') throw new PosError('NOT_FOUND', WORKSPACE_MISSING);
      throw e;
    }
    requireRealDir(this.files, '« files/ »');
    requireRealDir(this.root, `« files/${CONTENTS_DIR_NAME} »`);
  }

  private contentPath(sha256: string): string {
    if (!SHA256_HEX.test(sha256)) throw new PosError('VALIDATION', 'Empreinte SHA-256 attendue (64 caractères hexadécimaux minuscules).');
    return join(this.root, sha256);
  }

  private tempPath(): string {
    return join(this.root, `${TMP_PREFIX}${randomBytes(8).toString('hex')}`);
  }

  async stage(absolutePath: string, opts: { maxBytes?: number } = {}): Promise<FileRef> {
    if (typeof absolutePath !== 'string' || !isAbsolute(absolutePath)) throw new PosError('VALIDATION', 'Chemin absolu du fichier attendu.');
    const name = basename(absolutePath);
    const limit = opts.maxBytes ?? null;
    if (limit !== null && (!Number.isSafeInteger(limit) || limit < 0)) throw new PosError('VALIDATION', 'Taille maximale invalide.');
    // Source **ouverte** puis décrite par son descripteur (revue MC50-K-6) : jamais relue par chemin, jamais bloquée par
    // une FIFO.
    let src: number;
    try {
      src = openSync(absolutePath, READ_NONBLOCK);
    } catch (e) {
      // Socket (`ENXIO`) : pas un fichier (revue MC51-K-8).
      if ((e as { code?: string }).code === 'ENXIO') throw new PosError('VALIDATION', `${shown(name)} n’est pas un fichier.`);
      throw new PosError('NOT_FOUND', `Fichier introuvable : ${shown(name)}.`);
    }
    let tmp: string | null = null;
    try {
      requireComponentLengths(this.root);
      const st = fstatSync(src);
      if (!st.isFile()) throw new PosError('VALIDATION', `${shown(name)} n’est pas un fichier.`);
      if (limit !== null && st.size > limit) throw new PosError('VALIDATION', `Fichier trop volumineux (${st.size} octets, ${limit} au plus) : rien n’est copié.`);
      // Dossiers sûrs contrôlés **avant** toute création (revue MC51-K-4), puis de nouveau une fois créés ; espace (ou
      // parent) absent : rien n'est créé (revue MC53-L-1).
      const before = requireTrustedAncestry(this.root);
      if (workspaceMissing(before)) throw workspaceError(before);
      // Marche éteinte (Windows) : espace absent ou fichier à sa place, dit tel quel (revue MC56-K-4).
      const off = before ? null : workspaceOffError(dirname(this.files));
      if (off) throw off;
      this.requireRoot(true, before);
      const after = requireTrustedAncestry(this.root);
      if (after && after.stoppedAt !== null) throw new PosError('NOT_FOUND', 'Magasin des contenus disparu pendant le dépôt : rien n’est écrit.');
      // Identités de l'espace, de `files/` et du magasin relevées par la marche, sur le `lstat` même de leur contrôle
      // (revues MC54-L-1, MC55-K-1) ; sous Windows (marche éteinte), relevées ici.
      const storeIds = after ? this.walkIdents(after, 3) : this.identsOf(this.storeChain());
      tmp = this.tempPath();
      const got = await copyHashing(src, tmp, limit, STORED_MODE);
      const target = this.contentPath(got.sha256);
      const existing = lstatOrNull(target);
      // Un lien rangé à l'empreinte est **remplacé** par le renommage (jamais sa cible, revue MC50-K-3) ; un dossier refuse.
      if (existing && !existing.isSymbolicLink() && !existing.isFile()) throw new PosError('VALIDATION', 'Le magasin des contenus contient un dossier à cette empreinte : refusé.');
      // Magasin resté le même dossier jusqu'au renommage (revue MC51-K-6), comme `materialize` pour son parent.
      if (!sameIdents(this.storeChain(), storeIds)) throw new PosError('VALIDATION', 'Magasin des contenus remplacé pendant le dépôt : refusé.');
      requireOurTemp(tmp, got);
      // Toujours remplacé par la copie vérifiée (revue MC48-K-6) ; sous Windows, un rangé en lecture seule ordinaire et à
      // lien unique est rendu inscriptible avant (le renommage y refuse sinon).
      if (existing && process.platform === 'win32' && existing.isFile() && existing.nlink === 1) chmodSync(target, 0o644);
      fs.renameSync(tmp, target);
      tmp = null;
      if (!sameIdents(this.storeChain(), storeIds)) {
        // « Retiré » seulement si notre fichier a été retiré (revue MC55-K-2) ; sinon il est resté dans le magasin déplacé.
        const removed = isOurs(lstatBig(target), got);
        if (removed) unlinkSync(target);
        throw new PosError('VALIDATION', removed ? 'Magasin des contenus remplacé pendant le dépôt : contenu retiré, refusé.' : 'Magasin des contenus remplacé ou déplacé pendant le dépôt : contenu laissé dans le magasin déplacé, refusé.');
      }
      requireOurPlaced(target, got);
      return { sha256: got.sha256, size: got.size, fileName: displayName(name) };
    } catch (e) {
      if (tmp) removeQuietly(tmp);
      if (PosError.is(e)) throw e;
      throw fsError(e, `Dépôt de ${shown(name)}`);
    } finally {
      closeSync(src);
    }
  }

  private present(path: string, size: number): boolean {
    const st = lstatOrNull(path);
    return !!st && st.isFile() && st.size === size;
  }

  /**
   * Chemin du contenu rangé, présent par empreinte et taille ; magasin et dossiers sûrs contrôlés (revue MC51-K-2), lectures
   * comprises ; jamais une erreur Node brute (revues MC52-K-3, MC53-K-4). Une marche **incomplète** n'admet jamais une
   * lecture par le chemin donné (revue MC53-L-1) : contenu absent, ou dossier de l'espace introuvable.
   */
  private located(r: FileRef, purpose: Purpose): { path: string | null; workspace: PosError | null; walk: Walk | null } {
    const path = this.contentPath(r.sha256);
    try {
      requireComponentLengths(this.root);
      const walk = requireTrustedAncestry(this.root, purpose);
      if (workspaceMissing(walk)) return { path: null, workspace: workspaceError(walk), walk };
      // Sous Windows (marche éteinte), l'espace absent, ou un fichier à sa place, est dit tel (revues MC54-L-5, MC55-K-4).
      const off = walk ? null : workspaceOffError(dirname(this.files));
      if (off) return { path: null, workspace: off, walk };
      // `files/` ou le magasin : vrais dossiers (un lien sans cible y est refusé comme lien, par deux `lstat` sans suivi) ;
      // marche incomplète : absent, sans aucune lecture de contenu (revues MC53-L-1, MC54-K-4).
      this.requireRoot(false);
      if (walk && walk.stoppedAt !== null) return { path: null, workspace: null, walk };
      return { path: this.present(path, r.size) ? path : null, workspace: null, walk };
    } catch (e) {
      throw fsError(e, purpose === 'read' ? 'Lecture du magasin des contenus' : 'Écriture du fichier');
    }
  }

  /** Erreur d'un contenu introuvable : l'espace entier (absent ou fichier), ou le contenu (revues MC53-L-4, MC54-L-5). */
  private static absent(found: { workspace: PosError | null }, r: FileRef): PosError {
    return found.workspace ?? new PosError('NOT_FOUND', `Contenu absent du magasin de l’espace (${shown(r.fileName)}).`);
  }

  has(ref: FileRef): boolean {
    return this.located(validRef(ref), 'read').path !== null;
  }

  pathOf(ref: FileRef): string {
    const r = validRef(ref);
    const found = this.located(r, 'read');
    if (found.path === null) throw WorkspaceContentStore.absent(found, r);
    return found.path;
  }

  /** Segments de `relativePath` contrôlés : `files/…`, portables, ni `CONTENTS_DIR` ni dossier propre au poste. */
  private segmentsOf(relativePath: string): string[] {
    if (typeof relativePath !== 'string' || relativePath.length === 0 || relativePath.length > MATERIALIZE_PATH_MAX || relativePath.includes('\\')) {
      throw new PosError('VALIDATION', `Chemin relatif attendu (séparateurs « / », sous « files/ », ${MATERIALIZE_PATH_MAX} caractères au plus).`);
    }
    const parts = relativePath.split('/');
    if (parts.length < 2 || parts[0] !== 'files') throw new PosError('VALIDATION', 'Chemin attendu sous « files/ ».');
    for (const seg of parts.slice(1)) {
      if (seg.length > 255 || Buffer.byteLength(seg, 'utf8') > 255 || !isSafeFileRefName(seg)) throw new PosError('VALIDATION', `Segment de chemin non portable : ${shown(seg)}.`);
    }
    if (isShortNameAlias(parts[1]!)) throw new PosError('VALIDATION', 'Nom court de Windows (forme 8.3, `~N`) refusé au premier niveau de files/.');
    if (isUnderContentsDir(relativePath) || isReservedFilesEntry(parts[1]!)) throw new PosError('VALIDATION', 'Chemin réservé au magasin des contenus de l’espace.');
    if (this.stationDirs.has(resolvedFilesSegment(parts[1]!))) throw new PosError('VALIDATION', `Chemin dans un dossier propre au poste (${shown(parts[1]!)}) : refusé.`);
    return parts.slice(1);
  }

  /** Chaîne gardée du magasin : dossier de l'espace (éventuellement un lien), `files/`, magasin. */
  private storeChain(): string[] {
    return [dirname(this.files), this.files, this.root];
  }

  /** Identités des `n` derniers éléments du chemin donné, relevées par une marche complète (revue MC55-K-1). */
  private walkIdents(walk: Walk, n: number): Ident[] {
    const ids = walk.idents.slice(-n);
    if (walk.stoppedAt !== null || ids.some((id) => id === null) || ids.slice(1).some((id) => !id!.dir)) throw new PosError('VALIDATION', 'Magasin des contenus remplacé pendant l’opération : refusé.');
    return ids as Ident[];
  }

  /** Identités relevées (sans suivre) ; `files/` et le magasin doivent être de vrais dossiers. */
  private identsOf(paths: readonly string[]): Ident[] {
    const ids = paths.map((p) => identOf(p));
    if (ids.some((id) => id === null) || ids.slice(1).some((id) => !id!.dir)) throw new PosError('VALIDATION', 'Magasin des contenus remplacé pendant l’opération : refusé.');
    return ids as Ident[];
  }

  async materialize(ref: FileRef, relativePath: string, opts: { readOnly?: boolean } = {}): Promise<void> {
    const r = validRef(ref);
    const segs = this.segmentsOf(relativePath);
    const dirs = segs.slice(0, -1);
    const target = join(this.files, ...segs);
    let tmp: string | null = null;
    let src: number | null = null;
    try {
      // Contenu cherché **dans** le bloc protégé (revue MC52-K-3) et contrôlé comme une écriture.
      // Magasin et `files/` : dossiers sûrs, eux et leurs parents (revue MC50-K-1), par la marche de `located` ; le
      // magasin existe donc déjà, rien n'est créé avant ce contrôle (revue MC51-K-4).
      const found = this.located(r, 'write');
      if (found.path === null) throw WorkspaceContentStore.absent(found, r);
      const source = found.path;
      // Chaîne gardée (revue MC54-L-1) : espace, `files/`, puis chaque parent de la cible, par identité (`dev`, `ino`),
      // relevée par le **même** `lstat` que le contrôle (revue MC55-K-1 : jamais un relevé distinct qu'un échange
      // pourrait devancer) ; espace et `files/` par la marche de `located`.
      const chain = [dirname(this.files), this.files];
      const ids = found.walk ? this.walkIdents(found.walk, 3).slice(0, 2) : this.identsOf(chain);
      // Parents contrôlés un à un **avant** toute création (revue MC48-K-2) : vrai dossier, **sûr** (MC50-K-1), existant
      // ou créé au plus en 755 (l'umask s'applique, revue MC54-L-8), puis relu ; un seul `lstat` sert au contrôle et au
      // relevé.
      let cur = this.files;
      for (const d of dirs) {
        cur = join(cur, d);
        const label = `Le dossier ${shown(d)}`;
        let st = lstatBig(cur);
        if (!st) {
          fs.mkdirSync(cur, { mode: 0o755 });
          st = lstatBig(cur);
          if (!st) throw new PosError('NOT_FOUND', `${label} a disparu pendant l’écriture : rien n’est écrit.`);
        }
        if (st.isSymbolicLink()) throw new PosError('VALIDATION', `${label} est un lien : refusé (jamais d’écriture hors de l’espace).`);
        if (!st.isDirectory()) throw new PosError('VALIDATION', `${label} : un fichier occupe ce chemin.`);
        requireTrustedDir(cur, 'write', st);
        chain.push(cur);
        ids.push(identOfStat(st));
      }
      // Temporaire dans le magasin (même volume, jamais transmis), empreinte et taille vérifiées ; source ouverte sans
      // suivre de lien et décrite par son descripteur.
      src = openSync(source, READ_NOFOLLOW);
      const sst = fstatSync(src);
      if (!sst.isFile() || sst.size !== r.size) throw new PosError('NOT_FOUND', `Contenu absent du magasin de l’espace (${shown(r.fileName)}).`);
      tmp = this.tempPath();
      const got = await copyHashing(src, tmp, r.size, opts.readOnly ? OUTPUT_READONLY_MODE : OUTPUT_MODE);
      if (got.sha256 !== r.sha256 || got.size !== r.size) throw new PosError('VALIDATION', `Contenu altéré dans le magasin de l’espace (${shown(r.fileName)}) : rien n’est écrit.`);
      // Juste avant le renommage : parent toujours sous `files/` sans lien, cible toujours ordinaire (revue MC48-K-3).
      if (!sameIdents(chain, ids)) throw new PosError('VALIDATION', 'Dossier de destination remplacé ou déplacé : refusé.');
      const now = lstatOrNull(target);
      if (now && (now.isSymbolicLink() || !now.isFile())) throw new PosError('VALIDATION', 'Un lien ou un dossier occupe déjà ce chemin : refusé.');
      // Aucun `chmod` de la cible (revue MC48-K-1) ; sous Windows seulement, cible ordinaire à lien unique.
      if (now && process.platform === 'win32' && now.nlink === 1) chmodSync(target, 0o644);
      requireOurTemp(tmp, got);
      fs.renameSync(tmp, target);
      tmp = null;
      // Après le renommage : si le parent est sorti de `files/` entre-temps, le fichier écrit (le nôtre) est retiré s'il est
      // atteint par le chemin ; le message dit ce qui a été fait (revue MC55-K-2).
      if (!sameIdents(chain, ids)) {
        const removed = isOurs(lstatBig(target), got);
        if (removed) unlinkSync(target);
        throw new PosError('VALIDATION', removed ? 'Dossier de destination remplacé ou déplacé pendant l’écriture : fichier retiré, refusé.' : 'Dossier de destination remplacé ou déplacé pendant l’écriture : fichier laissé dans le dossier déplacé, refusé.');
      }
      requireOurPlaced(target, got);
    } catch (e) {
      if (tmp) removeQuietly(tmp);
      throw fsError(e, 'Écriture du fichier');
    } finally {
      if (src !== null) closeSync(src);
    }
  }
}
