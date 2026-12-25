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
import { inView, isMissingFact, statSync, writeFileSync } from '../../util/fs';
import type { FolderRefusal } from '../../shared/deposit';
import { viewWritable } from '../../shared/view';
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import type { DocumentsFolderChange, DocumentsFolderRefusal, DocumentsFolderState } from '../../../core/contracts/api/documents';
import type { Db } from '../../db/sqlite';
import { documentContents, keptDocument, staysInStore } from '../../workspace/document-contents';
import { awaitedRefusal, awaitedState, type Citer } from '../../workspace/awaited-contents';
import { DOCUMENTS_FILES_PREFIX, attachDocumentsFolder, documentsFolderOf, keptFile, requiredFiles, type RequiredFile } from '../../workspace/integrity';
import { keptContentsOf } from '../../workspace/kept-contents';
import { MOUNT_ADVICE, mountLabelOf, mountPermitted, mountsPermitted } from '../../workspace/mount-port';
import { isSilent, removeTemporary, sweepLeftovers, temporaryFor } from '../../util/temp-files';
import { relationOf } from '../../util/folder-relation';
import { realPathOf } from '../../util/paths';
import { copyDocuments, type CopiedDocuments, type CopyDocuments, type RefusedElement, type Side } from '../../shared/documents-copy';
import { sharedFolders } from '../../shared/folders';
import { locationOf } from '../../shared/location';
import { SHARED_FOLDER_RULES } from '../../shared/rules';
import { NO_TICK } from '../../shared/tick';
import { pendingWritesOf } from '../../workspace/pending-writes';
import { projectFoldersOf, refuseProjectFolderOverlap } from '../../workspace/project-folders';
import type { WorkspaceSession } from '../../workspace/session';
import { shareTrafficOf } from '../../workspace/share-traffic';
import { refuseBroadFolder } from '../../util/system-folders';

/** Délai maximal d'un contrôle asynchrone du dossier (partage coupé ou lent). */
export const PROBE_TIMEOUT_MS = 5000;
const DOCUMENTS_DIR = 'files/documents';

/** Espaces dont les documents sont en cours de copie vers un autre dossier : rien ne s'y enregistre pendant ce temps. */
const copying = new WeakSet<Db>();
/** Résultat du dernier contrôle, pour l'affichage : une écriture recontrôle toujours, le programme à part sait déjà qu'un serveur se tait. */
const lastProbe = new WeakMap<Db, string | null>();

/** Racine des fichiers de documents : le dossier réglé sur ce poste, sinon `files/documents` de l'espace. */
export function documentsRoot(db: Db, workspaceDir: string): string {
  return documentsFolderOf(db) ?? join(workspaceDir, ...DOCUMENTS_DIR.split('/'));
}

/** Chemin absolu d'un chemin relatif à l'espace : fonction unique, dans `workspace/integrity.ts` (partagée avec le module `core`). */
export { resolveDocumentPath } from '../../workspace/integrity';

const unreachable = (folder: string, why: string) => `Le dossier des documents « ${folder} » est injoignable : ${why}`;
const SILENCE = 'il ne répond plus (serveur ou lecteur réseau coupé ?).';
const ABSENT = 'il est introuvable (lecteur réseau déconnecté, dossier déplacé ou supprimé ?).';

const NO_RIGHT = 'votre compte n’y a pas le droit d’écrire, ou pas celui de renommer et de retirer un fichier.';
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

/** Mémorise le résultat d'un contrôle du dossier réglé. */
export function rememberProbe(db: Db, reason: string | null): void {
  lastProbe.set(db, reason);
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
  if (copying.has(db)) throw new PosError('CONFLICT', 'Les documents sont en cours de copie vers un autre dossier : rien n’a été enregistré. Réessayez dès que le changement est fini.');
  const folder = documentsFolderOf(db);
  if (folder === null) return;
  const reason = inView() ? viewedRefusal(folder) : probeFolderSync(folder);
  rememberProbe(db, reason);
  if (reason !== null) {
    throw new PosError('NOT_FOUND', `${reason} Rien n’a été écrit : les documents ne sont jamais rangés dans l’Espace de travail local à la place. Rétablissez l’accès au dossier, ou changez le dossier des documents.`, {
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
  if (folder === null || isMissingFact(e) || relationOf(path, folder) !== 'inside') return;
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
  return documentsFolderOf(db) === null ? null : (lastProbe.get(db) ?? null);
}

/**
 * Refus pour un fichier enregistré qu'on n'a pas pu lire : le dossier injoignable d'abord, sinon ce fichier, « introuvable » ou
 * « illisible ». `what` : « Le fichier du modèle (version 2) » ; `then` : ce qui n'a pas été fait.
 */
export function missingRefusal(db: Db, path: string, what: string, check: 'missing' | 'unreadable', then = '', file?: { sha256: string; by: Citer }): PosError {
  // La version est arrivée de l'équipe, son fichier pas encore (D-538) : rien n'est perdu.
  const awaited = file === undefined ? null : awaitedState(db, file.sha256, file.by);
  if (awaited !== null) return awaitedRefusal(what, awaited);
  const silence = folderSilence(db);
  if (silence !== null && relationOf(path, documentsFolderOf(db)!) === 'inside') {
    return new PosError('NOT_FOUND', `${silence} ${what} ne peut pas être lu${then}. Rétablissez l’accès, puis réessayez.`, { folderUnreachable: true, folder: documentsFolderOf(db), path });
  }
  const where = documentsFolderOf(db) === null ? 'dans l’Espace de travail' : 'dans le dossier des documents';
  return new PosError('NOT_FOUND', `${what} est ${check === 'missing' ? 'introuvable' : 'illisible'} ${where}${then}.`, { path });
}

/**
 * Fichiers de documents rangés dans le dossier réglé (versions de documents et de modèles) : non inclus aux sauvegardes. Ceux que l'Espace
 * de travail garde dans son magasin y sont.
 */
function countInFolder(db: Db): number {
  const outside = (f: RequiredFile) => f.path.startsWith(DOCUMENTS_FILES_PREFIX) && f.table.startsWith('document_') && keptFile(db, f) === null;
  return new Set(requiredFiles(db).filter(outside).map((f) => f.path)).size;
}

export async function folderState(db: Db, candidate?: string): Promise<DocumentsFolderState> {
  if (candidate !== undefined && !isAbsolute(candidate)) throw new PosError('VALIDATION', 'Indiquez le chemin complet du dossier des documents (par exemple Z:\\Documents Project OS).');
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

/** Éléments refusés décrits dans un résultat ou un refus (les autres sont comptés). */
const REFUSED_MAX = 50;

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
function adviceOf(r: RefusedElement, x: string, note: AdviceNote): string {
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
  if (r.cause === 'unreadable' && r.reread) {
    // Tourné sans accord avec le libellé (« une version », « la copie de travail », « un autre fichier »).
    return `Dans le nouveau dossier, ${y} : la copie n’a pas pu être relue (fichier occupé par un autre programme ?) ; Project OS n’a pas pu la vérifier et l’a laissée en place. Recommencez le changement.`;
  }
  if (r.cause === 'unreadable') return `Dans le nouveau dossier, ${y} n’a pas pu être lu : Project OS ne l’a ni lu ni remplacé. Rétablissez l’accès, puis recommencez.`;
  return `Dans le nouveau dossier, ${y} a changé pendant la copie : Project OS n’y a rien laissé qu’il n’ait vérifié. Vérifiez ce dossier, puis recommencez.`;
}

/** Texte d'un élément refusé de l'ancien dossier. */
function oldAdviceOf(r: RefusedElement, x: string): string {
  if (r.rel === '') {
    if (!r.holds) return `${x} est introuvable ou vide : rien n’en a été copié. Le nouveau dossier a déjà toutes les versions enregistrées.`;
    return `${x} est introuvable ou vide (lecteur réseau déconnecté, dossier déplacé ou supprimé ?). Rétablissez l’accès, puis recommencez. Si vous changez quand même, rien n’en sera copié, même une copie de travail modifiée depuis sa dernière version.`;
  }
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

/** Ce que la base dit des fichiers d'un dossier des documents. */
interface Recorded {
  /** Versions enregistrées de documents et de modèles que le nouveau dossier doit avoir : chemin sous la racine → empreinte de la base. */
  versions: Map<string, string | null>;
  /** Copies de travail enregistrées : chemins sous la racine. */
  working: Set<string>;
  /** Fichiers rangés dans le magasin (D-500), que le nouveau dossier doit avoir en clair : chemin sous la racine → empreinte. */
  kept: Map<string, string>;
}
/** `common` : le nouveau dossier est commun à plusieurs postes, et non l'Espace de travail. */
function recordedIn(db: Db, common: boolean): Recorded {
  const kept = new Map<string, string>();
  const stay = new Set<string>();
  for (const c of documentContents(db)) {
    if (!c.rel.startsWith(DOCUMENTS_FILES_PREFIX) || keptDocument(db, c) === null) continue;
    // Dans l'Espace de travail, ou pour un projet qui a son dossier ou son équipe, le magasin suffit : rien à copier, rien à attendre.
    if (common && !staysInStore(db, c.rel)) kept.set(c.rel.slice(DOCUMENTS_FILES_PREFIX.length), c.sha256);
    else stay.add(c.rel);
  }
  const versions = new Map<string, string | null>();
  for (const f of requiredFiles(db)) {
    if (f.path.startsWith(DOCUMENTS_FILES_PREFIX) && f.table.startsWith('document_') && !stay.has(f.path)) versions.set(f.path.slice(DOCUMENTS_FILES_PREFIX.length), f.sha256);
  }
  const working = new Set<string>();
  for (const row of db.all<{ path: string | null }>('SELECT working_path AS path FROM document_details')) {
    // Copie rangée dans le dossier de son projet (D-485) : elle n'est dans aucune des deux racines.
    if (row.path?.startsWith(DOCUMENTS_FILES_PREFIX) && !projectFoldersOf(db)?.placeOf(row.path)) working.add(row.path.slice(DOCUMENTS_FILES_PREFIX.length));
  }
  return { versions, working, kept };
}
const factsOf = ({ versions, working, kept }: Recorded): string => JSON.stringify([[...versions].sort(), [...working].sort(), [...kept].sort()]);

/** Libellé sans identifiant ni chemin : le dossier du document ou du modèle (`mountLabelOf`), suivi au besoin de ce que c'est. */
function labelOf(db: Db, { versions, working }: Recorded, r: Pick<RefusedElement, 'rel' | 'directory'>): string {
  if (r.rel === '') return 'Le dossier actuel des documents';
  const parts = r.rel.split('/');
  const base = mountLabelOf(db, 'documents', `${DOCUMENTS_DIR}/${r.rel}`);
  if (parts.length === 1 && r.directory === false) return 'Un fichier du dossier des documents';
  if (parts.length <= (parts[0] === 'modeles' ? 2 : 1)) return base;
  if (versions.has(r.rel)) return `${base}, une version`;
  if (working.has(r.rel)) return `${base}, la copie de travail`;
  const directory = r.directory ?? [...versions.keys(), ...working].some((rel) => rel.startsWith(`${r.rel}/`));
  return directory ? `${base}, un de ses dossiers` : `${base}, un autre fichier`;
}

/**
 * Éléments refusés, écrits pour une personne : ceux qui retiennent le réglage d'abord (décision O-17 d'ORCH : l'écran montre
 * ainsi le choix même au-delà des éléments décrits), `REFUSED_MAX` au plus, et leur nombre total.
 */
function explain(db: Db, recorded: Recorded, elements: readonly RefusedElement[]): { refused: DocumentsFolderRefusal[]; refusedCount: number; holds: boolean; unverified: number } {
  const all = elements.map((r): DocumentsFolderRefusal => {
    const label = labelOf(db, recorded, r);
    const inside = () => [...recorded.working].some((rel) => rel.startsWith(`${r.rel}/`));
    const working = r.side !== 'old' ? null : recorded.working.has(r.rel) ? 'itself' : inside() ? 'inside' : null;
    return { side: r.side, label, cause: r.cause, advice: adviceOf(r, label, { working }), holdsRecorded: r.holds };
  });
  const holding = all.filter((r) => r.holdsRecorded);
  return {
    refused: [...holding, ...all.filter((r) => !r.holdsRecorded)].slice(0, REFUSED_MAX),
    refusedCount: all.length,
    holds: holding.length > 0,
    unverified: elements.filter((r) => r.reread).length,
  };
}

export interface ChangeFolderInput {
  session: WorkspaceSession;
  /** Nouveau dossier (chemin absolu) ou `null` : retour dans l'espace. */
  folder: string | null;
  /** « Changer quand même » : le réglage change malgré des éléments refusés qui retiennent un fichier enregistré. */
  acceptRefused?: boolean | undefined;
  /** Écrit le réglage du poste (clé = identifiant d'espace) une fois la copie faite et vérifiée. */
  store: (folder: string | null) => void;
}

const UNCHANGED = 'Le réglage n’a pas été modifié.';

/**
 * Change le dossier des documents : contrôles, copie vérifiée par empreinte des documents existants (jamais d'écrasement,
 * conflits listés avant toute copie), puis réglage. Les anciens fichiers ne sont pas supprimés (copies inutilisées
 * possibles : limite écrite). Un retour dans l'espace exige que tous les fichiers enregistrés y soient.
 *
 * D234-CHANGEMENT-DOSSIER : rien n'est lu ni écrit à travers un lien, un dossier hors de sa place, un disque monté sans lettre
 * non autorisé ni un second nom (`shared/documents-copy.ts`). Un élément refusé est listé (`refused`, `refusedCount`) et n'arrête pas les
 * autres. Il ne retient le réglage que s'il contient un fichier enregistré qui n'est pas déjà présent, au même contenu, dans la
 * nouvelle racine : refus `CONFLICT` avec la liste, sauf `acceptRefused` (« Changer quand même »). Le retour dans l'espace reste
 * strict pour une version enregistrée absente de l'espace : `acceptRefused` n'y change rien. Une écriture impossible arrête tout.
 *
 * D-490 : la copie est menée par un programme à part. Pendant ce temps l'application répond, les documents se lisent, et rien ne s'y
 * enregistre. Un partage qui se tait arrête le changement ; ce qui a déjà été copié est reconnu à l'essai suivant.
 *
 * Limite (point ouvert, D-235) : un disque monté sans lettre refusé dans l'ancienne racine reste noté dans la mémoire des refus
 * récents après le changement, alors que ce chemin désigne désormais un dossier de la nouvelle racine. La rubrique « Disques
 * montés dans un dossier » le montre encore : la ligne disparaît au prochain relevé de ce dossier, et « Autoriser » rend un refus
 * clair (« il n’y a rien à autoriser »), sans rien écrire. Aucun passage sur `mount-permits.ts` dans cette tranche.
 */
export async function changeFolder(input: ChangeFolderInput): Promise<DocumentsFolderChange> {
  const { session: s } = input;
  const { db } = s;
  const workspaceDir = s.info.directory;
  const target = input.folder === null ? null : resolve(input.folder);
  if (target !== null) {
    if (!isAbsolute(input.folder!)) throw new PosError('VALIDATION', 'Indiquez le chemin complet du dossier des documents (par exemple Z:\\Documents Project OS).');
    const real = await realPlaceOf(target, UNCHANGED);
    // D-461 : jamais un dossier du système ni un dossier qui contient le dossier personnel ; la racine d'un disque qui n'est pas le
    // disque système (disque USB dédié `E:\`) ou d'un partage reste acceptée, comme avant (même règle que `checkNewStationFolder`).
    refuseBroadFolder(target, 'le dossier des documents', UNCHANGED, { allowRoot: true, real });
    if (relationOf(target, workspaceDir) !== 'apart' || relationOf(real, realPathOf(workspaceDir)) !== 'apart') {
      throw new PosError('VALIDATION', 'Le dossier des documents doit être situé en dehors du dossier de l’Espace de travail (et ne pas le contenir). Choisissez un autre dossier.', { path: target });
    }
    const reason = await probeFolder(target);
    if (reason !== null) throw new PosError('VALIDATION', `${reason} ${UNCHANGED}`, { folder: target });
    // D-485 : jamais le dossier d'un projet, ni un dossier qui le recoupe.
    refuseProjectFolderOverlap(db, [target, real]);
  }
  if (copying.has(db)) throw new PosError('CONFLICT', `Un changement du dossier des documents est déjà en cours. ${UNCHANGED}`);
  copying.add(db);
  try {
    await settleOld(s);
    return await copyThenStore(input, target);
  } finally {
    copying.delete(db);
  }
}

/** Chemin réel d'un dossier que la personne montre ; absent : son texte, le contrôle suivant le dira. `after` : ce qui n'a pas été fait. */
export async function realPlaceOf(folder: string, after: string): Promise<string> {
  try {
    const answer = await sharedFolders.run(locationOf(folder), folder, 'realPaths', { paths: [folder] }, { silenceMs: SHARED_FOLDER_RULES.probeMs });
    if ('silent' in answer) throw new PosError('VALIDATION', `${unreachable(folder, SILENCE)} ${after}`, { folder });
    return answer.value[0]!;
  } catch (e) {
    if (PosError.is(e)) throw e;
    return folder;
  }
}

const cannotRead = (folder: string, why: string): PosError =>
  new PosError('VALIDATION', `${unreachable(folder, why)} ${UNCHANGED} Rétablissez l’accès, puis réessayez.`, { folder });

/** Le dossier en usage répond, et aucun enregistrement coupé n'y attend : la copie part d'un état que la base connaît. */
async function settleOld(s: WorkspaceSession): Promise<void> {
  const folder = documentsFolderOf(s.db);
  if (folder === null) return;
  if (await isMute(folder)) throw cannotRead(folder, SILENCE);
  if (await pendingWritesOf(s).stillHolds((line) => line.folder === folder)) {
    throw new PosError('CONFLICT', `Un enregistrement coupé attend encore dans le dossier des documents. Fermez les documents ouverts, puis réessayez. ${UNCHANGED}`, { folder });
  }
}

const isMute = async (folder: string): Promise<boolean> => 'silent' in (await sharedFolders.run(locationOf(folder), folder, 'touch', { path: folder }, { silenceMs: SHARED_FOLDER_RULES.probeMs }));

/** Mène la copie dans son propre programme : les autres gestes sur ces dossiers ont le leur, et n'attendent pas. */
async function runCopy(asked: CopyDocuments): Promise<CopiedDocuments> {
  const { from, to } = asked;
  if (from === to && asked.home) return copyDocuments(asked, NO_TICK);
  const answer = await sharedFolders.run(`copie:${from}`, asked.home ? from : to, 'copyDocuments', asked);
  if ('value' in answer) return answer.value;
  const [old, fresh] = await Promise.all([isMute(from), isMute(to)]);
  throw cannotRead(fresh && !old ? to : from, SILENCE);
}

/**
 * La même copie, avec les anciennes versions que l'Espace de travail garde chiffrées : le programme à part n'a pas la clé et ne les lit pas.
 * Une copie en clair lui est prêtée, dans le dossier privé du poste, et retirée à la fin du geste, réussi ou non. Limite : elles y sont toutes
 * à la fois, il faut donc leur taille sur le disque du dossier temporaire.
 */
async function copyWithKept(db: Db, asked: Omit<CopyDocuments, 'lent'>, kept: ReadonlyMap<string, string>): Promise<CopiedDocuments> {
  if (kept.size === 0 || asked.from === asked.to) return runCopy({ ...asked, lent: null });
  return keptContentsOf(db)!.lendTree([...kept].map(([rel, sha256]) => ({ rel, sha256 })), (root, unread) =>
    runCopy({ ...asked, lent: { root, files: [...kept.keys()].filter((rel) => !unread.includes(rel)), unread } }),
  );
}

async function copyThenStore({ session: s, acceptRefused, store }: ChangeFolderInput, target: string | null): Promise<DocumentsFolderChange> {
  const { db } = s;
  const from = resolve(documentsRoot(db, s.info.directory));
  const to = target ?? resolve(s.info.directory, DOCUMENTS_DIR);
  // Un enregistrement commencé avant finit d'abord ; les suivants sont refusés (`assertFolderWritable`).
  await shareTrafficOf(s).write([locationOf(from)], s.inBatch, async () => undefined);
  const recorded = recordedIn(db, target !== null);
  const asked = {
    from,
    to,
    home: target === null,
    leaves: documentsFolderOf(db) !== null,
    known: db.all<{ id: string }>('SELECT document_id AS id FROM document_details').map((r) => r.id),
    versions: [...recorded.versions],
    working: [...recorded.working],
    // Un nom repris depuis par un enregistrement que la base a retenu n'est plus un reste : il se copie comme les autres.
    leave: pendingWritesOf(s)
      .leftoversIn(from)
      .map((path) => relative(from, path).split(sep).join('/'))
      .filter((rel) => !recorded.versions.has(rel) && !recorded.working.has(rel)),
    permits: mountsPermitted(db, 'documents', DOCUMENTS_DIR),
  };
  const result = await copyWithKept(db, asked, recorded.kept);
  if (s.isClosed) throw new PosError('WORKSPACE_NOT_OPEN', `L’Espace de travail a été fermé pendant la copie. ${UNCHANGED}`);
  const noteMounts = (side: Side): void => {
    for (const m of result.mounts) {
      const path = `${DOCUMENTS_DIR}/${m.rel}`;
      if (m.side === side) mountPermitted(db, { place: 'documents', path, dev: BigInt(m.dev), ino: BigInt(m.ino) }, 'documents', mountLabelOf(db, 'documents', path));
    }
  };
  noteMounts('old');
  const describe = (rel: string): string => labelOf(db, recorded, { rel, directory: false });

  if ('unreadable' in result) throw cannotRead(result.unreadable === 'old' ? from : to, result.silent ? SILENCE : 'il ne peut pas être lu.');
  if ('foreign' in result) {
    // Racine d'un partage ou d'un disque (règle 9) : elle n'est jamais vide, le geste utile est d'y créer un dossier.
    const root = parse(to).root === to || dirname(to) === to;
    const advice = root ? `Créez-y un dossier vide, par exemple « ${join(to, 'Documents Project OS')} », puis choisissez-le.` : 'Choisissez un dossier vide, réservé aux documents de ProjectOS.';
    throw new PosError('VALIDATION', `Le dossier choisi contient déjà d’autres éléments (par exemple « ${result.foreign[0]} »). ${advice} ${UNCHANGED}`, { foreign: result.foreign.slice(0, 20) });
  }
  if ('conflicts' in result) {
    const { conflicts } = result;
    throw new PosError(
      'CONFLICT',
      // Par libellé, jamais par chemin : le chemin d'un fichier porte l'identifiant de son document.
      `${conflicts.length} fichier${conflicts.length > 1 ? 's existent déjà' : ' existe déjà'} dans le dossier choisi avec un contenu différent (par exemple ${afterComma(describe(conflicts[0]!))}) : rien n’a été copié ni écrasé et le réglage n’a pas été modifié.`,
      { conflicts: conflicts.slice(0, 50).map(describe) },
    );
  }
  if ('stopped' in result) {
    // Le refus nomme l'élément par son libellé et garde le seul code de l'erreur du système : jamais un chemin ni un identifiant.
    const { rel, what, code } = result.stopped;
    const label = describe(rel);
    throw new PosError('INTERNAL', `${what === 'file' ? copyFailure : folderFailure} Élément en cause : ${afterComma(label)}.`, { element: label, ...(code === null ? {} : { systemCode: code }) });
  }

  const { copied, alreadyThere, absent, altered } = result;
  const { refused, refusedCount, holds, unverified } = explain(db, recorded, result.refused);
  const listed = refusedCount > 0 ? { refused, refusedCount } : {};
  // Retour dans l'espace : strict pour une version absente de l'espace ou d'un autre contenu que celui de la base (par empreinte),
  // quel que soit `acceptRefused`. Déjà dans l'espace : rien ne change, le relevé de présence suffit.
  const lack = absent + altered;
  if (target === null && lack > 0) {
    const what = altered > 0 ? ` ou d’un autre contenu que la version enregistrée` : '';
    throw new PosError(
      'VALIDATION',
      `${lack} fichier${lack > 1 ? 's' : ''} de document ${lack > 1 ? 'sont' : 'est'} introuvable${lack > 1 ? 's' : ''}${what} : l’Espace de travail ne pourrait plus s’ouvrir en y reprenant les documents. Rétablissez l’accès au dossier actuel pour les rapatrier ; le réglage n’a pas été modifié.`,
      refusedCount > 0 ? { missing: lack, ...listed, copied, alreadyThere } : { missing: lack },
    );
  }
  if (holds && acceptRefused !== true) {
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
    throw new PosError('CONFLICT', what, { ...listed, copied, alreadyThere });
  }
  // Un document effacé, rangé ailleurs ou ajouté par une voie que la garde ne voit pas.
  if (factsOf(recordedIn(db, target !== null)) !== factsOf(recorded)) throw new PosError('CONFLICT', `Des documents ont changé pendant la copie. ${UNCHANGED} Recommencez.`);

  store(target);
  attachDocumentsFolder(db, target);
  lastProbe.delete(db);
  // La nouvelle racine est en usage : la rubrique « Dossiers à autoriser » propose d'y autoriser un disque monté refusé.
  noteMounts('new');
  const state = await folderState(db);
  return { ...state, copied, alreadyThere, missing: absent, ...listed };
}
