/**
 * Dossier réservé `projets-partages` d'un dossier partagé, tel que le programme à part le relève : son état, son identité, et s'il est resté
 * le même après une lecture (D229-DOSSIER-RESERVE). Ce qui dépend de la base (réglage, accord de la personne) se juge dans
 * `modules/projectfile/shared.ts`.
 */
import type { BigIntStats } from 'node:fs';
import { lstat, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { PROJECT_FILES_DIR } from '../../core/contracts/project-file';
import { NODE_PLACE_READS, placeVerdict, type PlaceStat, type PlaceVerdict } from '../util/place';
import { codeOf } from './marker';

export const reservedPathOf = (folder: string): string => join(folder, PROJECT_FILES_DIR);

/**
 * Identité du dossier réservé, relevée sans suivre de lien (`lstat` en `bigint` : le numéro de fichier de Windows, sur 64
 * bits, est exact ; en nombre, il serait arrondi au-delà de 2^53). `real` : chemin réel, relevé seulement quand le volume ne
 * donne pas de numéro (`ino` à 0), `null` sinon ou s'il n'a pas pu être relevé.
 */
export interface ReservedIdentity {
  dev: bigint;
  ino: bigint;
  birthtimeNs: bigint;
  real: string | null;
}

/** Relevés du dossier réservé : ceux de Node pour le produit ; un essai les remplace (paramètre) pour jouer un volume particulier. */
export interface ReservedIo {
  lstat(path: string): Promise<BigIntStats>;
  realpath(path: string): Promise<string>;
  /** Chemin réel pour le contrôle de place (`atItsPlace`) ; absent : `realpath` de Node. */
  placeOf?(path: string): Promise<string>;
  /** Plate-forme pour la comparaison des chemins (casse) ; absente : celle du processus. */
  platform?: NodeJS.Platform;
  /**
   * Relevé du dossier partagé en suivant les liens (le volume du parent du dossier réservé, D233-DISQUE-SANS-LETTRE) ; absent :
   * `NODE_PLACE_READS.stat` de `util/place.ts` (une seule définition du relevé du volume, comparé en `bigint`).
   */
  parentStat?(path: string): PlaceStat;
}
/**
 * Relevés par défaut du dossier réservé. Exporté et modifiable pour les essais seulement (réglage d'essai, sur le modèle de
 * `COPY_PLACE` : un paramètre, jamais une variable d'environnement) : le dépôt et le chemin du dispatcher prennent cet objet.
 */
export const RESERVED_IO: ReservedIo = { lstat: (path) => lstat(path, { bigint: true }), realpath: (path) => realpath(path) };

const identityOf = async (path: string, st: BigIntStats, io: ReservedIo): Promise<ReservedIdentity> => ({
  dev: st.dev,
  ino: st.ino,
  birthtimeNs: st.birthtimeNs,
  real: st.ino === 0n ? await io.realpath(path).catch(() => null) : null,
});

/**
 * Le dossier réservé est-il resté le même entre le contrôle (`a`) et le relevé d'après la lecture (`b`) ? Règle, choisie pour
 * ne jamais dire « injoignable » un dossier sain (le contenu du dossier et ses dates de modification peuvent changer, un dépôt
 * peut arriver pendant la lecture) :
 * - même volume (`dev`), toujours ;
 * - numéro de fichier (`ino`) non nul aux deux relevés : le même numéro. Sous Windows, Node donne le numéro de fichier du
 *   volume (64 bits) : il reste celui du dossier tant qu'il existe (NTFS) ; sur FAT32 et exFAT, Windows le tire de la place
 *   de l'entrée dans le dossier parent, stable tant que le dossier n'est ni renommé ni déplacé (hypothèse non éprouvée ici) ;
 * - numéro nul à l'un des relevés (volume qui n'en donne pas, certains partages réseau) : même date de création et, si le
 *   chemin réel a pu être relevé les deux fois, même chemin réel. Un chemin réel qui ne se relève pas (refus du volume) n'est
 *   pas comparé. La date de création d'un dossier ne change pas : sous Windows, Node la prend toujours du volume ; là où un
 *   volume n'en a pas, Node montre 0 (stable) ou `ctime` (documentation de Node, « Stat time values »).
 * Limites dites, sur un volume sans numéro seulement : un dossier neuf posé à la même place avec la même date de création
 * (recopiée, ou reprise par le système quand un nom est réutilisé aussitôt après son retrait) passe ; et si ce volume n'a pas
 * non plus de date de création et que Node y montre `ctime` (aucun cas connu : sous Windows la date vient du volume, sous
 * Linux et macOS le numéro n'est en pratique jamais nul), un dépôt pendant la lecture ferait dire le dossier injoignable,
 * ce que le message dit de réessayer. Autre limite dite (revue, R4) : sur un volume dont le numéro n'est pas persistant (FAT et
 * exFAT sous Linux quand l'entrée sort du cache, certains montages FUSE comme rclone ou WinFsp), le numéro peut changer entre
 * les deux relevés : refus passager « injoignable », que le message dit de réessayer.
 */
export function sameReserved(a: ReservedIdentity, b: ReservedIdentity): boolean {
  if (a.dev !== b.dev) return false;
  if (a.ino !== 0n && b.ino !== 0n) return a.ino === b.ino;
  if (a.birthtimeNs !== b.birthtimeNs) return false;
  return a.real === null || b.real === null || a.real === b.real;
}

/**
 * Verdict de place du dossier réservé (revue de D229-DOSSIER-RESERVE, R1 ; D233-DISQUE-SANS-LETTRE) : règle à deux signes de
 * `util/place.ts` (`placeVerdict`). Sous Windows, une jonction dont la cible n'est pas de la forme « lettre de lecteur »
 * (`\\??\\Volume{…}\\…`, `\\??\\GLOBALROOT\\…`) n'est pas vue comme un lien : `lstat` de Node la suit et rend un dossier.
 * - chemin réel lisible : celui du dossier partagé suivi du nom attendu (à la casse près sous Windows et macOS) ; sinon `elsewhere`,
 *   refus dur, jamais levable ;
 * - chemin réel illisible **et** volume différent de celui du dossier partagé : `unletteredMount` (refus que la personne peut lever,
 *   sur ce poste) ; chemin illisible sur le même volume : `here` (jamais un faux « injoignable » ; le recoupement d'identité
 *   après la lecture reste). Le dossier partagé lui-même (la racine choisie par la personne) n'est jamais contrôlé.
 */
async function reservedVerdict(folder: string, path: string, st: BigIntStats, io: ReservedIo): Promise<PlaceVerdict> {
  const place = io.placeOf ?? ((p: string) => realpath(p));
  let expected: string | null = null;
  let actual: string | null = null;
  try {
    expected = join(await place(folder), PROJECT_FILES_DIR);
  } catch {
    expected = null;
  }
  try {
    actual = await place(path);
  } catch {
    actual = null;
  }
  let parentDev: bigint | null = null;
  try {
    parentDev = (io.parentStat ?? NODE_PLACE_READS.stat)(folder).dev;
  } catch {
    parentDev = null;
  }
  return placeVerdict({ parentDev, dev: st.dev, expected, actual, platform: io.platform ?? process.platform, reached: path });
}

/** Le dossier réservé, tel que relevé ; `unreachable` : `why` termine « Le dossier partagé est injoignable : … ». */
export type ReservedLook =
  | { kind: 'unreachable'; why: string }
  | { kind: 'absent' }
  /** `unlettered` : disque monté sans lettre de lecteur, lu seulement avec l'accord de la personne pour ce volume et ce numéro. */
  | { kind: 'ready'; identity: ReservedIdentity; unlettered: boolean };

/** Relève l'état du dossier partagé et du dossier réservé sans rien écrire (ni témoin, ni dossier). `io` : essais seulement. */
export async function lookAtReserved({ folder, io = RESERVED_IO }: { folder: string; io?: ReservedIo | undefined }): Promise<ReservedLook> {
  const path = reservedPathOf(folder);
  try {
    if (!(await stat(folder)).isDirectory()) return { kind: 'unreachable', why: 'ce n’est pas un dossier.' };
  } catch {
    return { kind: 'unreachable', why: 'il est introuvable (lecteur réseau déconnecté, dossier déplacé ou supprimé ?).' };
  }
  let st;
  try {
    st = await io.lstat(path);
  } catch (e) {
    return codeOf(e) === 'ENOENT' ? { kind: 'absent' } : { kind: 'unreachable', why: `le dossier « ${PROJECT_FILES_DIR} » n’est pas lisible avec vos droits.` };
  }
  const verdict = st.isDirectory() ? await reservedVerdict(folder, path, st, io) : 'elsewhere';
  // Un lien (même vers un dossier, une jonction sous Windows) ou un fichier à cette place n'est jamais suivi ; une jonction que Node suit
  // est vue par le contrôle de place (`reservedVerdict`).
  if (verdict === 'elsewhere') return { kind: 'unreachable', why: `« ${PROJECT_FILES_DIR} » n’est pas un dossier ordinaire (c’est un lien ou un fichier) : il n’est pas lu.` };
  // Le contrôle ne vaut qu'au moment où il est fait : son identité est gardée pour être recoupée après la lecture (`reservedChanged`). Ce
  // recoupement ne ferme pas un échange suivi d'une remise en place du même dossier pendant la lecture (Node n'offre pas `openat`) :
  // risque restant, ratifié par le propriétaire (D-226 point 7, option (a)).
  return { kind: 'ready', identity: await identityOf(path, st, io), unlettered: verdict === 'unletteredMount' };
}

/**
 * Relève de nouveau le dossier réservé après la lecture (D229-DOSSIER-RESERVE) : `null` s'il est resté le même dossier
 * ordinaire (`sameReserved`), sinon la raison « injoignable » à montrer à la place de la liste — remplacé par un lien ou
 * une jonction, par un fichier, par un autre dossier, déplacé ou retiré, ou plus lisible.
 */
export async function reservedChanged(path: string, identity: ReservedIdentity, io: ReservedIo): Promise<string | null> {
  try {
    const st = await io.lstat(path);
    if (st.isDirectory() && sameReserved(identity, await identityOf(path, st, io))) return null;
  } catch {
    /* retiré ou illisible : pas le même */
  }
  return `le dossier « ${PROJECT_FILES_DIR} » a été remplacé, déplacé ou retiré pendant la lecture, la liste n’est donc pas montrée. Réessayez dans un moment ; si cela se reproduit, demandez à qui gère le dossier partagé de vérifier ce dossier.`;
}
