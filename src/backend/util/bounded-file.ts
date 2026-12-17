/** Lecture par descripteur : allocation bornée et détection d’un changement de taille. */
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, type Stats } from 'node:fs';
import { basename } from 'node:path';
import { getSystemErrorMap } from 'node:util';
import { PosError } from '../../core/contracts/errors';

/**
 * Drapeaux d'ouverture en lecture d'un chemin fourni par l'interface : jamais bloquante (POSIX `O_NONBLOCK` — une FIFO
 * sans écrivain ne gèle pas le processus principal, revue du 2026-10-14 zone 1 m-3). Sans effet sur la lecture d'un
 * fichier ordinaire ; l'appelant vérifie le type sur le descripteur ouvert (`fstat`). Sous Windows le drapeau n'existe
 * pas (périphériques et canaux nommés : non vérifié, point ouvert de la revue).
 */
export const READ_NONBLOCK = constants.O_RDONLY | (constants.O_NONBLOCK ?? 0);

/**
 * Plate-forme de l'ouverture « sans suivre de lien » (`openNoFollowSync`). Réglable par les essais seulement, comme
 * `documentCopyIo` (`documents/service.ts`) : `flag` à 0 joue sous Linux le cas de Windows, où `O_NOFOLLOW` n'existe pas ;
 * `beforeOpen` échange le fichier entre le relevé et l'ouverture. Le produit ne la change jamais et ne la lit d'aucune
 * variable d'environnement.
 */
export interface NoFollowPlatform {
  /** Drapeau « ne pas suivre de lien » de la plate-forme : `O_NOFOLLOW`, 0 là où il n'existe pas (Windows). */
  flag: number;
  /** Appelé entre le relevé (`lstat`) et l'ouverture, sans `O_NOFOLLOW` seulement (il n'y a pas de relevé avec). */
  beforeOpen?: (path: string) => void;
}

export const NO_FOLLOW_OPEN: NoFollowPlatform = { flag: constants.O_NOFOLLOW ?? 0 };

/**
 * Refus d'un lien sans `O_NOFOLLOW` : celui que lève l'ouverture avec ce drapeau sous Linux, code, message (table des
 * erreurs du système que Node cite lui-même), appel et chemin compris. Les appelants ne voient donc qu'un refus, ELOOP,
 * quelle que soit la plate-forme.
 */
function linkRefused(path: string): NodeJS.ErrnoException {
  const entry = [...getSystemErrorMap()].find(([, [name]]) => name === 'ELOOP');
  const text = entry?.[1][1] ?? 'too many symbolic links encountered';
  return Object.assign(new Error(`ELOOP: ${text}, open '${path}'`), { errno: entry?.[0] ?? -40, code: 'ELOOP', syscall: 'open', path });
}

/**
 * Ouverture d'un chemin **sans suivre de lien au dernier élément** (le fichier lui-même), sur toutes les plates-formes :
 * version synchrone de la règle de `projectfile/read.ts` `openRegularFile` (D-226), pour `readBoundedFile` et la copie en
 * flux des documents (`documents/service.ts` `copyToNewFile`), D229-LIEN-BORNE. Les dossiers du chemin sont traversés
 * tels que le système les résout (un lien ou une jonction de dossier n'est pas vu ici, limite).
 * - Là où `O_NOFOLLOW` existe (Linux, macOS) : `openSync` avec le drapeau, comportement et refus d'avant à l'identique
 *   (aucun relevé, aucun recoupement).
 * - Sous Windows (drapeau absent), l'ouverture suivrait un lien : relevé `lstat` d'abord, un lien est refusé sans
 *   ouverture (ELOOP, même refus que sous Linux) ; puis ouverture et relevé du descripteur, recoupé avec le relevé pour un
 *   fichier ordinaire (type, taille, date de modification ; pas de numéro de nœud, instable sur FAT32 ou exFAT). Un écart
 *   est relevé une seconde fois : un fichier sain réécrit dans l'intervalle ou un cache de métadonnées en retard ne fait
 *   pas refuser, un lien posé dans l'intervalle est vu au second relevé ; un second écart est refusé (ELOOP). Ce qui n'est
 *   un fichier ordinaire ni au relevé ni sur le descripteur (dossier, tube) est rendu tel quel : l'appelant le refuse par
 *   son propre contrôle du type, comme sous Linux. Limite connue, la même que celle que D-227 point 1 a ratifiée pour
 *   `openRegularFile` (sa reprise ici reste à confirmer par le propriétaire) : un échange, dans l'intervalle, vers une
 *   cible de même taille et de même date passe (essai « limite connue » de `d229-lien-borne-windows`).
 * Descripteur fermé sur tout refus ; rendu ouvert, l'appelant le ferme.
 */
export function openNoFollowSync(path: string, flags: number, platform: NoFollowPlatform = NO_FOLLOW_OPEN): number {
  if (platform.flag !== 0) return openSync(path, flags | platform.flag);
  for (let attempt = 1; ; attempt++) {
    const before = lstatSync(path);
    if (before.isSymbolicLink()) throw linkRefused(path);
    platform.beforeOpen?.(path);
    const fd = openSync(path, flags);
    let st: Stats;
    try {
      st = fstatSync(fd);
    } catch (e) {
      closeSync(fd);
      throw e;
    }
    if (st.isFile() ? before.isFile() && st.size === before.size && st.mtimeMs === before.mtimeMs : !before.isFile()) return fd;
    closeSync(fd);
    if (attempt >= 2) throw linkRefused(path);
  }
}

/** Refus d'un fichier choisi qui est un lien symbolique (SEC-N11, D-413) : jamais suivi, même choisi dans une fenêtre. */
export const LINK_REFUSAL = (path: string): string =>
  `« ${basename(path)} » est un lien vers un autre emplacement : Project OS ne le suit pas et n’a rien lu ni écrit. Choisissez le fichier lui-même.`;

/** Vrai si le dernier élément de `path` est un lien symbolique (relevé sans le suivre ; absent : faux). */
export function isSymbolicLinkPath(path: string): boolean {
  try {
    return lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true;
  } catch {
    return false;
  }
}

/**
 * Refuse (`VALIDATION`, message clair) un fichier choisi dont le dernier élément est un lien symbolique, avant toute lecture
 * (SEC-N11, D-413). Les dossiers du chemin ne sont pas jugés ici (un dossier lié est courant : `/tmp` sous macOS).
 */
export function refuseSymbolicLink(path: string): void {
  if (isSymbolicLinkPath(path)) throw new PosError('VALIDATION', LINK_REFUSAL(path), { path, link: true });
}

export function readBoundedFile(path: string, max: number, subject = 'Le fichier', options: { noFollow?: boolean; checkMtime?: boolean } = {}): Buffer {
  const fd = options.noFollow ? openNoFollowSync(path, READ_NONBLOCK) : openSync(path, READ_NONBLOCK);
  try {
    return readBoundedFd(fd, max, subject, options);
  } finally { closeSync(fd); }
}

/**
 * Lecture bornée d'un descripteur déjà ouvert (et contrôlé) par l'appelant, qui le ferme : mêmes règles et mêmes textes que
 * `readBoundedFile` (fichier ordinaire, au plus `max` octets, taille et date inchangées pendant la lecture). D-232 : un appelant
 * qui a recoupé ce descripteur (identité, nombre de noms) lit ainsi ce qu'il a contrôlé, sans rouvrir le chemin.
 */
export function readBoundedFd(fd: number, max: number, subject = 'Le fichier', options: { checkMtime?: boolean } = {}): Buffer {
  const st = fstatSync(fd);
  if (!st.isFile() || st.size > max) throw new PosError('UNSUPPORTED', `${subject} dépasse la limite autorisée ou n’est pas un fichier ordinaire.`);
  const bytes = Buffer.alloc(Math.min(st.size + 1, max + 1));
  let count = 0;
  while (count < bytes.length) {
    // Position explicite depuis le début (D-232) : identique pour un descripteur neuf, juste aussi pour un descripteur déjà lu.
    const n = readSync(fd, bytes, count, bytes.length - count, count);
    if (n === 0) break;
    count += n;
  }
  const after = fstatSync(fd);
  if (count !== st.size || after.size !== st.size || (options.checkMtime && after.mtimeMs !== st.mtimeMs)) throw new PosError('UNSUPPORTED', `${subject} a changé pendant la lecture. Relancez l’aperçu.`);
  return bytes.subarray(0, count);
}
