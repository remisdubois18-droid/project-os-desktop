/**
 * Fichiers provisoires des écritures, propres à chaque poste, et refus du disque dits simplement (règles 3, 4, 7, 8 et 10 de
 * `docs/conception/DOSSIER_RESEAU_ESSAIS.md`).
 *
 * Nom : `<cible>.<poste>-<programme>-<n>.project-os-tmp`. Deux postes qui écrivent la même cible ne partagent jamais leur provisoire, et
 * chacun reconnaît le sien : après une coupure, le reste d'un programme de CE poste qui ne tourne plus est retiré, et lui seul. Un nom
 * proche de la limite du système est raccourci : le provisoire n'allonge jamais un nom au point de le faire refuser.
 *
 * Limite : le poste est désigné par son nom et par le compte. Deux ordinateurs de même nom et de même compte pourraient se retirer un
 * provisoire en cours : l'écriture échoue alors en le disant, et l'ancien fichier reste intact.
 */
import { createHash, randomUUID } from 'node:crypto';
import { inView, lstatSync, mkdirSync, readdirSync, statSync, unlinkSync } from './fs';
import { hostname, userInfo } from 'node:os';
import { basename, dirname, join, sep } from 'node:path';
import { PosError } from '../../core/contracts/errors';

/** Suffixe d'un fichier provisoire du logiciel (`CONTRACTS.md` §3 : supprimé après usage). */
export const TEMP_SUFFIX = '.project-os-tmp';

/** Longueur d'un nom de fichier admise partout : 255 octets sous Linux, 255 signes sous Windows (jamais plus que d'octets). */
const MAX_NAME = 255;

function accountName(): string {
  try {
    return userInfo().username;
  } catch {
    return '';
  }
}

export const STATION = createHash('sha256').update(`${hostname()}\0${accountName()}`).digest('hex').slice(0, 8);
const OWN = /\.([0-9a-f]{8})-([0-9a-z]+)-([0-9a-z]+)\.project-os-tmp$/;
/** Tient la place du programme dans un nom provisoire d'une vue ; jamais un numéro de programme. */
const VIEW = 'vue0vue0vue0';
/** Une extension peut suivre : un fichier à lire est posé sous celle que son lecteur attend. */
const VIEW_TEMPORARY = new RegExp(`\\.[0-9a-f]{8}-${VIEW}-[0-9a-z]+\\.project-os-tmp[^\\\\/]*$`);
export const isViewTemporary = (path: string): boolean => VIEW_TEMPORARY.test(path);
let count = 0;

/** Provisoires de ce programme qui n'ont pas pu être retirés (partage coupé) : seuls restes de ce programme à reprendre. */
const leftBehind = new Set<string>();
/** Dossiers où les restes d'un programme arrêté ont déjà été cherchés. */
const swept = new Set<string>();

function shortened(name: string, max: number): string {
  let out = '';
  let size = 0;
  for (const sign of name) {
    size += Buffer.byteLength(sign, 'utf8');
    if (size > max) break;
    out += sign;
  }
  return out;
}

/** Nom d'un provisoire neuf, à côté de `target` ; jamais deux fois le même. */
export function temporaryFor(target: string): string {
  // Dans une vue, le nom ne dépend que du geste et n'existe jamais sur le disque.
  const tag = `.${STATION}-${inView() ? VIEW : process.pid.toString(36)}-${(count++).toString(36)}${TEMP_SUFFIX}`;
  return join(dirname(target), `${shortened(basename(target), MAX_NAME - tag.length)}${tag}`);
}

/** Nom provisoire neuf dans `dir`, qui commence par `start` et ne sert qu'à ce geste. */
export function freshTemporary(dir: string, start: string): string {
  return inView() ? temporaryFor(join(dir, start)) : join(dir, `${start}${randomUUID()}${TEMP_SUFFIX}`);
}

/** Retire un provisoire. S'il ne peut pas l'être (partage coupé), il le sera à la prochaine écriture dans son dossier ou au prochain contrôle. */
export function removeTemporary(temp: string): void {
  try {
    unlinkSync(temp);
    leftBehind.delete(temp);
  } catch (e) {
    if (codeOf(e) === 'ENOENT') leftBehind.delete(temp);
    else leftBehind.add(temp);
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return codeOf(e) === 'EPERM';
  }
}

/**
 * Retire de `folder` les restes d'écritures interrompues de ce poste, et rien d'autre : ni le provisoire d'un autre poste, ni celui d'un
 * programme qui tourne encore, ni un fichier de la personne. Le dossier n'est parcouru qu'une fois par lancement, sauf reste d'un programme pas encore fini ; les restes de ce
 * programme-ci, connus par leur chemin, sont repris aussi dans ses sous-dossiers. Ne lève jamais.
 */
export function sweepLeftovers(folder: string): void {
  if (inView()) return; // rien n'est encore écrit sur le disque : le ménage se fait à la publication
  for (const temp of [...leftBehind]) {
    if (!temp.startsWith(folder.endsWith(sep) ? folder : folder + sep)) continue;
    removeTemporary(temp);
    if (leftBehind.has(temp)) return; // toujours coupé : ne pas attendre une fois par reste
  }
  if (swept.has(folder)) return;
  try {
    let later = false;
    for (const name of readdirSync(folder)) {
      const own = OWN.exec(name);
      if (own?.[1] !== STATION) continue;
      const pid = parseInt(own[2]!, 36);
      if (alive(pid)) {
        // Programme arrêté qu'un serveur muet retient encore : son reste sera retiré à un passage suivant.
        if (pid !== process.pid) later = true;
        continue;
      }
      const path = join(folder, name);
      if (lstatSync(path).isFile()) removeTemporary(path);
    }
    if (!later) swept.add(folder);
  } catch {
    /* dossier illisible à cet instant : l'écriture qui suit le dira, et la recherche sera refaite */
  }
}

const codeOf = (e: unknown): string => String((e as NodeJS.ErrnoException | null | undefined)?.code ?? '');

/** Codes d'un emplacement qui ne répond plus. Windows rend `UNKNOWN` pour un partage coupé (mesuré), jamais `ENOENT`. */
const SILENT = new Set(['UNKNOWN', 'EIO', 'ENXIO', 'ENODEV', 'ESTALE', 'ENOTCONN', 'ETIMEDOUT', 'ECONNRESET', 'ECONNABORTED', 'ECONNREFUSED', 'ENETDOWN', 'ENETUNREACH', 'EHOSTDOWN', 'EHOSTUNREACH']);
export const isSilent = (e: unknown): boolean => SILENT.has(codeOf(e));

/**
 * Relevé d'un chemin : là, ou vraiment absent. Toute autre réponse du système est rendue telle quelle : `existsSync` dirait « absent »
 * d'un fichier que son serveur ne montre plus.
 */
export function presentSync(path: string): boolean {
  try {
    lstatSync(path);
    return true;
  } catch (e) {
    if (['ENOENT', 'ENOTDIR'].includes(codeOf(e))) return false;
    throw e;
  }
}

/**
 * Refus d'une lecture : l'emplacement qui ne répond plus d'abord, sinon « introuvable ou illisible ». Un `PosError` est rendu tel quel.
 * Les erreurs d'un fichier déjà ouvert ne disent pas son chemin : `path` le rappelle.
 */
export function readRefusal(e: unknown, path: string, otherwise = 'Fichier introuvable ou illisible.'): PosError {
  if (PosError.is(e)) return e;
  if (!isSilent(e)) return new PosError('NOT_FOUND', otherwise, { path });
  const folder = dirname(path);
  return new PosError('STORAGE', `Le dossier « ${folder} » est injoignable : il ne répond plus (serveur ou lecteur réseau coupé ?). Rétablissez l’accès, puis réessayez.`, { folderUnreachable: true, folder, systemCode: codeOf(e) });
}

/** Rend l'erreur d'un emplacement qui ne répond plus, avant qu'un lecteur n'en fasse un fichier endommagé. */
export function rethrowSilence(e: unknown, path: string): void {
  if (isSilent(e) || (PosError.is(e) && (e.details as { folderUnreachable?: unknown } | null | undefined)?.folderUnreachable === true)) throw readRefusal(e, path);
}

/**
 * Dossier de la cible, créé s'il manque. Un dossier déjà là n'est jamais « recréé » : Windows refuse (`EPERM`) de créer la racine d'un
 * lecteur ou d'un partage, même présente, et l'écriture à cette racine échouait (règle 9).
 */
export function ensureFolderOf(target: string): void {
  const folder = dirname(target);
  try {
    if (statSync(folder).isDirectory()) return;
  } catch (e) {
    if (isSilent(e)) throw writeRefusal(e, target, '');
  }
  mkdirSync(folder, { recursive: true });
}

/** Nom trop long pour un système de fichiers : dit avant d'écrire. Windows rendrait `ENOENT`, qui veut dire « introuvable ». */
export function requireNameFits(target: string): void {
  const name = basename(target);
  const size = process.platform === 'win32' ? name.length : Buffer.byteLength(name, 'utf8');
  if (size > MAX_NAME) throw nameTooLong(target);
}

const nameTooLong = (target: string): PosError =>
  new PosError('VALIDATION', `Le nom « ${shortened(basename(target), 60)}… » est trop long : rien n’a été écrit. Choisissez un nom plus court, puis réessayez.`, { nameTooLong: true, target });

/**
 * Refus du disque pendant une écriture, dit simplement : fichier ouvert ailleurs, emplacement qui ne répond plus, nom trop long. Tout
 * autre refus garde le message demandé par l'appelant (`failure`). `replacing` : c'est la mise en place sur un fichier présent qui échoue.
 */
export function writeRefusal(e: unknown, target: string, failure: string, replacing = false): PosError {
  if (PosError.is(e)) return e;
  const code = codeOf(e);
  if (code === 'ENAMETOOLONG') return nameTooLong(target);
  const cause = { message: e instanceof Error ? e.message : String(e), ...(code === '' ? {} : { systemCode: code }) };
  if (isSilent(e)) {
    return new PosError('STORAGE', `Le dossier « ${dirname(target)} » est injoignable : il ne répond plus (serveur ou lecteur réseau coupé ?). Rien n’a été remplacé. Rétablissez l’accès, puis réessayez.`, {
      folderUnreachable: true,
      folder: dirname(target),
      ...cause,
    });
  }
  if (replacing && ['EPERM', 'EBUSY', 'EACCES'].includes(code)) {
    return new PosError('STORAGE', `Le fichier « ${basename(target)} » est ouvert par un autre programme, ou protégé. Son ancien contenu est gardé. Fermez-le, puis réessayez.`, {
      reason: 'documentOpen',
      target,
      ...cause,
    });
  }
  return new PosError('INTERNAL', failure, cause);
}
