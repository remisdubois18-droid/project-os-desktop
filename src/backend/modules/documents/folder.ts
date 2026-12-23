/**
 * « Dossier des documents » de ce poste (P4B, UC-25/27, RC-18) : les fichiers de `files/documents/**` (documents, versions,
 * modèles) peuvent être rangés dans un dossier partagé de l'entreprise au lieu de l'espace. Réglage du **poste** (hors
 * espace, clé = identifiant d'espace : `app/settings.ts`), jamais synchronisé ni sauvegardé avec l'espace. Réunions,
 * imports et enregistrements ne sont pas concernés ; ProjectOS ne synchronise aucun fichier.
 *
 * Règles : un dossier injoignable ne bloque pas l'ouverture de l'espace mais refuse toute écriture de document — jamais
 * repliée dans l'espace local ; la copie vers un nouveau dossier est vérifiée par empreinte et n'écrase rien.
 *
 * Limites : pas de coédition ni de verrou entre postes (deux postes peuvent écrire le même fichier) ; le dossier est
 * sauvegardé par l'entreprise, pas par ProjectOS ; les droits sont ceux du partage ; sous Windows, chemins UNC
 * (`\\serveur\partage`), casse et chemins longs ne sont pas vérifiés ; un partage coupé peut bloquer une écriture
 * synchrone : le délai maximal ne borne que les contrôles asynchrones (`probeFolder`).
 */
import { inView, isMissingFact, lstatSync, readdirSync, statSync, writeFileSync } from '../../util/fs';
import type { FolderRefusal } from '../../shared/deposit';
import { viewWritable } from '../../shared/view';
import { mkdir } from 'node:fs/promises';
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import type { DocumentsFolderChange, DocumentsFolderRefusal, DocumentsFolderState } from '../../../core/contracts/api/documents';
import type { Db } from '../../db/sqlite';
import { documentContents, keptDocument, ownFolderOf } from '../../workspace/document-contents';
import { DOCUMENTS_FILES_PREFIX, attachDocumentsFolder, documentsFolderOf, requiredFiles, type RequiredFile } from '../../workspace/integrity';
import { MOUNT_ADVICE, mountLabelOf, mountPermitted } from '../../workspace/mount-port';
import { TEMP_SUFFIX, copyFileAtomic, removeQuietly } from '../../util/files';
import { isSilent, presentSync, removeTemporary, sweepLeftovers, temporaryFor } from '../../util/temp-files';
import { sha256Fd } from '../../util/hash';
import { isPlacePart, placeReads, walkPlaceSync, type PlaceLevel, type PlaceReads } from '../../util/place';
import { isWithinDirectory, realPathOf } from '../../util/paths';
import { sharedFolders } from '../../shared/folders';
import { locationOf } from '../../shared/location';
import { projectFoldersOf, refuseProjectFolderOverlap } from '../../workspace/project-folders';
import { refuseBroadFolder } from '../../util/system-folders';
import { PROJECT_FILES_DIR } from '../../../core/contracts/project-file';
import { UUID_PATTERN } from '../../../core/domain/ids';
import type { ChosenSourceOptions, ChosenSourceRefusal, ChosenSourceUse } from './copy-io';

/** Délai maximal d'un contrôle asynchrone du dossier (partage coupé ou lent). */
export const PROBE_TIMEOUT_MS = 5000;
/** Un refus récent n'est pas recontrôlé tout de suite : un partage coupé ne bloque pas chaque écriture. */
const REFUSAL_MEMORY_MS = 10_000;
const DOCUMENTS_DIR = 'files/documents';

const lastProbe = new WeakMap<Db, { at: number; reason: string | null }>();

/** Racine des fichiers de documents : le dossier réglé sur ce poste, sinon `files/documents` de l'espace. */
export function documentsRoot(db: Db, workspaceDir: string): string {
  return documentsFolderOf(db) ?? join(workspaceDir, ...DOCUMENTS_DIR.split('/'));
}

/** Chemin absolu d'un chemin relatif à l'espace : fonction unique, dans `workspace/integrity.ts` (partagée avec le module `core`). */
export { resolveDocumentPath } from '../../workspace/integrity';

const unreachable = (folder: string, why: string) => `Le dossier des documents « ${folder} » est injoignable : ${why}`;
const SILENCE = 'il ne répond plus (serveur ou lecteur réseau coupé ?).';
const ABSENT = 'il est introuvable (lecteur réseau déconnecté, dossier déplacé ou supprimé ?).';

const NO_RIGHT = 'votre compte n’y a pas le droit d’écrire.';
const FULL = (folder: string) => `Le dossier des documents « ${folder} » est plein : libérez de la place, puis réessayez.`;

const witnessIn = (folder: string): string => temporaryFor(join(folder, '.projectos-controle'));

/** Pourquoi le fichier témoin n'a pas pu être écrit : partage coupé, disque plein, ou droits. */
function witnessRefusal(folder: string, e: unknown): string {
  if (isSilent(e)) return unreachable(folder, SILENCE);
  if (['ENOSPC', 'EDQUOT'].includes((e as NodeJS.ErrnoException).code ?? '')) return FULL(folder);
  return unreachable(folder, NO_RIGHT);
}

/** Contrôle synchrone : existe, est un dossier, inscriptible (fichier témoin retiré aussitôt). `null` si tout va bien. */
export function probeFolderSync(folder: string): string | null {
  try {
    if (!statSync(folder).isDirectory()) return unreachable(folder, 'ce n’est pas un dossier.');
  } catch (e) {
    return unreachable(folder, isSilent(e) ? SILENCE : ABSENT);
  }
  sweepLeftovers(folder);
  const witness = witnessIn(folder);
  try {
    writeFileSync(witness, 'controle', { flag: 'wx' });
  } catch (e) {
    removeTemporary(witness);
    return witnessRefusal(folder, e);
  }
  removeTemporary(witness);
  return null;
}

/** Contrôle par le programme à part : un partage qui se tait plus de `timeoutMs` est déclaré injoignable. */
export async function probeFolder(folder: string, timeoutMs = PROBE_TIMEOUT_MS): Promise<string | null> {
  const answer = await sharedFolders.run(locationOf(folder), folder, 'writable', { folder }, { silenceMs: timeoutMs });
  if ('silent' in answer) return unreachable(folder, `il ne répond pas (plus de ${Math.round(timeoutMs / 1000)} secondes).`);
  return refusalText(folder, answer.value);
}

function refusalText(folder: string, refusal: FolderRefusal | null): string | null {
  switch (refusal) {
    case null:
      return null;
    case 'notAFolder':
      return unreachable(folder, 'ce n’est pas un dossier.');
    case 'absent':
      return unreachable(folder, ABSENT);
    case 'silent':
      return unreachable(folder, SILENCE);
    case 'full':
      return FULL(folder);
    case 'noRight':
      return unreachable(folder, NO_RIGHT);
  }
}

/** Mémorise le résultat d'un contrôle du dossier réglé (affichage et refus d'écriture). */
export function rememberProbe(db: Db, reason: string | null): void {
  lastProbe.set(db, { at: Date.now(), reason });
}

/** Contrôle à l'ouverture de l'espace : jamais bloquant, jamais d'erreur ; le résultat sert à l'affichage. */
export async function checkFolderAtOpen(db: Db): Promise<void> {
  const folder = documentsFolderOf(db);
  if (folder === null) return;
  try {
    rememberProbe(db, await probeFolder(folder));
  } catch {
    /* le contrôle est informatif : l'écriture est de toute façon recontrôlée avant d'écrire */
  }
}

/** Même contrôle pendant un geste mené sur une vue : le programme à part l'a fait. */
function viewedRefusal(folder: string): string | null {
  try {
    return refusalText(folder, viewWritable(folder));
  } catch (e) {
    if (isMissingFact(e)) throw e;
    return unreachable(folder, SILENCE);
  }
}

/**
 * Garde d'écriture : le dossier réglé doit être joignable et inscriptible **maintenant**. Sinon l'écriture est refusée,
 * jamais repliée dans l'espace local. Sans dossier réglé, rien à contrôler.
 */
export function assertFolderWritable(db: Db): void {
  const folder = documentsFolderOf(db);
  if (folder === null) return;
  const last = lastProbe.get(db);
  let reason: string | null;
  if (last && last.reason !== null && Date.now() - last.at < REFUSAL_MEMORY_MS) reason = last.reason;
  else {
    reason = inView() ? viewedRefusal(folder) : probeFolderSync(folder);
    rememberProbe(db, reason);
  }
  if (reason !== null) {
    throw new PosError('NOT_FOUND', `${reason} Rien n’a été écrit : les documents ne sont jamais rangés dans l’espace local à la place. Rétablissez l’accès au dossier, ou changez le dossier des documents.`, {
      folderUnreachable: true,
      folder,
    });
  }
}

/**
 * Un fichier du dossier réglé n'a pas pu être lu : est-ce lui qui manque, ou le dossier qui ne répond plus (règle 3) ? Retenu pour
 * `missingRefusal` et pour les écritures qui suivent. `e` : l'erreur du système à l'ouverture du fichier. Fichier rangé ailleurs : rien.
 */
export function noteUnread(db: Db, path: string, e: unknown): void {
  const folder = documentsFolderOf(db);
  if (folder === null || isMissingFact(e) || !isWithinDirectory(folder, path)) return;
  let reason: string | null = null;
  if (isSilent(e)) reason = unreachable(folder, SILENCE);
  else {
    try {
      statSync(folder);
    } catch (root) {
      if (isMissingFact(root)) return;
      reason = unreachable(folder, isSilent(root) ? SILENCE : ABSENT);
    }
  }
  if (reason !== null) rememberProbe(db, reason);
  else lastProbe.delete(db); // le dossier répond : c'est bien le fichier qui manque
}

/** Le dernier fichier non lu l'a été parce que le dossier réglé ne répond plus : la raison à dire, sinon `null`. */
export function folderSilence(db: Db): string | null {
  return documentsFolderOf(db) === null ? null : (lastProbe.get(db)?.reason ?? null);
}

/**
 * Refus pour un fichier enregistré qu'on n'a pas pu lire : le dossier injoignable d'abord, sinon ce fichier, « introuvable » ou
 * « illisible ». `what` : « Le fichier du modèle (version 2) » ; `then` : ce qui n'a pas été fait.
 */
export function missingRefusal(db: Db, path: string, what: string, check: 'missing' | 'unreadable', then = ''): PosError {
  const silence = folderSilence(db);
  if (silence !== null && isWithinDirectory(documentsFolderOf(db)!, path)) {
    return new PosError('NOT_FOUND', `${silence} ${what} ne peut pas être lu${then}. Rétablissez l’accès, puis réessayez.`, { folderUnreachable: true, folder: documentsFolderOf(db), path });
  }
  const where = documentsFolderOf(db) === null ? 'dans l’espace' : 'dans le dossier des documents';
  return new PosError('NOT_FOUND', `${what} est ${check === 'missing' ? 'introuvable' : 'illisible'} ${where}${then}.`, { path });
}

/**
 * Fichiers de documents rangés dans le dossier réglé (versions de documents et de modèles) : non inclus aux sauvegardes. Ceux que l'Espace
 * de travail garde dans son magasin y sont.
 */
function countInFolder(db: Db): number {
  const outside = (f: RequiredFile) => f.path.startsWith(DOCUMENTS_FILES_PREFIX) && f.table.startsWith('document_') && keptDocument(db, { rel: f.path, sha256: f.sha256 ?? '' }) === null;
  return new Set(requiredFiles(db).filter(outside).map((f) => f.path)).size;
}

export async function folderState(db: Db, candidate?: string): Promise<DocumentsFolderState> {
  if (candidate !== undefined && !isAbsolute(candidate)) throw new PosError('VALIDATION', 'Indiquez le chemin complet du dossier des documents (par exemple Z:\\Documents ProjectOS).');
  const folder = candidate === undefined ? documentsFolderOf(db) : resolve(candidate);
  if (folder === null) return { folder: null, status: 'none', message: null, notInBackups: 0 };
  const reason = await probeFolder(folder);
  if (candidate === undefined) rememberProbe(db, reason);
  return {
    folder,
    status: reason === null ? 'reachable' : 'unreachable',
    message: reason,
    notInBackups: candidate === undefined ? countInFolder(db) : 0,
  };
}

/* ------------------------------------------------------------------ Changement de dossier */

/** Le dossier est-il là ? Un partage qui ne répond plus arrête le changement : « absent » le ferait passer pour vide. */
function folderThere(folder: string): boolean {
  try {
    return presentSync(folder);
  } catch (e) {
    throw new PosError('VALIDATION', `${unreachable(folder, isSilent(e) ? SILENCE : 'il ne peut pas être lu.')} Le réglage n’a pas été modifié. Rétablissez l’accès, puis réessayez.`, { folder });
  }
}

const isTemporary = (name: string) => name.endsWith(TEMP_SUFFIX) || name.endsWith('.gen') || name.endsWith('.anon') || /^\.(import|releve)-/.test(name);

/**
 * Réglage d'essai du changement de dossier (D234-CHANGEMENT-DOSSIER, étape b) : un point d'injection, comme `COPY_PLACE` du
 * service. Le produit ne le change jamais et ne lit aucune variable d'environnement. `reads` et `platform` : relevés de la marche
 * de la **nouvelle** racine (la racine en usage se règle par `COPY_PLACE`). Les crochets sont appelés entre un contrôle et un usage.
 */
export interface FolderChangeSettings {
  reads: PlaceReads;
  platform?: NodeJS.Platform | undefined;
  /** Après la marche de l'appelant, juste avant l'appel de la suite commune pour un fichier de l'ancien dossier. */
  beforeSource?: ((source: string) => void) | undefined;
  /** Dans l'usage du descripteur, après le premier verdict et la marche d'avant la copie, juste avant la copie. */
  beforeCopy?: ((source: string, target: string) => void) | undefined;
  /** Après la copie dans le temporaire, juste avant les contrôles d'avant la publication. */
  beforeRecheck?: ((copy: { size: number; sha256: string; temp: string }, source: string, target: string) => void) | undefined;
  /** Après la création des dossiers de la cible, juste avant l'ouverture de la source et la marche d'avant la copie. */
  afterCreate?: ((directory: string) => void) | undefined;
  /** Entre deux fichiers de la phase de copie : chemin du fichier qui suit, dans l'ancien dossier. */
  betweenFiles?: ((next: string) => void) | undefined;
}
export const FOLDER_CHANGE: FolderChangeSettings = { reads: placeReads() };

/**
 * Ce que le service des documents rend à `changeFolder` (`DocumentService.folderChangeGuard`, D234-CHANGEMENT-DOSSIER) : ce module
 * n'importe aucune valeur du service (le service importe déjà ce module) et n'écrit ni marche des dossiers, ni lecture contrôlée.
 */
export interface FolderChangeGuard {
  /**
   * Premier dossier du chemin `relativePath` (dans l'espace, `files/documents/…`) qui n'est pas à sa place sous la racine **en usage
   * au moment de l'appel** (`refusalOf` du service) : lien, dossier qui mène ailleurs, ou disque monté sans lettre de lecteur non
   * autorisé sur ce poste (alors noté dans la mémoire des refus récents) ; `null` sinon.
   */
  placeInUse(relativePath: string): { cause: 'link' | 'elsewhere' | 'unletteredMount'; path: string; label: string } | null;
  /** Suite commune de lecture contrôlée (`withChosenSource`), appelée sans modification, avec la marche de l'appelant. */
  withSource<R>(path: string, walk: (path: string) => string | null, use: ChosenSourceUse<R>, options?: Omit<ChosenSourceOptions<R>, 'walk'>): R;
}

export interface ChangeFolderInput {
  db: Db;
  workspaceDir: string;
  /** Nouveau dossier (chemin absolu) ou `null` : retour dans l'espace. */
  folder: string | null;
  /** « Changer quand même » : le réglage change malgré des éléments refusés qui retiennent un fichier enregistré. */
  acceptRefused?: boolean | undefined;
  /** Marche de la racine en usage et lecture contrôlée, rendues par le service des documents. */
  guard: FolderChangeGuard;
  /** Écrit le réglage du poste (clé = identifiant d'espace) une fois la copie faite et vérifiée. */
  store: (folder: string | null) => void;
}

type Side = DocumentsFolderRefusal['side'];
type Cause = DocumentsFolderRefusal['cause'];

/** Éléments refusés décrits dans un résultat ou un refus (les autres sont comptés). */
const REFUSED_MAX = 50;

/**
 * Élément refusé, tel que relevé : `rel`, son chemin sous sa racine avec des « / » (jamais rendu) ; `directory` : c'est un dossier
 * ou la place d'un dossier (`false` : un fichier ; absent : un lien vu par la liste, dossier ou fichier).
 */
interface Refused {
  side: Side;
  rel: string;
  cause: Cause;
  directory: boolean | undefined;
  /**
   * La copie publiée n'a pas pu être rouverte pour sa relecture : elle est laissée en place, non vérifiée ; l'empreinte attendue
   * (celle de la copie) sert à la vérifier de nouveau à la fin de la copie (`settle`).
   */
  reread?: string | undefined;
}

/** Ce que le texte d'un élément refusé dit en plus de sa cause. */
interface AdviceNote {
  /**
   * L'élément de l'ancien dossier retient le réglage et est une copie de travail (`itself`), ou un dossier qui en contient une
   * selon la base (`inside`) : son contenu n'a pas été lu, la copie peut avoir été modifiée.
   */
  working: 'itself' | 'inside' | null;
}

const copyFailure = 'Le fichier n’a pas pu être copié vers le nouveau dossier des documents : rien n’a été remplacé.';
const folderFailure = 'Le dossier n’a pas pu être créé dans le nouveau dossier des documents : rien n’a été remplacé.';

/** Premier dossier d'un chemin qui n'est pas à sa place, d'après la marche de sa racine. */
interface Misplaced {
  cause: Cause;
  rel: string;
}

/** Refus de la suite commune (réglage `refusal` de `withChosenSource`) : toujours attrapé ici, jamais rendu tel quel. */
class SourceRefused {
  constructor(
    readonly why: ChosenSourceRefusal,
    readonly path: string,
  ) {}
}
const UNREADABLE = Symbol('illisible');

type Read<T> = { value: T } | { refused: Refused };

/** Ce qui se trouve à la place d'un fichier de la nouvelle racine (relevé sans suivre de lien). */
type TargetState = 'absent' | 'file' | 'link' | 'notRegular' | 'otherName';

/** Libellé placé après « Dans le nouveau dossier, » : sa première lettre en minuscule (seule aide de mise en forme des refus). */
const afterComma = (label: string): string => label.charAt(0).toLowerCase() + label.slice(1);

const BACK = 'Remettez à sa place le dossier ou le fichier d’origine, puis recommencez.';
const REMOVE = 'Retirez cet élément, puis recommencez.';

/**
 * Ce qui est dit d'un élément refusé et quoi faire (fiche D234-CHANGEMENT-DOSSIER, section 5 : textes figés ; `x` est le libellé,
 * sans identifiant). Le texte du nouveau dossier pour un disque monté ne reprend pas `MOUNT_ADVICE` (son « ou autorisez ce
 * dossier » serait faux avant le changement) : il en reprend le chemin de menu.
 * Décisions d'ORCH (D-235, après les relectures) : tout texte du côté nouveau commence par « Dans le nouveau dossier, » (l'écran
 * ne le préfixe pas) ; un dossier de la nouvelle racine remplacé par un lien, un second nom d'un fichier déjà présent et une
 * copie publiée qui ne se rouvre pas ont leur texte propre ; une copie de travail de l'ancien dossier qui retient le réglage le dit.
 */
function adviceOf(r: Refused, x: string, note: AdviceNote): string {
  if (r.side === 'old') {
    // La modification n'est jamais connue (le contenu n'est pas lu) : « peut avoir été modifiée », jamais « modifiée ».
    const kept = ' peut avoir été modifiée ; si vous changez quand même, elle reste dans l’ancien dossier.';
    return `${oldAdviceOf(r, x)}${note.working === 'itself' ? ` Cette copie de travail${kept}` : note.working === 'inside' ? ` La copie de travail de ce document${kept}` : ''}`;
  }
  const y = afterComma(x);
  if (r.cause === 'otherName') return `Dans le nouveau dossier, ${y} a un autre nom ailleurs sur le disque (lien physique) : Project OS ne l’a ni lu ni remplacé. Retirez l’autre nom, puis recommencez.`;
  if (r.cause === 'elsewhere') return `Dans le nouveau dossier, ${y} ne mène pas à l’endroit attendu : Project OS n’y a rien écrit. ${BACK}`;
  if (r.cause === 'unletteredMount') {
    return `Dans le nouveau dossier, ${y} est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et n’y a rien écrit. Retirez ce point de montage et remettez à sa place un dossier ordinaire, puis recommencez le changement. Vous pouvez aussi changer quand même, puis autoriser ce dossier sur ce poste (Paramètres > Dossiers à autoriser) : pour y recopier ensuite ses documents, revenez à l’ancien dossier puis à celui-ci.`;
  }
  if (r.cause === 'notRegular' && r.directory) return `Dans le nouveau dossier, ${y} n’est pas un dossier : Project OS n’y a rien écrit. ${REMOVE}`;
  if (r.cause === 'link' && r.directory) return `Dans le nouveau dossier, ${y} est un lien : Project OS ne le suit pas et n’y a rien écrit. Retirez ce lien et remettez à sa place un dossier ordinaire, puis recommencez.`;
  if (r.cause === 'link' || r.cause === 'notRegular') return `Dans le nouveau dossier, ${y} est un lien (ou n’est pas un fichier ordinaire) : Project OS ne l’a ni lu ni remplacé. ${REMOVE}`;
  if (r.cause === 'unreadable' && r.reread !== undefined) {
    // Tourné sans accord avec le libellé (« une version », « la copie de travail », « un autre fichier »).
    return `Dans le nouveau dossier, ${y} : la copie n’a pas pu être relue (fichier occupé par un autre programme ?) ; Project OS n’a pas pu la vérifier et l’a laissée en place. Recommencez le changement.`;
  }
  if (r.cause === 'unreadable') return `Dans le nouveau dossier, ${y} n’a pas pu être lu : Project OS ne l’a ni lu ni remplacé. Rétablissez l’accès, puis recommencez.`;
  return `Dans le nouveau dossier, ${y} a changé pendant la copie : Project OS n’y a rien laissé qu’il n’ait vérifié. Vérifiez ce dossier, puis recommencez.`;
}

/** Texte d'un élément refusé de l'ancien dossier. */
function oldAdviceOf(r: Refused, x: string): string {
  if (r.cause === 'otherName') return `${x} a un autre nom ailleurs sur le disque (lien physique) : Project OS ne l’a pas copié. Retirez l’autre nom, puis recommencez.`;
  if (r.cause === 'link') return `${x} est un lien : Project OS ne le suit pas et ne l’a pas copié. ${BACK}`;
  if (r.cause === 'elsewhere') return `${x} ne mène pas à l’endroit attendu : Project OS ne l’a pas lu. ${BACK}`;
  if (r.cause === 'unletteredMount') {
    return `${x} est un disque monté sans lettre de lecteur (ou un lien vers un tel disque) : Project OS ne peut pas vérifier où il mène et ne l’a pas copié. ${MOUNT_ADVICE}, puis recommencez le changement.`;
  }
  if (r.cause === 'notRegular') return `${x} n’est pas un fichier ordinaire : Project OS ne l’a pas copié. ${REMOVE}`;
  // Un dossier, ou un élément disparu avant que son genre soit relevé (genre inconnu) : texte du dossier illisible ou disparu.
  if (r.cause === 'unreadable' && r.directory !== false) return `${x} n’a pas pu être lu (droits du dossier partagé, ou dossier retiré par un autre poste). Rétablissez l’accès, puis recommencez.`;
  return `${x} n’a pas pu être lu jusqu’au bout (ouvert dans un éditeur ?). Fermez le document, puis recommencez.`;
}

/**
 * Un changement de dossier en cours : la liste de l'ancienne racine, le plan, la copie et les éléments refusés.
 *
 * Les deux racines ne sont jamais contrôlées (dossiers choisis par la personne : lien, jonction, lecteur associé). Sous elles,
 * rien n'est lu ni écrit à travers un lien, un dossier hors de sa place, un disque monté sans lettre non autorisé ni un second nom :
 * - racine quittée (en usage) : chaque dossier est jugé par `guard.placeInUse` (règle à deux signes du service) ;
 * - nouvelle racine : chaque dossier est relevé, et au besoin créé un niveau à la fois, par `walkPlaceSync` ; un disque monté sans
 *   lettre n'y est admis que si une autorisation de ce poste désigne ce même dossier (consultation sans note) ;
 * - chaque fichier lu sous une racine l'est par la suite commune `guard.withSource` : aucun octet n'est lu ni écrit avant son
 *   premier verdict ; la publication vient après ses contrôles d'après (`beforePublish` de `copyFileAtomic`).
 * Un fichier à la fois : chaque fichier est ouvert, contrôlé, utilisé et fermé avant le suivant (au plus la source et la cible).
 *
 * Limites écrites :
 * - courses entre un contrôle et l'usage pour les dossiers (Node n'offre pas `openat`) : réduites par le premier verdict, les
 *   marches refaites et le contrôle d'avant la publication, pas fermées. Dans `copyFileAtomic`, la création du dossier de la cible,
 *   le relevé de la cible et l'ouverture du temporaire suivent un dossier échangé juste avant : le temporaire (copie du nœud
 *   vérifié, jamais un fichier lu hors des racines) peut être écrit un instant ailleurs, puis retiré ;
 * - une copie publiée puis reconnue fausse est retirée par son chemin, après la marche refaite : un échange du dossier exactement
 *   entre cette marche et le retrait vise l'autre endroit ;
 * - un élément refusé dont le contenu n'a pas été lu est décrit d'après la base, pas d'après le disque ; la présence d'une copie de
 *   travail dans la nouvelle racine se juge sans empreinte ;
 * - durée : marches et relevés synchrones dans le processus principal, bien plus d'appels au système par fichier qu'avant
 *   (non mesuré) ; sur un partage réseau, le changement peut être lent ;
 * - un dossier dont le nom n'est pas celui d'un seul niveau (« \ » hors Windows) est refusé sans être lu ;
 * - les dossiers de la cible sont créés avant l'ouverture de la source : si la source est ensuite refusée, des dossiers vides
 *   restent dans le nouveau dossier (aucun fichier n'y est écrit) ;
 * - une copie de travail n'a pas d'empreinte propre en base, et un élément refusé n'est jamais lu : un élément refusé qui est une
 *   copie de travail, ou un dossier qui en contient une selon la base, retient donc toujours le réglage, même si le nouveau
 *   dossier en a déjà une copie (rien ne dit que c'est la même). Conséquence : après un « Changer quand même », le retour à
 *   l'ancien dossier demande de nouveau le choix si le dossier refusé du dossier quitté est celui d'un document ;
 * - rien de cela n'est éprouvé sous Windows avant la troisième recette.
 */
class FolderCopy {
  private readonly refused = new Map<string, Refused>();
  /** Versions enregistrées de documents et de modèles : chemin sous la racine → empreinte de la base. */
  private readonly versions = new Map<string, string | null>();
  /** Fichiers rangés dans le magasin (D-500), que le nouveau dossier doit avoir en clair : chemin sous la racine → par où les lire. */
  private readonly kept = new Map<string, string>();
  /** Copies de travail enregistrées : chemins sous la racine. */
  private readonly working = new Set<string>();
  private readonly sameContent = new Map<string, boolean>();
  /** Empreintes de fichiers de la nouvelle racine lues pendant ce changement (plan, copie vérifiée) : jamais relues pour rien. */
  private readonly contents = new Map<string, string>();

  constructor(
    private readonly db: Db,
    private readonly from: string,
    private readonly to: string,
    private readonly guard: FolderChangeGuard,
    /** Le nouveau dossier est commun à plusieurs postes, et non l'Espace de travail. */
    common: boolean,
  ) {
    const stay = new Set<string>();
    for (const c of documentContents(db)) {
      const path = keptDocument(db, c);
      if (path === null || !c.rel.startsWith(DOCUMENTS_FILES_PREFIX)) continue;
      // Dans l'Espace de travail, ou pour un projet qui a son dossier, le magasin suffit : rien à copier, rien à attendre.
      if (common && !ownFolderOf(db, c.rel)) this.kept.set(c.rel.slice(DOCUMENTS_FILES_PREFIX.length), path);
      else stay.add(c.rel);
    }
    for (const f of requiredFiles(db)) {
      if (f.path.startsWith(DOCUMENTS_FILES_PREFIX) && f.table.startsWith('document_') && !stay.has(f.path)) this.versions.set(f.path.slice(DOCUMENTS_FILES_PREFIX.length), f.sha256);
    }
    for (const row of db.all<{ path: string | null }>('SELECT working_path AS path FROM document_details')) {
      // Copie rangée dans le dossier de son projet (D-485) : elle n'est dans aucune des deux racines.
      if (row.path?.startsWith(DOCUMENTS_FILES_PREFIX) && !projectFoldersOf(db)?.placeOf(row.path)) this.working.add(row.path.slice(DOCUMENTS_FILES_PREFIX.length));
    }
  }

  private refuse(side: Side, rel: string, cause: Cause, directory?: boolean, reread?: string): Refused {
    const key = `${side}:${rel}`;
    const known = this.refused.get(key);
    if (known) return known;
    const refusal: Refused = { side, rel, cause, directory, reread };
    this.refused.set(key, refusal);
    return refusal;
  }

  /* ---------------------------------------------------------------- Marches (jamais écrites ici : appelées) */

  /** Racine quittée : premier dossier de `rel` qui n'est pas à sa place (`placeInUse`, qui note un disque monté refusé). */
  private inUse(rel: string): Misplaced | null {
    const found = this.guard.placeInUse(`${DOCUMENTS_DIR}/${rel}`);
    return found === null ? null : { cause: found.cause, rel: relative(this.from, found.path).split(sep).join('/') };
  }

  /** Autorisation de ce poste pour ce même dossier, consultée **sans note** : la nouvelle racine n'est pas encore en usage. */
  private permitted(level: PlaceLevel): boolean {
    const path = `${DOCUMENTS_DIR}/${level.rel}`;
    return mountPermitted(this.db, { place: 'documents', path, dev: level.dev, ino: level.ino }, 'documents', mountLabelOf(this.db, 'documents', path), { note: false });
  }

  /**
   * Nouvelle racine : premier des dossiers `parts` qui n'est pas un dossier ordinaire à sa place (`walkPlaceSync`), `null` sinon.
   * `create` : le premier niveau absent est créé seul, puis tous sont relevés de nouveau. Autre chose qu'un dossier (`other`) est
   * ici un refus (`notRegular`).
   */
  private inTarget(parts: readonly string[], create = false): Misplaced | null {
    const reads = FOLDER_CHANGE.platform === undefined ? FOLDER_CHANGE.reads : { ...FOLDER_CHANGE.reads, platform: FOLDER_CHANGE.platform };
    const found = walkPlaceSync(this.to, parts, { reads, admits: (level) => this.permitted(level), create });
    return found === null ? null : { cause: found.cause === 'other' ? 'notRegular' : found.cause, rel: found.level.rel };
  }

  /** Ce qui se trouve à la place du fichier `rel` de la nouvelle racine : relevé sans suivre de lien, jamais par `existsSync`. */
  private targetState(rel: string): TargetState {
    let st;
    try {
      st = lstatSync(join(this.to, ...rel.split('/')), { bigint: true, throwIfNoEntry: false });
    } catch {
      return 'absent'; // relevé impossible : la copie dira si l'écriture l'est aussi
    }
    if (st === undefined) return 'absent';
    if (st.isSymbolicLink()) return 'link';
    if (!st.isFile()) return 'notRegular';
    return st.nlink > 1n ? 'otherName' : 'file';
  }

  /** Par où lire un fichier de la racine quittée : le magasin s'il y est, sinon sa place dans cette racine. */
  private sourceOf(rel: string): string {
    return this.kept.get(rel) ?? join(this.from, ...rel.split('/'));
  }

  /* ---------------------------------------------------------------- Lecture contrôlée (suite commune) */

  /**
   * Lit le fichier `rel` de l'ancienne racine (`old`) ou de la nouvelle (`new`) par la suite commune : première marche ici, puis
   * ouverture sans suivre de lien, nombre de noms, premier verdict, `use`, contrôles d'après (`verify`, que `use` peut appeler
   * avant de publier), fermeture. Rend la valeur de `use`, ou l'élément à refuser (jamais inscrit ici).
   */
  private async read<T>(side: Side, rel: string, use: (fd: number, verify: () => void) => Promise<T>, kept: (value: T) => boolean = () => true): Promise<Read<T>> {
    const root = side === 'old' ? this.from : this.to;
    const path = side === 'old' ? this.sourceOf(rel) : join(root, ...rel.split('/'));
    const directories = rel.split('/').slice(0, -1);
    // La cause précise d'un refus de marche reste ici : la suite ne rend que le chemin de l'élément en cause.
    const seen: { last: Misplaced | null } = { last: null };
    const walk = (): string | null => {
      seen.last = side === 'new' ? this.inTarget(directories) : this.kept.has(rel) ? null : this.inUse(rel);
      return seen.last === null ? null : join(root, ...seen.last.rel.split('/'));
    };
    const misplaced = (m: Misplaced): Read<T> => ({ refused: { side, rel: m.rel, cause: m.cause, directory: m.rel !== rel } });
    try {
      if (walk() !== null) return misplaced(seen.last!);
      if (side === 'old') FOLDER_CHANGE.beforeSource?.(path);
      const value = await this.guard.withSource<Promise<T | typeof UNREADABLE>>(path, walk, (fd, _held, verify) => use(fd, verify), {
        openFailure: () => Promise.resolve(UNREADABLE),
        refusal: (why, at) => new SourceRefused(why, at),
        afterUse: (v) => v !== UNREADABLE && kept(v),
      });
      if (value === UNREADABLE) return { refused: { side, rel, cause: 'unreadable', directory: false } };
      return { value };
    } catch (e) {
      if (!(e instanceof SourceRefused)) throw e;
      if (e.why === 'link' && seen.last !== null) return misplaced(seen.last);
      return { refused: { side, rel, cause: e.why === 'names' ? 'otherName' : e.why === 'changed' ? 'changed' : 'link', directory: false } };
    }
  }

  /**
   * Empreinte du fichier `rel`, lue sur le descripteur contrôlé (`sha256Fd`). Une lecture qui échoue en route (support, partage
   * coupé) rend l'élément « illisible », comme une ouverture impossible : ce n'est pas une écriture impossible, rien ne s'arrête.
   */
  private async hashed(side: Side, rel: string): Promise<Read<string>> {
    const read = await this.read(
      side,
      rel,
      (fd) =>
        sha256Fd(fd).then(
          (sha256): string | null => sha256,
          () => null,
        ),
      (sha256) => sha256 !== null,
    );
    if ('refused' in read) return read;
    return read.value === null ? { refused: { side, rel, cause: 'unreadable', directory: false } } : { value: read.value };
  }

  /** Empreinte du fichier `rel` ; `null` s'il est refusé (élément alors inscrit). */
  private async digest(side: Side, rel: string): Promise<string | null> {
    const read = await this.hashed(side, rel);
    if ('value' in read) return read.value;
    this.refuse(read.refused.side, read.refused.rel, read.refused.cause, read.refused.directory);
    return null;
  }

  /* ---------------------------------------------------------------- Liste de l'ancienne racine */

  /**
   * Fichiers ordinaires sous l'ancienne racine (chemins relatifs en `/`), hors temporaires. Elle ne descend que dans un dossier
   * jugé à sa place ; un dossier refusé, illisible ou disparu pendant la liste, un lien et un élément spécial sont inscrits comme
   * refusés, jamais ignorés en silence ni lus. Le dossier réservé aux fichiers du projet reste sauté (ni copié ni jugé ici).
   * Le genre de chaque élément est relevé sans suivre de lien, par `lstat` comme avant : c'est le relevé de la marche du service
   * (`placeInUse`), alors que la liste d'un dossier donnerait pour un lien, sous Windows, tout point de reprise, disque monté sans
   * lettre compris (lu dans libuv, non éprouvé). La place d'un dossier n'est jamais jugée ici : elle l'est par `placeInUse`.
   * S'y ajoutent les fichiers du magasin que le nouveau dossier doit avoir.
   */
  list(): string[] {
    return [...new Set([...this.onDisk(), ...this.kept.keys()])];
  }

  private onDisk(): string[] {
    const out: string[] = [];
    if (!folderThere(this.from)) return out;
    const visit = (dir: string, rel: string): void => {
      let names: string[];
      try {
        names = readdirSync(dir).sort();
      } catch (e) {
        if (rel === '') throw e; // la racine elle-même : comme avant
        this.refuse('old', rel, 'unreadable', true);
        return;
      }
      for (const name of names) {
        if (isTemporary(name)) continue;
        // Dossier réservé aux fichiers du projet (F2) : propre au dossier partagé, il ne se copie ni vers un autre dossier ni dans l'espace.
        if (rel === '' && name === PROJECT_FILES_DIR) continue;
        const at = rel ? `${rel}/${name}` : name;
        let entry;
        try {
          entry = lstatSync(join(dir, name));
        } catch {
          this.refuse('old', at, 'unreadable'); // disparu ou illisible depuis la liste de son dossier
          continue;
        }
        if (entry.isSymbolicLink()) this.refuse('old', at, 'link');
        else if (entry.isDirectory()) {
          const misplaced = isPlacePart(name) ? this.inUse(at) : { cause: 'notRegular' as const, rel: at };
          if (misplaced) this.refuse('old', misplaced.rel, misplaced.cause, true);
          else visit(join(dir, name), at);
        } else if (entry.isFile()) out.push(at);
        else this.refuse('old', at, 'notRegular', false);
      }
    };
    visit(this.from, '');
    return out;
  }

  /* ---------------------------------------------------------------- Plan, puis copie */

  /**
   * Plan avant toute copie, sans rien créer : un fichier déjà présent à l'identique est laissé, un fichier différent est un
   * conflit, un lien, un élément spécial ou un second nom à sa place est refusé (jamais compté « déjà présent »).
   */
  async plan(files: readonly string[]): Promise<{ todo: string[]; conflicts: string[]; alreadyThere: number }> {
    const todo: string[] = [];
    const conflicts: string[] = [];
    let alreadyThere = 0;
    for (const rel of files) {
      const blocked = this.inTarget(rel.split('/').slice(0, -1));
      if (blocked) {
        this.refuse('new', blocked.rel, blocked.cause, true);
        continue;
      }
      const state = this.targetState(rel);
      if (state === 'absent') todo.push(rel);
      else if (state !== 'file') this.refuse('new', rel, state, false);
      else {
        const source = await this.digest('old', rel);
        const there = source === null ? null : await this.digest('new', rel);
        if (source === null || there === null) continue;
        this.contents.set(rel, there);
        if (source === there) alreadyThere += 1;
        else conflicts.push(rel);
      }
    }
    return { todo, conflicts, alreadyThere };
  }

  /**
   * Copie les fichiers du plan, un à la fois ; rend le nombre de copies publiées et vérifiées. Un élément refusé est inscrit et
   * n'arrête pas les autres ; une écriture impossible (création d'un dossier, échec de `copyFileAtomic`) arrête tout.
   */
  async copy(todo: readonly string[]): Promise<number> {
    let copied = 0;
    for (const rel of todo) {
      FOLDER_CHANGE.betweenFiles?.(this.sourceOf(rel));
      if (await this.copyOne(rel)) copied += 1;
    }
    return copied;
  }

  private async copyOne(rel: string): Promise<boolean> {
    const src = this.sourceOf(rel);
    const dst = join(this.to, ...rel.split('/'));
    const directories = rel.split('/').slice(0, -1);
    const blockedBy = (m: Misplaced | null): boolean => {
      if (m) this.refuse('new', m.rel, m.cause, true);
      return m !== null;
    };
    // Dossiers de la cible : créés un niveau à la fois, tous relevés de nouveau après chaque création (jamais `recursive`).
    let created: Misplaced | null;
    try {
      created = this.inTarget(directories, true);
    } catch (e) {
      throw this.stopped(rel, e, folderFailure);
    }
    if (blockedBy(created)) return false;
    FOLDER_CHANGE.afterCreate?.(join(dst, '..'));
    // Ce que le contrôle d'avant la publication laisse : le refus des contrôles d'après, le nom du temporaire publié.
    const after: { refused: SourceRefused | null; temp: string | null } = { refused: null, temp: null };
    const read = await this.read(
      'old',
      rel,
      async (fd, verify) => {
        // Marche d'avant la copie, après le premier verdict de la source : rien n'est écrit sous un dossier échangé depuis sa création.
        if (blockedBy(this.inTarget(directories))) return null;
        FOLDER_CHANGE.beforeCopy?.(src, dst);
        let done;
        try {
          done = await copyFileAtomic(src, dst, {
            failure: copyFailure,
            sourceFd: fd,
            // Avant de publier : contrôles d'après de la source (faits une fois, jamais refaits), puis marche de la cible refaite.
            beforePublish: async (copy) => {
              FOLDER_CHANGE.beforeRecheck?.(copy, src, dst);
              try {
                verify();
              } catch (e) {
                if (!(e instanceof SourceRefused)) throw e;
                after.refused = e; // rendu faux : `copyFileAtomic` ferait d'une exception une erreur d'écriture
                return false;
              }
              if (blockedBy(this.inTarget(directories))) return false;
              after.temp = copy.temp;
              return true;
            },
          });
        } catch (e) {
          // Un fichier a pris la place de la cible depuis le plan : rien n'est remplacé, l'élément est signalé.
          if (PosError.is(e) && e.code === 'CONFLICT') {
            this.refuse('new', rel, 'changed', false);
            return null;
          }
          throw this.stopped(rel, e, copyFailure); // tout autre échec de `copyFileAtomic` arrête le changement, sans chemin dans le refus
        }
        if (after.refused !== null) throw after.refused;
        return done;
      },
      (done) => done !== null,
    );
    if ('refused' in read) {
      this.refuse(read.refused.side, read.refused.rel, read.refused.cause, read.refused.directory);
      return false;
    }
    if (read.value === null) return false;
    return this.published(rel, read.value.sha256, after.temp);
  }

  /**
   * Écriture impossible (création d'un dossier, échec de `copyFileAtomic`) : le changement s'arrête. Le refus nomme l'élément par
   * son libellé et garde le seul code de l'erreur du système : jamais un chemin ni un identifiant, ni dans le message ni dans les
   * détails (le message d'une erreur du système cite le chemin, qui porte l'identifiant du document).
   */
  private stopped(rel: string, e: unknown, failure: string): PosError {
    const label = this.describe(rel);
    const raw = PosError.is(e) ? String((e.details as { message?: unknown } | undefined)?.message ?? '') : '';
    const code = PosError.is(e) ? /^(E[A-Z0-9]+):/.exec(raw)?.[1] : (e as NodeJS.ErrnoException | null)?.code;
    return new PosError('INTERNAL', `${failure} Élément en cause : ${afterComma(label)}.`, { element: label, ...(typeof code === 'string' && /^E[A-Z0-9]+$/.test(code) ? { systemCode: code } : {}) });
  }

  /** Libellé d'un fichier, pour un message : le dossier de son document ou de son modèle, puis ce que c'est ; jamais son chemin. */
  describe(rel: string): string {
    return this.labelOf({ side: 'new', rel, cause: 'changed', directory: false });
  }

  /**
   * Après la publication : la cible est relue par la suite commune (un seul nom, même empreinte que la copie). Un second nom qui
   * est le temporaire de cette copie, resté parce que son retrait a échoué (hypothèse Windows, partage réseau), est retiré de
   * nouveau et la copie est bonne. Une copie qui ne se rouvre pas ou ne se relit pas (fichier occupé : antivirus, indexation) est
   * laissée en place et signalée « n'a pas pu être relue », jamais « a changé » : rien ne dit qu'elle est fausse ; elle est
   * vérifiée de nouveau à la fin de la copie (`settle`), et un nouvel essai la comparera. Tout autre écart : la copie publiée est
   * retirée après la marche refaite, l'élément est signalé (`discard`).
   */
  private async published(rel: string, sha256: string, temp: string | null): Promise<boolean> {
    const dst = join(this.to, ...rel.split('/'));
    const digest = (): Promise<Read<string>> => this.hashed('new', rel);
    let read = await digest();
    if ('refused' in read && read.refused.cause === 'otherName' && temp !== null && sameNode(temp, dst)) {
      removeQuietly(temp);
      read = await digest();
    }
    if ('value' in read && read.value === sha256) {
      this.contents.set(rel, sha256);
      return true;
    }
    if ('refused' in read && read.refused.cause === 'unreadable') {
      this.refuse('new', rel, 'unreadable', false, sha256);
      return false;
    }
    if ('refused' in read && read.refused.directory) {
      // Un dossier de la cible n'est plus à sa place : rien n'est retiré à travers lui.
      this.refuse('new', read.refused.rel, read.refused.cause, true);
      return false;
    }
    this.discard(rel);
    return false;
  }

  /** Copie publiée reconnue fausse : retirée par son chemin après la marche refaite (jamais à travers un dossier déplacé), et signalée. */
  private discard(rel: string): void {
    const moved = this.inTarget(rel.split('/').slice(0, -1));
    if (moved) this.refuse('new', moved.rel, moved.cause, true);
    else {
      removeQuietly(join(this.to, ...rel.split('/')));
      this.refuse('new', rel, 'changed', false);
    }
  }

  /**
   * Fin de la copie : chaque copie publiée dont la relecture avait échoué (fichier occupé un instant) est relue une fois de plus.
   * Relue au contenu de la copie : elle est vérifiée, comptée, et l'élément n'est plus signalé. Relue d'un autre contenu : c'est un
   * écart (`discard`). Toujours pas relue : l'élément reste signalé « n'a pas pu être relue ». Rend le nombre de copies vérifiées.
   */
  async settle(): Promise<number> {
    let verified = 0;
    for (const [key, r] of [...this.refused]) {
      if (r.reread === undefined) continue;
      const read = await this.hashed('new', r.rel);
      if ('refused' in read) continue;
      this.refused.delete(key);
      if (read.value === r.reread) {
        this.contents.set(r.rel, read.value);
        verified += 1;
      } else this.discard(r.rel);
    }
    return verified;
  }

  /* ---------------------------------------------------------------- Présence dans la nouvelle racine, réglage */

  /** Le fichier `rel` est présent dans la nouvelle racine : ses dossiers sont à leur place, et c'est un fichier ordinaire à un seul nom. */
  private present(rel: string): boolean {
    const parts = rel.split('/');
    if (!parts.every(isPlacePart)) return false;
    return this.inTarget(parts.slice(0, -1)) === null && this.targetState(rel) === 'file';
  }

  /** Fichiers enregistrés (versions de documents et de modèles) qui manquent encore dans la nouvelle racine. */
  missing(): number {
    let missing = 0;
    for (const rel of this.versions.keys()) if (!this.present(rel)) missing += 1;
    return missing;
  }

  /** La version `rel` est présente dans la nouvelle racine au contenu de la base (empreinte lue par la suite commune). */
  private async versionThere(rel: string): Promise<boolean> {
    const known = this.sameContent.get(rel);
    if (known !== undefined) return known;
    let same = this.present(rel);
    const sha256 = this.versions.get(rel) ?? null;
    if (same && sha256 !== null) same = (await this.contentOf(rel)) === sha256;
    this.sameContent.set(rel, same);
    return same;
  }

  /** Empreinte du fichier `rel` de la nouvelle racine : celle lue pendant ce changement, sinon lue par la suite commune ; `null` s'il est refusé. */
  private async contentOf(rel: string): Promise<string | null> {
    const known = this.contents.get(rel);
    if (known !== undefined) return known;
    const read = await this.hashed('new', rel);
    if ('refused' in read) return null;
    this.contents.set(rel, read.value);
    return read.value;
  }

  /**
   * Retour dans l'espace : versions enregistrées qui n'y sont pas (`absent`) ou qui y sont d'un autre contenu que celui de la base
   * (`altered`, par empreinte). L'une comme l'autre empêche le retour : l'espace ne s'ouvrirait plus.
   */
  async lacking(): Promise<{ absent: number; altered: number }> {
    let absent = 0;
    let altered = 0;
    for (const rel of this.versions.keys()) {
      if (!this.present(rel)) absent += 1;
      else if (!(await this.versionThere(rel))) altered += 1;
    }
    return { absent, altered };
  }

  /**
   * L'élément refusé retient-il le réglage ? Oui s'il contient, selon la base :
   * - une version qui n'est pas déjà présente à sa place dans la nouvelle racine au contenu de la base (`versionThere`) ;
   * - ou une copie de travail (décisions d'ORCH, D-235) : qu'il soit cette copie ou un dossier, refusé ou illisible, qui la
   *   contient, son contenu n'a pas pu être lu et la base n'en garde pas d'empreinte ; même si la nouvelle racine en a une copie,
   *   rien ne dit que c'est la même. Refus levable par « Changer quand même », au retour dans l'espace aussi.
   */
  private async holds(r: Refused): Promise<boolean> {
    const under = (rel: string): boolean => rel === r.rel || rel.startsWith(`${r.rel}/`);
    for (const rel of this.working) if (under(rel)) return true;
    for (const rel of this.versions.keys()) if (under(rel) && !(await this.versionThere(rel))) return true;
    return false;
  }

  /** Libellé sans identifiant ni chemin : le dossier du document ou du modèle (`mountLabelOf`), suivi au besoin de ce que c'est. */
  private labelOf(r: Refused): string {
    const parts = r.rel.split('/');
    const base = mountLabelOf(this.db, 'documents', `${DOCUMENTS_DIR}/${r.rel}`);
    if (parts.length === 1 && r.directory === false) return 'Un fichier du dossier des documents';
    if (parts.length <= (parts[0] === 'modeles' ? 2 : 1)) return base;
    if (this.versions.has(r.rel)) return `${base}, une version`;
    if (this.working.has(r.rel)) return `${base}, la copie de travail`;
    const directory = r.directory ?? [...this.versions.keys(), ...this.working].some((rel) => rel.startsWith(`${r.rel}/`));
    return directory ? `${base}, un de ses dossiers` : `${base}, un autre fichier`;
  }

  /**
   * Éléments refusés, écrits pour une personne : ceux qui retiennent le réglage d'abord (décision O-17 d'ORCH : l'écran montre
   * ainsi le choix même au-delà des éléments décrits), `REFUSED_MAX` au plus, et leur nombre total.
   */
  async refusals(): Promise<{ refused: DocumentsFolderRefusal[]; refusedCount: number; holds: boolean; unverified: number }> {
    const all: DocumentsFolderRefusal[] = [];
    let unverified = 0;
    for (const r of this.refused.values()) {
      const label = this.labelOf(r);
      const holdsRecorded = await this.holds(r);
      const inside = (): boolean => [...this.working].some((rel) => rel.startsWith(`${r.rel}/`));
      const working = r.side !== 'old' ? null : this.working.has(r.rel) ? 'itself' : inside() ? 'inside' : null;
      if (r.reread !== undefined) unverified += 1;
      all.push({ side: r.side, label, cause: r.cause, advice: adviceOf(r, label, { working }), holdsRecorded });
    }
    const holding = all.filter((r) => r.holdsRecorded);
    return { refused: [...holding, ...all.filter((r) => !r.holdsRecorded)].slice(0, REFUSED_MAX), refusedCount: all.length, holds: holding.length > 0, unverified };
  }

  /**
   * Après le changement, la nouvelle racine est en usage : chaque disque monté sans lettre qui y a été refusé est relevé une fois
   * par `placeInUse`, qui le note ; la rubrique « Dossiers à autoriser » propose alors de l'autoriser, et le geste réussit.
   */
  noteMounts(): void {
    for (const r of this.refused.values()) if (r.side === 'new' && r.cause === 'unletteredMount') this.guard.placeInUse(`${DOCUMENTS_DIR}/${r.rel}`);
  }
}

/** Les deux chemins désignent le même fichier ordinaire (même volume, même numéro non nul), relevés sans suivre de lien. */
function sameNode(a: string, b: string): boolean {
  try {
    const sa = lstatSync(a, { bigint: true, throwIfNoEntry: false });
    const sb = lstatSync(b, { bigint: true, throwIfNoEntry: false });
    return sa !== undefined && sb !== undefined && sa.isFile() && sb.isFile() && sa.ino !== 0n && sa.ino === sb.ino && sa.dev === sb.dev;
  } catch {
    return false;
  }
}

/**
 * Change le dossier des documents : contrôles, copie vérifiée par empreinte des documents existants (jamais d'écrasement,
 * conflits listés avant toute copie), puis réglage. Les anciens fichiers ne sont pas supprimés (copies inutilisées
 * possibles : limite écrite). Un retour dans l'espace exige que tous les fichiers enregistrés y soient.
 *
 * D234-CHANGEMENT-DOSSIER : rien n'est lu ni écrit à travers un lien, un dossier hors de sa place, un disque monté sans lettre
 * non autorisé ni un second nom (`FolderCopy`). Un élément refusé est listé (`refused`, `refusedCount`) et n'arrête pas les
 * autres. Il ne retient le réglage que s'il contient un fichier enregistré qui n'est pas déjà présent, au même contenu, dans la
 * nouvelle racine : refus `CONFLICT` avec la liste, sauf `acceptRefused` (« Changer quand même »). Le retour dans l'espace reste
 * strict pour une version enregistrée absente de l'espace : `acceptRefused` n'y change rien. Une écriture impossible arrête tout.
 *
 * Limite (point ouvert, D-235) : un disque monté sans lettre refusé dans l'ancienne racine reste noté dans la mémoire des refus
 * récents après le changement, alors que ce chemin désigne désormais un dossier de la nouvelle racine. La rubrique « Disques
 * montés dans un dossier » le montre encore : la ligne disparaît au prochain relevé de ce dossier, et « Autoriser » rend un refus
 * clair (« il n’y a rien à autoriser »), sans rien écrire. Aucun passage sur `mount-permits.ts` dans cette tranche.
 */
export async function changeFolder(input: ChangeFolderInput): Promise<DocumentsFolderChange> {
  const { db, workspaceDir } = input;
  const target = input.folder === null ? null : resolve(input.folder);
  if (target !== null) {
    if (!isAbsolute(input.folder!)) throw new PosError('VALIDATION', 'Indiquez le chemin complet du dossier des documents (par exemple Z:\\Documents ProjectOS).');
    // D-461 : jamais un dossier du système ni un dossier qui contient le dossier personnel ; la racine d'un disque qui n'est pas le
    // disque système (disque USB dédié `E:\`) ou d'un partage reste acceptée, comme avant (même règle que `checkNewStationFolder`).
    refuseBroadFolder(target, 'le dossier des documents', 'Le réglage n’a pas été modifié.', { allowRoot: true });
    if (isWithinDirectory(workspaceDir, target) || isWithinDirectory(target, workspaceDir)) {
      throw new PosError('VALIDATION', 'Le dossier des documents doit être situé en dehors du dossier de l’espace (et ne pas le contenir). Choisissez un autre dossier.', { path: target });
    }
    const reason = await probeFolder(target);
    if (reason !== null) throw new PosError('VALIDATION', `${reason} Le réglage n’a pas été modifié.`, { folder: target });
    // D-485 : jamais le dossier d'un projet, ni un dossier qui le recoupe.
    refuseProjectFolderOverlap(db, [target, realPathOf(target)]);
  }
  const from = documentsRoot(db, workspaceDir);
  const to = target ?? join(workspaceDir, ...DOCUMENTS_DIR.split('/'));
  const same = resolve(from) === resolve(to);
  const change = new FolderCopy(db, from, to, input.guard, target !== null);

  let copied = 0;
  let alreadyThere = 0;
  if (!same) {
    // Un dossier partagé ne reçoit que les documents de l'espace : il est vide, ou ne contient que des éléments connus
    // (dossiers des documents et des modèles, dossier réservé aux fichiers du projet), comme celui qu'un autre poste a déjà
    // rempli. Un nom de forme identifiant ne peut être que celui d'un document (le chemin d'une version est contrôlé contre le
    // chemin dérivé) : le dossier d'un document d'un autre poste est connu sans que cet espace le connaisse (F2).
    if (target !== null && folderThere(target)) {
      const known = new Set(['modeles', PROJECT_FILES_DIR, ...db.all<{ id: string }>('SELECT document_id AS id FROM document_details').map((r) => r.id)]);
      // Un nom de forme identifiant n'est celui d'un document que si c'est un vrai dossier (jamais un fichier ni un lien).
      const isDocumentFolder = (name: string): boolean => UUID_PATTERN.test(name) && lstatSync(join(target, name)).isDirectory();
      const foreign = readdirSync(target).filter((name) => !isTemporary(name) && !known.has(name) && !isDocumentFolder(name));
      if (foreign.length > 0) {
        // Racine d'un partage ou d'un disque (règle 9) : elle n'est jamais vide, le geste utile est d'y créer un dossier.
        const root = parse(target).root === target || dirname(target) === target;
        const advice = root ? `Créez-y un dossier vide, par exemple « ${join(target, 'Documents Project OS')} », puis choisissez-le.` : 'Choisissez un dossier vide, réservé aux documents de ProjectOS.';
        throw new PosError(
          'VALIDATION',
          `Le dossier choisi contient déjà d’autres éléments (par exemple « ${foreign[0]} »). ${advice} Le réglage n’a pas été modifié.`,
          { foreign: foreign.slice(0, 20) },
        );
      }
    }
    // Plan avant toute copie : un fichier déjà présent à l'identique est laissé, un fichier différent est un conflit.
    const plan = await change.plan(change.list());
    alreadyThere = plan.alreadyThere;
    if (plan.conflicts.length > 0) {
      const conflicts = plan.conflicts;
      throw new PosError(
        'CONFLICT',
        // Par libellé, jamais par chemin : le chemin d'un fichier porte l'identifiant de son document.
        `${conflicts.length} fichier${conflicts.length > 1 ? 's existent déjà' : ' existe déjà'} dans le dossier choisi avec un contenu différent (par exemple ${afterComma(change.describe(conflicts[0]!))}) : rien n’a été copié ni écrasé et le réglage n’a pas été modifié.`,
        { conflicts: conflicts.slice(0, 50).map((rel) => change.describe(rel)) },
      );
    }
    // Retour dans l'espace : la racine seule est créée si elle manque, sans contrôle, comme avant ; rien d'autre n'est créé en bloc.
    if (target === null && plan.todo.length > 0) await mkdir(to, { recursive: true });
    copied = await change.copy(plan.todo);
    copied += await change.settle();
  }

  // Fichiers enregistrés (versions de documents et de modèles) qui manquent encore dans la nouvelle racine.
  const missing = change.missing();
  const { refused, refusedCount, holds, unverified } = await change.refusals();
  const listed = refusedCount > 0 ? { refused, refusedCount } : {};
  // Retour dans l'espace : strict pour une version absente de l'espace ou d'un autre contenu que celui de la base (par empreinte),
  // quel que soit `acceptRefused`. Déjà dans l'espace (`same`) : rien ne change, le relevé de présence d'avant suffit.
  const lacking = target === null && !same ? await change.lacking() : { absent: missing, altered: 0 };
  const lack = lacking.absent + lacking.altered;
  if (target === null && lack > 0) {
    const what = lacking.altered > 0 ? ` ou d’un autre contenu que la version enregistrée` : '';
    throw new PosError(
      'VALIDATION',
      `${lack} fichier${lack > 1 ? 's' : ''} de document ${lack > 1 ? 'sont' : 'est'} introuvable${lack > 1 ? 's' : ''}${what} : l’espace ne pourrait plus s’ouvrir en reprenant les documents dans l’espace. Rétablissez l’accès au dossier actuel pour les rapatrier ; le réglage n’a pas été modifié.`,
      refusedCount > 0 ? { missing: lack, ...listed, copied, alreadyThere } : { missing: lack },
    );
  }
  if (holds && input.acceptRefused !== true) {
    // Un élément copié mais non vérifié (relecture impossible) n'est pas dit « ni lu ni copié ».
    const many = refusedCount > 1;
    const depends = many ? 'des documents enregistrés en dépendent' : 'un document enregistré en dépend';
    const what =
      unverified === refusedCount
        ? `${many ? `${refusedCount} éléments n’ont pas pu être vérifiés` : 'Un élément n’a pas pu être vérifié'}, et ${depends} : le réglage n’a pas été modifié. Recommencez, ou choisissez « Changer quand même ».`
        : unverified > 0
          ? `${refusedCount} éléments n’ont pas pu être copiés ou vérifiés, et ${depends} : le réglage n’a pas été modifié. Corrigez-les puis recommencez, ou choisissez « Changer quand même ».`
          : many
            ? `${refusedCount} éléments n’ont été ni lus ni copiés, et ${depends} : le réglage n’a pas été modifié. Corrigez-les puis recommencez, ou choisissez « Changer quand même ».`
            : `Un élément n’a été ni lu ni copié, et ${depends} : le réglage n’a pas été modifié. Corrigez-le puis recommencez, ou choisissez « Changer quand même ».`;
    throw new PosError(
      'CONFLICT',
      what,
      { ...listed, copied, alreadyThere },
    );
  }

  input.store(target);
  attachDocumentsFolder(db, target);
  lastProbe.delete(db);
  change.noteMounts();
  const state = await folderState(db);
  return { ...state, copied, alreadyThere, missing, ...listed };
}
