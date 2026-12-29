/**
 * Magasin des contenus de l'espace (C5, `docs/CONTRACTS.md` §9.1 points 3 et 9 ; implémentation de K de `FilesPort`,
 * `src/backend/modules/types.ts`) : contenus rangés à plat sous `CONTENTS_DIR`, adressés par empreinte, en lecture seule.
 * - **Chiffrés (D-500)** : fichier `<64 signes>.project-os`, format et nom de `sealed-content.ts`. Un contenu d'avant, en clair sous son
 *   empreinte, se lit encore ; il n'en est plus jamais écrit. Les modules lisent par `KeptContents` (`workspace/kept-contents.ts`).
 * - `stage` : copie d'un fichier du poste (chemin absolu), empreinte calculée puis relue pendant le chiffrement, `fsync`, renommage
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
import fs, { chmodSync, closeSync, constants, fchmodSync, fstatSync, fsyncSync, openSync, readdirSync, readSync, statSync, unlinkSync, writeSync, type BigIntStats, type Stats } from 'node:fs';
import { basename, dirname, isAbsolute, join, posix, resolve, sep, win32 } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import { fileRefSchema, isSafeFileRefName, SHA256_HEX, withoutInvisibleChars, type FileRef } from '../../core/contracts/capture';
import { portableFileName } from '../../core/domain/archive-paths';
import type { BackendModule, FilesPort } from '../modules/types';
import {
  escaped,
  identOf,
  identOfStat,
  lstatBig,
  lstatOrNull,
  requireTrustedAncestry,
  requireTrustedDir,
  sameIdents,
  type Ident,
  type Purpose,
  type Walk,
} from '../util/ancestry';
import { type AppendWriter, removeTreeSync, renameWithRetrySync, requireConfinedPath, syncDirectory } from '../util/files';
import { storageErrorData } from '../util/errors';
import { closeSync as closeSource, fstatSync as statSource, openSync as openSource, readAsync as readSource } from '../util/fs';
import { sha256File } from '../util/hash';
import { attachKeptSource, keptPath, type KeptReader, type KeptSource } from '../util/kept-files';
import { LENT_PREFIX, PrivateDir, removeWhatCan } from '../util/private-dir';
import { releaseBlock } from '../util/sealed-blocks';
import type { ContentsKey } from '../workspace/contents-key';
import { isAltered, UNREADABLE, type KeptContents, type SealedPlaces, type TakenContent, type UncitedFile } from '../workspace/kept-contents';
import type { KnownContents } from '../workspace/stored-contents';
import { CONTENTS_DIR_NAME, isReservedFilesEntry, isShortNameAlias, isUnderContentsDir, resolvedFilesSegment, SEALED_CONTENT_SUFFIX, workspacePaths } from '../workspace/layout';
import { createSealedWriter, inOrder, readStream, streamSize } from './sealed-stream';
import { bufferBytes, sealStored, sourceBytes, STORED_BLOCK_BYTES, storedError, storedName, StoredReader } from './sealed-content';

// La marche d'ascendance vit dans `util/ancestry.ts` (partagée avec les écritures confinées de
// `util/files.ts`, CH-80 / constat D-6) ; réexportée : contrat public du magasin pour les essais.
export { requireTrustedAncestry } from '../util/ancestry';
export type { Ident, Purpose, Walk } from '../util/ancestry';

const TMP_PREFIX = '.pos-tmp-';
/** Longueur bornée d'un chemin relatif donné à `materialize` (caractères). */
export const MATERIALIZE_PATH_MAX = 1024;
/** Mode d'un contenu rangé (revue MC50-K-6, choix R-42 de la coordination) : lisible par l'utilisateur seul. */
export const STORED_MODE = 0o400;
/** Modes d'un fichier écrit dans `files/` : ordinaire, ou en lecture seule (`readOnly`). */
export const OUTPUT_MODE = 0o644;
export const OUTPUT_READONLY_MODE = 0o444;
/** Mode d'une copie prêtée : la personne seule. */
const LENT_MODE = 0o600;
/** Une ancienne version se consulte, elle ne se modifie pas. */
const OPENED_MODE = 0o400;
/** Lecture d'une source sans blocage (une FIFO n'attend pas d'écrivain) ni suivi de lien, quand le système l'offre. */
const READ_NONBLOCK = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0) | (constants.O_NOCTTY ?? 0);
const READ_NOFOLLOW = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0) | (constants.O_NOCTTY ?? 0);

function validRef(ref: FileRef): FileRef {
  const r = fileRefSchema.safeParse(ref);
  if (!r.success) throw new PosError('VALIDATION', 'Référence de fichier invalide (empreinte, taille ou nom).');
  return r.data;
}

/** Segment montré dans un message : tel que reçu, **tronqué avant d'être échappé** (revues MC48-K-12, MC50-K-5). */
function shown(segment: string): string {
  const cps = [...segment];
  return cps.length > 60 ? `${escaped(cps.slice(0, 60).join(''))}…` : escaped(segment);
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
  'un nom de dossier du chemin de l’Espace de travail dépasse la longueur admise par le système (255 caractères sous Windows, 255 octets ailleurs) ; raccourcissez ce nom.';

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
  const full = code === 'ENOSPC' || code === 'EDQUOT' ? storageErrorData(e) : null;
  if (full !== null) return new PosError(full.code, full.message, full.details);
  return new PosError('INTERNAL', `${what} : erreur du système de fichiers${code ? ` (${code})` : ''}.`);
}

interface FileIdentity {
  dev: bigint;
  ino: bigint;
}
/**
 * Temporaire écrit : identité relevée **sur le descripteur** de l'écriture (revue MC49-K-1), en `bigint` (MC50-K-6). `named` : la même,
 * relevée par le chemin dès sa création, vide ; sur FAT32 et exFAT, elle peut différer de celle du descripteur. Un fichier substitué
 * dans cet instant ne serait pas lu : il ne porte pas le contenu chiffré attendu.
 */
interface WrittenTemp extends FileIdentity {
  named: FileIdentity | null;
}

/** Empreinte et taille du descripteur ouvert `fd`, lu depuis son début, sans rien écrire ; refus au-delà de `limit`. Il reste ouvert. */
async function measure(fd: number, limit: number | null, stillOn = () => {}): Promise<{ sha256: string; size: number }> {
  const hash = createHash('sha256');
  const block = Buffer.allocUnsafe(STORED_BLOCK_BYTES);
  let size = 0;
  for (let n; (n = await readSource(fd, block, size)) > 0; ) {
    size += n;
    if (limit !== null && size > limit) throw new PosError('VALIDATION', `Fichier trop volumineux (au-delà de ${limit} octets) : rien n’est copié.`);
    hash.update(block.subarray(0, n));
    stillOn();
  }
  return { sha256: hash.digest('hex'), size };
}
/** Le travail demandé en arrière-plan n'a plus lieu d'être : l'Espace de travail se ferme. */
class Stopped extends Error {}
function* whileOn(blocks: Iterable<Buffer>, stillOn: () => void): Generator<Buffer> {
  for (const block of blocks) {
    stillOn();
    yield block;
  }
}

/**
 * Écrit `blocks`, contrôlés par qui les rend, dans `to` (création exclusive, jamais à travers un lien), la main rendue entre
 * deux blocs ; tout ce qui suit l'écriture passe par le **descripteur** (revue MC49-K-1) : `fsync` (MC48-K-11), mode final
 * (`fchmod`), identité (`fstat`) ; jamais un `chmod`, `stat` ni une réouverture par chemin.
 */
async function writeBlocks(blocks: Iterable<Buffer>, to: string, finalMode: number): Promise<WrittenTemp> {
  const steps = writing(blocks, to, finalMode);
  let step = steps.next();
  while (!step.done) {
    let failed: unknown = null;
    if (step.value === null) await breath();
    else await flushed(step.value).catch((e: unknown) => (failed = e));
    step = failed === null ? steps.next() : steps.throw(failed);
  }
  return step.value;
}
/** Rend la main. */
const breath = () => new Promise<void>((resolve) => setImmediate(resolve));
/** Vider un gros fichier sur un disque lent prend des secondes : pas pendant que l'application attend. */
const flushed = (fd: number) => new Promise<void>((resolve, reject) => fs.fsync(fd, (e) => (e ? reject(e) : resolve())));
/** La même écriture, sans rendre la main. */
function writeBlocksSync(blocks: Iterable<Buffer>, to: string, finalMode: number): WrittenTemp {
  const steps = writing(blocks, to, finalMode);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
    if (step.value !== null) fsyncSync(step.value);
  }
}
/**
 * Chaque bloc de `blocks` est écrit puis rendu à la mémoire : celui qui les donne ne les relit pas. Rend `null` entre deux blocs, puis le
 * descripteur que l'appelant vide sur le disque.
 */
function* writing(blocks: Iterable<Buffer>, to: string, finalMode: number): Generator<number | null, WrittenTemp> {
  const fd = openSync(to, 'wx', 0o600);
  try {
    const created = lstatBig(to);
    for (const chunk of blocks) {
      let off = 0;
      while (off < chunk.length) off += writeSync(fd, chunk, off, chunk.length - off);
      releaseBlock(chunk);
      yield null;
    }
    yield fd;
    fchmodSync(fd, finalMode);
    const st = fstatSync(fd, { bigint: true });
    return { dev: st.dev, ino: st.ino, named: created?.isFile() && created.size === 0n && created.nlink === 1n ? { dev: created.dev, ino: created.ino } : null };
  } finally {
    closeSync(fd);
  }
}

/** De quoi voir qu'une copie a été changée ou retirée. */
function stampOf(path: string): string | null {
  const st = lstatOrNull(path);
  return st?.isFile() ? `${st.ino}:${st.size}:${st.mtimeMs}` : null;
}

/** Copie prêtée impossible. Le disque plein est celui du dossier temporaire, pas celui de l'Espace de travail : dit tel quel. */
function copyError(e: unknown): PosError {
  if ((e as { code?: string } | null)?.code !== 'ENOSPC') return fsError(e, 'Lecture d’un fichier gardé');
  return new PosError('STORAGE', 'Le disque du dossier temporaire de ce poste est plein : le fichier gardé n’a pas pu y être copié. Libérez de la place, puis recommencez.');
}

/** Notre fichier ordinaire (même `dev`/`ino` que l'écriture), jamais un lien ni un autre fichier. */
function isOurs(st: BigIntStats | null, written: WrittenTemp): boolean {
  return !!st && !st.isSymbolicLink() && st.isFile() && [written, written.named].some((id) => id !== null && st.dev === id.dev && st.ino === id.ino);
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


/** La marche s'est arrêtée **au-dessus** de `files/` : c'est le dossier de l'espace (ou un parent) qui manque. */
function workspaceMissing(w: Walk | null): boolean {
  return !!w && w.stoppedAt !== null && w.stoppedAt < w.given - 2;
}

const WORKSPACE_MISSING = 'Dossier de l’Espace de travail introuvable (déplacé, retiré, ou lien sans cible) : rien n’est lu ni écrit.';
const WORKSPACE_NOT_DIR = 'Le chemin de l’Espace de travail mène à un fichier, pas à un dossier : rien n’est lu ni écrit.';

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
    if (code === 'ELOOP') return new PosError('VALIDATION', `Chemin de l’Espace de travail : boucle de liens, refusé.`);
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
    throw Object.assign(new Error('Composant du chemin de l’Espace de travail trop long.'), { code: 'ENAMETOOLONG', [COMPONENT_TOO_LONG]: true });
  }
}

/**
 * Retrait d'un temporaire du magasin (`.pos-tmp-…`), sans `rmSync` (constat M4 de l'audit des retraits récursifs) : le
 * temporaire d'un dépôt passe en 0o400 (`fchmod`) avant le renommage, celui d'une sortie `readOnly` en 0o444. Constaté
 * sous Windows (recette XLSB du 2026-10-15) : le `rmSync` du processus principal d'Electron a levé EPERM sur un dossier de fichiers en lecture seule (cause déduite des sources, non exécutée : l'attribut lecture seule). Déduit du code, non exécuté sous Windows : le refus était avalé, la copie du fichier de la
 * personne restait dans le magasin et `cleanTemporaries` la comptait comme retirée. Fichier : `unlinkSync`, dont
 * l'effacement (libuv) ignore l'attribut lecture seule (lu dans les sources de Node 24.21.0) ; dossier ou lien :
 * `removeTreeSync` (util/files.ts), un lien retiré lui-même, jamais suivi. Ne lève jamais : `true` seulement si l'élément
 * était là et a été retiré ; un refus (verrou) le laisse en place, repris au nettoyage suivant (`cleanTemporaries`, à
 * chaque ouverture de l'espace).
 */
function removeTemporary(path: string): boolean {
  try {
    const st = lstatOrNull(path);
    if (!st) return false;
    if (st.isFile()) unlinkSync(path);
    else removeTreeSync(path);
    return true;
  } catch {
    return false;
  }
}

/** Vrai dossier (jamais un lien) ; sinon `VALIDATION`. */
function requireRealDir(path: string, label: string): void {
  const st = lstatOrNull(path);
  if (!st) return;
  if (st.isSymbolicLink()) throw new PosError('VALIDATION', `${label} est un lien : refusé (jamais d’écriture hors de l’Espace de travail).`);
  if (!st.isDirectory()) throw new PosError('VALIDATION', `${label} : un fichier occupe ce chemin.`);
}

/** Contenu présent : chiffré (`key`), ou en clair, d'avant D-500 (`key` nul). */
interface Stored {
  path: string;
  key: ContentsKey | null;
  size: number;
  mtime: Date;
}
interface Located {
  there: Stored | null;
  /** Le fichier chiffré est là, mais son en-tête ou sa taille le dément. */
  refused: PosError | null;
  workspace: PosError | null;
  walk: Walk | null;
}

function* sealedBlocks(key: ContentsKey, path: string, sha256: string): Generator<Buffer, void> {
  const reader = StoredReader.open(key, path, sha256);
  try {
    yield* reader.blocks();
  } finally {
    reader.close();
  }
}

/** `blocks`, en notant si c'est leur lecture qui a échoué. */
function* noting(blocks: Iterable<Buffer>, read: { failed: boolean }): Generator<Buffer, void> {
  try {
    yield* blocks;
  } catch (e) {
    read.failed = true;
    throw e;
  }
}

function* clearBlocks(path: string): Generator<Buffer, void> {
  const fd = openSync(path, READ_NOFOLLOW);
  try {
    if (!fstatSync(fd).isFile()) throw storedError('altered');
    for (;;) {
      const block = Buffer.allocUnsafe(STORED_BLOCK_BYTES);
      const n = readSync(fd, block, 0, block.length, null);
      if (n === 0) return;
      yield block.subarray(0, n);
    }
  } finally {
    closeSync(fd);
  }
}

/** Contenu d'avant D-500, lu par parties. Son empreinte n'est contrôlée que par une lecture entière. */
function clearReader(path: string): KeptReader {
  const fd = openSync(path, READ_NOFOLLOW);
  const { size } = fstatSync(fd);
  return {
    size,
    readInto: (into, position) => {
      if (!sourceBytes(fd)(into, position)) throw storedError('altered');
    },
    close: () => closeSync(fd),
  };
}

/**
 * Taille d'un contenu chiffré, ou pourquoi il ne se lit pas : en-tête ou taille qui le démentent, fichier retenu par un autre programme. Il
 * est là quand même. Écrit par une version plus récente : refus dit aussitôt.
 */
function sealedSize(key: ContentsKey, path: string, sha256: string): number | PosError {
  try {
    const reader = StoredReader.open(key, path, sha256);
    reader.close();
    return reader.size;
  } catch (e) {
    if (!PosError.is(e)) return new PosError('VALIDATION', fsError(e, 'Lecture du magasin des contenus').message, { reason: UNREADABLE });
    if (e.code !== 'UNSUPPORTED') return e;
    throw e;
  }
}

export class WorkspaceContentStore implements FilesPort, KeptContents, KeptSource {
  private readonly files: string;
  private readonly root: string;
  private readonly stationDirs: Set<string>;
  private readonly lent = new PrivateDir(LENT_PREFIX, 'Lecture d’un fichier gardé', 'des copies');
  /** Copies prêtées qu'un autre programme retenait à la fin de leur usage. */
  private readonly retained = new Set<string>();
  /** Copies confiées au logiciel du poste, et leurs attributs quand elles l'ont été. */
  private readonly toOpen = new Map<string, { path: string; stamp: string | null }>();
  /** Clé lue une fois : une sauvegarde en cours finit sur ce magasin, même si la base est fermée entre-temps. */
  private known: ContentsKey | null = null;
  /** Les chemins des contenus (`util/kept-files.ts`) mènent à ce magasin jusqu'à sa fermeture. */
  private readonly detach: () => void;

  /** Ne touche pas au disque (revue MC48-K-7, MC48-K-8) : le nettoyage est `cleanTemporaries()`, appelée à l'ouverture. */
  constructor(
    directory: string,
    /** Lit la clé du magasin ; `null` : base d'avant D-500, dont tous les contenus sont en clair. */
    private readonly readKey: () => ContentsKey | null,
    modules: readonly BackendModule[] = [],
  ) {
    const paths = workspacePaths(directory);
    this.files = paths.files;
    this.root = paths.contents;
    this.detach = attachKeptSource(this.root, this);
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
        // Compté seulement s'il a été retiré : un temporaire retenu reste, et le nombre rendu dit vrai.
        if (removeTemporary(join(this.root, name))) n += 1;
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

  private key(): ContentsKey | null {
    return (this.known ??= this.readKey());
  }

  /** Place d'un contenu d'avant D-500 : en clair, sous son empreinte. */
  private clearPath(sha256: string): string {
    if (!SHA256_HEX.test(sha256)) throw new PosError('VALIDATION', 'Empreinte SHA-256 attendue (64 caractères hexadécimaux minuscules).');
    return join(this.root, sha256);
  }

  private sealedPath(key: ContentsKey, sha256: string): string {
    return join(this.root, `${storedName(key, sha256)}${SEALED_CONTENT_SUFFIX}`);
  }

  private tempPath(): string {
    return join(this.root, `${TMP_PREFIX}${randomBytes(8).toString('hex')}`);
  }

  /** Clé, dossiers sûrs et magasin prêts pour une écriture ; rend de quoi prouver, juste avant de poser, que le magasin n'a pas été remplacé. */
  private readyToWrite(): { key: ContentsKey; storeIds: Ident[] } {
    requireComponentLengths(this.root);
    const key = this.key();
    if (key === null) throw new PosError('INTERNAL', 'La clé des fichiers gardés n’est pas encore tirée : rien n’est copié.');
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
    return { key, storeIds: after ? this.walkIdents(after, 3) : this.identsOf(this.storeChain()) };
  }

  /**
   * Donne son nom au contenu chiffré `tmp`, écrit et vérifié. En cas de refus, l'appelant retire `tmp`. `retry` : attendre sur place un
   * antivirus qui le retient, 1,8 s au plus ; un travail en arrière-plan revient plutôt plus tard. Rend vrai si ce contenu y était déjà.
   */
  private publish(tmp: string, got: WrittenTemp, sha256: string, { key, storeIds }: { key: ContentsKey; storeIds: Ident[] }, retry = true): boolean {
    const target = this.sealedPath(key, sha256);
    const existing = lstatOrNull(target);
    // Un lien rangé à l'empreinte est **remplacé** par le renommage (jamais sa cible, revue MC50-K-3) ; un dossier refuse.
    if (existing && !existing.isSymbolicLink() && !existing.isFile()) throw new PosError('VALIDATION', 'Le magasin des contenus contient un dossier à cette empreinte : refusé.');
    // Magasin resté le même dossier jusqu'au renommage (revue MC51-K-6), comme `materialize` pour son parent.
    if (!sameIdents(this.storeChain(), storeIds)) throw new PosError('VALIDATION', 'Magasin des contenus remplacé pendant le dépôt : refusé.');
    requireOurTemp(tmp, got);
    // Toujours remplacé par la copie vérifiée (revue MC48-K-6) ; sous Windows, un rangé en lecture seule ordinaire et à
    // lien unique est rendu inscriptible avant (le renommage y refuse sinon).
    if (existing && process.platform === 'win32' && existing.isFile() && existing.nlink === 1) chmodSync(target, 0o644);
    if (retry) renameWithRetrySync(tmp, target, fs.renameSync);
    else fs.renameSync(tmp, target);
    if (!sameIdents(this.storeChain(), storeIds)) {
      // « Retiré » seulement si notre fichier a été retiré (revue MC55-K-2) ; sinon il est resté dans le magasin déplacé.
      const removed = isOurs(lstatBig(target), got);
      if (removed) unlinkSync(target);
      throw new PosError('VALIDATION', removed ? 'Magasin des contenus remplacé pendant le dépôt : contenu retiré, refusé.' : 'Magasin des contenus remplacé ou déplacé pendant le dépôt : contenu laissé dans le magasin déplacé, refusé.');
    }
    // Sur FAT32, un renommage peut changer le numéro d'un fichier : celui qui porte tout le contenu chiffré attendu est le nôtre.
    if (!isOurs(lstatBig(target), got) && !this.isSealedWhole(key, sha256)) requireOurPlaced(target, got);
    // Le même contenu d'avant D-500, en clair et peut-être abîmé, est remplacé lui aussi. Retenu, il part à l'effacement.
    const clear = this.clearPath(sha256);
    const wasClear = lstatOrNull(clear)?.isFile() === true;
    if (wasClear && this.settle(target)) removeTemporary(clear);
    return wasClear || existing?.isFile() === true;
  }

  /**
   * Avant de retirer l'autre copie d'un contenu : le nom que `target` vient de recevoir est vidé sur le disque. Sans cela, une coupure de
   * courant pourrait garder le retrait et perdre le nom, sur un support sans journal (FAT32, exFAT). Faux : retenu par un autre programme,
   * l'autre copie reste.
   */
  private settle(target: string): boolean {
    if (process.platform !== 'win32') {
      syncDirectory(this.root);
      return true;
    }
    let settled = false;
    // Windows ne vide un fichier que s'il est ouvert en écriture ; sur FAT32 et exFAT, ses dossiers suivent.
    try {
      chmodSync(target, 0o600);
      const fd = openSync(target, 'r+');
      try {
        fsyncSync(fd);
        settled = true;
      } finally {
        closeSync(fd);
      }
    } catch {
      /* retenu */
    }
    try {
      chmodSync(target, STORED_MODE);
    } catch {
      /* au pire inscriptible */
    }
    return settled;
  }

  async stage(absolutePath: string, opts: { maxBytes?: number; onAdded?: () => void } = {}): Promise<FileRef> {
    const { sha256, size, added } = await this.take(absolutePath, opts);
    if (added) opts.onAdded?.();
    return { sha256, size, fileName: displayName(basename(absolutePath)) };
  }

  async take(absolutePath: string, opts: { maxBytes?: number; stopped?: () => boolean } = {}): Promise<TakenContent> {
    if (typeof absolutePath !== 'string' || !isAbsolute(absolutePath)) throw new PosError('VALIDATION', 'Chemin absolu du fichier attendu.');
    const name = basename(absolutePath);
    const limit = opts.maxBytes ?? null;
    if (limit !== null && (!Number.isSafeInteger(limit) || limit < 0)) throw new PosError('VALIDATION', 'Taille maximale invalide.');
    // Source **ouverte** puis décrite par son descripteur (revue MC50-K-6) : jamais relue par chemin, jamais bloquée par
    // une FIFO.
    let src: number;
    try {
      src = openSource(absolutePath, READ_NONBLOCK);
    } catch (e) {
      if (PosError.is(e)) throw e;
      // Socket (`ENXIO`) : pas un fichier (revue MC51-K-8).
      if ((e as { code?: string }).code === 'ENXIO') throw new PosError('VALIDATION', `${shown(name)} n’est pas un fichier.`);
      throw new PosError('NOT_FOUND', `Fichier introuvable : ${shown(name)}.`);
    }
    let tmp: string | null = null;
    try {
      requireComponentLengths(this.root);
      const st = statSource(src);
      if (!st.isFile()) throw new PosError('VALIDATION', `${shown(name)} n’est pas un fichier.`);
      if (limit !== null && st.size > limit) throw new PosError('VALIDATION', `Fichier trop volumineux (${st.size} octets, ${limit} au plus) : rien n’est copié.`);
      const ready = this.readyToWrite();
      // Première lecture : l'empreinte, qui donne le nom. Seconde : le chiffrement, qui refuse un fichier changé entre les deux.
      const content = await measure(src, limit);
      tmp = this.tempPath();
      const got = await writeBlocks(sealStored(ready.key, content, sourceBytes(src)), tmp, STORED_MODE);
      return this.publishTaken(tmp, got, content, ready, opts.stopped);
    } catch (e) {
      if (tmp) removeTemporary(tmp); // retenu : retiré au nettoyage suivant ; le refus d'origine prime
      if (PosError.is(e)) throw e;
      throw fsError(e, `Dépôt de ${shown(name)}`);
    } finally {
      closeSource(src);
    }
  }

  /** `stopped` : l'Espace de travail s'est fermé pendant la copie. Rien n'est posé : plus rien ne pourrait le citer, ni l'effacer. */
  private publishTaken(tmp: string, got: WrittenTemp, content: { sha256: string; size: number }, ready: { key: ContentsKey; storeIds: Ident[] }, stopped: () => boolean = () => false): TakenContent {
    if (stopped()) throw new PosError('CONFLICT', 'L’Espace de travail s’est fermé pendant la copie : rien n’est gardé.');
    return { ...content, added: !this.publish(tmp, got, content.sha256, ready) };
  }

  async captureWriter(target: string, opts: { failure: string; maxBytes: number }): Promise<AppendWriter> {
    try {
      return await createSealedWriter(this.readyToWrite().key, target, opts);
    } catch (e) {
      throw fsError(e, 'Enregistrement du son');
    }
  }

  captureSize(partialPath: string): number {
    return streamSize(partialPath);
  }

  async takeCapture(partialPath: string, stopped: () => boolean): Promise<TakenContent & { settled: boolean }> {
    let tmp: string | null = null;
    try {
      const ready = this.readyToWrite();
      const first = readStream(ready.key, partialPath);
      const hash = createHash('sha256');
      let size = 0;
      for (const block of first.blocks) {
        hash.update(block);
        size += block.length;
        releaseBlock(block);
        await breath();
      }
      if (first.startLost) throw new PosError('VALIDATION', 'Le début de ce son est abîmé sur le disque : sans lui, aucun lecteur ne peut l’ouvrir. Rien n’est effacé.');
      const content = { sha256: hash.digest('hex'), size };
      const again = readStream(ready.key, partialPath);
      let got: WrittenTemp;
      try {
        tmp = this.tempPath();
        got = await writeBlocks(sealStored(ready.key, content, inOrder(again.blocks)), tmp, STORED_MODE);
      } finally {
        again.blocks.return();
      }
      const taken = this.publishTaken(tmp, got, content, ready, stopped);
      return { ...taken, settled: this.settle(this.sealedPath(ready.key, content.sha256)) };
    } catch (e) {
      if (tmp !== null) removeTemporary(tmp);
      throw fsError(e, 'Lecture du son en cours d’enregistrement');
    }
  }

  /**
   * Range un contenu d'empreinte connue, sans rendre la main : dans la transaction qui le cite. Déjà rangé et entier, il n'est pas récrit.
   * `NodeJS.ErrnoException` telle quelle : l'appelant dit ce qui n'a pas été enregistré.
   */
  put(content: { sha256: string; size: number }, from: { bytes: Buffer } | { path: string }): boolean {
    const ready = this.readyToWrite();
    if (this.isSealedWhole(ready.key, content.sha256, content.size)) return false;
    const there = this.holds(content.sha256);
    const src = 'path' in from ? openSource(from.path, READ_NOFOLLOW) : null;
    const tmp = this.tempPath();
    try {
      this.publish(tmp, writeBlocksSync(sealStored(ready.key, content, src === null ? bufferBytes((from as { bytes: Buffer }).bytes) : sourceBytes(src)), tmp, STORED_MODE), content.sha256, ready);
      return !there;
    } catch (e) {
      removeTemporary(tmp);
      throw e;
    } finally {
      if (src !== null) closeSource(src);
    }
  }

  async sealExisting(sha256: string, places: readonly string[], atCalm: (gesture: () => SealedPlaces) => Promise<boolean>, stopped: () => boolean): Promise<SealedPlaces> {
    const stillOn = () => {
      if (stopped()) throw new Stopped();
    };
    const done: SealedPlaces = { removed: [], held: [] };
    let tmp: string | null = null;
    let written: WrittenTemp | null = null;
    try {
      // Avant toute lecture : un magasin refusé l'est pour tous les fichiers.
      const ready = this.readyToWrite();
      const same: { path: string; stamp: string; size: number }[] = [];
      const unread: { path: string; error: unknown }[] = [];
      for (const path of places) {
        try {
          const seen = await this.clearCopy(path, sha256, stillOn);
          if (seen !== null) same.push({ path, ...seen });
        } catch (error) {
          if (error instanceof Stopped) throw error;
          unread.push({ path, error });
        }
      }
      if (same.length === 0) {
        if (unread.length > 0) throw unread[0]!.error;
        return done;
      }
      const content = { sha256, size: same[0]!.size };
      const target = this.sealedPath(ready.key, sha256);
      if (!(await this.yieldsWhole(ready.key, target, content, stillOn))) {
        const src = openSync(same[0]!.path, READ_NOFOLLOW);
        try {
          tmp = this.tempPath();
          written = await writeBlocks(whileOn(sealStored(ready.key, content, sourceBytes(src)), stillOn), tmp, STORED_MODE);
        } finally {
          closeSync(src);
        }
        // Relue avant de retirer la seule autre copie.
        if (!(await this.yieldsWhole(ready.key, tmp, content, stillOn)))
          throw new PosError('INTERNAL', 'La copie chiffrée ne se relit pas à l’identique : l’ancien fichier est gardé.', { reason: UNREADABLE });
      }
      await atCalm(() => {
        // `publish` retire lui-même la place d'avant, dans le magasin.
        const inPlace = same.filter(({ path, stamp }) => stampOf(path) === stamp && this.isInside(path));
        if (written !== null) this.publish(tmp!, written, sha256, ready, false);
        const settled = this.settle(target);
        done.held.push(...unread.map(({ path }) => path));
        for (const { path } of inPlace) {
          if (settled) removeTemporary(path);
          (lstatOrNull(path) === null ? done.removed : done.held).push(path);
        }
        return done;
      });
      return done;
    } catch (e) {
      // Changé pendant qu'il était chiffré, ou Espace de travail qui se ferme : il reste.
      if (isAltered(e) || e instanceof Stopped) return done;
      throw e;
    } finally {
      if (tmp !== null) removeTemporary(tmp);
    }
  }

  /** Aucun lien ne mène à cette place, dans l'Espace de travail. */
  private isInside(path: string): boolean {
    try {
      requireConfinedPath(path, dirname(this.files));
      return true;
    } catch {
      return false;
    }
  }

  /** Le fichier en clair à cette place, s'il porte ce contenu et n'a pas changé pendant sa lecture ; sinon `null`. */
  private async clearCopy(path: string, sha256: string, stillOn: () => void): Promise<{ stamp: string; size: number } | null> {
    const stamp = stampOf(path);
    if (stamp === null || !this.isInside(path)) return null;
    let fd: number;
    try {
      fd = openSync(path, READ_NOFOLLOW);
    } catch (e) {
      if (['ENOENT', 'ENOTDIR', 'ELOOP'].includes((e as NodeJS.ErrnoException).code ?? '')) return null; // parti, ou devenu un lien
      throw e;
    }
    try {
      if (!fstatSync(fd).isFile()) return null;
      const got = await measure(fd, null, stillOn);
      return got.sha256 === sha256 && stampOf(path) === stamp ? { stamp, size: got.size } : null;
    } finally {
      closeSync(fd);
    }
  }

  /** Le fichier chiffré `path` rend ce contenu, en entier. */
  private async yieldsWhole(key: ContentsKey, path: string, { sha256, size }: { sha256: string; size: number }, stillOn: () => void): Promise<boolean> {
    if (!lstatOrNull(path)?.isFile()) return false;
    let read = 0;
    try {
      for (const block of this.read({ path, key }, sha256)) {
        read += block.length;
        releaseBlock(block);
        await breath();
        stillOn();
      }
    } catch (e) {
      if (isAltered(e)) return false;
      throw e;
    }
    return read === size;
  }

  /** `expected` : la taille du contenu ; sans elle, celle que porte le fichier chiffré. */
  private isSealedWhole(key: ContentsKey, sha256: string, expected?: number): boolean {
    const path = this.sealedPath(key, sha256);
    if (!lstatOrNull(path)?.isFile()) return false;
    try {
      const size = expected ?? sealedSize(key, path, sha256);
      let read = 0;
      for (const block of this.read({ path, key }, sha256)) read += block.length;
      return read === size;
    } catch (e) {
      if (isAltered(e)) return false;
      throw e;
    }
  }

  /**
   * Magasin et dossiers sûrs contrôlés (revue MC51-K-2), lectures comprises ; jamais une erreur Node brute (revues MC52-K-3, MC53-K-4).
   * Une marche **incomplète** n'admet jamais une lecture par le chemin donné (revue MC53-L-1) : contenu absent, ou dossier de l'espace
   * introuvable. `there` : le contenu présent, chiffré ou d'avant D-500.
   */
  private located(sha256: string, purpose: Purpose): Located {
    const clear = this.clearPath(sha256);
    try {
      requireComponentLengths(this.root);
      const walk = requireTrustedAncestry(this.root, purpose);
      if (workspaceMissing(walk)) return { there: null, refused: null, workspace: workspaceError(walk), walk };
      // Sous Windows (marche éteinte), l'espace absent, ou un fichier à sa place, est dit tel (revues MC54-L-5, MC55-K-4).
      const off = walk ? null : workspaceOffError(dirname(this.files));
      if (off) return { there: null, refused: null, workspace: off, walk };
      // `files/` ou le magasin : vrais dossiers (un lien sans cible y est refusé comme lien, par deux `lstat` sans suivi) ;
      // marche incomplète : absent, sans aucune lecture de contenu (revues MC53-L-1, MC54-K-4).
      this.requireRoot(false);
      if (walk && walk.stoppedAt !== null) return { there: null, refused: null, workspace: null, walk };
      const key = this.key();
      const sealed = key === null ? null : this.sealedPath(key, sha256);
      const st = sealed === null ? null : lstatOrNull(sealed);
      const size = st?.isFile() ? sealedSize(key!, sealed!, sha256) : null;
      if (typeof size === 'number') return { there: { path: sealed!, key, size, mtime: st!.mtime }, refused: null, workspace: null, walk };
      const old = lstatOrNull(clear);
      return { there: old?.isFile() ? { path: clear, key: null, size: old.size, mtime: old.mtime } : null, refused: size, workspace: null, walk };
    } catch (e) {
      throw fsError(e, purpose === 'read' ? 'Lecture du magasin des contenus' : 'Écriture du fichier');
    }
  }

  /** Erreur d'un contenu introuvable : l'espace entier (absent ou fichier), ou le contenu, abîmé ou absent (revues MC53-L-4, MC54-L-5). */
  private static absent(found: Located, fileName: string | null = null): PosError {
    return found.workspace ?? found.refused ?? new PosError('NOT_FOUND', `Contenu absent du magasin de l’Espace de travail${fileName === null ? '' : ` (${shown(fileName)})`}.`);
  }

  has(ref: FileRef): boolean {
    const r = validRef(ref);
    return this.find(r.sha256)?.size === r.size;
  }

  find(sha256: string): { size: number; mtime: Date } | null {
    const { there } = this.located(sha256, 'read');
    return there && { size: there.size, mtime: there.mtime };
  }

  holds(sha256: string): boolean {
    const { there, refused } = this.located(sha256, 'read');
    return there !== null || refused !== null;
  }

  attributes(sha256: string, bigint: boolean): Stats | BigIntStats | null {
    const { there, refused } = this.located(sha256, 'read');
    if (there === null && refused !== null) throw refused;
    const st = there === null ? undefined : fs.lstatSync(there.path, { bigint, throwIfNoEntry: false });
    return st === undefined ? null : Object.assign(st, { size: bigint ? BigInt(there!.size) : there!.size });
  }

  open(sha256: string): KeptReader | null {
    const { there, refused } = this.located(sha256, 'read');
    if (there === null && refused !== null) throw refused;
    if (there === null) return null;
    return there.key === null ? clearReader(there.path) : StoredReader.open(there.key, there.path, sha256);
  }

  pathOf(sha256: string, fileName: string): string {
    return keptPath(this.root, sha256, fileName);
  }

  *blocks(sha256: string): Generator<Buffer, void> {
    const found = this.located(sha256, 'read');
    if (found.there === null) throw WorkspaceContentStore.absent(found);
    yield* this.read(found.there, sha256);
  }

  /** L'empreinte est recalculée : un contenu en clair a pu être changé, et un contenu chiffré l'est sans surcoût visible. */
  private *read(there: Pick<Stored, 'path' | 'key'>, sha256: string): Generator<Buffer, void> {
    const hash = createHash('sha256');
    for (const block of there.key === null ? clearBlocks(there.path) : sealedBlocks(there.key, there.path, sha256)) {
      hash.update(block);
      yield block;
    }
    if (hash.digest('hex') !== sha256) throw storedError('altered');
  }

  async lend<T>(content: { sha256: string; fileName: string }, use: (path: string) => Promise<T>): Promise<T> {
    const found = this.located(content.sha256, 'read');
    if (found.there === null) throw WorkspaceContentStore.absent(found, content.fileName);
    return this.lending(async (own) => {
      const copy = join(own, displayName(content.fileName));
      await writeBlocks(this.read(found.there!, content.sha256), copy, LENT_MODE);
      return () => use(copy);
    });
  }

  async lendTree<T>(contents: readonly { sha256: string; rel: string }[], use: (root: string, unread: readonly string[]) => Promise<T>): Promise<T> {
    return this.lending(async (own) => {
      const unread: string[] = [];
      for (const { sha256, rel } of contents) {
        this.lent.assertOpen();
        const copy = resolve(own, ...rel.split('/'));
        if (!copy.startsWith(own + sep)) throw new PosError('WORKSPACE_INVALID', 'Le chemin d’un fichier de l’Espace de travail sort de son dossier : il n’est pas lu.', { path: rel });
        fs.mkdirSync(dirname(copy), { recursive: true, mode: 0o700 });
        // Une lecture qui échoue écarte ce contenu ; une écriture qui échoue arrête tout.
        const read = { failed: false };
        try {
          await writeBlocks(noting(this.blocks(sha256), read), copy, LENT_MODE);
        } catch (e) {
          if (!read.failed) throw e;
          removeTemporary(copy);
          unread.push(rel);
        }
      }
      return () => use(own, unread);
    });
  }

  /** `prepare` pose des copies en clair dans un dossier neuf, puis rend l'usage à en faire. Le dossier part ensuite, quoi qu'il arrive. */
  private async lending<T>(prepare: (own: string) => Promise<() => Promise<T>>): Promise<T> {
    for (const left of this.retained) if (removeWhatCan(left)) this.retained.delete(left);
    let own: string | null = null;
    try {
      let use: () => Promise<T>;
      try {
        own = fs.mkdtempSync(join(this.lent.path(), 'copie-'));
        use = await prepare(own);
      } catch (e) {
        throw copyError(e);
      }
      this.lent.assertOpen();
      return await use();
    } finally {
      // Retenue par un autre programme : elle part au prêt suivant, à la fermeture ou au lancement suivant.
      if (own !== null && !removeWhatCan(own)) this.retained.add(own);
    }
  }

  async copyToOpen(content: { sha256: string; fileName: string }): Promise<string> {
    const name = displayName(content.fileName), key = `${content.sha256}/${name}`;
    const known = this.toOpen.get(key);
    if (known !== undefined && (await this.isUnchanged(known, content.sha256))) return known.path;
    const found = this.located(content.sha256, 'read');
    if (found.there === null) throw WorkspaceContentStore.absent(found, content.fileName);
    let own: string | null = null;
    try {
      own = fs.mkdtempSync(join(this.lent.path(), 'copie-'));
      const path = join(own, name);
      await writeBlocks(this.read(found.there, content.sha256), path, OPENED_MODE);
      this.lent.assertOpen();
      this.toOpen.set(key, { path, stamp: stampOf(path) });
      return path;
    } catch (e) {
      if (own !== null) removeTemporary(own);
      throw copyError(e);
    }
  }

  /** La copie rendue la fois d'avant est encore bonne. Sous Windows, la marque « reçu de l'extérieur » change sa date, pas son contenu. */
  private async isUnchanged(copy: { path: string; stamp: string | null }, sha256: string): Promise<boolean> {
    const now = stampOf(copy.path);
    if (now === null || now === copy.stamp) return now !== null;
    try {
      if ((await sha256File(copy.path)) !== sha256) return false;
    } catch {
      return false;
    }
    if (stampOf(copy.path) !== now) return false;
    copy.stamp = now;
    return true;
  }

  privateDir(): string {
    return this.lent.path();
  }

  remove(sha256: string): 'removed' | 'left' | 'none' {
    const key = this.key();
    const paths = [this.clearPath(sha256), ...(key === null ? [] : [this.sealedPath(key, sha256)])].filter((path) => lstatOrNull(path)?.isFile());
    for (const path of paths) removeTemporary(path);
    if (paths.length === 0) return 'none';
    return paths.some((path) => lstatOrNull(path) !== null) ? 'left' : 'removed';
  }

  clearNames(): string[] {
    return this.names().filter((name) => SHA256_HEX.test(name));
  }

  private names(): string[] {
    this.requireRoot(false);
    return lstatOrNull(this.root) === null ? [] : readdirSync(this.root);
  }

  uncited({ cited, disputed }: KnownContents, before: number): UncitedFile[] {
    const key = this.key();
    const sealed = (known: ReadonlySet<string>) => new Set(key === null ? [] : [...known].map((sha256) => `${storedName(key, sha256)}${SEALED_CONTENT_SUFFIX}`));
    const [citedNames, disputedNames] = [sealed(cited), sealed(disputed)];
    const out: UncitedFile[] = [];
    for (const name of this.names()) {
      if (cited.has(name) || citedNames.has(name) || !(SHA256_HEX.test(name) || name.endsWith(SEALED_CONTENT_SUFFIX))) continue;
      const st = lstatOrNull(join(this.root, name));
      if (st?.isFile() && Math.max(st.mtimeMs, st.ctimeMs) < before) out.push({ name, bytes: st.size, disputed: disputed.has(name) || disputedNames.has(name) });
    }
    return out;
  }

  removeFile(name: string): boolean {
    return basename(name) === name && removeTemporary(join(this.root, name));
  }

  close(): void {
    this.detach();
    this.lent.dispose();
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
    if (isUnderContentsDir(relativePath) || isReservedFilesEntry(parts[1]!)) throw new PosError('VALIDATION', 'Chemin réservé au magasin des contenus de l’Espace de travail.');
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
    try {
      // Contenu cherché **dans** le bloc protégé (revue MC52-K-3) et contrôlé comme une écriture.
      // Magasin et `files/` : dossiers sûrs, eux et leurs parents (revue MC50-K-1), par la marche de `located` ; le
      // magasin existe donc déjà, rien n'est créé avant ce contrôle (revue MC51-K-4).
      const found = this.located(r.sha256, 'write');
      if (found.there?.size !== r.size) throw WorkspaceContentStore.absent(found, r.fileName);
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
        if (st.isSymbolicLink()) throw new PosError('VALIDATION', `${label} est un lien : refusé (jamais d’écriture hors de l’Espace de travail).`);
        if (!st.isDirectory()) throw new PosError('VALIDATION', `${label} : un fichier occupe ce chemin.`);
        requireTrustedDir(cur, 'write', st);
        chain.push(cur);
        ids.push(identOfStat(st));
      }
      // Temporaire dans le magasin (même volume, jamais transmis) ; empreinte vérifiée par `read` ; source ouverte sans suivre de lien.
      tmp = this.tempPath();
      const got = await writeBlocks(this.read(found.there, r.sha256), tmp, opts.readOnly ? OUTPUT_READONLY_MODE : OUTPUT_MODE);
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
      if (tmp) removeTemporary(tmp); // retenu : retiré au nettoyage suivant ; le refus d'origine prime
      throw fsError(e, 'Écriture du fichier');
    }
  }
}
