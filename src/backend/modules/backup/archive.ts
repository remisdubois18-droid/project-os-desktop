/**
 * Sauvegarde, vérification et restauration d'un espace (UC-03), format « project-os/backup »
 * (src/core/backup/format.ts, docs/formats/SAUVEGARDE.md).
 *
 * Garanties :
 * - l'instantané de la base est cohérent (`VACUUM INTO`) et contrôlé (`quick_check`) ;
 * - fichiers lus, compressés, hachés et écrits par blocs de 256 Kio : mémoire bornée, interface réactive
 *   (pilote asynchrone), annulation possible entre deux blocs ; ZIP64 au-delà des limites ZIP classiques ;
 * - l'archive est écrite dans un dossier temporaire voisin marqué, relue sur le disque (octets
 *   compressés et répertoire), synchronisée, puis renommée : jamais de fichier de sauvegarde partiel ;
 * - une restauration n'écrit que dans un dossier vide ou inexistant : structure contrôlée avant toute
 *   écriture, espace disque vérifié, extraction dans un dossier temporaire voisin marqué, manifeste de
 *   l'espace écrit en dernier (un dossier interrompu n'est jamais pris pour un espace), contrôle des
 *   empreintes, de la base et des migrations, puis renommage final ; en cas d'échec, rien ne subsiste ;
 *   après un arrêt brutal, les dossiers temporaires orphelins sont supprimés à l'opération suivante ;
 * - une restauration « comme copie » (R-14, écart EC-35) donne à l'espace extrait un nouvel identifiant et un nom
 *   distinct avant qu'il ne devienne un espace (dans le dossier temporaire, avant l'écriture du manifeste) ; tout
 *   l'historique est conservé et la restauration y est inscrite.
 */
import { extendEventChain, lastEventSeq } from '../../workspace/event-chain';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, statfsSync, statSync, writeFileSync } from 'node:fs';
import { open as openAsync, rename as renameAsync } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, posix, resolve, sep, win32, type PlatformPath } from 'node:path';
import { fsErrorMessage, isTransientFsError } from '../../../core/backup/errors';
import { formatSize } from '../../../core/domain/text';
import { LONG_WORKSPACE_PATH, sqliteSystemCode } from '../../workspace/fs-failure';
import { DIAGNOSTIC_PHASE, diagnoseSharedDocuments } from '../../workspace/shared-documents-diagnostic';
import { attachBackupControl, detachProjectFolders, projectFoldersOf, type FolderBackup } from '../../workspace/project-folders';
import { orphanPaths } from '../../workspace/orphan-files';
import { DOCUMENT_USES, documentContents, keptDocument, STATION_USES, stationContents, type DocumentContent } from '../../workspace/document-contents';
import { labelOf, pieceLabel } from './piece-labels';
import { DOCUMENTS_FILES_PREFIX, EXCLUDED_DOCUMENTS_META, documentsFolderOf, lostKey, fileProblemError, requireDataIntegrity, requiredFiles, requireFileInventory, fileInventoryProblems, writeDeclaredLost, type FileProblem, type RequiredFile } from '../../workspace/integrity';
import {
  BACKUP_BASE_FORMAT_VERSION,
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  BACKUP_MANIFEST_ENTRY,
  DB_ENTRY,
  FILES_PREFIX,
  KEY_FILE_ENTRY,
  KEY_SECRET_ENTRY,
  WORKSPACE_MANIFEST_ENTRY,
  compareEntries,
  isExcludedFromBackup,
  isSafeEntryPath,
  migrationCompatibility,
  unwritableEntries,
  parseBackupManifest,
  writtenEntries,
  type BackupEntry,
  type BackupManifest,
  type BackupReason,
  type BackupSummary,
} from '../../../core/backup/format';
import { TRASHED_PIECE, type BackupInfo, type RestoredDocumentsDiagnostic } from '../../../core/contracts/api/backup';
import type { Actor } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { ApartUnavailable, runApart, worthApart, type ApartRun } from '../../db/apart';
import { dbStamp, quoteIdent, requireSoundDatabase, SqliteDb, type Db, type HeldKey } from '../../db/sqlite';
import { removeWorkDirectory, renameWithRetrySync, WORK_DIRECTORY_REMOVAL_ATTEMPTS } from '../../util/files';
import { expectedSchemaObjects, requireExpectedSchema, type MigrationsModule } from './schema';
import { SHA256_HEX } from '../../../core/contracts/capture';
import { isAltered, keptContentsOf, keptName, type KeptContents } from '../../workspace/kept-contents';
import { contentUse, knownContents, STORED_CONTENTS_TABLE } from '../../workspace/stored-contents';
import { CONTENTS_DIR, FILES_DIR, isSealedContent, ManifestSchema, WORKSPACE_FORMAT_VERSION, workspacePaths } from '../../workspace/layout';
import { parseKeyFile, plainDatabase, readKeyFileBytes, withRecovery, type WorkspaceKeyFile } from '../../workspace/keys';
import { refuseTooBigForSupport, stoppedAtSizeLimit } from './file-size-limit';
import { CREATE_TEMP_PREFIX, MARKER_FILE, cancelledError, cleanStaleTemps, finishTemp, releaseTemp, runAsync, throwIfAborted, writeMarker, yieldToLoop, type RunControl } from './operation';
import { copyShared, sharedContents } from './shared-contents';
import { StreamZipReader, StreamZipWriter, type EntrySource, type StreamZipEntry } from './stream-zip';
import { PosencEncryptor, PosencReader, PosencSink, peekPosencHeader, type PosencKeySource } from './crypto';
import { ensureOpensWithSheet, sheetOfDatabase, type BackupSheet } from './sheet';
import { temporaryFolder } from '../../util/private-dir';

export { CREATE_TEMP_PREFIX };
/** Préfixe commun (dossiers des versions antérieures compris). */
export const LEGACY_CREATE_TEMP_PREFIX = '.posbackup-';
const restoreTempPrefix = (target: string) => `.${basename(target)}.restauration-`;
const PARTIAL_SUFFIX = '.partiel';

/* ------------------------------------------------------------------ Lecture de la base */

function tableExists(db: Db, name: string): boolean {
  return !!db.get(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?`, name);
}

function countRows(db: Db, table: string): number {
  return tableExists(db, table) ? Number(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${quoteIdent(table)}`)?.n ?? 0) : 0;
}

export function readMeta(db: Db): Record<string, string> {
  if (!tableExists(db, 'workspace_meta')) return {};
  return Object.fromEntries(db.all<{ key: string; value: string }>('SELECT key, value FROM workspace_meta').map((r) => [r.key, r.value]));
}

export function readMigrations(db: Db): { id: string; module: string }[] {
  if (!tableExists(db, '_migrations')) return [];
  return db.all<{ id: string; module: string }>('SELECT id, module FROM _migrations ORDER BY rowid');
}

/** Résumé chiffré d'une base (lecture seule, tolérant à un schéma incomplet). */
export function summarize(db: Db, files: number): BackupSummary {
  const last = tableExists(db, 'events') ? Number(db.get<{ m: number | null }>('SELECT MAX(seq) AS m FROM events')?.m ?? 0) : 0;
  return {
    projects: countRows(db, 'projects'),
    items: countRows(db, 'items'),
    links: countRows(db, 'links'),
    proposals: countRows(db, 'proposals'),
    methods: countRows(db, 'method_versions'),
    events: countRows(db, 'events'),
    lastEventSeq: last,
    files,
  };
}

/* ------------------------------------------------------------------ Erreurs et utilitaires disque */

const errMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));
const errCode = (e: unknown) => (e as NodeJS.ErrnoException | undefined)?.code;

/**
 * Refus du système rendus par SQLite (instantané `VACUUM INTO`, base de la copie), expliqués (revue MC78-CO-2). Pas
 * `SQLITE_READONLY` : ici, les connexions en lecture seule sont celles du logiciel, une écriture refusée serait un défaut
 * (revue MC79-CO-1).
 */
const SQLITE_REASONS: Readonly<Record<string, string>> = {
  SQLITE_CANTOPEN: 'Fichier impossible à créer ou à ouvrir à cet emplacement (chemin trop long, droits insuffisants ou support retiré ?).',
  SQLITE_FULL: fsErrorMessage('ENOSPC') ?? '',
  SQLITE_IOERR: fsErrorMessage('EIO') ?? '',
};

/**
 * Causes liées au chemin pour lesquelles la longueur constatée est citée en tête du message (revue MC80-CO-5) :
 * sinon le `ENOENT` d'un chemin trop long commencerait par « le support a peut-être été retiré ou le lecteur
 * réseau déconnecté », l'information réelle (le chemin long) n'arrivant qu'ensuite.
 */
const PATH_LENGTH_CODES = new Set(['ENOENT', 'ENAMETOOLONG', 'SQLITE_CANTOPEN', 'SQLITE_IOERR']);

/** Chemin comparable (préfixe `\\?\` retiré ; casse repliée sous Windows). */
const comparablePath = (p: string) => {
  const s = resolve(p.startsWith('\\\\?\\') ? p.slice(4) : p);
  return process.platform === 'win32' ? s.toLowerCase() : s;
};

/**
 * Phrase de longueur constatée à placer avant la cause (information d'abord) ; vide si le dossier n'est pas long,
 * si la cause n'a pas de lien avec le chemin, ou si l'échec porte un chemin hors de l'arborescence du dossier
 * (`failingPath` : `err.path` du système — un `ENOENT` sur l'archive elle-même n'est pas imputé au dossier ;
 * sans `err.path`, un refus SQLite de la restauration touche la préparation, voisine du dossier).
 */
function pathLengthPhrase(path: unknown, code: unknown, failingPath: unknown): string {
  if (typeof path !== 'string' || typeof code !== 'string' || !PATH_LENGTH_CODES.has(code) || path.length <= LONG_WORKSPACE_PATH) return '';
  if (typeof failingPath === 'string') {
    const parent = comparablePath(dirname(path));
    const fp = comparablePath(failingPath);
    if (fp !== parent && !fp.startsWith(`${parent}${sep}`) && !parent.startsWith(`${fp}${sep}`)) return '';
  }
  return code === 'ENAMETOOLONG'
    ? `Le chemin du dossier choisi est long (${path.length} caractères). `
    : `Le chemin du dossier choisi est long (${path.length} caractères) : choisissez un emplacement plus proche de la racine du disque ou un nom plus court. `;
}

/** Convertit une erreur système en erreur explicite (`PosError` inchangées). */
function explain(e: unknown, action: string, details: Record<string, unknown>): PosError {
  if (PosError.is(e)) return e;
  const failingPath = (e as NodeJS.ErrnoException | undefined)?.path;
  const known = fsErrorMessage(errCode(e));
  if (known) return new PosError('VALIDATION', `${action} : ${pathLengthPhrase(details.directory, errCode(e), failingPath)}${known}`, { ...details, code: errCode(e), message: errMessage(e) });
  const sqlite = sqliteSystemCode(e);
  const reason = sqlite ? SQLITE_REASONS[sqlite] : undefined;
  if (sqlite && reason) return new PosError('VALIDATION', `${action} : ${pathLengthPhrase(details.directory, sqlite, failingPath)}${reason}`, { ...details, code: sqlite, message: errMessage(e) });
  return new PosError('INTERNAL', `${action} : ${errMessage(e)}`, details);
}

/** RCD-07 : déplacé dans `util/files.ts` (écritures atomiques de tout le logiciel) ; nom gardé ici pour ses appelants. */
export { renameWithRetrySync };
export { RESERVED_NAME_TRIES, publishOnReservedName } from './reserved-name';

async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await renameAsync(from, to);
      return;
    } catch (e) {
      if (attempt >= 8 || !isTransientFsError(errCode(e))) throw e;
      await new Promise((r) => setTimeout(r, 50 * (attempt + 1)));
    }
  }
}

/** Marge de place libre exigée en plus des octets à écrire (restauration ; relecture d'un dossier, s36a2). */
export const FREE_SPACE_MARGIN_BYTES = 16 * 1024 * 1024;

/** Espace libre (octets) sur le volume d'un dossier, ou `null` si le système ne le fournit pas. */
export function freeSpace(dir: string): number | null {
  try {
    const s = statfsSync(dir);
    return Number(s.bavail) * Number(s.bsize);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ Fichiers gérés */

/**
 * Fichiers gérés de l'espace (chemins relatifs `files/…`), hors sauvegardes automatiques. `exclude` : chemins laissés de côté
 * (fichiers que la base ne cite pas, D-420) ; un tel fichier n'est ni lu ni contrôlé.
 */
export function listManagedFiles(directory: string, exclude: ReadonlySet<string> = new Set()): { rel: string; abs: string }[] {
  const root = workspacePaths(directory).files;
  if (!existsSync(root)) return [];
  const out: { rel: string; abs: string }[] = [];
  const walk = (abs: string, rel: string) => {
    for (const name of readdirSync(abs).sort()) {
      const childAbs = join(abs, name);
      const childRel = `${rel}/${name}`;
      // Contenu chiffré du magasin (D-500) : pris par `keptFiles`, sous le nom que la base lui donne.
      if (isExcludedFromBackup(childRel) || exclude.has(childRel) || isSealedContent(childRel)) continue;
      const st = lstatSync(childAbs);
      if (st.isDirectory()) walk(childAbs, childRel);
      else if (st.isFile()) {
        if (!isSafeEntryPath(childRel)) {
          throw new PosError('VALIDATION', `Nom de fichier non pris en charge dans la sauvegarde : ${childRel}. Renommez ce fichier puis recommencez.`, { path: childRel });
        }
        out.push({ rel: childRel, abs: childAbs });
      } else {
        throw new PosError('VALIDATION', `Élément non pris en charge dans le dossier des fichiers (lien ou fichier spécial) : ${childRel}.`, { path: childRel });
      }
    }
  };
  walk(root, FILES_PREFIX.slice(0, -1));
  // Deux noms ne différant que par la casse ne seraient pas restaurables sous Windows ou macOS.
  const folded = new Map<string, string>();
  for (const f of out) {
    const k = f.rel.toLowerCase();
    const other = folded.get(k);
    if (other) {
      throw new PosError('VALIDATION', `Deux fichiers ne diffèrent que par la casse (${other} et ${f.rel}) : renommez l’un d’eux puis recommencez.`, { paths: [other, f.rel] });
    }
    folded.set(k, f.rel);
  }
  return out;
}

/** Fichier à écrire dans l'archive ; `sha256` : empreinte déjà contrôlée. */
type ArchivedFile = { rel: string; source: EntrySource; size: number; mtime: Date; sha256?: string };
const fromDisk = (rel: string, path: string, { size, mtime }: { size: number; mtime: Date }): ArchivedFile => ({ rel, source: { kind: 'file', path, size }, size, mtime });
const fromKept = (contents: KeptContents, rel: string, sha256: string, { size, mtime }: { size: number; mtime: Date }): ArchivedFile => ({ rel, source: { kind: 'blocks', size, read: () => contents.blocks(sha256) }, size, mtime, sha256 });

/**
 * Empreintes des contenus que la base cite (D-500), relevées dans le même pas que l'instantané. Base d'avant : aucune, tout est en clair.
 * Sans ceux des documents, des sons et des imports, qui partent sous leur propre nom (`keptDocuments`). Ceux que seule une autre colonne cite sont gardés par prudence :
 * ils partent aussi.
 */
const citedContents = (db: Db, contents: KeptContents): string[] => {
  const named = [...Object.values(DOCUMENT_USES), ...Object.values(STATION_USES)];
  if (!tableExists(db, STORED_CONTENTS_TABLE)) return [];
  const disputed = [...knownContents(db).disputed].filter((sha256) => contents.holds(sha256));
  return db
    .all<{ sha256: string }>(`SELECT DISTINCT sha256 FROM ${STORED_CONTENTS_TABLE} WHERE use NOT IN (${named.map(() => '?').join(', ')}) ORDER BY sha256`, ...named)
    .map((r) => r.sha256)
    .filter((sha256) => SHA256_HEX.test(sha256))
    .concat(disputed);
};

/**
 * Contenus cités, sous le nom d'avant : `files/.contents/<empreinte>`. Ils sont écrits en clair dans l'archive, elle-même chiffrée : le
 * format ne change pas, et un contenu présent ailleurs n'y est qu'une fois. Relus d'abord en entier, sauf ceux de `whole`, qui viennent de
 * l'être : un contenu abîmé reste à sa place, est rendu dans `damaged`, et n'empêche pas de sauvegarder le reste. Un contenu chiffré que la
 * base ne cite pas n'a plus d'empreinte connue : il ne part pas. Rien n'est lu dans la base, qui a pu être fermée.
 */
function* keptFiles(contents: KeptContents, cited: readonly string[], whole: ReadonlySet<string>): Generator<void, { files: ArchivedFile[]; damaged: string[] }> {
  const files: ArchivedFile[] = [];
  const damaged: string[] = [];
  for (const sha256 of cited) {
    try {
      if (!whole.has(sha256)) for (const _ of contents.blocks(sha256)) yield;
      const found = contents.find(sha256);
      if (found !== null) files.push(fromKept(contents, keptName(sha256), sha256, found));
    } catch (e) {
      if (isAltered(e)) damaged.push(sha256);
      // Absent : la pièce elle-même est contrôlée à part.
      else if (!PosError.is(e) || e.code !== 'NOT_FOUND') throw e;
    }
  }
  return { files, damaged };
}

/** Fichiers que l'Espace de travail garde dans son magasin (D-500) sous leur nom : versions, modèles, fichiers d'origine, sons, imports. */
export function storedDocuments(db: Db): KeptDocumentFile[] {
  const byRel = new Map([...documentContents(db), ...stationContents(db)].filter((d) => isSafeEntryPath(d.rel) && keptDocument(db, d) !== null).map((d) => [d.rel, d]));
  return [...byRel.values()];
}
type KeptDocumentFile = DocumentContent & { original?: boolean };

/**
 * Les mêmes, à écrire dans l'archive sous leur nom d'avant (`files/documents/…`, `files/recordings/…`, `files/imports/…`) : une sauvegarde garde la même forme, où que ses fichiers
 * soient rangés. Relus d'abord en entier. Un fichier d'origine abîmé reste à sa place, dans `damaged` ; un autre fichier abîmé
 * arrête la sauvegarde s'il est exigé (`required`), comme un fichier en clair.
 */
function* keptDocuments(contents: KeptContents, documents: readonly KeptDocumentFile[], required: readonly RequiredFile[], whole: ReadonlySet<string>): Generator<void, { files: ArchivedFile[]; damaged: string[]; altered: FileProblem[] }> {
  const files: ArchivedFile[] = [];
  const damaged: string[] = [];
  const altered: FileProblem[] = [];
  // Un même contenu sert souvent à plusieurs versions : relu une fois.
  const read = new Set(whole);
  for (const { rel, sha256, original } of documents) {
    try {
      if (!read.has(sha256)) for (const _ of contents.blocks(sha256)) yield;
      read.add(sha256);
      const found = contents.find(sha256);
      if (found !== null) files.push(fromKept(contents, rel, sha256, found));
    } catch (e) {
      const exacted = isAltered(e) ? required.filter((f) => f.path === rel) : [];
      if (exacted.length > 0) altered.push(...exacted.map((f): FileProblem => ({ ...f, problem: 'altered' })));
      else if (isAltered(e) && original) damaged.push(sha256);
      // Déclaré perdu, ou absent : `requireFileInventory` le dira s'il est exigé.
      else if (!isAltered(e) && (!PosError.is(e) || e.code !== 'NOT_FOUND')) throw e;
    }
  }
  return { files, damaged, altered };
}

/* ------------------------------------------------------------------ Création */

export interface CreateArchiveInput {
  db: Db;
  directory: string;
  destination: string;
  appVersion: string;
  createdBy: { id: string; name: string } | null;
  reason: BackupReason;
  pendingMigrations?: string[];
  /**
   * Fichiers absents ou modifiés, laissés de côté à la demande de la personne avant une mise à jour (D-619). Dans l'instantané de l'archive
   * seulement, ils sont notés comme déclarés perdus : la sauvegarde se restaure sans eux, et ils reviennent seuls si leur fichier est remis.
   */
  leftOut?: readonly FileProblem[];
  /** Une pièce exigée absente ou modifiée est laissée de côté comme `leftOut`, et nommée, au lieu d'arrêter la sauvegarde (D-1032). */
  withoutLost?: boolean;
  /** Empreinte du fichier de la base au moment de la copie (V-11), écrite dans le manifeste. */
  sourceDatabase?: string | undefined;
  now?: Date;
  /** Contrôle de compatibilité : structures ZIP64 même pour une petite archive. */
  forceZip64?: boolean;
  /**
   * Chiffrement POSENC (CH-85 / SEC-01, constats D-4 et E-6) : l'archive est chiffrée **au fil de
   * l'écriture** — jamais un ZIP en clair sur disque, même temporaire. `password` est la matière de
   * la clé (mot de passe choisi par la personne, ou clé d'espace tirée au sort pour les sauvegardes
   * automatiques) ; `keyId` référence cette clé dans le coffre du poste pour les archives
   * automatiques (jamais la clé elle-même dans le fichier).
   */
  encryption?: { password: string; keyId?: string };
  /**
   * Publication de l'archive relue sur sa destination (par défaut : renommage, qui **remplace** un fichier de ce nom —
   * comportement de la sauvegarde manuelle, dont la fenêtre d'enregistrement a confirmé le nom). La sauvegarde programmée
   * passe `publishOnReservedName` : jamais de remplacement. Rend le chemin final.
   */
  publish?: (archive: string, destination: string) => string;
  /**
   * Clé de la base de l'espace (D-315), écrite dans l'archive (`KEY_SECRET_ENTRY`) **seulement si elle est chiffrée**
   * (`encryption`) : la sauvegarde se restaure alors sur un autre poste avec son seul mot de passe. Ignorée sinon.
   */
  workspaceKey?: { keyId: string; key: Uint8Array } | null;
  /** L'Espace de travail a été fermé : la sauvegarde s'arrête sans attendre un dossier de projet muet. */
  isClosed?: () => boolean;
  /**
   * Sauvegarde préparée sur le poste pour un serveur (`away.ts`) : `destination` y est finie et relue, puis envoyée, avant que quoi que ce
   * soit ne la dise faite. Rend le chemin définitif. `requireRoom` : refuse, avant de l'écrire, ce que le poste n'a pas la place de préparer.
   */
  deliver?: ((info: BackupInfo) => Promise<string>) | undefined;
  requireRoom?: ((bytes: number) => void) | undefined;
  /** Attendu une fois la sauvegarde publiée, avant toute écriture dans la base : la fin de l'opération d'un autre écran. */
  settled?: () => Promise<void>;
  /** L'instantané de la base vient d'être pris, dans le même pas synchrone. */
  onSnapshot?: () => void;
  /** Sauvegarde publiée : chemins de tout ce qu'elle contient, de ce qui a été pris dans un dossier de projet ; originaux abîmés, laissés ; pièces exigées laissées de côté. */
  onWritten?: (paths: { all: ReadonlySet<string>; fromFolders: ReadonlySet<string>; damaged: readonly string[]; leftOut: readonly FileProblem[] }) => void;
}

/** Message de sauvegarde : documents du dossier partagé de l'entreprise, absents de l'archive (P4B). */
export const sharedDocumentsMessage = (n: number): string =>
  `${n} document${n > 1 ? 's' : ''} non inclus : ${n > 1 ? 'ils sont rangés' : 'il est rangé'} dans le « Dossier des documents » partagé de l’entreprise, à sauvegarder avec ce dossier`;

/** Chemins de documents non inclus, notés dans l'instantané de la base (absent : aucun). */
export function excludedDocuments(db: Db): string[] {
  const row = db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', EXCLUDED_DOCUMENTS_META);
  if (!row) return [];
  try {
    const parsed: unknown = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === 'string') : [];
  } catch {
    return [];
  }
}

/** Copie de la base telle quelle, dans le dossier de travail, le temps de la compacter. */
const RAW_DB_NAME = 'base-copiee.sqlite';
/** Une base sans cesse modifiée finit par être prise sur place, comme avant. */
const COPY_TRIES = 3;

/** Copie encore tenue (antivirus) : elle part avec le dossier de travail. */
function dropCopy(raw: string): void {
  try {
    rmSync(raw, { force: true });
  } catch {
    /* voir ci-dessus */
  }
}

/** Travail mené par le programme à part : `false` s'il n'a pas pu répondre. Une annulation, ou l'espace fermé, l'arrête. */
function* apart(start: () => ApartRun, input: Pick<CreateArchiveInput, 'isClosed'>, ctl?: RunControl): Generator<unknown, boolean> {
  const run = start();
  try {
    yield unlessAborted(run.done, ctl?.signal, input.isClosed ?? (() => false)).finally(() => run.stop());
    return true;
  } catch (e) {
    if (e instanceof ApartUnavailable) return false;
    throw e;
  }
}

/** Relevé des dossiers de projet de la sauvegarde en cours, `null` si aucun projet n'a son dossier ; `retake` : le même, refait. */
interface TakenFolders {
  now: FolderBackup | null;
  retake: () => Promise<FolderBackup> | null;
}

/** Attente entre deux regards sur une opération en plusieurs étapes, qui tient la base. */
const BATCH_WAIT_MS = 100;

/**
 * Après une attente : l'instantané redevient possible, hors de toute opération en plusieurs étapes, et le relevé des dossiers de projet est
 * refait si la base ne le décrit plus. Sans cela, une version enregistrée pendant la copie partirait avec une copie de travail plus ancienne.
 */
function* settled(input: CreateArchiveInput, folders: TakenFolders, ctl?: RunControl): Generator<unknown, void> {
  for (;;) {
    if (input.isClosed?.() || ctl?.signal?.aborted) throw cancelledError();
    if (input.db.inTransaction) yield new Promise((done) => setTimeout(done, BATCH_WAIT_MS));
    else if (folders.now?.current()) return;
    else {
      folders.now?.dispose();
      // Un projet rangé dans son dossier pendant l'attente se relève aussi ; sans aucun dossier, il n'y a rien à attendre.
      folders.now = null;
      const again = folders.retake();
      if (again === null) return;
      yield unlessAborted(again, ctl?.signal, input.isClosed ?? (() => false));
    }
  }
}

/**
 * Copie du fichier de la base faite par le programme à part, si rien n'a été écrit pendant ce temps ; `null` : à prendre sur place. Hors
 * transaction, en journal classique, ce fichier est complet à lui seul. Le code qui suit s'exécute dans le même pas que le dernier contrôle.
 */
function* copiedApart(input: CreateArchiveInput, tmp: string, folders: TakenFolders, ctl?: RunControl): Generator<unknown, string | null> {
  const source = workspacePaths(input.directory).db;
  const raw = join(tmp, RAW_DB_NAME);
  const state = () => (input.db.inTransaction ? null : `${dbStamp(input.db)}:${input.db.get<{ schema_version: number }>('PRAGMA schema_version')?.schema_version}`);
  let waited = false;
  for (let attempt = 0; attempt < COPY_TRIES && worthApart(source); attempt++) {
    if (waited) yield* settled(input, folders, ctl);
    // La copie, la base compactée et l'archive tiennent ensemble dans ce dossier un moment : sans cette place, comme avant.
    const free = freeSpace(tmp);
    if (free === null || free < 3 * statSync(source).size + FREE_SPACE_MARGIN_BYTES) return null;
    const before = state();
    if (before === null) return null;
    waited = true;
    try {
      if (!(yield* apart(() => runApart({ kind: 'copy', source, target: raw }), input, ctl))) break;
    } catch (e) {
      if (PosError.is(e)) throw e;
      break; // copie refusée par le système : l'instantané sur place dira pourquoi, s'il l'est aussi
    }
    if (input.isClosed?.()) throw cancelledError();
    if (state() === before) return raw;
    dropCopy(raw);
  }
  dropCopy(raw);
  if (waited) yield* settled(input, folders, ctl);
  return null;
}

/** Base compactée depuis la copie, par le programme à part, sinon sur place. */
function* compactedApart(raw: string, snapshot: string, held: HeldKey, input: CreateArchiveInput, ctl?: RunControl): Generator<unknown, void> {
  if (!(yield* apart(() => held.give((key) => runApart({ kind: 'compact', source: raw, target: snapshot, key })), input, ctl))) {
    rmSync(snapshot, { force: true });
    const db = held.open(raw, { readOnly: true });
    try {
      db.run('VACUUM INTO ?', snapshot);
    } finally {
      db.close();
    }
  }
  dropCopy(raw);
}

/** Archive en cours d'écriture, dans le dossier de travail placé à côté de la destination. */
const ARCHIVE_TEMP_NAME = 'archive.zip';

/**
 * Création d'une archive, en pas élémentaires (un par bloc de 256 Kio). Le premier pas — instantané de la base — est exécuté dès le
 * premier `next()`, avant toute reprise de la boucle d'événements, sauf pour une grosse base, copiée à part (`copiedApart`).
 */
function* createSteps(input: CreateArchiveInput, taken: TakenFolders, ctl?: RunControl): Generator<unknown, BackupInfo> {
  const destination = resolve(input.destination);
  const destDir = dirname(destination);
  if (!existsSync(destDir) || !statSync(destDir).isDirectory()) {
    throw new PosError('VALIDATION', 'Le dossier de destination de la sauvegarde est introuvable (support retiré ou lecteur réseau déconnecté ?).', { destination });
  }
  if (existsSync(destination) && !statSync(destination).isFile()) {
    throw new PosError('VALIDATION', 'Un dossier porte déjà ce nom : choisissez un autre nom de fichier.', { destination });
  }
  const now = input.now ?? new Date();
  // Restes d'une sauvegarde interrompue brutalement vers ce même dossier.
  cleanStaleTemps(destDir, CREATE_TEMP_PREFIX);
  let tmp = '';
  try {
    tmp = mkdtempSync(join(destDir, CREATE_TEMP_PREFIX));
    writeMarker(tmp, 'sauvegarde');
  } catch (e) {
    if (tmp !== '') finishTemp(tmp); // disque plein : le dossier est créé, sa marque non
    throw explain(e, 'Impossible d’écrire dans le dossier de destination de la sauvegarde', { destination });
  }
  const progress = (phase: string, doneBytes: number, totalBytes: number, currentEntry: string | null) =>
    ctl?.onProgress?.({ phase, doneBytes, totalBytes, currentEntry });
  try {
    // 1. Instantané cohérent de la base, contrôlé.
    progress('Instantané de la base', 0, 0, DB_ENTRY);
    const snapshot = join(tmp, DB_ENTRY);
    input.requireRoom?.(statSync(workspacePaths(input.directory).db).size);
    // Grosse base : copiée à part, puis compactée et contrôlée à part (D-1120). Ce qui suit se lit au même instant que la copie.
    const copied = yield* copiedApart(input, tmp, taken, ctl);
    const folders = taken.now; // celui de cet instantané
    if (copied === null) input.db.run('VACUUM INTO ?', snapshot);
    const held = input.db.holdKey();
    input.onSnapshot?.();
    const wsManifestRaw = readFileSync(workspacePaths(input.directory).manifest);
    // Fichier de clé de l'espace (D-315) : voyage avec la base, qu'il ouvre par le mot de passe de l'espace ; absent d'un espace en clair.
    // Fichier abîmé ou absent mais copie de secours lisible (F2, DATA-N15) : c'est elle qui part ; aucun exemplaire lisible : refus.
    const keyFileRaw = readKeyFileBytes(input.directory);
    // D-420 (DATA-N04) : un fichier que la base ne cite pas (copie interrompue par un arrêt brutal) ne part pas dans la sauvegarde.
    // Relevé sur la base vive dans le même pas synchrone que l'instantané : rien n'a pu l'écrire entre les deux. Jamais pour la
    // sauvegarde de sécurité d'avant une mise à jour (ancienne structure de la base : tout part, comme avant).
    const orphans = (input.pendingMigrations?.length ?? 0) > 0 ? new Set<string>() : orphanPaths(input.db, input.directory);
    // Dossiers de projet (D-485) : leurs fichiers entrent sous le chemin qu'ils auraient dans l'Espace de travail.
    const inFolders = new Set(folders?.files.map((f) => f.rel));
    const contents = keptContentsOf(input.db);
    // De même pour un contenu d'avant D-500 encore en clair dans le magasin, que plus rien ne cite.
    if ((input.pendingMigrations?.length ?? 0) === 0) for (const sha256 of contents?.clearNames() ?? []) if (contentUse(input.db, sha256) === 'free') orphans.add(keptName(sha256));
    const cited = contents === null ? [] : citedContents(input.db, contents);
    // Un contenu cité, chiffré ou en clair, est lu à travers le magasin : jamais une copie abîmée prise telle quelle.
    const documents = contents === null ? [] : storedDocuments(input.db);
    const throughStore = new Set([...cited.map(keptName), ...documents.map((d) => d.rel)]);
    const others: ArchivedFile[] = [
      ...listManagedFiles(input.directory, orphans).filter((f) => !inFolders.has(f.rel) && !throughStore.has(f.rel)).map((f) => fromDisk(f.rel, f.abs, statSync(f.abs))),
      ...(folders?.files.map((f) => (f.kept === undefined ? fromDisk(f.rel, f.abs, f) : fromKept(contents!, f.rel, f.kept, f))) ?? []),
    ];
    let meta: Record<string, string>;
    let migrations: { id: string; module: string }[];
    let summary: BackupSummary;
    let required: RequiredFile[];
    let sheet: BackupSheet | null;
    let leftOutNames: string[];
    let leftOut = input.leftOut ?? [];
    let trashed: { name: string; sha256: string }[];
    // Documents rangés dans le dossier partagé de l'entreprise (P4B) : sauvegardés par l'entreprise, non inclus ici.
    // Leurs chemins sont notés dans l'instantané (empreinte du manifeste) pour que la restauration sache ce qui manque.
    const sharedFolder = documentsFolderOf(input.db);
    let outside: string[] = [];
    if (copied !== null) yield* compactedApart(copied, snapshot, held, input, ctl);
    // Instantané d'une base chiffrée : chiffré avec la même clé (D-315), jamais en clair sur le disque.
    const marking = held.open(snapshot);
    try {
      // Dossiers de projet (D-485) : un projet restauré est rangé dans l'Espace de travail restauré. Sans cela, la copie et l'original se
      // serviraient du même dossier. Un dossier encore en place se reprend par « Retrouver le dossier… ».
      detachProjectFolders(marking, folders?.projects ?? [], now.toISOString());
      if (input.withoutLost) {
        // Effacée pour de bon entre deux reprises, une pièce n'est plus exigée : ni son nom ni son chemin ne partent dans la sauvegarde.
        const still = new Set(requiredFiles(marking).map(lostKey));
        leftOut = leftOut.filter((p) => still.has(lostKey(p)));
      }
      writeDeclaredLost(marking, ...leftOut.map(({ table, path, sha256, size }) => ({ table, path, sha256, size, declaredAt: now.toISOString(), by: 'backup' as const })));
      // Sans dossier réglé, une note héritée d'une restauration ne doit pas survivre : tout est dans l'archive.
      if (sharedFolder !== null) outside = [...new Set(requiredFiles(marking).filter((f) => f.path.startsWith(DOCUMENTS_FILES_PREFIX) && f.table.startsWith('document_') && !throughStore.has(f.path)).map((f) => f.path))].sort();
      if (outside.length > 0) {
        marking.run('INSERT OR REPLACE INTO workspace_meta (key, value) VALUES (?, ?)', EXCLUDED_DOCUMENTS_META, JSON.stringify(outside));
        progress(sharedDocumentsMessage(outside.length), 0, 0, null);
      } else {
        marking.run('DELETE FROM workspace_meta WHERE key = ?', EXCLUDED_DOCUMENTS_META);
      }
    } finally {
      marking.close();
    }
    const checked = worthApart(snapshot) && (yield* apart(() => held.give((key) => runApart({ kind: 'check', path: snapshot, key })), input, ctl));
    const snap = held.open(snapshot, { readOnly: true });
    try {
      if (!checked) {
        requireSoundDatabase(snap);
        requireDataIntegrity(snap, { fullJson: true });
      }
      required = requiredFiles(snap, new Set(outside));
      meta = readMeta(snap);
      migrations = readMigrations(snap);
      summary = summarize(snap, others.length);
      // Clé de secours notée dans la base que l'on sauvegarde, jamais celle du fichier de clé (D-489).
      sheet = sheetOfDatabase(snap, meta.id);
      leftOutNames = [...new Set(leftOut.map((p) => pieceLabel(labelOf(snap, p), p)))];
      trashed = tableExists(snap, 'trash_files') ? snap.all('SELECT file_name AS name, sha256 FROM trash_files ORDER BY file_name') : [];
    } finally {
      snap.close();
    }
    if (!keyFileRaw && !plainDatabase(workspacePaths(input.directory).db)) {
      throw new PosError('WORKSPACE_INVALID', 'Le fichier de clé de l’Espace de travail (project-os-key.json) est absent : une sauvegarde sans lui ne pourrait pas être restaurée. Fermez puis rouvrez l’Espace de travail pour le remettre, puis recommencez. Rien n’a été écrit.', { integrity: 'key_file' });
    }
    const keySecretRaw =
      input.encryption && keyFileRaw && input.workspaceKey
        ? Buffer.from(JSON.stringify({ keyId: input.workspaceKey.keyId, key: Buffer.from(input.workspaceKey.key).toString('hex') }), 'utf8')
        : null;
    const wsManifest = ManifestSchema.parse(JSON.parse(wsManifestRaw.toString('utf8')));
    yield;

    progress('Contrôle des fichiers gardés par l’application', 0, 0, null);
    const whole = new Set(folders?.files.flatMap((f) => f.kept ?? []));
    const kept = contents === null ? { files: [], damaged: [] } : yield* keptFiles(contents, cited, whole);
    const versions = contents === null ? { files: [], damaged: [], altered: [] } : yield* keptDocuments(contents, documents, required, new Set([...whole, ...kept.files.map((f) => f.sha256!)]));
    const damaged = [...new Set([...kept.damaged, ...versions.damaged])];
    const files: ArchivedFile[] = [...kept.files, ...versions.files, ...others];
    summary = { ...summary, files: files.length };
    // Dit avant d'écrire quoi que ce soit : ce qui manque se voit déjà.
    const there = new Set(files.map((f) => f.rel));
    const lost = [...versions.altered, ...required.filter((f) => !there.has(f.path) && !versions.altered.some((a) => a.path === f.path)).map((f): FileProblem => ({ ...f, problem: 'missing' }))];
    if (lost.length > 0) throw lostPiecesError(lost);
    // Pièce de la corbeille (D-1031) dont le contenu n'est plus bon : rien ne l'exige, la sauvegarde le dit seulement.
    leftOutNames.push(...new Set(trashed.filter((t) => !there.has(keptName(t.sha256))).map((t) => `${TRASHED_PIECE} « ${t.name} »`)));

    // 2. Archive en flux : manifeste de l'espace, base, fichiers, puis manifeste de sauvegarde.
    const dbSize = statSync(snapshot).size;
    // Contenus présents à plusieurs places (FSE-10) : écrits une fois. Jamais dans la copie d'avant une mise à jour : elle sert à revenir à
    // la version précédente du logiciel, qui ne lit que le format 1.
    const shared = input.reason === 'before-migration' ? new Map<string, { path: string; sha256: string }>() : yield* sharedContents(files.map((f) => ({ path: f.rel, source: f.source, size: f.size, sha256: f.sha256 })), (path) => progress('Recherche des contenus identiques', 0, 0, path));
    const own = files.filter((f) => !shared.has(f.rel));
    // Support FAT32 (FSE-12) : refus avant d'écrire quand la sauvegarde dépassera à coup sûr la taille d'un fichier qu'il accepte.
    yield* refuseTooBigForSupport(tmp, own);
    const total = wsManifestRaw.length + (keyFileRaw?.length ?? 0) + (keySecretRaw?.length ?? 0) + dbSize + own.reduce((n, f) => n + f.size, 0);
    input.requireRoom?.(total);
    let done = 0;
    const zipPath = join(tmp, ARCHIVE_TEMP_NAME);
    const entries: BackupEntry[] = [];
    // Chiffrement demandé : le ZIP part dans un puits POSENC — octets chiffrés seulement, dès le
    // temporaire. Sans chiffrement (archives héritées, instantanés internes), écriture directe.
    const enc = input.encryption
      ? new PosencEncryptor({ kind: 'posbackup', password: input.encryption.password, ...(input.encryption.keyId !== undefined ? { keyId: input.encryption.keyId } : {}), ...(sheet ? { sheet } : {}) })
      : null;
    const writer = new StreamZipWriter(zipPath, { ...(input.forceZip64 ? { forceZip64: true } : {}), ...(enc ? { sink: new PosencSink(zipPath, enc) } : {}) });
    try {
      const add = function* (path: string, source: EntrySource, mtime: Date) {
        const hash = createHash('sha256');
        const w = yield* (function* () {
          const gen = writer.add(path, source, mtime, (c) => hash.update(c));
          for (;;) {
            const r = gen.next();
            if (r.done) return r.value;
            done += r.value.bytes;
            progress('Copie et compression', done, total, path);
            yield;
          }
        })();
        entries.push({ path, size: w.size, sha256: hash.digest('hex') });
      };
      yield* add(WORKSPACE_MANIFEST_ENTRY, { kind: 'buffer', data: wsManifestRaw }, now);
      if (keyFileRaw) yield* add(KEY_FILE_ENTRY, { kind: 'buffer', data: keyFileRaw }, now);
      if (keySecretRaw) yield* add(KEY_SECRET_ENTRY, { kind: 'buffer', data: keySecretRaw }, now);
      yield* add(DB_ENTRY, { kind: 'file', path: snapshot, size: dbSize }, now);
      for (const f of own) yield* add(f.rel, f.source, f.mtime);
      const byPath = new Map(entries.map((e) => [e.path, e]));
      for (const f of files) {
        const source = shared.get(f.rel);
        if (source === undefined) continue;
        const written = byPath.get(source.path)!;
        if (written.sha256 === source.sha256) entries.push({ path: f.rel, size: written.size, sha256: written.sha256, sameAs: source.path });
        // L'autre a été modifié depuis la comparaison : celui-ci est écrit à part.
        else yield* add(f.rel, f.source, f.mtime);
      }
      const changed = fileInventoryProblems(required, new Map(entries.map((entry) => [entry.path, entry])));
      if (changed.length > 0) throw lostPiecesError(changed);
      const manifest: BackupManifest = {
        format: BACKUP_FORMAT,
        formatVersion: entries.some((e) => e.sameAs !== undefined) ? BACKUP_FORMAT_VERSION : BACKUP_BASE_FORMAT_VERSION,
        createdAt: now.toISOString(),
        createdBy: input.createdBy,
        appVersion: input.appVersion,
        reason: input.reason,
        workspace: {
          id: meta.id ?? wsManifest.id,
          name: meta.name ?? '',
          formatVersion: wsManifest.formatVersion,
          createdAt: meta.created_at ?? wsManifest.createdAt,
        },
        migrations,
        pendingMigrations: input.pendingMigrations ?? [],
        summary,
        ...(leftOutNames.length > 0 ? { leftOut: leftOutNames } : {}),
        ...(input.sourceDatabase !== undefined ? { sourceDatabase: input.sourceDatabase } : {}),
        entries,
      };
      yield* (function* () {
        const gen = writer.add(BACKUP_MANIFEST_ENTRY, { kind: 'buffer', data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') }, now);
        while (!gen.next().done) yield;
      })();
      writer.finish();

      // 3. Relecture sur le disque : répertoire central et octets compressés de chaque entrée.
      //    Chiffrée, l'archive est relue **en la déchiffrant** : la même chose que ce qu'une
      //    restauration fera (blocs authentifiés), jamais une comparaison du ZIP en clair absent.
      const reread = enc
        ? StreamZipReader.fromSource(zipPath, PosencReader.openSync(zipPath, { derivedKey: enc.derivedKey() }))
        : StreamZipReader.open(zipPath);
      try {
        if (reread.entries.length !== writer.written.length) throw new Error('relecture : nombre d’entrées incohérent');
        let checked = 0;
        const checkTotal = writer.written.reduce((n, w) => n + w.compressedSize, 0);
        for (let i = 0; i < writer.written.length; i++) {
          const w = writer.written[i]!;
          const r = reread.entries[i]!;
          if (r.name !== w.name || r.size !== w.size || r.compressedSize !== w.compressedSize || r.crc !== w.crc || r.dataOffset !== w.dataOffset) {
            throw new Error(`relecture : entrée ${w.name} incohérente`);
          }
          const h = createHash('sha256');
          for (const chunk of reread.rawChunks(r)) {
            h.update(chunk);
            checked += chunk.length;
            progress('Relecture de contrôle', checked, checkTotal, w.name);
            yield;
          }
          if (h.digest('hex') !== w.payloadSha256) throw new Error(`relecture : contenu écrit différent pour ${w.name} (support défaillant ?)`);
        }
      } finally {
        reread.close();
      }
      const published = input.publish ? input.publish(zipPath, destination) : (renameWithRetrySync(zipPath, destination), destination);
      input.onWritten?.({ all: new Set(manifest.entries.map((e) => e.path)), fromFolders: inFolders, damaged, leftOut });
      return toInfo(published, manifest, enc !== null);
    } finally {
      writer.close();
    }
  } catch (e) {
    const tooBig = !PosError.is(e) && stoppedAtSizeLimit(e, join(tmp, ARCHIVE_TEMP_NAME));
    throw explain(tooBig ? Object.assign(new Error(errMessage(e)), { code: 'EFBIG' }) : e, 'La sauvegarde n’a pas pu être créée', { destination });
  } finally {
    // Retrait refusé : la sauvegarde publiée n'est pas déclarée échouée.
    finishTemp(tmp);
  }
}

/** Pièces exigées absentes ou modifiées, toutes à la fois ; l'erreur dite est celle de la première. */
const lostPieces = new WeakMap<object, readonly FileProblem[]>();
function lostPiecesError(problems: readonly FileProblem[]): PosError {
  const e = fileProblemError(problems[0]!);
  lostPieces.set(e, problems);
  return e;
}

/** Un fichier modifié à sa place ne se voit qu'une fois lu : une reprise peut en trouver d'autres, chaque fois de nouveaux. */
const LEAVING_TRIES = 4;

/** `withoutLost` (D-1032) : la sauvegarde est reprise sans les pièces qui l'ont arrêtée. Rien n'a encore été publié sous son nom. */
async function runLeavingLost(input: CreateArchiveInput, folders: TakenFolders, ctl?: RunControl): Promise<BackupInfo> {
  let leftOut = input.leftOut ?? [];
  for (let n = 1; ; n++) {
    try {
      return await runAsync(createSteps({ ...input, leftOut }, folders, ctl), ctl);
    } catch (e) {
      const lost = typeof e === 'object' && e !== null ? lostPieces.get(e) : undefined;
      if (!input.withoutLost || lost === undefined || n === LEAVING_TRIES || ctl?.signal?.aborted || input.isClosed?.()) throw e;
      leftOut = [...leftOut, ...lost];
      // La reprise fait un nouvel instantané : le relevé des dossiers de projet doit encore le décrire (D-1120).
      await runAsync(settled(input, folders, ctl), ctl);
    }
  }
}

/** Création asynchrone : rend la main entre deux blocs (interface réactive) ; annulable. */
export async function createArchive(input: CreateArchiveInput, ctl?: RunControl): Promise<BackupInfo> {
  const access = projectFoldersOf(input.db);
  let workDir: string | null = null;
  const discard = () => (workDir === null ? undefined : finishTemp(workDir));
  let collecting: Promise<FolderBackup> | null = null;
  const delivered = async (info: BackupInfo): Promise<BackupInfo> => (input.deliver ? { ...info, path: await input.deliver(info) } : info);
  try {
    attachBackupControl(input.db, {
      signal: ctl?.signal,
      workDir: () => {
        if (workDir !== null) return workDir;
        // Copies de travail laissées par un arrêt brutal : des documents en clair, sur le disque du poste.
        cleanStaleTemps(tmpdir(), FOLDERS_TEMP_PREFIX);
        workDir = temporaryFolder(FOLDERS_TEMP_PREFIX);
        writeMarker(workDir, 'relevé des dossiers de projet');
        return workDir;
      },
      onProject: (name) => ctl?.onProgress?.({ phase: `Lecture du dossier du projet « ${name} »`, doneBytes: 0, totalBytes: 0, currentEntry: null }),
    });
    // `null` : aucun projet n'a son dossier, l'instantané se fait sans attendre, comme toujours.
    collecting = access?.backup() ?? null;
    // Un dossier muet retient son appel : une annulation, ou la fermeture, n'attend pas qu'il revienne.
    const first = collecting === null ? null : await unlessAborted(collecting, ctl?.signal, input.isClosed ?? (() => false));
    const folders: TakenFolders = {
      now: first,
      retake: () => {
        collecting = access?.backup() ?? null;
        return collecting?.then((taken) => (folders.now = taken)) ?? null;
      },
    };
    const written = await runLeavingLost(input, folders, ctl);
    const projects = folders.now?.projects;
    const info = await delivered(projects === undefined ? written : { ...written, projectFolders: projects });
    await input.settled?.();
    if (projects !== undefined) access?.backupDone(projects);
    return info;
  } finally {
    if (collecting === null) discard();
    else void collecting.then((folders) => folders.dispose()).catch(() => undefined).finally(discard);
  }
}

const FOLDERS_TEMP_PREFIX = 'project-os-dossiers-';

/** Rend `work`, ou l'annulation dès qu'elle est demandée ou que l'Espace de travail est fermé. */
async function unlessAborted<T>(work: Promise<T>, signal: AbortSignal | undefined, isClosed: () => boolean): Promise<T> {
  work.catch(() => undefined);
  let timer: NodeJS.Timeout | undefined;
  const stopped = new Promise<never>((_, fail) => {
    const check = () => (signal?.aborted || isClosed() ? fail(cancelledError()) : undefined);
    check();
    timer = setInterval(check, STOP_CHECK_MS);
  });
  try {
    return await Promise.race([work, stopped]);
  } finally {
    clearInterval(timer);
  }
}
/** Un dossier muet retient son appel jusqu'à trente secondes : l'arrêt demandé est vu bien avant. */
const STOP_CHECK_MS = 100;

export function toInfo(path: string, m: BackupManifest, encrypted = false): BackupInfo {
  return {
    path,
    size: statSync(path).size,
    encrypted,
    createdAt: m.createdAt,
    createdBy: m.createdBy,
    appVersion: m.appVersion,
    reason: m.reason,
    workspace: { id: m.workspace.id, name: m.workspace.name, createdAt: m.workspace.createdAt },
    migrations: m.migrations.map((x) => x.id),
    pendingMigrations: m.pendingMigrations,
    summary: m.summary,
    ...(m.leftOut !== undefined && m.leftOut.length > 0 ? { leftOut: m.leftOut } : {}),
  };
}

/* ------------------------------------------------------------------ Vérification */

export interface VerifyOptions {
  /** Migrations connues du logiciel. */
  known: string[];
  /** Dossier de travail temporaire (la base y est extraite pour contrôle). */
  workDir: string;
  /** Si fourni, toutes les entrées (sauf le manifeste de sauvegarde) y sont extraites. */
  extractTo?: string;
  /**
   * Modules installés (migrations) : fournis, le schéma de la base est confronté au catalogue attendu
   * dérivé des migrations (CH-80, constat D-2) ; absents, ce contrôle n'est pas mené.
   */
  modules?: readonly MigrationsModule[];
  ctl?: RunControl | undefined;
  /** Mot de passe saisi, clé de secours ou clé du coffre ; sert seulement pour un fichier chiffré (ignoré sinon). */
  decrypt?: PosencKeySource | undefined;
  /**
   * Dossier des documents réglé sur ce poste pour un espace (P4B). Restauration (`extractTo`) d'une sauvegarde dont des
   * documents sont dans le dossier partagé : refusée sans ce réglage (absent = aucun réglage).
   */
  documentsFolderOf?: ((workspaceId: string) => string | null) | undefined;
  /**
   * Clé de la base d'une sauvegarde chiffrée (D-315), à partir de son fichier de clé : clé gardée sur ce poste, ou ouverte
   * par le mot de passe de l'espace saisi ; lève `WORKSPACE_KEY_NEEDED` si aucune ne convient. Absente : une sauvegarde chiffrée
   * est refusée (mot de passe de l'espace demandé).
   */
  dbKey?: ((file: WorkspaceKeyFile, archived: Uint8Array | undefined) => Uint8Array) | undefined;
}

export interface VerifiedArchive {
  manifest: BackupManifest;
  /** Vrai pour une enveloppe POSENC ; faux pour une archive ZIP héritée en clair. */
  encrypted: boolean;
  migrationsToApply: string[];
  checks: string[];
  /** Documents du dossier partagé de l'entreprise, non inclus dans l'archive (P4B). */
  sharedDocuments: number;
  /** Clé de la base (sauvegarde d'un espace chiffré) ; absente pour une sauvegarde faite avant le chiffrement. */
  dbKey?: Uint8Array;
}

/**
 * Ouvre une archive de sauvegarde quel que soit son enveloppe : POSENC (`peekPosencHeader`, mot de
 * passe, clé de secours ou `keyId` résolu via le coffre — sinon erreur dédiée) ou ZIP hérité en clair (`PK…`,
 * toujours accepté). Le mot de passe fourni pour une archive en clair est ignoré.
 */
export async function openArchiveSource(path: string, decrypt?: PosencKeySource): Promise<{ reader: StreamZipReader; encrypted: boolean }> {
  let posenc;
  try {
    posenc = peekPosencHeader(path);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Le fichier de sauvegarde est introuvable ou illisible.', { path, message: e instanceof Error ? e.message : String(e) });
  }
  if (posenc === null) {
    // Un fichier en clair ne prouve rien à qui a recopié sa feuille : n'importe qui peut le fabriquer.
    if (decrypt?.recovery) throw new PosError('VALIDATION', 'Ce fichier n’est pas chiffré : la clé de secours ne sert pas à l’ouvrir. Vérifiez que c’est bien votre sauvegarde. Rien n’a été lu.', { sheetRefused: 'plain' });
    return { reader: StreamZipReader.open(path), encrypted: false };
  }
  // Seul le genre « sauvegarde » s'ouvre ici, refusé avant toute dérivation et quel que soit le mot de passe (revue
  // indépendante du 2026-10-15) : sinon `backup.inspect` sur un coffre `.posvault` distinguait mot de passe juste
  // (« fin d'archive introuvable ») et faux, sans la temporisation de `vault.unlock` (CH-95).
  if (posenc.kind !== 'posbackup') throw new PosError('VALIDATION', posenc.kind === 'dossier' ? 'Ce fichier est l’archive d’un projet, pas une sauvegarde : ouvrez-le par « Ouvrir une archive de projet… ». Rien n’a été lu.' : 'Ce fichier chiffré n’est pas une sauvegarde Project OS (coffre, export ou journal chiffré) : rien n’a été lu.', { path, kind: posenc.kind });
  const source = await PosencReader.open(path, decrypt);
  return { reader: StreamZipReader.fromSource(path, source), encrypted: true };
}

/**
 * Borne de produit absolue du total des octets utiles **déclarés** d'une sauvegarde (CH-80 / SEC-01,
 * constat D-3) : 256 Gio, très au-delà de tout espace réel, refuse une bombe de décompression avant
 * toute extraction — le répertoire central d'une archive peut annoncer des centaines de gigaoctets
 * nuls ; le contrôle d'espace disque ne suffit pas (illisible sur certains postes, contournable par
 * déclaration partielle). Documentée dans `docs/CONTRACTS.md`-adjacent CH-80.
 */
export const BACKUP_MAX_TOTAL_BYTES = 256 * 1024 * 1024 * 1024;

const invalid = (message: string, details?: unknown) => new PosError('WORKSPACE_INVALID', message, details);

/** Lit le manifeste de sauvegarde seul (liste des sauvegardes automatiques) ; ne contrôle pas le contenu. */
export async function readArchiveManifest(path: string, decrypt?: PosencKeySource): Promise<BackupManifest> {
  const opened = await openArchiveSource(path, decrypt);
  try {
    return await readManifestEntry(opened.reader);
  } finally {
    opened.reader.close();
  }
}

export async function readManifestEntry(reader: StreamZipReader): Promise<BackupManifest> {
  const entry = reader.find(BACKUP_MANIFEST_ENTRY);
  if (!entry) throw invalid('Ce fichier n’est pas une sauvegarde Project OS (manifeste de sauvegarde absent).');
  let raw: unknown;
  try {
    raw = JSON.parse((await reader.readSmall(entry)).toString('utf8'));
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw invalid('Le manifeste de la sauvegarde est illisible.');
  }
  const parsed = parseBackupManifest(raw);
  if (!parsed.ok) throw new PosError(parsed.reason === 'too-new' ? 'WORKSPACE_TOO_NEW' : 'WORKSPACE_INVALID', parsed.message);
  return parsed.manifest;
}

/** Contrôles de structure faisables sans rien extraire : chemins, doublons, liste et tailles des entrées. */
function checkStructure(reader: StreamZipReader, manifest: BackupManifest): StreamZipEntry[] {
  const seen = new Set<string>();
  const content: StreamZipEntry[] = [];
  for (const entry of reader.entries) {
    if (entry.name === BACKUP_MANIFEST_ENTRY) continue;
    if (!isSafeEntryPath(entry.name)) throw invalid(`La sauvegarde contient un chemin non autorisé : ${entry.name}.`, { path: entry.name });
    // Noms comparés sans tenir compte de la casse : deux entrées « a » et « A » se chevaucheraient sous Windows.
    const folded = entry.name.toLowerCase();
    if (seen.has(folded)) throw invalid(`La sauvegarde contient deux fois le même élément : ${entry.name}.`, { path: entry.name });
    seen.add(folded);
    content.push(entry);
  }
  // Renvois à un contenu déjà présent (version 2) : mêmes règles de chemin que les entrées, ils seront écrits par la restauration.
  for (const { path } of manifest.entries.filter((e) => e.sameAs !== undefined)) {
    if (!isSafeEntryPath(path)) throw invalid(`La sauvegarde contient un chemin non autorisé : ${path}.`, { path });
    if (seen.has(path.toLowerCase())) throw invalid(`La sauvegarde contient deux fois le même élément : ${path}.`, { path });
    seen.add(path.toLowerCase());
  }
  const declared = new Map(manifest.entries.map((e) => [e.path, e]));
  const structural = compareEntries(
    writtenEntries(manifest),
    content.map((e) => ({ path: e.name, size: e.size, sha256: declared.get(e.name)?.sha256 ?? '0'.repeat(64) })),
  );
  if (structural.length > 0) throw invalid(`La sauvegarde a été modifiée ou est endommagée : ${structural[0]!.message}`, { issues: structural });
  return content;
}

export async function verifyArchive(path: string, opts: VerifyOptions): Promise<VerifiedArchive> {
  const opened = await openArchiveSource(path, opts.decrypt);
  try {
    return await verifyArchiveContent(opened.reader, opened.encrypted, opts);
  } finally {
    opened.reader.close();
  }
}

const damagedBackup = (e: unknown) => invalid('La base de données contenue dans la sauvegarde est endommagée.', { message: errMessage(e) });

/** Contrôle complet d'une grosse base, à part (D-1120) ; `false` : à faire sur place. */
async function soundApart(path: string, key: Uint8Array | null, ctl: RunControl | undefined): Promise<boolean> {
  if (!worthApart(path)) return false;
  const run = runApart({ kind: 'check', path, key });
  try {
    await unlessAborted(run.done, ctl?.signal, () => false);
    return true;
  } catch (e) {
    if (e instanceof ApartUnavailable) return false;
    throw PosError.is(e) ? e : damagedBackup(e);
  } finally {
    await run.stop();
  }
}

async function verifyArchiveContent(reader: StreamZipReader, encrypted: boolean, opts: VerifyOptions): Promise<VerifiedArchive> {
  const ctl = opts.ctl;
  const checks: string[] = [];
  checks.push(encrypted ? 'Archive chiffrée.' : 'Archive non chiffrée (format ZIP hérité) — acceptée pour compatibilité.');
  const manifest = await readManifestEntry(reader);
  checks.push(`Format de sauvegarde reconnu (project-os/backup v${manifest.formatVersion}).`);
  const content = checkStructure(reader, manifest);
  checks.push(`Structure conforme au manifeste (${manifest.entries.length} éléments).`);

  // Taille une fois restaurée : un contenu partagé y reprend chacune de ses places.
  const total = manifest.entries.reduce((n, e) => n + e.size, 0);
  // Borne de produit absolue (constat D-3) : refus **avant** toute extraction, y compris sans `extractTo`.
  if (total > BACKUP_MAX_TOTAL_BYTES) {
    throw new PosError(
      'VALIDATION',
      `La sauvegarde déclare ${formatSize(total)} d’octets utiles, au-delà de la taille maximale admise (${formatSize(BACKUP_MAX_TOTAL_BYTES)}) : restauration refusée, rien n’a été extrait.`,
      { total, max: BACKUP_MAX_TOTAL_BYTES },
    );
  }
  if (opts.extractTo) {
    // Nom réservé par Windows (espace venu de macOS ou Linux) : restauration refusée sur ce poste avant toute écriture.
    const unwritable = unwritableEntries(manifest.entries.map((e) => e.path), process.platform);
    if (unwritable.length > 0) {
      throw new PosError(
        'VALIDATION',
        `Cette sauvegarde contient ${unwritable.length === 1 ? 'un fichier dont le nom est réservé' : `${unwritable.length} fichiers dont le nom est réservé`} par Windows (${unwritable.slice(0, 3).join(', ')}${unwritable.length > 3 ? '…' : ''}) : elle ne peut pas être restaurée sur ce poste. Rien n’a été modifié. La sauvegarde reste intacte et restaurable sur un poste macOS ou Linux ; ne renommez pas ces fichiers à la main : l’Espace de travail y fait référence.`,
        { paths: unwritable },
      );
    }
    const free = freeSpace(opts.extractTo);
    if (free === null) {
      // Espace disponible illisible (constat D-3) : choix explicite, jamais silencieux — l'extraction
      // est tentée ; chaque écriture reste bornée par sa taille déclarée et la borne ci-dessus.
      checks.push('Espace disque disponible illisible : restauration tentée sans contrôle de place.');
    } else if (free < total + FREE_SPACE_MARGIN_BYTES) {
      throw new PosError('VALIDATION', `Espace disque insuffisant pour restaurer : ${formatSize(total)} nécessaires, ${formatSize(free)} disponibles.`, {
        required: total,
        available: free,
      });
    }
  }

  // Extraction en flux, empreintes SHA-256 calculées au passage.
  const dbPath = opts.extractTo ? join(opts.extractTo, DB_ENTRY) : join(opts.workDir, `controle-${DB_ENTRY}`);
  const actual: BackupEntry[] = [];
  let wsManifestRaw: Buffer | null = null;
  let keyFileRaw: Buffer | null = null;
  let keySecretRaw: Buffer | null = null;
  let done = 0;
  // `files/` en 0o755 avant toute entrée, quel que soit l'ordre de l'archive (revue MC52-CO-1) : sous un umask permissif,
  // une entrée ordinaire rangée avant le magasin (`files/-x`, `files/.DS_Store`…) le créerait inscriptible par tous, et le
  // magasin des contenus refuserait alors toutes ses opérations.
  if (opts.extractTo) mkdirSync(join(opts.extractTo, FILES_DIR), { recursive: true, mode: 0o755 });
  for (const entry of content) {
    throwIfAborted(ctl);
    const hash = createHash('sha256');
    let target: string | null = null;
    // Magasin des contenus (C5) : dossier en 0o700 et contenus en 0o400, comme le magasin de K les crée, quel que soit
    // l'umask (revue MC51-K-10) ; tout autre fichier suit l'umask du poste.
    const inStore = !!opts.extractTo && entry.name.startsWith(`${CONTENTS_DIR}/`);
    // La clé de la base portée par une sauvegarde chiffrée n'est jamais écrite sur le disque (D-315) : lue en mémoire seulement.
    if (opts.extractTo && entry.name !== KEY_SECRET_ENTRY) {
      target = join(opts.extractTo, ...entry.name.split('/'));
      // Le manifeste de l'espace est écrit sous un nom provisoire : renommé en tout dernier.
      if (entry.name === WORKSPACE_MANIFEST_ENTRY) target += PARTIAL_SUFFIX;
      mkdirSync(dirname(target), inStore ? { recursive: true, mode: 0o700 } : { recursive: true });
    } else if (entry.name === DB_ENTRY) {
      target = dbPath;
    }
    const keep = entry.name === WORKSPACE_MANIFEST_ENTRY || entry.name === KEY_FILE_ENTRY || entry.name === KEY_SECRET_ENTRY ? ([] as Buffer[]) : null;
    const fh = target ? await openAsync(target, 'wx', inStore ? 0o400 : 0o666) : null;
    try {
      await reader.readEntry(
        entry,
        async (chunk) => {
          hash.update(chunk);
          keep?.push(Buffer.from(chunk));
          if (fh) await fh.write(chunk);
          done += chunk.length;
          ctl?.onProgress?.({ phase: opts.extractTo ? 'Extraction et contrôle' : 'Contrôle des empreintes', doneBytes: done, totalBytes: total, currentEntry: entry.name });
          throwIfAborted(ctl);
        },
      );
      if (fh) await fh.sync();
    } finally {
      await fh?.close();
    }
    if (keep && entry.name === KEY_FILE_ENTRY) keyFileRaw = Buffer.concat(keep);
    else if (keep && entry.name === KEY_SECRET_ENTRY) keySecretRaw = Buffer.concat(keep);
    else if (keep) wsManifestRaw = Buffer.concat(keep);
    actual.push({ path: entry.name, size: entry.size, sha256: hash.digest('hex') });
  }
  // Contenus partagés (version 2) : recopiés à chacune de leurs places, l'empreinte recalculée sur ce qui est copié.
  const extracted = new Map(actual.map((e) => [e.path, e]));
  for (const e of manifest.entries) {
    if (e.sameAs === undefined) continue;
    const source = extracted.get(e.sameAs)!;
    if (!opts.extractTo) {
      actual.push({ ...source, path: e.path });
      continue;
    }
    actual.push(
      await copyShared(opts.extractTo, e.sameAs, e.path, (bytes) => {
        done += bytes;
        ctl?.onProgress?.({ phase: 'Extraction et contrôle', doneBytes: done, totalBytes: total, currentEntry: e.path });
        throwIfAborted(ctl);
      }),
    );
  }
  const issues = compareEntries(manifest.entries, actual);
  if (issues.length > 0) {
    throw invalid(`La sauvegarde a été modifiée ou est endommagée : ${issues[0]!.message}`, { issues });
  }
  checks.push(`Empreintes des fichiers conformes (${actual.length} éléments).`);

  // Manifeste de l'espace.
  let wsManifest;
  try {
    wsManifest = ManifestSchema.parse(JSON.parse(wsManifestRaw?.toString('utf8') ?? ''));
  } catch {
    throw invalid('Le manifeste de l’Espace de travail contenu dans la sauvegarde n’est pas reconnu.');
  }
  if (wsManifest.formatVersion > WORKSPACE_FORMAT_VERSION) {
    throw new PosError('WORKSPACE_TOO_NEW', 'Cette sauvegarde contient un Espace de travail au format plus récent que ce logiciel. Mettez le logiciel à jour pour la restaurer.');
  }
  if (wsManifest.id !== manifest.workspace.id) throw invalid('Le manifeste de l’Espace de travail ne correspond pas à la sauvegarde.');

  // Clé de la base (D-315) : résolue hors du contrôle de lecture, pour que la demande du mot de passe de l'espace arrive telle quelle.
  let dbKey: Uint8Array | undefined;
  if (keyFileRaw) {
    const keyFile = parseKeyFile(keyFileRaw, 'sauvegarde');
    if (!opts.dbKey) throw new PosError('WORKSPACE_KEY_NEEDED', 'Cette sauvegarde est chiffrée : saisissez le mot de passe de l’Espace de travail pour la lire.', { wrongPassword: false, passwordSet: keyFile.password !== null });
    // Clé portée par l'archive : admise seulement dans une archive chiffrée (déjà ouverte par son mot de passe) et pour ce fichier de clé.
    let archived: Uint8Array | undefined;
    if (keySecretRaw && encrypted) {
      try {
        const parsed = JSON.parse(keySecretRaw.toString('utf8')) as { keyId?: unknown; key?: unknown };
        if (parsed.keyId === keyFile.keyId && typeof parsed.key === 'string' && /^[0-9a-f]{64}$/.test(parsed.key)) archived = Buffer.from(parsed.key, 'hex');
      } catch {
        /* entrée illisible : ignorée, la clé est cherchée ailleurs */
      }
    }
    // Archive en clair : la feuille n'y sert pas, le refus ne la propose donc pas.
    dbKey = opts.dbKey(encrypted ? keyFile : withRecovery(keyFile, null), archived);
    checks.push('Base chiffrée, clé de l’Espace de travail reconnue.');
  }
  // Base : intégrité, identité, migrations, résumé.
  let db: SqliteDb;
  try {
    db = new SqliteDb(dbPath, { readOnly: true, ...(dbKey ? { key: dbKey } : {}) });
  } catch (e) {
    throw invalid('La base de données contenue dans la sauvegarde est illisible.', { message: errMessage(e) });
  }
  let migrationsToApply: string[] = [];
  let sharedDocuments = 0;
  try {
    if (!(await soundApart(dbPath, dbKey ?? null, ctl))) {
      try {
        requireSoundDatabase(db);
      } catch (e) {
        throw damagedBackup(e);
      }
      requireDataIntegrity(db, { fullJson: true });
    }
    checks.push('Base de données intègre.');
    const shared = excludedDocuments(db);
    sharedDocuments = shared.length;
    if (shared.length > 0 && opts.extractTo && !opts.documentsFolderOf?.(manifest.workspace.id)) {
      throw new PosError(
        'VALIDATION',
        `Cette sauvegarde ne contient pas ${shared.length} document${shared.length > 1 ? 's' : ''} : ${shared.length > 1 ? 'ils sont rangés' : 'il est rangé'} dans le « Dossier des documents » partagé de l’entreprise. Réglez d’abord le « Dossier des documents » de cet Espace de travail sur ce poste, puis recommencez la restauration. Rien n’a été restauré.`,
        { documents: shared.length, setting: 'Dossier des documents' },
      );
    }
    requireFileInventory(requiredFiles(db, new Set(shared)), new Map(actual.map((entry) => [entry.path, entry])));
    checks.push('Clés étrangères, JSON du noyau et fichiers locaux conservés cohérents avec la base.');
    if (shared.length > 0) checks.push(`${sharedDocumentsMessage(shared.length)}. La restauration demande que ce poste ait réglé le « Dossier des documents ».`);
    const meta = readMeta(db);
    if (meta.id !== manifest.workspace.id) throw invalid('La base de données ne correspond pas à l’Espace de travail décrit par la sauvegarde.');
    const applied = readMigrations(db).map((m) => m.id);
    if (applied.join('\n') !== manifest.migrations.map((m) => m.id).join('\n')) {
      throw invalid('Les migrations de la base ne correspondent pas au manifeste de la sauvegarde.');
    }
    const compat = migrationCompatibility(applied, opts.known);
    if (compat.unknown.length > 0) {
      throw new PosError(
        'WORKSPACE_TOO_NEW',
        'Cette sauvegarde provient d’une version plus récente du logiciel (migrations inconnues). Mettez le logiciel à jour pour la restaurer.',
        { unknownMigrations: compat.unknown },
      );
    }
    migrationsToApply = compat.pending;
    checks.push(
      compat.pending.length > 0
        ? `Compatible : ${compat.pending.length > 1 ? `${compat.pending.length} mises à jour de structure seront appliquées` : '1 mise à jour de structure sera appliquée'} à l’ouverture.`
        : 'Compatible avec cette version du logiciel.',
    );
    // Objets de schéma (CH-80, constat D-2) : catalogue dérivé des migrations déclarées appliquées —
    // objet inattendu, corps modifié ou attendu absent : refus, avant que l'espace ne soit servi.
    if (opts.modules) checks.push(requireExpectedSchema(db, expectedSchemaObjects(opts.modules, applied)));
    const summary = summarize(db, manifest.entries.filter((e) => e.path.startsWith(FILES_PREFIX)).length);
    if (JSON.stringify(summary) !== JSON.stringify(manifest.summary)) {
      throw invalid('Le contenu de la base ne correspond pas au résumé de la sauvegarde.', { expected: manifest.summary, actual: summary });
    }
    checks.push('Contenu conforme au résumé de la sauvegarde.');
  } finally {
    db.close();
  }
  return { manifest, encrypted, migrationsToApply, checks, sharedDocuments, ...(dbKey ? { dbKey } : {}) };
}

/** Vérification complète sans rien modifier (extraction de contrôle de la base dans le dossier temporaire du système). */
export async function inspectArchive(
  path: string,
  known: string[],
  modules?: readonly MigrationsModule[],
  ctl?: RunControl,
  decrypt?: PosencKeySource,
  dbKey?: (file: WorkspaceKeyFile, archived: Uint8Array | undefined) => Uint8Array,
): Promise<VerifiedArchive> {
  cleanStaleTemps(tmpdir(), 'pos-controle-');
  const work = temporaryFolder('pos-controle-');
  writeMarker(work, 'vérification');
  try {
    return await verifyArchive(resolve(path), { known, workDir: work, modules, ctl, dbKey, decrypt });
  } catch (e) {
    throw explain(e, 'La vérification n’a pas pu être menée', { path });
  } finally {
    finishTemp(work);
  }
}

/* ------------------------------------------------------------------ Restauration */

/** Restauration comme copie (R-14, écart EC-35). */
export interface RestoreCopy {
  /** Nom de la copie ; par défaut « <nom de l'espace sauvegardé> (copie) ». */
  name?: string | undefined;
  /** Auteur et date inscrits au journal de la copie. */
  actor: Actor;
  at: Date;
}

export interface RestoredArchive {
  directory: string;
  manifest: BackupManifest;
  /** Identité de l'espace restauré (nouvelle pour une copie). */
  workspace: { id: string; name: string };
  copiedFrom: { id: string; name: string } | null;
  /** Diagnostic des pièces du dossier partagé (x-b1, EXT-B1), calculé une fois avant la publication de l'espace. */
  documents: RestoredDocumentsDiagnostic;
  /** Clé de la base restaurée (D-315) ; absente pour une sauvegarde faite avant le chiffrement. */
  dbKey?: Uint8Array;
}

export const copyName = (name: string) => `${name} (copie)`.slice(0, 120);

/**
 * Donne une nouvelle identité à l'espace extrait dans `staging` (base et manifeste provisoire), dans une transaction,
 * et inscrit la restauration comme copie au journal de la copie (table `events`, inchangée depuis `core.0001` : la
 * copie d'un espace sauvegardé par une version antérieure reçoit la même inscription). Les événements antérieurs
 * sont conservés tels quels.
 */
function makeCopy(staging: string, path: string, manifest: BackupManifest, copy: RestoreCopy, dbKey: Uint8Array | undefined): { id: string; name: string } {
  const id = newId();
  const name = (copy.name?.trim() || copyName(manifest.workspace.name)).slice(0, 120);
  const db = new SqliteDb(join(staging, DB_ENTRY), dbKey ? { key: dbKey } : {});
  try {
    db.transaction(() => {
      const set = (key: string, value: string) =>
        db.run(`INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, key, value);
      set('id', id);
      set('name', name);
      const before = lastEventSeq(db);
      db.run(
        `INSERT INTO events (id, at, actor_id, actor_name, project_id, entity_kind, entity_id, action, changes, data, correlation_id)
         VALUES (?, ?, ?, ?, NULL, 'workspace', ?, 'backup.restored_as_copy', ?, ?, NULL)`,
        newId(),
        copy.at.toISOString(),
        copy.actor.id,
        copy.actor.name,
        id,
        JSON.stringify([
          { field: 'id', before: manifest.workspace.id, after: id },
          { field: 'name', before: manifest.workspace.name, after: name },
        ]),
        JSON.stringify({
          source: { id: manifest.workspace.id, name: manifest.workspace.name },
          backup: { fileName: basename(path), createdAt: manifest.createdAt, reason: manifest.reason },
        }),
      );
      // Trace de la copie chaînée au Journal (D-397) ; base d'avant `core.0022_event_chain` : chaînée à sa mise à jour.
      extendEventChain(db, before);
    });
  } finally {
    db.close();
  }
  const partial = join(staging, WORKSPACE_MANIFEST_ENTRY + PARTIAL_SUFFIX);
  const wsManifest = JSON.parse(readFileSync(partial, 'utf8')) as Record<string, unknown>;
  writeFileSync(partial, JSON.stringify({ ...wsManifest, id }, null, 2), 'utf8');
  return { id, name };
}

export async function restoreArchive(
  path: string,
  directoryInput: string,
  known: string[],
  modules?: readonly MigrationsModule[],
  ctl?: RunControl,
  copy?: RestoreCopy,
  decrypt?: PosencKeySource,
  documentsFolderOf?: (workspaceId: string) => string | null,
  dbKey?: (file: WorkspaceKeyFile, archived: Uint8Array | undefined) => Uint8Array,
): Promise<RestoredArchive> {
  const target = resolve(directoryInput);
  if (existsSync(target)) {
    if (!statSync(target).isDirectory()) throw new PosError('WORKSPACE_EXISTS', 'Un fichier porte déjà ce nom : choisissez un dossier vide ou un nouveau dossier.', { directory: target });
    if (readdirSync(target).length > 0) {
      throw new PosError(
        'WORKSPACE_EXISTS',
        'Le dossier choisi n’est pas vide. Une restauration n’écrase jamais un Espace de travail ou des fichiers existants : choisissez un dossier vide ou un nouveau dossier.',
        { directory: target },
      );
    }
  }
  const parent = dirname(target);
  let createdRoot: string | undefined;
  let staging: string | null = null;
  let marked: string | null = null;
  try {
    createdRoot = mkdirSync(parent, { recursive: true });
    // Restes d'une restauration interrompue brutalement vers la même cible.
    cleanStaleTemps(parent, restoreTempPrefix(target), { legacyWithoutMarker: true });
    staging = mkdtempSync(join(parent, restoreTempPrefix(target)));
    writeMarker(staging, 'restauration');
    marked = staging;
    const verified = await verifyArchive(resolve(path), {
      known,
      workDir: staging,
      extractTo: staging,
      modules,
      ctl,
      decrypt,
      documentsFolderOf,
      dbKey,
    });
    throwIfAborted(ctl);
    const { manifest } = verified;
    if (copy && verified.sharedDocuments > 0) {
      throw new PosError('VALIDATION', 'Cette sauvegarde ne contient pas les documents rangés dans le « Dossier des documents » partagé de l’entreprise : une copie (nouvel Espace de travail) ne peut pas les retrouver. Restaurez sans créer de copie. Rien n’a été restauré.', { documents: verified.sharedDocuments });
    }
    let workspace = { id: manifest.workspace.id, name: manifest.workspace.name };
    if (copy) {
      ctl?.onProgress?.({ phase: 'Création de la copie', doneBytes: 0, totalBytes: 0, currentEntry: null });
      workspace = makeCopy(staging, path, manifest, copy, verified.dbKey);
      throwIfAborted(ctl);
    }
    // Diagnostic des pièces (x-b1, EXT-B1) : informatif, calculé avant le manifeste et le renommage final — une annulation
    // pendant la lecture des pièces annule toute la restauration, sans rien laisser. Une pièce illisible est « non vérifiée ».
    let documents: RestoredDocumentsDiagnostic;
    const preparedDb = new SqliteDb(join(staging, DB_ENTRY), { readOnly: true, ...(verified.dbKey ? { key: verified.dbKey } : {}) });
    try {
      const excluded = excludedDocuments(preparedDb);
      const folder = excluded.length > 0 ? (documentsFolderOf?.(manifest.workspace.id) ?? null) : null;
      documents = await diagnoseSharedDocuments(preparedDb, staging, excluded, folder, {
        onProgress: (doneBytes, totalBytes) => ctl?.onProgress?.({ phase: DIAGNOSTIC_PHASE, doneBytes, totalBytes, currentEntry: null }),
        checkAborted: () => throwIfAborted(ctl),
        pause: yieldToLoop,
        signal: ctl?.signal,
      });
    } finally {
      preparedDb.close();
    }
    if (decrypt?.recovery && verified.dbKey) ensureOpensWithSheet(staging, workspace.id, verified.dbKey, decrypt.recovery);
    mkdirSync(join(staging, FILES_DIR), { recursive: true, mode: 0o755 });
    rmSync(join(staging, MARKER_FILE), { force: true });
    // Le dossier ne devient un espace qu'à cet instant : le manifeste est écrit en dernier.
    await renameWithRetry(join(staging, WORKSPACE_MANIFEST_ENTRY + PARTIAL_SUFFIX), join(staging, WORKSPACE_MANIFEST_ENTRY));
    if (existsSync(target)) rmdirSync(target); // dossier vide vérifié ci-dessus ; rmdir échoue s'il ne l'est plus
    await renameWithRetry(staging, target);
    staging = null;
    return { directory: target, manifest, workspace, copiedFrom: copy ? { id: manifest.workspace.id, name: manifest.workspace.name } : null, documents, ...(verified.dbKey ? { dbKey: verified.dbKey } : {}) };
  } catch (e) {
    // Préparation retirée par le contrat partagé, qui ne lève jamais (constat M1 de l'audit des retraits récursifs) :
    // après l'extraction, elle contient les contenus du magasin en 0o400. Constaté sous Windows (recette XLSB du
    // 2026-10-15) : le `rmSync` du processus principal d'Electron a levé EPERM sur un dossier de fichiers en lecture seule (cause déduite des sources, non exécutée : l'attribut lecture seule).
    // Déduit du code, non exécuté sous Windows : ce `rmSync` levait ici avant `explain`, masquait le refus d'origine
    // (empreinte, migrations, intégrité, annulation, renommage) et laissait la copie des données à côté de la cible ;
    // `removeWorkDirectory` (fs.promises.rm, reprises bornées des refus passagers) n'a pas ce défaut d'après les sources
    // de Node 24.21.0. Vérifié sous Linux en imitant ce refus : tests/integration/backup-restore-lecture-seule.test.ts.
    const left = staging !== null && !(await removeWorkDirectory(staging)).removed ? staging : null;
    // Dossiers créés par cet appel : retirés seulement si la préparation l'a été (sinon ils la contiennent), un à un et
    // seulement vides — la personne a pu y enregistrer un fichier pendant la restauration (`removeCreatedDirectories`).
    if (createdRoot && left === null) await removeCreatedDirectories(parent, createdRoot);
    const explained = explain(e, 'La restauration a échoué', { directory: target });
    const err = explained.code === 'INTERNAL' ? new PosError('INTERNAL', `${explained.message}. Aucun Espace de travail n’a été créé.`, explained.details) : explained;
    // Préparation retirée : erreur d'origine rendue telle quelle ; restée : expliquée de même, suivie de l'avertissement.
    throw left === null ? err : withLeftoverNotice(err, left);
  } finally {
    if (marked !== null) releaseTemp(marked);
  }
}

/**
 * Retrait des dossiers créés par une restauration annulée ou en échec (`mkdirSync` récursif : `createdRoot` et ses
 * descendants jusqu'à `deepest`, le parent de la cible), du plus profond au plus haut, un à un et seulement vides —
 * jamais récursif. Relecture croisée du 2026-10-16 (vérifié sous Linux avant correction) : ces dossiers étaient retirés
 * par un `rm` récursif de `createdRoot`, qui effaçait aussi un fichier enregistré par la personne dans ce dossier tout
 * juste apparu pendant l'extraction (plusieurs minutes possibles), alors que le message affirme « Aucun fichier partiel
 * n’a été conservé. ». Ici, un dossier qui n'est pas vide (ou qui résiste encore après les reprises) reste avec tout son
 * contenu et la remontée s'arrête : ceux qui le contiennent restent aussi. Jamais au-dessus de `createdRoot` ; rien n'est
 * retiré si `createdRoot` n'est pas un parent de `deepest` (`createdDirectoryChain`). Sous Windows, reprises bornées
 * comme `removeWorkDirectory` (verrou passager d'un antivirus ou de l'indexation, entrée encore « en cours de
 * suppression » juste après le retrait de la préparation). Ne lève jamais : au pire un dossier vide créé par l'appel
 * reste. Éprouvé par tests/integration/backup-restore-dossier-cree.test.ts et tests/unit/restore-created-chain.test.ts.
 */
async function removeCreatedDirectories(deepest: string, createdRoot: string): Promise<void> {
  for (const dir of createdDirectoryChain(deepest, createdRoot)) {
    for (let attempt = 1; ; attempt++) {
      try {
        rmdirSync(dir);
        break;
      } catch (e) {
        const code = (e as { code?: unknown } | null)?.code;
        if (code === 'ENOENT') break;
        const transient = process.platform === 'win32' && (isTransientFsError(code) || code === 'ENOTEMPTY');
        if (!transient || attempt >= WORK_DIRECTORY_REMOVAL_ATTEMPTS) return;
        await new Promise((r) => setTimeout(r, 50 * attempt));
      }
    }
  }
}

/**
 * Dossiers créés par `mkdirSync(deepest, { recursive: true })`, du plus profond (`deepest`) à `createdRoot` (sa valeur
 * rendue) ; `[]` si `createdRoot` n'est pas `deepest` ni l'un de ses parents. Sous Windows, Node rend `createdRoot` sous
 * sa forme d'espace de noms (`\\?\C:\…`, `\\?\UNC\…` ; `toNamespacedPath` avant `MKDirpSync`, d'après les sources de
 * Node 24.21.0 et son essai test-fs-mkdir.js) : ramené à la forme ordinaire avant de comparer, sans tenir compte de la
 * casse (relecture du correctif, 2026-10-16 : la comparaison stricte n'aboutissait jamais et aucun dossier créé n'était
 * retiré). `paths` : `path.win32` ou `path.posix` (essais sous Linux des deux formes).
 */
export function createdDirectoryChain(deepest: string, createdRoot: string, paths: PlatformPath = process.platform === 'win32' ? win32 : posix): string[] {
  const windows = paths === win32;
  const plain = (p: string): string => {
    if (windows && p.startsWith('\\\\?\\UNC\\')) p = `\\\\${p.slice(8)}`;
    else if (windows && p.startsWith('\\\\?\\')) p = p.slice(4);
    const resolved = paths.resolve(p);
    return windows ? resolved.toLowerCase() : resolved;
  };
  const root = plain(createdRoot);
  const chain: string[] = [];
  for (let dir = paths.resolve(deepest); ; dir = paths.dirname(dir)) {
    chain.push(dir);
    if (plain(dir) === root) return chain;
    if (paths.dirname(dir) === dir) return [];
  }
}

/** Phrase de l'annulation (`cancelledError`) qui deviendrait fausse quand la préparation reste. */
const NOTHING_KEPT = 'Aucun fichier partiel n’a été conservé.';

/**
 * Refus d'une restauration dont la préparation n'a pas pu être retirée (verrou durable) : code et détails d'origine
 * gardés, message suivi de l'avertissement qui nomme le dossier (copie complète des données de la sauvegarde), chemin en
 * `details.leftoverDirectory`. Une annulation garde `CANCELLED` sans plus affirmer que rien n'a été conservé.
 */
function withLeftoverNotice(err: PosError, staging: string): PosError {
  const message = err.code === 'CANCELLED' ? err.message.replace(NOTHING_KEPT, '').trim() : err.message;
  const notice = `Le dossier de préparation de la restauration n’a pas pu être supprimé : il contient une copie des données de la sauvegarde, supprimez-le (${staging}).`;
  const d = err.details;
  const details = d === undefined ? { leftoverDirectory: staging } : typeof d === 'object' && d !== null && !Array.isArray(d) ? { ...d, leftoverDirectory: staging } : d;
  return new PosError(err.code, `${message} ${notice}`, details);
}
