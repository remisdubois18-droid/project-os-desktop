/**
 * Contenus partagés hors du journal, côté poste (lot K-14, `docs/CONTRACTS.md` §9.1 points 4 à 6, §9.3 point 2) :
 * lecture générique de `sharedContent` de tous les modules.
 * - **Dépôt** : lignes `published` de la table des contenus **dont le partage est `active`**, condition lue dans la même
 *   lecture que la ligne (règle 2 de MC34, MC35-KR-5 : un contenu arrêté ou purgé n'est jamais redéposé) ; présence au
 *   point contrôlée par `HEAD` à chaque cycle, dépôt (`PUT`) si absent (chemin (4) de K14-10 : seul « canal » vers
 *   l'origine) ; état du dépôt tenu par K hors de la table du module (`sync_content_deposits`).
 * - **Réception** : copie `received` attendue pour le titulaire confirmé du jeton, pour chaque partage `active` d'un
 *   projet qu'il lit d'après l'état d'accès répliqué ; contenu reçu (`GET`), empreinte et taille vérifiées.
 * - **État des copies** : d'abord la ligne répliquée (K14-1) — partage arrêté ou accord retiré : copie gardée et
 *   signalée ; purgé ou retiré : copie supprimée —, puis `HEAD` par copie détenue ; jeton refusé : copies masquées et
 *   arrêt des `HEAD` du cycle.
 * Écrivain unique des lignes `received` (K14-7) ; les lignes `published` ne sont jamais modifiées ici.
 */
import { createHash } from 'node:crypto';
import { closeSync, createReadStream, existsSync, fchmodSync, fstatSync, lstatSync, mkdtempSync, openSync, readSync, statSync, unlinkSync, writeSync, type BigIntStats } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { Readable } from 'node:stream';
import { fileRefsOf, fileRefSchema, SHARED_CONTENT_STATE_EFFECTS, SHARED_CONTENT_STATES, type FileRef, type SharedContentState } from '../../../core/contracts/capture';
import { newId } from '../../../core/domain/ids';
import { CONTENT_GONE_STATUS, CONTENT_MAX_BYTES, CONTENT_ROUTE_PREFIX, CONTENT_SCOPE_PARAM, CONTENT_SCOPE_SPACE, contentKeySchema, POS_ERROR_HEADER, SHARED_CONTENT_MAX_BYTES } from '../../../core/sync';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, FilesPort, ManagedFilesDeclaration, SharedContentDeclaration } from '../types';
import { copyFileAtomic, removeTreeSync } from '../../util/files';
import { workspacePaths } from '../../workspace/layout';
import { DOCUMENTS_FILES_PREFIX, documentsFolderOf } from '../../workspace/integrity';
import { mountLabelOf, mountPermitted } from '../../workspace/mount-port';
import { openNoFollowSync, READ_NONBLOCK } from '../../util/bounded-file';
import { isPlacePart, placeReads, walkPlaceSync, type PlaceLevel, type PlaceReads, type PlaceStat, type PlaceWalkCause, type PlaceWalkVerdict } from '../../util/place';

/**
 * Réception branchée dans le cycle de synchronisation : oui (réponse K-20, option (a), choix réversible de la
 * coordination) ; un lecteur du projet, compte choisi et titulaire confirmé du jeton, reçoit sa copie.
 */
export const CONTENT_RECEPTION_IN_CYCLE = true;

/** Intervalle du contrôle de présence d'un partage déjà accepté (revue MC37-KF-10 ; choix réversible de K). */
export const PRESENCE_CHECK_MS = 60 * 60 * 1000;

/** Délai après lequel une copie jamais reçue (`pending`) est annoncée (chemin (4) de K14-10 ; choix réversible de K). */
export const PENDING_NOTICE_MS = 24 * 60 * 60 * 1000;

export const NOTICES = {
  pending: 'Contenu jamais déposé au point : en attente du poste qui l’a partagé (nouvel essai à chaque synchronisation).',
  absent: 'Contenu absent du point (point recréé ou contenu perdu) : copie gardée ; le poste qui l’a partagé le déposera de nouveau.',
  stopped: 'Partage arrêté : copie gardée sur ce poste, plus servie par le point.',
  consent_withdrawn: 'Accord retiré : copie gardée sur ce poste ; sa suppression est proposée à l’auteur.',
  masked: 'Jeton de ce poste refusé par le point : copie masquée jusqu’à un jeton valable.',
} as const;

const SQL_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;
function q(name: string): string {
  if (!SQL_NAME.test(name)) throw new Error(`Nom SQL de déclaration refusé : « ${name} ».`);
  return `"${name}"`;
}

export interface ContentResponse {
  status: number;
  headers: { get(name: string): string | null };
  body: Uint8Array;
}

/** Requête au point pour un contenu (transport épinglé ou non choisi par le service) ; erreur de transport : rejet. */
export type ContentRequest = (method: 'GET' | 'HEAD' | 'PUT', sha256: string, projectId: string, body?: Uint8Array) => Promise<ContentResponse>;

export interface ContentCycle {
  /**
   * Partages dont le contenu publié n'est pas (encore) au point pour une raison passagère : la publication attend.
   * Limite écrite (revue MC38-K37-4) : après un refus **définitif** du dépôt (contenu local absent ou altéré, `413`,
   * `400` codé, `403 no_*`), la publication part sans son contenu ; le point la refuse si le droit d'écriture manque,
   * sinon le partage est accepté sans contenu (copies en attente, annoncées après le délai). Depuis T3a
   * (`sync-documents`), le dépôt est ouvert à toute écriture qui peut atteindre le projet (`accountWritesInProject`,
   * point) : un éditeur qui a `recordingShares.publish` sans `items.create` dépose, et son partage est servi ;
   * `403 no_write_access` ne vise plus qu'un compte sans aucune écriture dans le projet, dont la publication (écriture
   * sur le projet) est refusée au point. Le partage accepté sans contenu reste possible après `413`, `400` codé ou
   * un contenu local absent ou altéré.
   */
  notDeposited: Set<string>;
  /** Dépôt à refaire après l'envoi des opérations qui précèdent (projet encore inconnu du point). */
  retryAfterPush: boolean;
  deposited: number;
  /** Partages dont le dépôt a été refusé définitivement pendant ce cycle (comptés une fois). */
  depositRefused: Set<string>;
  received: number;
  removed: number;
  /** Jeton refusé pendant le cycle : `HEAD` arrêtés, copies masquées. */
  tokenRefused: boolean;
  /** Fichiers gérés (C5, L4.7) déposés au point pendant ce cycle. */
  filesDeposited: number;
  /** Fichiers gérés reçus au magasin pendant ce cycle. */
  filesReceived: number;
  /** Fichiers gérés posés au chemin déclaré pendant ce cycle (matérialisation). */
  filesMaterialized: number;
  /**
   * Empreintes de fichiers gérés dont la présence au point n'est pas confirmée (dépôt impossible, refus passager,
   * projet pas encore connu, dépôt refusé `403 no_write_access`) : une opération qui porte la référence attend —
   * jamais un envoi sans son contenu (`core/contracts/capture.ts`, `FILE_REF_PARAM`). Un contenu **définitivement**
   * absent n'est jamais posé ici : il est introuvable (`filesMissing`), l'écriture est synchronisée sans lui (L4.7b).
   */
  filesPending: Set<string>;
  /**
   * Empreintes de fichiers gérés dont le dépôt a reçu `403 no_write_access` pendant la dernière passe d'envoi du
   * cycle (T3a de `sync-documents` ; vidé avec `filesPending` à chaque passe) : le compte du jeton n'écrit pas dans le
   * projet au point. Jamais lu comme un jeton refusé (les autres dépôts du cycle continuent) ; chaque empreinte est
   * aussi dans `filesPending` (l'écriture en attente qui la porte, s'il y en a une, reste à envoyer). Facultatif :
   * absent, rien n'a été refusé ainsi (bilans écrits avant T3a).
   */
  filesDenied?: Set<string>;
  /**
   * Empreintes de fichiers gérés définitivement absentes — `404` `unknown_content` ou `410` au point et rien
   * au magasin ni au chemin déclaré de ce poste (L4.7b, arbitrage REP-20261009-1920) : présentées au bilan,
   * l'opération est envoyée ou rejouée sans le fichier (rejeu tolérant), jamais figée.
   */
  filesMissing: Set<string>;
  /**
   * Empreintes de fichiers gérés déjà présents à leur emplacement (`locate` : « Dossier des documents » partagé) mais
   * d'un **autre contenu** que la ligne reçue (DOC-1a) : jamais écrasés, signalés. Facultatif.
   */
  filesAltered?: Set<string>;
  /**
   * Chemins (absolus) des versions (reçues ou nées sur ce poste) dont la pose n'a pas eu lieu à ce cycle (`locate`,
   * D233-RECEPTION-SIGNAL) : un dossier de leur chemin est un lien ou n'est plus à sa place (rien n'est lu ni écrit à travers lui),
   * ou la pose a échoué (dossier, copie, contenu posé différent et retiré) ; un fichier ou un lien trouvé au chemin après l'échec
   * est classé comme au chemin ordinaire (`countFailedPlacement`). Toutes les lignes refusées du cycle sont comptées, jamais les
   * seules nouvelles ; un cas `altered` n'y est jamais. Signal seulement : la modification est gardée, le cycle continue, la pose
   * est retentée à la passe suivante. Facultatif : absent, rien de tel n'a été vu.
   */
  filesNotPlaced?: Set<string>;
  /**
   * Parmi `filesNotPlaced`, les chemins (absolus) des versions non posées parce qu'un dossier de leur chemin est un disque monté
   * sans lettre de lecteur que ce poste n'a pas autorisé (D233-DISQUE-SANS-LETTRE, étape 2) : rempli aux deux mêmes lignes que
   * `filesNotPlaced`, jamais ailleurs (inclusion vraie par construction, comme `spaceDenied` dans `filesDenied`). Facultatif :
   * absent, rien de tel n'a été vu.
   */
  filesNotPlacedUnlettered?: Set<string>;
  /**
   * Chemins (absolus) des versions (reçues ou nées sur ce poste) que ce poste n'a pas pu vérifier à leur place à ce cycle
   * (`locate`) : fichier présent, posé, ou trouvé au chemin après l'échec de la pose (`countFailedPlacement`), dont l'ouverture est
   * refusée pour une autre raison qu'un lien (verrou de partage, droits). Rien n'est écrasé ; nouvel essai au cycle suivant.
   * Facultatif : absent, rien de tel n'a été vu.
   */
  filesUnverified?: Set<string>;
  /**
   * Un fichier d'espace (modèle de document) n'a pas pu être déposé parce que le point ne connaît pas encore la portée
   * d'espace (DOC-2 : point d'avant la mise à jour) : l'écriture qui le porte reste en attente, le cycle continue.
   * Facultatif : absent, rien de tel n'a été vu.
   */
  spaceUnsupported?: boolean;
  /** Parmi `filesDenied`, les fichiers d'**espace** (modèles) dont le dépôt a reçu `403 no_write_access` : le compte ne peut pas déposer de modèle au point. */
  spaceDenied?: Set<string>;
}

function declarations(modules: readonly BackendModule[]): SharedContentDeclaration[] {
  return modules.flatMap((m) => (m.replication?.sharedContent ? [m.replication.sharedContent] : []));
}

/**
 * Issue de l'ouverture d'un fichier relevé (`openPlaced`) : un descripteur ; « autre contenu » (un lien, un relevé qui n'est pas
 * un fichier ordinaire, un fichier échangé : rien n'a été lu) ; ou « non vérifiable à ce cycle » (toute autre erreur
 * d'ouverture : verrou de partage `EBUSY`, `EACCES`, `EPERM`, `EMFILE`, `ENFILE`, `EAGAIN`… — comptée « non vérifiée » au signal
 * du cycle, nouvel essai au cycle suivant).
 */
type Placed = { kind: 'fd'; fd: number } | { kind: 'other' } | { kind: 'unverifiable' };
const OTHER: Placed = { kind: 'other' };
const UNVERIFIABLE: Placed = { kind: 'unverifiable' };

/**
 * Ouverture **unique**, sans suivre de lien, d'un fichier que `lstat` vient de relever (`seen`) : `openNoFollowSync`
 * (`util/bounded-file.ts`, `O_NOFOLLOW` là où il existe, relevé puis recoupement sinon), puis le descripteur doit être un
 * fichier ordinaire de même `dev` et `ino` que le relevé (D231-RECEPTION-PLACE, relance 2 : un lien posé entre le relevé et
 * l'ouverture, même sous Windows où le drapeau manque, mène à un autre inode ; sauf, sans le drapeau, un lien vers le fichier
 * relevé lui-même, déplacé hors de la racine : même inode, lu et protégé comme s'il avait été déplacé juste après, sans autre
 * effet que sur ce fichier, limite écrite en D-232). Tout ce qui suit (empreinte, lecture seule)
 * se fait sur ce descripteur, jamais par chemin. Rend le descripteur (l'appelant le ferme) ou l'une des deux autres issues
 * (`Placed`) ; seuls un lien (`ELOOP`) et un écart d'identité ou de type sont « autre contenu » (relance 3). Les identités sont
 * relevées et comparées en `bigint` (relance 4 : un `FileId` NTFS tient sur 64 bits, un double en perd les bits bas). Limite : un
 * dossier du chemin remplacé dans l'intervalle n'est pas vu (Node n'offre pas `openat`), comme en D-229 ; `ino` repose sur le
 * système de fichiers (non éprouvé sous Windows, FAT ou exFAT).
 */
function openPlaced(abs: string, seen: BigIntStats): Placed {
  if (!seen.isFile()) return OTHER;
  let fd: number;
  try {
    fd = openNoFollowSync(abs, READ_NONBLOCK);
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'ELOOP' ? OTHER : UNVERIFIABLE;
  }
  try {
    const st = fstatSync(fd, { bigint: true });
    if (st.isFile() && st.dev === seen.dev && st.ino === seen.ino) return { kind: 'fd', fd };
    closeSync(fd);
    return OTHER;
  } catch {
    closeSync(fd);
    return UNVERIFIABLE;
  }
}

/**
 * Le contenu du descripteur `fd` (fichier ordinaire de taille `size`) a-t-il la taille et l'empreinte de `ref` ? Lecture en
 * flux depuis le début, **bornée à la taille relevée** (D-232, revue de la relance 4 : un fichier agrandi pendant la lecture,
 * même creux, n'est jamais lu au-delà) ; une taille après lecture différente : jamais « même contenu » (éprouvé) ; un nombre
 * d'octets lus différent aussi (défense en profondeur, aucun essai ne l'isole : une lecture courte change déjà l'empreinte).
 */
async function sameContentFd(fd: number, size: number, ref: FileRef): Promise<boolean> {
  if (size !== ref.size) return false;
  try {
    const hash = createHash('sha256');
    let read = 0;
    if (size > 0) {
      for await (const chunk of createReadStream('', { fd, autoClose: false, start: 0, end: size - 1 })) {
        hash.update(chunk as Buffer);
        read += (chunk as Buffer).length;
      }
    }
    if (read !== size || fstatSync(fd, { bigint: true }).size !== BigInt(size)) return false;
    return hash.digest('hex') === ref.sha256;
  } catch {
    return false;
  }
}

/**
 * Lecture seule remise **par le descripteur** ouvert sans suivi (jamais par chemin : un lien posé entre-temps ne protège pas sa
 * cible), et seulement si le fichier n'a **qu'un nom** (`nlink` égal à 1) : le mode est un attribut de l'inode, commun à tous ses
 * noms, et un lien physique posé au chemin de la version vers un fichier de même contenu hors de la racine ne doit pas faire passer
 * ce fichier en lecture seule (relance 4). Au mieux : un volume ou un partage qui refuse le changement d'attribut n'empêche ni la
 * pose ni la vérification ; la réception la retente à chaque cycle tant que la version de même contenu reste inscriptible (limite
 * écrite).
 */
function readOnlyOf(fd: number): void {
  try {
    const st = fstatSync(fd, { bigint: true });
    if (st.nlink === 1n && (st.mode & 0o222n) !== 0n) fchmodSync(fd, 0o444);
  } catch {
    /* refusé : nouvel essai au cycle suivant */
  }
}

/** Retire `abs` seulement s'il est encore le fichier relevé (`seen`) : jamais un lien ou un autre fichier posé depuis. */
function unlinkIfSame(abs: string, seen: BigIntStats): void {
  try {
    const now = lstatSync(abs, { bigint: true });
    if (now.isFile() && now.dev === seen.dev && now.ino === seen.ino) unlinkSync(abs);
  } catch {
    /* déjà retiré */
  }
}

/**
 * Fichiers déjà vérifiés par empreinte (par espace) : chemin → tampon (`dev`, `ino`, date de changement d'état, date de
 * modification, taille, empreinte). La réception repasse sur chaque fichier géré à chaque cycle ; un fichier de version est
 * immuable, il n'est relu en entier que si son tampon a changé depuis la dernière vérification (jamais une relecture de tous
 * les fichiers à chaque synchronisation).
 */
const verifiedFiles = new WeakMap<object, Map<string, string>>();

/**
 * Le fichier déjà présent à `abs` (relevé `seen` par `lstat`) a-t-il le contenu de `ref` ? `true` : oui ; `false` : un autre
 * contenu (un lien, un fichier échangé : jamais lu, jamais écrasé) ; `null` : non vérifiable à ce cycle (ouverture refusée pour
 * une autre raison qu'un lien : comptée « non vérifiée » (`filesUnverified`, signal à l'écran de D233-RECEPTION-SIGNAL), nouvel
 * essai au cycle suivant ; un fichier que ce poste ne peut jamais ouvrir (`EACCES`, `EPERM` durables) reste ainsi « non vérifiable »
 * et signalé à chaque cycle). Le tampon de la vérification mémorisée est pris **tout entier sur `seen`**, relevé en `bigint`
 * (identité `dev` et `ino`, dates en nanosecondes, taille) : même source à l'écriture et à la lecture du tampon. `ctime` ne se
 * règle pas par `utimes` et change à chaque écriture en place ; l'identité distingue un fichier échangé même si la date de
 * changement d'état est rétablie (Windows) : un autre fichier de même taille et de même date de modification n'est donc pas pris
 * pour la version. Vérification mémorisée **et** fichier déjà en lecture seule : vrai sans rien
 * ouvrir. Sinon un seul descripteur ouvert sans suivi de lien (`openPlaced`, identité recoupée avec `seen`) ; une version de même
 * contenu restée inscriptible (remise de la lecture seule échouée, ou retirée par libuv sous Windows) est remise en lecture
 * seule par ce descripteur, y compris quand la vérification est déjà mémorisée (un cycle de plus relit alors le fichier : le
 * changement d'attribut change `ctime`). Date de changement d'état sous Windows (`ChangeTime`) : non éprouvé.
 */
async function presentHasContent(owner: object, abs: string, ref: FileRef, seen: BigIntStats): Promise<boolean | null> {
  const stamp = `${seen.dev}:${seen.ino}:${seen.ctimeNs}:${seen.mtimeNs}:${seen.size}:${ref.sha256}`;
  const memory = verifiedFiles.get(owner) ?? new Map<string, string>();
  const memorised = memory.get(abs) === stamp;
  if (memorised && (seen.mode & 0o222n) === 0n) return true;
  const opened = openPlaced(abs, seen);
  if (opened.kind !== 'fd') return opened.kind === 'other' ? false : null;
  const { fd } = opened;
  try {
    let same = memorised;
    if (!same) {
      same = await sameContentFd(fd, Number(fstatSync(fd, { bigint: true }).size), ref);
      if (same) {
        memory.set(abs, stamp);
        verifiedFiles.set(owner, memory);
      }
    }
    if (same) readOnlyOf(fd); // un seul nom (`nlink` 1) : un lien physique vers un fichier hors de la racine n'est jamais protégé
    return same;
  } finally {
    closeSync(fd);
  }
}

/**
 * Réglages du contrôle de place de la pose à `locate` (D231-RECEPTION-PLACE ; D-231, revue I3 de D229-COPIES-SANS-LIEN ;
 * D233-DISQUE-SANS-LETTRE, étape 2) : relevés de Node (`util/place.ts`) et plate-forme du processus par défaut. Un essai y met un
 * chemin réel qui rend un autre chemin (jonction vers un chemin de volume, que `lstat` de Node ne voit pas comme un lien), la casse
 * d'un autre système, ou les relevés d'un dossier (`stat` du parent du premier niveau, `lstat` de chaque niveau) pour jouer un
 * disque monté sans lettre de lecteur : mêmes champs que `COPY_PLACE` de `documents/service.ts` (paramètres, jamais une variable
 * d'environnement).
 */
export const RECEPTION_PLACE: { realpath?: (path: string) => string; platform?: NodeJS.Platform; stat?: (path: string) => PlaceStat; lstat?: (path: string) => PlaceStat } = {};

/** Relevés de la marche des dossiers (`util/place.ts`, une seule définition) : ceux de Node, remplacés par ceux de `RECEPTION_PLACE` quand un essai en injecte. */
const receptionReads = (): PlaceReads => placeReads({ realpath: RECEPTION_PLACE.realpath, stat: RECEPTION_PLACE.stat, lstat: RECEPTION_PLACE.lstat, platform: RECEPTION_PLACE.platform });

/**
 * Pourquoi un dossier du chemin d'une version est refusé : le verdict de la marche commune (`walkPlaceSync` : lien, dossier qui mène
 * ailleurs, disque monté sans lettre de lecteur non autorisé sur ce poste, autre chose qu'un dossier), ou `outside` : chemin hors de
 * la racine, ou partie qui n'est pas le nom d'un seul niveau (`isPlacePart`).
 */
type FolderRefusalCause = PlaceWalkCause | 'outside';
/**
 * Dossier du chemin d'une version refusé (lien, dossier sorti de sa place, disque monté sans lettre de lecteur non autorisé, autre
 * chose qu'un dossier, chemin hors de la racine) : rien n'est lu ni écrit à travers lui, nouvel essai à la passe suivante.
 */
class FolderRefusal extends Error {
  constructor(
    message: string,
    override readonly cause: FolderRefusalCause,
  ) {
    super(message);
  }
}
/** Version posée mais non vérifiable à ce cycle (ouverture refusée pour une autre raison qu'un lien) : comptée « non vérifiée », pas « non posée ». */
class NotVerifiable extends Error {}
function folderRefusal(dir: string, cause: FolderRefusalCause): Error {
  return new FolderRefusal(`Dossier « ${dir} » refusé (${cause}) : lien, dossier sorti de sa place, disque monté sans lettre de lecteur non autorisé, ou chemin hors de la racine ; la version n'y est pas posée (nouvel essai à la passe suivante).`, cause);
}

/**
 * Mémoire de l'**admission** des disques montés sans lettre de lecteur, **le temps d'un appel** de `receive` ou de `deposit` (jamais
 * d'un cycle à l'autre) : `admitted` garde la réponse des autorisations du poste pour un niveau, sous la clé « chemin dans l'espace
 * et identité (`dev`, `ino`) ». Une seule consultation, donc une seule note, par niveau et par appel, même quand la marche consulte
 * de nouveau après une création. **Aucun verdict de place n'y est gardé** : chaque niveau est relevé et jugé de nouveau à chaque
 * marche (`walkPlaceSync`).
 */
interface FolderMemo {
  admitted: Map<string, boolean>;
}
const newFolderMemo = (): FolderMemo => ({ admitted: new Map() });

/**
 * Dossiers de `dirname(abs)` strictement sous `root` (la racine elle-même est le choix de la personne : « Dossier des
 * documents » réglé, ou dossier de l'espace ; jamais contrôlée), de la racine vers le fichier, jugés par la **marche commune**
 * `walkPlaceSync` (`util/place.ts` : relevés et règle de place, une seule définition, CH-12 ; D233-DISQUE-SANS-LETTRE, étape 2 :
 * plus aucune marche locale). Tout verdict rendu est un refus, avec sa cause : un lien, un dossier dont le chemin réel mène
 * ailleurs, un disque monté sans lettre de lecteur que `admits` n'admet pas (seul verdict pour lequel `admits` est consultée), et
 * autre chose qu'un dossier (ce poste ne pose jamais une version sous autre chose qu'un dossier : c'est cet appelant qui en décide).
 * Un dossier absent : avec `create` (la pose), créé un à un (jamais `recursive`), puis tous les niveaux sont relevés de nouveau ;
 * sans `create` (le contrôle avant toute lecture d'un fichier déjà présent), rien n'existe plus loin, la marche s'arrête là.
 * Chemin hors de la racine, partie qui n'est pas le nom d'un seul niveau (`isPlacePart` : sous Linux, un nom avec « \ »), ou erreur
 * `EINVAL` de la marche : refus de cause `outside`, jamais une autre erreur (à la réception la version est comptée « non posée »,
 * au dépôt la ligne reste en attente ; le cycle continue). Refus : l'erreur remonte, aucun contenu n'est lu, rien n'est créé ni écrit.
 * **Chaque niveau est relevé et jugé de nouveau à chaque marche**, pour chaque fichier : un dossier remplacé entre deux lignes d'un
 * même appel (lien, autre dossier, jonction vers un chemin de volume qui garde l'identité du dossier déplacé, disque monté) est revu
 * pour les suivantes (D231-RECEPTION-PLACE, relances 3 et 4, sans mémoire des verdicts).
 * Limite (coût, non mesuré) : un `realpath` de la racine et un par niveau, pour chaque marche ; sur un « Dossier des documents »
 * partagé en réseau, le cycle peut ralentir. Limite : le disque monté sans lettre n'est imité que par injection sous Linux ; le
 * comportement réel de libuv sous Windows n'est pas éprouvé. Le relevé s'arrête au lien et au dossier qui mène ailleurs : rien
 * n'est relevé à travers eux (`readPlaceSync`). Limite : sous un disque monté sans lettre, que la personne peut autoriser, les
 * niveaux présents sont relevés (`lstat`, chemin réel) avant le verdict, même quand il n'est pas autorisé ; rien n'y est créé, aucun
 * fichier n'y est lu. Limite (décision d'ORCH, D-235) : une ligne locale ancienne dont un dossier porte « \ » sous Linux reste en
 * attente au dépôt et non posée à la réception (avant l'étape 2, ce dossier était créé et la version posée ; le service n'écrit
 * jamais un tel nom de dossier).
 */
function foldersInPlace(root: string, abs: string, create: boolean, admits?: (level: PlaceLevel) => boolean): void {
  const dir = dirname(abs);
  const rel = relative(root, dir);
  if (rel === '') return;
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) throw folderRefusal(dir, 'outside');
  const parts = rel.split(sep);
  if (!parts.every(isPlacePart)) throw folderRefusal(dir, 'outside');
  let found: PlaceWalkVerdict | null;
  try {
    found = walkPlaceSync(root, parts, { reads: receptionReads(), create, admits });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EINVAL') throw folderRefusal(dir, 'outside');
    throw e;
  }
  if (found !== null) throw folderRefusal(found.level.path, found.cause);
}

/** Ce qu'il y a au chemin d'un fichier à `locate`, sans jamais suivre un lien ni lire (`existingAt`). */
type Existing = 'absent' | 'file' | 'link' | 'other' | 'refused';

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const refused = (status: number) => status === 401 || status === 403;
const goneCode = (r: ContentResponse) => (r.status === CONTENT_GONE_STATUS ? r.headers.get(POS_ERROR_HEADER) : null);

export class ContentFlows {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly modules: readonly BackendModule[],
    private readonly request: ContentRequest,
    /** Le compte lit-il le projet d'après l'état d'accès répliqué de ce poste ? */
    private readonly reads: (accountId: string, projectId: string) => Promise<boolean>,
    private readonly clock: () => number = () => Date.now(),
  ) {}

  /**
   * Dépôt des contenus publiés par ce poste (avant l'envoi des opérations), sous le **titulaire du coffre** seulement
   * (`holder`, revue MC37-KD-3 : rien si inconnu). Seules les lignes `published` de ce titulaire, d'un partage `active`
   * de même empreinte et de même projet, sont lues (jointure complète, une seule requête, MC35-KR-5, MC37-KD-11).
   * Présence au point contrôlée par `HEAD` ; dépôt si `404`. Un `410` ne mène à un dépôt que pour un partage dont la
   * publication n'est **pas encore acceptée** par le point (`unsent` : nouveau partage d'un texte déjà retiré) ; sinon
   * l'arrêt ou la purge viennent d'ailleurs et ne sont jamais défaits (revue MC37-KD-1). Refus définitif (`no_*`,
   * `413`, empreinte, contenu local absent ou altéré) : présenté, la publication n'attend pas (MC37-KD-2) ; `404
   * unknown_project` : refait après l'envoi des opérations qui précèdent (projet créé hors ligne) ; `429`, `5xx`,
   * transport : nouvel essai (MC37-KD-9). Présence d'un partage déjà accepté contrôlée au plus une fois par heure
   * (MC37-KF-10).
   */
  async deposit(cycle: ContentCycle, opts: { holder: string | null; unsent: ReadonlySet<string>; refused?: ReadonlySet<string>; only?: ReadonlySet<string> }): Promise<void> {
    if (!opts.holder) return;
    const live = new Set<string>();
    for (const d of declarations(this.modules)) {
      const rows = this.s.db.all<{ share_id: string; project_id: string; sha256: string; content: Uint8Array | null }>(
        `SELECT c.share_id, c.project_id, c.sha256, c.content FROM ${q(d.contentTable)} c
           JOIN ${q(d.sharesTable)} s ON s.id = c.share_id AND s.sha256 = c.sha256 AND s.project_id = c.project_id
          WHERE c.direction = 'published' AND c.account_id = ? AND s.state = 'active' ORDER BY c.share_id`,
        opts.holder,
      );
      for (const r of rows) {
        live.add(r.share_id);
        if (opts.only && !opts.only.has(r.share_id)) continue;
        // Publication refusée par le point : plus aucun dépôt (le texte ne retransite pas, revue MC38-K37-3).
        if (opts.refused?.has(r.share_id)) continue;
        const pending = opts.unsent.has(r.share_id);
        const hold = () => pending && cycle.notDeposited.add(r.share_id);
        if (cycle.tokenRefused) {
          hold();
          continue;
        }
        if (!pending && this.recentlyPresent(r.share_id)) continue;
        if (!contentKeySchema.safeParse(r.sha256).success) {
          this.noteDeposit(r.share_id, 'refused', 'Empreinte du contenu publié illisible sur ce poste : dépôt impossible.');
          cycle.depositRefused.add(r.share_id);
          continue;
        }
        try {
          const head = await this.request('HEAD', r.sha256, r.project_id);
          if (head.status === 200) {
            this.noteDeposit(r.share_id, 'present', null);
            continue;
          }
          if (refused(head.status)) {
            cycle.tokenRefused = true;
            hold();
            continue;
          }
          // `410` d'un partage déjà accepté : retiré ailleurs (arrêt, purge, retrait) ; jamais redéposé (MC37-KD-1).
          if (head.status === CONTENT_GONE_STATUS && !pending) continue;
          if (head.status !== 404 && head.status !== CONTENT_GONE_STATUS) {
            this.noteDeposit(r.share_id, 'retry', `Point indisponible (HTTP ${head.status}) : nouvel essai.`);
            hold();
            continue;
          }
          if (!r.content || r.content.length > (d.maxContentBytes ?? SHARED_CONTENT_MAX_BYTES) || sha(r.content) !== r.sha256) {
            this.noteDeposit(r.share_id, 'refused', 'Contenu publié absent ou altéré sur ce poste : dépôt impossible.');
            cycle.depositRefused.add(r.share_id);
            continue;
          }
          const put = await this.request('PUT', r.sha256, r.project_id, r.content);
          const code = put.headers.get(POS_ERROR_HEADER) ?? '';
          if (put.status === 200) {
            this.noteDeposit(r.share_id, 'present', null);
            cycle.deposited += 1;
          } else if (put.status === 404 && code === 'unknown_project') {
            this.noteDeposit(r.share_id, 'retry', 'Projet pas encore connu du point : dépôt refait après l’envoi des opérations qui précèdent.');
            hold();
            cycle.retryAfterPush = true;
          } else if ((put.status === 403 && code.startsWith('no_')) || put.status === 413 || (put.status === 400 && code !== '')) {
            this.noteDeposit(r.share_id, 'refused', messageOf(put) ?? `Dépôt refusé par le point (HTTP ${put.status}).`);
            cycle.depositRefused.add(r.share_id);
          } else if (refused(put.status)) {
            cycle.tokenRefused = true;
            hold();
          } else {
            this.noteDeposit(r.share_id, 'retry', messageOf(put) ?? `Point indisponible (HTTP ${put.status}) : nouvel essai.`);
            hold();
          }
        } catch (e) {
          this.noteDeposit(r.share_id, 'retry', e instanceof Error ? e.message : 'Point injoignable.');
          hold();
        }
      }
    }
    // Lignes devenues sans objet (partage arrêté, ligne publiée retirée) : retirées (MC37-KD-11).
    if (opts.only) return;
    this.s.tx(() => {
      for (const r of this.s.db.all<{ share_id: string }>('SELECT share_id FROM sync_content_deposits')) {
        if (!live.has(r.share_id)) this.s.db.run('DELETE FROM sync_content_deposits WHERE share_id = ?', r.share_id);
      }
    });
  }

  /** Présence au point vérifiée il y a moins d'une heure (contrôle espacé d'un partage déjà accepté, MC37-KF-10). */
  private recentlyPresent(shareId: string): boolean {
    const r = this.s.db.get<{ state: string; tried_at: string }>('SELECT state, tried_at FROM sync_content_deposits WHERE share_id = ?', shareId);
    return !!r && r.state === 'present' && this.clock() - Date.parse(r.tried_at) < PRESENCE_CHECK_MS;
  }

  private noteDeposit(shareId: string, state: 'present' | 'refused' | 'retry', error: string | null): void {
    this.s.tx(() =>
      this.s.db.run(
        `INSERT INTO sync_content_deposits (share_id, state, error, tried_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (share_id) DO UPDATE SET state = excluded.state, error = excluded.error, tried_at = excluded.tried_at`,
        shareId,
        state,
        error,
        new Date(this.clock()).toISOString(),
      ),
    );
  }

  /**
   * Réception et état des copies. L'état d'après la ligne répliquée vaut pour **toutes** les copies reçues, quel que
   * soit leur compte, même sans titulaire confirmé (décision locale ; revue MC37-KD-5). La réception et les contrôles au
   * point ne se font que si le compte choisi est le titulaire confirmé du jeton (`holder === chosen`) : jamais une
   * décision prise sur les droits d'un autre compte (MC37-KD-4).
   */
  async receive(holder: string | null, chosen: string | null, cycle: ContentCycle): Promise<void> {
    for (const d of declarations(this.modules)) {
      // 1. Ligne répliquée d'abord (K14-1) : copies d'un partage qui n'est plus actif.
      for (const c of this.s.db.all<{ share_id: string; account_id: string; state: string; line: string | null; held: number }>(
        `SELECT c.share_id, c.account_id, c.state, s.state AS line, c.content IS NOT NULL AS held FROM ${q(d.contentTable)} c
           LEFT JOIN ${q(d.sharesTable)} s ON s.id = c.share_id
          WHERE c.direction = 'received'`,
      )) {
        if (c.line === 'active') continue;
        if (c.line === null) {
          // Partage absent de la copie (projet perdu au réalignement, ou écart plus ancien — L2-f, arbitrage 4) :
          // la copie orpheline est retirée, jamais gardée — sa ligne reçue et son suivi sont supprimés.
          this.s.tx(() => {
            this.s.db.run(`DELETE FROM ${q(d.contentTable)} WHERE share_id = ? AND direction = 'received' AND account_id = ?`, c.share_id, c.account_id);
            this.s.db.run('DELETE FROM sync_content_copies WHERE share_id = ? AND account_id = ?', c.share_id, c.account_id);
          });
          cycle.removed += 1;
          continue;
        }
        const effect = SHARED_CONTENT_STATE_EFFECTS[(SHARED_CONTENT_STATES as readonly string[]).includes(c.line) ? (c.line as SharedContentState) : 'purged'];
        // Copie jamais reçue (sans contenu) d'un partage qui n'est plus actif : rien à garder (MC37-KD-8).
        if (effect.copies === 'deleted' || !c.held) {
          this.s.tx(() => {
            this.s.db.run(`DELETE FROM ${q(d.contentTable)} WHERE share_id = ? AND direction = 'received' AND account_id = ?`, c.share_id, c.account_id);
            this.s.db.run('DELETE FROM sync_content_copies WHERE share_id = ? AND account_id = ?', c.share_id, c.account_id);
          });
          cycle.removed += 1;
        } else if (effect.copyState && c.state !== effect.copyState) {
          this.setCopy(d, c.share_id, c.account_id, { state: effect.copyState, notice: NOTICES[effect.copyState as 'stopped' | 'consent_withdrawn'] ?? null });
        }
      }
      if (!holder || holder !== chosen) continue;
      // 2. Copies attendues : partages actifs d'un projet lu par le titulaire, publiés ailleurs. Jamais un partage créé
      // par une publication locale refusée au point (revue MC44-M-4 (a), choix R-42) : ce poste ne reçoit pas de copie
      // de sa propre publication refusée, même après le retrait de sa ligne `published`. Sous-requête **non corrélée**,
      // évaluée une fois par cycle (revue MC45-K-1 : la forme corrélée coûtait candidats × opérations refusées).
      for (const s of this.s.db.all<{ id: string; project_id: string; kind: string; sha256: string; size: number }>(
        `SELECT s.id, s.project_id, s.kind, s.sha256, s.size FROM ${q(d.sharesTable)} s
          WHERE s.state = 'active'
            AND NOT EXISTS (SELECT 1 FROM ${q(d.contentTable)} c WHERE c.share_id = s.id AND c.direction = 'published')
            AND NOT EXISTS (SELECT 1 FROM ${q(d.contentTable)} c WHERE c.share_id = s.id AND c.direction = 'received' AND c.account_id = ?)
            AND s.id NOT IN (
              SELECT j.value FROM sync_ops o, json_each(o.created_ids) j
               WHERE o.state = 'refused' AND o.method IN (SELECT value FROM json_each(?)) AND j.value IS NOT NULL
            )`,
        holder,
        JSON.stringify(d.methods.publish),
      )) {
        if (!(await this.reads(holder, s.project_id))) continue;
        this.s.tx(() =>
          this.s.db.run(
            `INSERT INTO ${q(d.contentTable)} (share_id, direction, account_id, project_id, kind, sha256, size, content, state, received_at, notice)
             VALUES (?, 'received', ?, ?, ?, ?, ?, NULL, 'pending', NULL, NULL)`,
            s.id,
            holder,
            s.project_id,
            s.kind,
            s.sha256,
            s.size,
          ),
        );
        this.firstSeen(s.id, holder);
      }
      // 3. Copies d'un partage actif : réception (`pending`) ou contrôle (`held`, `masked`) au point.
      for (const c of this.s.db.all<{ share_id: string; project_id: string; sha256: string; size: number; state: string; notice: string | null }>(
        `SELECT c.share_id, c.project_id, c.sha256, c.size, c.state, c.notice FROM ${q(d.contentTable)} c JOIN ${q(d.sharesTable)} s ON s.id = c.share_id
          WHERE c.direction = 'received' AND c.account_id = ? AND s.state = 'active' AND c.state IN ('pending', 'held', 'masked') ORDER BY c.share_id`,
        holder,
      )) {
        if (cycle.tokenRefused) {
          if (c.state === 'held') this.setCopy(d, c.share_id, holder, { state: 'masked', notice: NOTICES.masked });
          continue;
        }
        // Empreinte de la ligne répliquée contrôlée avant d'entrer dans l'adresse (revue MC37-KD-12).
        if (!contentKeySchema.safeParse(c.sha256).success) continue;
        let res: ContentResponse;
        try {
          res = await this.request(c.state === 'pending' ? 'GET' : 'HEAD', c.sha256, c.project_id);
        } catch {
          continue; // Point injoignable : nouvel essai au cycle suivant, rien ne change.
        }
        if (refused(res.status)) {
          cycle.tokenRefused = true;
          if (c.state === 'held') this.setCopy(d, c.share_id, holder, { state: 'masked', notice: NOTICES.masked });
          continue;
        }
        // `410` : le point confirme un retrait que la ligne répliquée de ce poste ne dit pas encore ; elle décidera de
        // l'effet à sa réception (K14-1). Rien ne change ici.
        if (goneCode(res)) continue;
        if (res.status === 404) {
          if (c.state === 'pending') {
            const announce = this.clock() - this.firstSeen(c.share_id, holder) >= PENDING_NOTICE_MS;
            if (announce && c.notice !== NOTICES.pending) this.setCopy(d, c.share_id, holder, { state: 'pending', notice: NOTICES.pending });
            continue;
          }
          // Copie détenue : retirée seulement si le compte ne lit plus le projet ; sinon « contenu absent du point ».
          if (!(await this.reads(holder, c.project_id))) {
            this.s.tx(() => {
              this.s.db.run(`DELETE FROM ${q(d.contentTable)} WHERE share_id = ? AND direction = 'received' AND account_id = ?`, c.share_id, holder);
              this.s.db.run('DELETE FROM sync_content_copies WHERE share_id = ? AND account_id = ?', c.share_id, holder);
            });
            cycle.removed += 1;
          } else if (c.notice !== NOTICES.absent) this.setCopy(d, c.share_id, holder, { state: c.state === 'masked' ? 'held' : c.state, notice: NOTICES.absent });
          continue;
        }
        if (res.status !== 200) continue;
        if (c.state === 'pending') {
          if (res.body.length !== c.size || sha(res.body) !== c.sha256) continue; // contenu non conforme : jamais gardé
          this.setCopy(d, c.share_id, holder, { state: 'held', notice: null, content: res.body, receivedAt: new Date(this.clock()).toISOString() });
          cycle.received += 1;
        } else if (c.state === 'masked' || c.notice) this.setCopy(d, c.share_id, holder, { state: 'held', notice: null });
      }
    }
  }

  /** Jeton refusé (revue MC38-K37-5) : copies détenues masquées, contenu gardé, jamais montré. Rend leur nombre. */
  maskHeld(): number {
    let n = 0;
    this.s.tx(() => {
      for (const d of declarations(this.modules)) {
        n += this.s.db.run(`UPDATE ${q(d.contentTable)} SET state = 'masked', notice = ? WHERE direction = 'received' AND state = 'held'`, NOTICES.masked).changes;
      }
    });
    return n;
  }

  /** Sortie de l'équipe (chemin (3) de K14-10) : toutes les copies reçues retirées du poste. Rend leur nombre. */
  removeReceived(): number {
    let n = 0;
    this.s.tx(() => {
      for (const d of declarations(this.modules)) n += this.s.db.run(`DELETE FROM ${q(d.contentTable)} WHERE direction = 'received'`).changes;
      this.s.db.run('DELETE FROM sync_content_copies');
    });
    return n;
  }

  private setCopy(d: SharedContentDeclaration, shareId: string, account: string, v: { state: string; notice: string | null; content?: Uint8Array; receivedAt?: string }): void {
    this.s.tx(() =>
      v.content
        ? this.s.db.run(
            `UPDATE ${q(d.contentTable)} SET state = ?, notice = ?, content = ?, received_at = ? WHERE share_id = ? AND direction = 'received' AND account_id = ?`,
            v.state,
            v.notice,
            v.content,
            v.receivedAt ?? null,
            shareId,
            account,
          )
        : this.s.db.run(`UPDATE ${q(d.contentTable)} SET state = ?, notice = ? WHERE share_id = ? AND direction = 'received' AND account_id = ?`, v.state, v.notice, shareId, account),
    );
  }

  /** Première fois qu'une copie a été attendue (heure gardée par K, hors de la table du module). */
  private firstSeen(shareId: string, account: string): number {
    const now = new Date(this.clock()).toISOString();
    this.s.tx(() => this.s.db.run('INSERT INTO sync_content_copies (share_id, account_id, first_seen_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING', shareId, account, now));
    return Date.parse(this.s.db.get<{ at: string }>('SELECT first_seen_at AS at FROM sync_content_copies WHERE share_id = ? AND account_id = ?', shareId, account)!.at);
  }
}

function messageOf(r: ContentResponse): string | null {
  try {
    const j = JSON.parse(new TextDecoder().decode(r.body)) as { message?: unknown };
    return typeof j.message === 'string' ? j.message : null;
  } catch {
    return null;
  }
}

/**
 * Portée d'un contenu d'**espace** (DOC-2) pour une requête au point : sans projet, clé = empreinte seule
 * (`?scope=space`). Distincte de `null` (aucune portée dite : lecture « tous projets lisibles » d'un contenu de projet).
 */
export const SPACE_SCOPE = Object.freeze({ space: true as const });
export type SpaceScope = typeof SPACE_SCOPE;

/** Portée d'une requête de contenu : un projet, aucune portée dite (`null`) ou l'espace (`SPACE_SCOPE`). */
export type ContentScope = string | null | SpaceScope;

/** Chemin d'un contenu au point : de projet (`?projectId=`), d'espace (`?scope=space`) ou sans portée dite. */
export function contentPath(sha256: string, scope: ContentScope): string {
  if (scope === null) return `${CONTENT_ROUTE_PREFIX}${sha256}`;
  if (typeof scope === 'string') return `${CONTENT_ROUTE_PREFIX}${sha256}?projectId=${encodeURIComponent(scope)}`;
  return `${CONTENT_ROUTE_PREFIX}${sha256}?${CONTENT_SCOPE_PARAM}=${CONTENT_SCOPE_SPACE}`;
}

/* ------------------------------------------------------------------ Fichiers gérés (C5, L4.7) */

/**
 * Corps d'un dépôt de fichier géré (lot transport-flux, REP-20261009-2100) : octets d'un coup, ou flux de fichier
 * avec sa longueur annoncée — écrit en flux au socket, jamais accumulé en mémoire.
 */
export type ManagedBody = Uint8Array | { stream: ReadableStream<Uint8Array>; size: number };

/**
 * Requête au point pour un fichier géré : `projectId` `null` admis (une ligne héritée sans projet n'est jamais
 * déposée ni servie — le point exige la clé (empreinte, projet)) ; `space` : fichier d'**espace** (DOC-2, sans projet,
 * `projectId` alors `null`). `sink` : la réponse est remise morceau par
 * morceau sans être accumulée (`body` du résultat alors vide).
 */
export type ManagedRequest = (method: 'GET' | 'HEAD' | 'PUT', sha256: string, projectId: string | null, body?: ManagedBody, sink?: (chunk: Uint8Array) => void | Promise<void>, space?: true) => Promise<ContentResponse>;

function managedDecls(modules: readonly BackendModule[]): ManagedFilesDeclaration[] {
  return modules.flatMap((m) => m.replication?.managedFiles ?? []);
}

/** Ligne d'une table `managedFiles` ramenée à sa référence de contenu. */
interface ManagedRow {
  path: string;
  sha256: string;
  size: number;
  fileName: string | null;
  projectId: string | null;
  /** Ligne d'une table déclarée sans colonne de projet : fichier de portée **espace** (DOC-2), contenu d'espace au point. */
  space: boolean;
  /** Chemin absolu du fichier sur ce poste : `locate` du module (« Dossier des documents »), sinon l'espace. */
  abs: string;
}

/** Clé d'un couple (portée, empreinte) arbitré pendant un cycle ; l'espace porte un marqueur que nul projet ne peut égaler. */
function scopeKey(scope: string | SpaceScope, sha256: string): string {
  return `${typeof scope === 'string' ? scope : '\u0000espace'}\u0000${sha256}`;
}

/** Référence stricte d'une ligne gérée ; `null` si la ligne ne porte pas une référence valable. */
function managedRef(r: ManagedRow): FileRef | null {
  const v = fileRefSchema.safeParse({ sha256: r.sha256, size: r.size, fileName: r.fileName ?? 'fichier' });
  return v.success ? v.data : null;
}

/**
 * Canal des fichiers gérés (C5, L4.7, arbitrage REP-20261009-0920) : mêmes routes `/v1/contents` que les contenus
 * partagés, un seul magasin de l'espace, clé (empreinte, projet) lue dans `projectColumn` de la déclaration.
 * - **Dépôt** (avant l'envoi des opérations) : contenu au magasin de ce poste, présence au point contrôlée par
 *   `HEAD`, `PUT` si absent ; la ligne répliquée arrive avec l'opération qui la porte — un envoi attend tant que
 *   le contenu n'est pas confirmé au point (`cycle.filesPending`, ordre gardé).
 * - **Reprise de l'existant** (arbitrage point 2) : une ligne héritée dont le fichier est encore au chemin déclaré
 *   est déposée au magasin (`files.stage`), empreinte et taille confirmées par la ligne ; un écart attend — le
 *   poste retente tant qu'il en est l'origine plausible, jamais un écrasement.
 * - **Réception** : `GET` pour une ligne dont le contenu manque au magasin (décision de lecture faite par le
 *   point — lecteur du projet ou invité actif), puis **matérialisation** de tout fichier géré dont le contenu est
 *   au magasin et le fichier absent du chemin déclaré (état initial, contenu reçu avant la ligne, fichier supprimé
 *   localement). Le chemin déclaré est une donnée locale dérivée, jamais transportée.
 * - **Rejeu** : `ensureForOp` garantit le contenu d'une référence captée avant son application (état transitoire,
 *   nouvel essai à chaque synchronisation — `FilesPort.materialize`, « jamais un échec silencieux »).
 */
export class ManagedFiles {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly modules: readonly BackendModule[],
    private readonly request: ManagedRequest,
    /** Magasin des contenus de l'espace (`ctx.files`). */
    private readonly files: FilesPort,
  ) {}

  /** Requête au point pour une portée : projet, aucune portée dite ou espace (DOC-2, `space` du transport). */
  private send(method: 'GET' | 'HEAD' | 'PUT', sha256: string, scope: ContentScope, body?: ManagedBody, sink?: (chunk: Uint8Array) => void | Promise<void>): Promise<ContentResponse> {
    return typeof scope === 'object' && scope !== null ? this.request(method, sha256, null, body, sink, true) : this.request(method, sha256, scope, body, sink);
  }

  private rowsOf(d: ManagedFilesDeclaration): ManagedRow[] {
    return this.s.db.all<Record<string, unknown>>(`SELECT * FROM ${q(d.table)}`).flatMap((r) => {
      const path = r[d.pathColumn];
      const sha256 = r[d.sha256Column];
      const size = r[d.sizeColumn];
      const pid = d.projectColumn ? r[d.projectColumn] : null;
      const name = r['file_name'];
      if (typeof path !== 'string' || typeof sha256 !== 'string' || typeof size !== 'number') return [];
      // Où est le fichier sur ce poste : le module le dit (`locate`, DOC-1a) ; le chemin relatif a déjà été dérivé et validé.
      const abs = d.locate ? d.locate(this.s, path) : join(this.s.info.directory, ...path.split('/'));
      return [{ path, sha256, size, fileName: typeof name === 'string' && name !== '' ? name : null, projectId: typeof pid === 'string' ? pid : null, space: d.projectColumn === undefined, abs }];
    });
  }

  private has(ref: FileRef): boolean {
    try {
      return this.files.has(ref);
    } catch {
      return false;
    }
  }

  /** Présence au magasin, lisible hors du cycle (`sync.fetchContent`, REP-20261009-2230 §3). */
  stored(ref: FileRef): boolean {
    return this.has(ref);
  }

  /**
   * Récupération à la demande d'un contenu (`sync.fetchContent`, §3) : `getToStore` sans la boucle du cycle — le
   * statut de la réponse est rendu à l'appelant, qui code l'erreur (`NOT_FOUND` sur 404/410 ; le corps est vide
   * avec `sink`, le statut fait foi).
   */
  fetchToStore(ref: FileRef, projectId: ContentScope): Promise<{ res: ContentResponse; staged: boolean; sizeMismatch: boolean }> {
    return this.getToStore(ref, projectId);
  }

  /**
   * Réception d'un fichier géré (lot transport-flux, REP-20261009-2100) : la réponse du point est écrite en flux
   * dans un fichier temporaire, empreinte et taille calculées au fil de l'eau — rien n'est accumulé en mémoire.
   * Contenu conforme (`200`, taille et empreinte de la référence) : rangé au magasin (`files.stage`). Empreinte
   * ou taille fausse, erreur, délai dépassé ou abandon : le temporaire est retiré, rien n'est rangé, le
   * descripteur est toujours fermé.
   */
  private async getToStore(ref: FileRef, projectId: ContentScope): Promise<{ res: ContentResponse; staged: boolean; sizeMismatch: boolean }> {
    const dir = this.privateTempDir();
    const tmp = join(dir, `pos-managed-${newId()}`);
    let fd: number;
    try {
      fd = openSync(tmp, 'wx', 0o600);
    } catch (e) {
      removeTreeSync(dir);
      throw e;
    }
    const hash = createHash('sha256');
    let received = 0;
    try {
      const res = await this.send('GET', ref.sha256, projectId, undefined, (chunk) => {
        received += chunk.byteLength;
        hash.update(chunk);
        writeSync(fd, chunk);
      });
      let staged = false;
      let sizeMismatch = false;
      if (res.status === 200 && hash.digest('hex') === ref.sha256) {
        if (received === ref.size) {
          const s = await this.files.stage(tmp, { maxBytes: CONTENT_MAX_BYTES });
          staged = s.sha256 === ref.sha256 && s.size === ref.size;
        } else {
          sizeMismatch = true;
        }
      }
      return { res, staged, sizeMismatch };
    } finally {
      try {
        closeSync(fd);
      } catch {
        /* descripteur déjà fermé */
      }
      try {
        unlinkSync(tmp);
      } catch {
        /* temporaire déjà retiré */
      }
      try {
        removeTreeSync(dir);
      } catch {
        /* dossier déjà retiré, ou retenu : repris au nettoyage du magasin à l'ouverture de l'espace */
      }
    }
  }

  /**
   * Dossier **privé** (0700, créé atomiquement par `mkdtemp`) du temporaire de réception : les autres comptes du poste ne
   * lisent ni ne remplacent le contenu en cours de réception (CORR-AUDIT-47, point 4). Dans le magasin de l'espace s'il
   * existe (vrai dossier, du compte ; nom `.pos-tmp-…` : un arrêt brutal est nettoyé par `cleanTemporaries`, à l'ouverture
   * de l'espace), sinon dans les temporaires du système.
   */
  private privateTempDir(): string {
    const store = workspacePaths(this.s.info.directory).contents;
    try {
      const st = lstatSync(store);
      if (st.isDirectory() && !st.isSymbolicLink() && (process.platform === 'win32' || st.uid === process.getuid?.())) return mkdtempSync(join(store, '.pos-tmp-recv-'));
    } catch {
      /* magasin absent ou refusé : temporaires du système */
    }
    return mkdtempSync(join(tmpdir(), 'pos-managed-'));
  }

  /**
   * Reprise de l'existant au dépôt, pour un fichier à `locate` : le fichier relevé (`seen`) est ouvert sans suivre de lien
   * (`openPlaced`, identité recoupée), copié depuis ce descripteur dans un temporaire du dossier privé (`privateTempDir`, comme
   * `getToStore`), puis le magasin range ce temporaire (`files.stage`) : il ne relit jamais le chemin partagé. La taille relevée
   * est comparée à celle de `ref` **avant toute lecture** (autre taille : faux, rien n'est ouvert) ; l'empreinte est calculée
   * **pendant la copie** et le temporaire n'est rangé que s'il a la taille et l'empreinte de `ref` : un contenu étranger n'est
   * jamais rangé au magasin sous sa propre empreinte (relance 4). Le temporaire est retiré dans tous les cas. Vrai si ce qui est
   * rangé a la taille et l'empreinte de `ref` ; faux pour un autre contenu, un lien, un fichier échangé ou une ouverture refusée
   * (la ligne reste en attente, rien n'est signalé).
   */
  private async stageFromPlace(abs: string, seen: BigIntStats, ref: FileRef): Promise<boolean> {
    if (Number(seen.size) !== ref.size) return false;
    const opened = openPlaced(abs, seen);
    if (opened.kind !== 'fd') return false;
    const { fd } = opened;
    let dir: string | null = null;
    let tmp: string | null = null;
    let out = -1;
    try {
      dir = this.privateTempDir();
      tmp = join(dir, `pos-managed-${newId()}`);
      out = openSync(tmp, 'wx', 0o600);
      const buf = Buffer.allocUnsafe(1 << 20);
      const hash = createHash('sha256');
      let total = 0;
      for (;;) {
        const n = readSync(fd, buf, 0, buf.length, null);
        if (n === 0) break;
        total += n;
        // Plus gros que la référence (fichier agrandi depuis le relevé) : ni copié plus loin ni rangé.
        if (total > CONTENT_MAX_BYTES || total > ref.size) return false;
        hash.update(buf.subarray(0, n));
        writeSync(out, buf, 0, n);
      }
      if (total !== ref.size || hash.digest('hex') !== ref.sha256) return false;
      closeSync(out);
      out = -1;
      const staged = await this.files.stage(tmp, { maxBytes: CONTENT_MAX_BYTES });
      return staged.sha256 === ref.sha256 && staged.size === ref.size;
    } finally {
      try {
        closeSync(fd);
      } catch {
        /* descripteur déjà fermé */
      }
      if (out >= 0) {
        try {
          closeSync(out);
        } catch {
          /* descripteur déjà fermé */
        }
      }
      if (tmp !== null) {
        try {
          unlinkSync(tmp);
        } catch {
          /* temporaire déjà retiré */
        }
      }
      if (dir !== null) {
        try {
          removeTreeSync(dir);
        } catch {
          /* dossier déjà retiré, ou retenu : repris au nettoyage du magasin à l'ouverture de l'espace */
        }
      }
    }
  }

  /** Flux de lecture du contenu `path` pour un `PUT` (longueur = taille de la référence, jamais accumulé). */
  private fileBody(path: string, size: number): ManagedBody {
    return { stream: Readable.toWeb(createReadStream(path)) as ReadableStream<Uint8Array>, size };
  }

  /**
   * Dépôt des contenus désignés par les lignes gérées présentes **et** par les références des opérations en
   * attente du titulaire (`opts.mine`, l'ensemble `mine` de la boucle d'envoi — une pièce ajoutée puis retirée
   * avant l'envoi n'a plus de ligne : son contenu est déposé quand même pour que le rejeu des lecteurs le
   * serve, L4.7b). `HEAD` contrôle la présence au point — un contenu déjà déposé avant la perte du fichier
   * local n'a pas à être redéposé — puis `PUT` du contenu du magasin. `404 unknown_project` au dépôt : projet
   * pas encore connu du point, dépôt refait après l'envoi des opérations qui précèdent (`cycle.retryAfterPush`).
   * Verdict par couple : confirmé (`200`), **en attente** (`filesPending` : jeton refusé, dépôt refusé
   * `403 no_write_access` — aussi dans `filesDenied`, sans arrêter les autres dépôts —, transport, autre
   * statut, ou ligne héritée dont le fichier est encore au chemin déclaré d'empreinte différente — origine
   * plausible, jamais écrasé), ou **introuvable** (`filesMissing` : `404`/`410` au point et rien sur ce poste).
   */
  async deposit(cycle: ContentCycle, opts: { holder: string | null; mine?: readonly { params: string | null; method?: string }[] }): Promise<void> {
    if (!opts.holder) return;
    // Couples (projet, empreinte) déjà arbitrés ce cycle : une référence portée à la fois par une ligne
    // présente et par une opération en attente n'est évaluée qu'une fois.
    const seen = new Set<string>();
    // Admissions des disques montés sans lettre consultées pendant cet appel (jamais gardées d'un cycle à l'autre).
    const folders = newFolderMemo();
    for (const d of managedDecls(this.modules)) {
      for (const r of this.rowsOf(d)) {
        const ref = managedRef(r);
        // Au-delà de la borne de transport (D-SD-5), le contenu ne voyage jamais : ni dépôt, ni relecture à chaque cycle.
        // Une ligne sans projet est déposée seulement si elle est de portée espace (table sans colonne de projet, DOC-2).
        if (!ref || (r.projectId === null && !r.space) || r.size > CONTENT_MAX_BYTES) continue;
        const scope: ContentScope = r.projectId ?? SPACE_SCOPE;
        seen.add(scopeKey(scope, ref.sha256));
        let have = this.has(ref);
        let presentAtPath = false;
        if (!have) {
          // Reprise de l'existant : fichier hérité encore au chemin déclaré → déposé au magasin (empreinte confirmée).
          // À `locate` (« Dossier des documents » partagé, où un membre peut poser un lien), le chemin est d'abord relevé sans
          // suivre de lien ni créer de dossier (`existingAt`) : un lien (même sans cible) ou un dossier du chemin hors de sa place
          // n'est jamais ouvert (D231-RECEPTION-PLACE, D-231) ; la ligne reste en attente, comme un fichier d'un autre contenu.
          // Un fichier ordinaire est ouvert sans suivre de lien, identité recoupée avec le relevé (`openPlaced`), puis copié depuis
          // ce descripteur dans un temporaire du dossier privé, et c'est ce temporaire que le magasin range : il ne relit jamais le
          // chemin partagé (`stageFromPlace`). Ouverture refusée pour une autre raison qu'un lien : rien n'est rangé ni signalé, la
          // ligne reste en attente.
          try {
            const abs = r.abs;
            const found: { at: Existing; stat: BigIntStats | null } = d.locate ? this.existingAt(abs, folders) : { at: statSync(abs).isFile() ? 'file' : 'other', stat: null };
            if (found.at === 'link' || found.at === 'refused') presentAtPath = true;
            else if (found.at === 'file') {
              presentAtPath = true;
              if (d.locate) have = found.stat !== null && (await this.stageFromPlace(abs, found.stat, ref));
              else {
                const staged = await this.files.stage(abs, { maxBytes: CONTENT_MAX_BYTES });
                have = staged.sha256 === ref.sha256 && staged.size === ref.size;
              }
            }
          } catch {
            have = false;
          }
        }
        await this.depositVerdict(cycle, ref, scope, have, presentAtPath);
      }
    }
    for (const op of opts.mine ?? []) {
      let params: unknown;
      try {
        params = op.params === null ? null : JSON.parse(op.params);
      } catch {
        continue;
      }
      const scope = this.scopeOfOp(params, op.method);
      for (const ref of fileRefsOf(params)) {
        if (scope === null) continue;
        const key = scopeKey(scope, ref.sha256);
        if (seen.has(key)) continue;
        seen.add(key);
        await this.depositVerdict(cycle, ref, scope, this.has(ref), false);
      }
    }
  }

  /**
   * Verdict d'un couple (empreinte, projet) au dépôt : confirmé (absent ici ni au bilan), en attente
   * (`filesPending`), ou introuvable (`filesMissing`, L4.7b) — jamais un blocage définitif.
   */
  private async depositVerdict(cycle: ContentCycle, ref: FileRef, projectId: string | SpaceScope, have: boolean, presentAtPath: boolean): Promise<void> {
    if (cycle.tokenRefused) {
      cycle.filesPending.add(ref.sha256);
      return;
    }
    try {
      const head = await this.send('HEAD', ref.sha256, projectId);
      if (head.status === 200) return;
      if (refused(head.status)) {
        cycle.tokenRefused = true;
        cycle.filesPending.add(ref.sha256);
        return;
      }
      if (head.status !== 404 && head.status !== CONTENT_GONE_STATUS) {
        cycle.filesPending.add(ref.sha256);
        return;
      }
      if (!have) {
        // Absent du point et de ce poste : définitivement introuvable, présenté — sauf une ligne gérée dont le
        // fichier est encore au chemin déclaré d'empreinte différente (exception L4.7 : origine plausible,
        // nouvel essai, jamais écrasé).
        if (presentAtPath) cycle.filesPending.add(ref.sha256);
        else cycle.filesMissing.add(ref.sha256);
        return;
      }
      const put = await this.send('PUT', ref.sha256, projectId, this.fileBody(this.files.pathOf(ref), ref.size));
      if (put.status === 200) {
        cycle.filesDeposited += 1;
        return;
      }
      const code = put.headers.get(POS_ERROR_HEADER) ?? '';
      if (put.status === 404 && code === 'unknown_project') cycle.retryAfterPush = true;
      // Point d'avant la portée d'espace (DOC-2) : il lit la requête comme un dépôt sans projet. Refus propre : le fichier et
      // l'écriture qui le porte restent en attente (jamais perdus), le cycle continue, la cause est dite.
      if (typeof projectId !== 'string' && put.status === 400 && code === 'project_required') cycle.spaceUnsupported = true;
      // `403 no_write_access` : refus de **dépôt** (le compte n'écrit pas dans ce projet au point), jamais un jeton
      // refusé — les autres dépôts du cycle continuent ; le contenu reste en attente et l'opération qui le porte
      // reste retenue (T3a). Tout autre `401`/`403` (`forbidden` : jeton refusé, expiré, compte désactivé) : jeton.
      if (put.status === 403 && code === 'no_write_access') {
        (cycle.filesDenied ??= new Set()).add(ref.sha256);
        if (typeof projectId !== 'string') (cycle.spaceDenied ??= new Set()).add(ref.sha256);
      }
      else if (refused(put.status)) cycle.tokenRefused = true;
      cycle.filesPending.add(ref.sha256);
    } catch {
      cycle.filesPending.add(ref.sha256);
    }
  }

  /**
   * Vrai si une opération captée porte une référence encore **en attente** au point (`filesPending`) — l'envoi
   * attend (ordre gardé), jamais une opération qui annoncerait un contenu que le point ne peut pas servir.
   * Toute référence d'une opération en attente a reçu un verdict de `deposit` (L4.7b) : confirmée, en attente,
   * ou introuvable — une empreinte introuvable ne retient pas l'envoi.
   */
  blocksSend(params: unknown, cycle: ContentCycle): boolean {
    return fileRefsOf(params).some((ref) => cycle.filesPending.has(ref.sha256));
  }

  /**
   * Portée des références d'une opération : son projet (`projectId` de premier niveau) ; à défaut, l'espace quand la méthode
   * est celle d'un module qui déclare des fichiers d'espace (`documents.recordTemplate`, DOC-2) ; sinon aucune (`null`).
   */
  private scopeOfOp(params: unknown, method: string | undefined): string | SpaceScope | null {
    const pid = params && typeof params === 'object' ? (params as { projectId?: unknown }).projectId : undefined;
    if (typeof pid === 'string') return pid;
    if (!method || !fileRefsOf(params).length) return null;
    const module = method.split('.')[0];
    return this.modules.some((m) => m.id === module && (m.replication?.managedFiles ?? []).some((d) => d.projectColumn === undefined)) ? SPACE_SCOPE : null;
  }

  /**
   * Références de fichier d'une opération reçue : toutes présentes au magasin avant le rejeu, reçues par `GET`
   * sinon (empreinte et taille vérifiées). `false` : l'opération attend — le tirage s'arrête sur elle, ordre
   * gardé ; jamais un rejeu sans le contenu qu'elle annonce. **Exception (L4.7b)** : `404` `unknown_content` ou
   * `410` au point — contenu définitivement absent, ou servi (`200`) à l'empreinte de la référence mais d'une autre taille
   * (jamais rangé) → la référence ne retient pas (`filesMissing`, présenté) :
   * le rejeu tolérant écrit la ligne sans le fichier, la passe `receive` le pose s'il arrive plus tard.
   */
  async ensureForOp(params: unknown, cycle: ContentCycle, method?: string): Promise<boolean> {
    let ok = true;
    for (const ref of fileRefsOf(params)) {
      if (this.has(ref)) continue;
      const pid = this.scopeOfOp(params, method);
      let got = false;
      let missing = false;
      if (pid !== null && !cycle.tokenRefused) {
        try {
          const { res, staged, sizeMismatch } = await this.getToStore(ref, pid);
          if (refused(res.status)) cycle.tokenRefused = true;
          else if (res.status === 200 && staged) {
            got = true;
            cycle.filesReceived += 1;
          } else if ((res.status === 404 && res.headers.get(POS_ERROR_HEADER) === 'unknown_content') || res.status === CONTENT_GONE_STATUS || sizeMismatch) {
            // `sizeMismatch` : le point sert le contenu de cette empreinte, mais d'une autre taille que celle déclarée par la référence
            // (opération forgée) ; il n'est jamais rangé (`getToStore`) et ne peut pas arriver : introuvable, jamais un arrêt définitif
            // du tirage (CORR-AUDIT-47, point 3). Une empreinte qui diffère reste « en attente » (contenu altéré au point).
            missing = true;
            cycle.filesMissing.add(ref.sha256);
          }
        } catch {
          /* transport : nouvel essai à la prochaine synchronisation */
        }
      }
      if (!got && !missing) {
        ok = false;
        cycle.filesPending.add(ref.sha256);
      }
    }
    return ok;
  }

  /**
   * Pose d'un contenu du magasin à l'emplacement que le module a désigné (`locate`) : copie atomique, empreinte
   * vérifiée, fichier en lecture seule ; jamais par-dessus un fichier existant. Dossier injoignable : l'erreur remonte,
   * la passe suivante réessaie (jamais repliée dans l'espace). La version publiée est ouverte **une seule fois**, sans suivre
   * de lien (`openPlaced`) : fichier ordinaire du même inode que le relevé `lstat`, sinon refus sans rien lire ni toucher ;
   * l'empreinte est calculée depuis ce descripteur et la lecture seule posée **par ce descripteur seulement**, après la
   * vérification (`copyFileAtomic` ne la pose plus : un volume qui refuse `chmod` n'empêche pas la pose ; au mieux, reprise à
   * chaque cycle tant que la version reste inscriptible). Le retrait d'une version de contenu différent se fait par chemin
   * seulement si ce chemin désigne encore le même inode. Version publiée mais non vérifiable à ce cycle (ouverture refusée pour
   * une autre raison qu'un lien) : l'erreur remonte (type local `NotVerifiable`, comptée « non vérifiée » par la réception), la réception la vérifie au cycle suivant.
   */
  private async placeLocated(ref: FileRef, abs: string, folders: FolderMemo): Promise<void> {
    const root = this.rootOf(abs);
    foldersInPlace(root, abs, true, (level) => this.admitsMount(folders, root, level));
    await copyFileAtomic(this.files.pathOf(ref), abs, { failure: 'La copie du fichier a échoué.', maxBytes: CONTENT_MAX_BYTES });
    // Ce qui vient d'être publié doit être un fichier ordinaire (jamais un lien posé entre-temps : rien n'est lu ni touché).
    const placed = lstatSync(abs, { bigint: true });
    if (!placed.isFile()) throw new Error('la version posée n’est pas un fichier ordinaire');
    const opened = openPlaced(abs, placed);
    if (opened.kind === 'other') throw new Error('la version posée a été remplacée avant sa vérification : rien n’a été lu ni touché');
    if (opened.kind === 'unverifiable') throw new NotVerifiable('la version posée n’a pas pu être vérifiée à ce cycle : nouvel essai au suivant');
    const { fd } = opened;
    try {
      if (!(await sameContentFd(fd, Number(fstatSync(fd, { bigint: true }).size), ref))) {
        unlinkIfSame(abs, placed);
        throw new Error('contenu posé différent de la référence');
      }
      // La lecture seule est un attribut commun aux liens physiques : sous Windows, libuv le retire en supprimant le temporaire si le
      // volume n'offre pas la suppression POSIX. Posée par le descripteur ouvert sans suivi de lien, jamais par chemin.
      readOnlyOf(fd);
    } finally {
      closeSync(fd);
    }
  }

  /**
   * Ce qu'il y a au chemin `abs` d'un fichier à `locate`, **sans jamais suivre un lien, rien lire ni créer** : les dossiers du
   * chemin (sous la racine) sont d'abord vus par `lstat` et doivent être à leur place (`refused` sinon, avec la cause du refus :
   * un lien, une jonction ou un disque monté sans lettre non autorisé dans un dossier partagé ne mène jamais la lecture d'un fichier
   * hors de la racine), puis le fichier lui-même est relevé par `lstat`
   * (`link` : un lien, même sans cible ; `other` : ni fichier ni lien ; `file` : fichier ordinaire, avec son relevé, que
   * la lecture suivante recoupe par `dev` et `ino`). Chemin qui ne se relève pas : `absent` (la pose tranche, ses contrôles
   * refusent). `folders` : admissions des disques montés sans lettre de l'appel en cours (`admitsMount`).
   */
  private existingAt(abs: string, folders: FolderMemo): { at: Existing; stat: BigIntStats | null; cause?: FolderRefusalCause } {
    const root = this.rootOf(abs);
    try {
      foldersInPlace(root, abs, false, (level) => this.admitsMount(folders, root, level));
    } catch (e) {
      return e instanceof FolderRefusal ? { at: 'refused', stat: null, cause: e.cause } : { at: 'absent', stat: null };
    }
    try {
      const st = lstatSync(abs, { bigint: true, throwIfNoEntry: false });
      if (!st) return { at: 'absent', stat: null };
      return { at: st.isSymbolicLink() ? 'link' : st.isFile() ? 'file' : 'other', stat: st };
    } catch {
      return { at: 'absent', stat: null };
    }
  }

  /**
   * Admission d'un disque monté sans lettre de lecteur (verdict `unletteredMount` de la marche, seul verdict pour lequel elle est
   * consultée) au niveau `level` sous `root` (D233-DISQUE-SANS-LETTRE, étape 2) : la personne l'a-t-elle autorisé sur ce poste ?
   * - **Clé** : la même que celle des documents (`refusalOf` de `documents/service.ts`), le chemin dans l'espace : sous le « Dossier
   *   des documents » réglé, `files/documents/` suivi du chemin relatif ; sous le dossier de l'espace, le chemin relatif s'il est sous
   *   `files/documents/`. Tout autre niveau (`files` et `files/documents`, au-dessus de la racine des documents) est **admis sans
   *   consultation ni note**, comme avant l'étape 2 et comme les documents, qui ne jugent jamais leur racine (limite : ces niveaux ne
   *   sont jamais jugés comme disque sans lettre ; un lien ou un dossier qui mène ailleurs y reste refusé par la marche).
   * - **Consultation avec note** (`mountPermitted`, endroit `synchronisation`) : un refus est noté pour la rubrique « Disques montés
   *   dans un dossier », avec le libellé tiré de la base (jamais un identifiant).
   * - **Mémoire** (`memo`) : une seule consultation par niveau (chemin et identité) et par appel de `receive` ou de `deposit`.
   */
  private admitsMount(memo: FolderMemo, root: string, level: PlaceLevel): boolean {
    const path = root === documentsFolderOf(this.s.db) ? `${DOCUMENTS_FILES_PREFIX}${level.rel}` : level.rel.startsWith(DOCUMENTS_FILES_PREFIX) ? level.rel : null;
    if (path === null) return true;
    const key = `${path}\0${level.dev}:${level.ino}`;
    let admitted = memo.admitted.get(key);
    if (admitted === undefined) {
      admitted = mountPermitted(this.s.db, { place: 'documents', path, dev: level.dev, ino: level.ino }, 'synchronisation', mountLabelOf(this.s.db, 'documents', path));
      memo.admitted.set(key, admitted);
    }
    return admitted;
  }

  /**
   * Racine du chemin `abs` posé à `locate`, sans changer le contrat des déclarations : le « Dossier des documents » réglé
   * de ce poste s'il contient `abs` (chemins `files/documents/…`), sinon le dossier de l'espace.
   */
  private rootOf(abs: string): string {
    const folder = documentsFolderOf(this.s.db);
    if (folder !== null) {
      const rel = relative(folder, abs);
      if (rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel)) return folder;
    }
    return this.s.info.directory;
  }

  /**
   * Classe, pour le signal du cycle, ce qui est déjà au chemin `abs` d'un fichier à `locate` (relevé `found` par `existingAt`, ni
   * absent ni refusé) : **seul classement** du fichier présent, au chemin ordinaire de `receive` comme au second relevé d'une pose
   * qui échoue (`countFailedPlacement`). Fichier ordinaire : son empreinte est vérifiée (`presentHasContent`) ; même contenu,
   * rien ; non vérifiable à ce cycle, « non vérifié » (`filesUnverified`, par chemin) ; autre contenu, « d'un autre contenu »
   * (`filesAltered`, par empreinte). Un lien ou ce qui n'est pas un fichier ordinaire : « d'un autre contenu », jamais lu ni suivi.
   */
  private async classifyPresent(found: { at: Existing; stat: BigIntStats | null }, abs: string, ref: FileRef, cycle: ContentCycle): Promise<void> {
    const same = found.at === 'file' && found.stat !== null ? await presentHasContent(this.s, abs, ref, found.stat) : false;
    if (same === false) (cycle.filesAltered ??= new Set()).add(ref.sha256);
    else if (same === null) (cycle.filesUnverified ??= new Set()).add(abs);
  }

  /**
   * Compte, pour le signal du cycle, une pose à `locate` qui a échoué. Deux postes qui partagent le même « Dossier des documents »
   * peuvent poser la même version en même temps : la copie du perdant est refusée alors que la version est bien là. Sauf
   * `NotVerifiable` (déjà dite « non vérifiée »), le chemin est donc relevé de nouveau (`existingAt`) : un fichier ou un lien présent
   * est classé par la même aide que le chemin ordinaire (`classifyPresent` : même contenu, rien ; non vérifiable, « non vérifié » ;
   * autre contenu ou lien, « d'un autre contenu ») ; « non posée » seulement s'il n'y a rien, si un dossier est refusé, ou si ce
   * second relevé lève une erreur. Dossier refusé parce que c'est un disque monté sans lettre non autorisé (cause de ce second relevé,
   * celui qui décide du compte) : la version est aussi comptée dans `filesNotPlacedUnlettered`. Aucune exception ne sort du cycle.
   */
  private async countFailedPlacement(e: unknown, abs: string, ref: FileRef, folders: FolderMemo, cycle: ContentCycle): Promise<void> {
    if (e instanceof NotVerifiable) {
      (cycle.filesUnverified ??= new Set()).add(abs);
      return;
    }
    let unlettered = false;
    try {
      const again = this.existingAt(abs, folders);
      if (again.at !== 'absent' && again.at !== 'refused') {
        await this.classifyPresent(again, abs, ref, cycle);
        return;
      }
      unlettered = again.cause === 'unletteredMount';
    } catch {
      /* second relevé impossible : la version reste comptée « non posée » */
    }
    (cycle.filesNotPlaced ??= new Set()).add(abs);
    if (unlettered) (cycle.filesNotPlacedUnlettered ??= new Set()).add(abs);
  }

  /**
   * Réception et pose des fichiers gérés : `GET` des contenus absents du magasin (sous le titulaire confirmé du
   * jeton, comme les copies — jamais une demande pour les droits d'un autre compte), puis matérialisation de tout
   * fichier dont le contenu est au magasin et le chemin déclaré absent — passe locale, faite sous tout compte.
   */
  async receive(holder: string | null, chosen: string | null, cycle: ContentCycle): Promise<void> {
    // Admissions des disques montés sans lettre consultées pendant cet appel (jamais gardées d'un cycle à l'autre).
    const folders = newFolderMemo();
    for (const d of managedDecls(this.modules)) {
      for (const r of this.rowsOf(d)) {
        const ref = managedRef(r);
        if (!ref || r.size > CONTENT_MAX_BYTES) continue;
        let have = this.has(ref);
        if (!have && holder !== null && holder === chosen && (r.projectId !== null || r.space) && !cycle.tokenRefused) {
          try {
            const { res, staged } = await this.getToStore(ref, r.projectId ?? SPACE_SCOPE);
            if (refused(res.status)) cycle.tokenRefused = true;
            if (res.status === 200 && staged) {
              have = true;
              cycle.filesReceived += 1;
            }
          } catch {
            /* point injoignable : nouvel essai au cycle suivant */
          }
        }
        if (!have) continue;
        // À `locate`, relevé sans suivre de lien ni lire : dossiers du chemin à leur place, puis le fichier lui-même par `lstat`.
        // Un dossier du chemin devenu lien, sorti de sa place ou disque monté sans lettre non autorisé : rien n'est lu, la version n’est pas posée (comptée « non posée » au signal du cycle, jamais un refus de l’opération reçue), nouvel essai au cycle suivant
        // (un fichier atteint par un lien n'est pas la version).
        const found: { at: Existing; stat: BigIntStats | null; cause?: FolderRefusalCause } = d.locate ? this.existingAt(r.abs, folders) : { at: existsSync(r.abs) ? 'file' : 'absent', stat: null };
        if (found.at === 'refused') {
          (cycle.filesNotPlaced ??= new Set()).add(r.abs);
          if (found.cause === 'unletteredMount') (cycle.filesNotPlacedUnlettered ??= new Set()).add(r.abs);
          continue;
        }
        if (found.at !== 'absent') {
          // Fichier déjà là (Dossier partagé, poste en retard) : son **empreinte** est vérifiée, jamais seulement son
          // existence, par un descripteur ouvert sans suivi de lien et recoupé avec le relevé (`presentHasContent`) ; un autre
          // contenu — un lien en est un, aussi posé entre le relevé et la lecture — n'est jamais écrasé ni suivi, il est signalé
          // (DOC-1a, conception §3.3). Ouverture refusée pour une autre raison (verrou de partage…) : non vérifiable à ce cycle,
          // compté « non vérifié » (`filesUnverified`), nouvel essai au suivant.
          if (d.locate) await this.classifyPresent(found, r.abs, ref, cycle);
          continue;
        }
        try {
          if (d.locate) await this.placeLocated(ref, r.abs, folders);
          else await this.files.materialize(ref, r.path);
          cycle.filesMaterialized += 1;
        } catch (e) {
          // Nouvel essai à la passe suivante ; à `locate`, la version non posée (ou posée mais non vérifiée) est comptée pour le signal.
          if (d.locate) await this.countFailedPlacement(e, r.abs, ref, folders, cycle);
        }
      }
    }
  }
}
