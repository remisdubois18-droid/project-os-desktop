/**
 * Fichiers à vérifier (D-372, DATA-N01) : pièces conservées trouvées absentes ou modifiées à l'ouverture de l'espace, et leur
 * remplacement depuis une sauvegarde ou depuis un fichier choisi.
 *
 * Règle unique du remplacement : les octets candidats sont copiés dans un fichier provisoire voisin, leur empreinte et leur
 * taille sont calculées sur ce qui a été écrit, puis comparées à celles que la base a enregistrées pour la pièce. Un écart
 * et rien n'est remplacé. La provenance (sauvegarde ou fichier) n'a donc pas à être crue : seule l'empreinte compte. Seuls les
 * chemins de la liste relevée à l'ouverture peuvent être écrits ; jamais un autre fichier de l'espace.
 */
import { createHash, randomUUID } from 'node:crypto';
import { chmodSync, closeSync, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, readSync, realpathSync, renameSync, unlinkSync, writeSync } from 'node:fs';
import { dirname, isAbsolute, join, relative } from 'node:path';
import type { FileToCheck, FileToCheckKind } from '../../../core/contracts/api/backup';
import { BACKUP_MANIFEST_ENTRY } from '../../../core/backup/format';
import { PosError } from '../../../core/contracts/errors';
import type { Db } from '../../db/sqlite';
import { openNoFollowSync, READ_NONBLOCK } from '../../util/bounded-file';
import { makeWritable, removeQuietly, requireConfinedPath, TEMP_SUFFIX } from '../../util/files';
import { presentSync } from '../../util/temp-files';
import { keptDocument, STORED_TABLES } from '../../workspace/document-contents';
import { keptContentsOf } from '../../workspace/kept-contents';
import { checkFileOnDisk, damagedFilesOf, DOCUMENTS_FILES_PREFIX, documentsFolderOf, setDamagedFiles, requiredFiles, writeDeclaredLost, type FileProblem, type FileProblemKind } from '../../workspace/integrity';
import type { WorkspaceSession } from '../../workspace/session';
import { openArchiveSource, readManifestEntry } from './archive';

const KIND_OF_TABLE: Readonly<Record<string, FileToCheckKind>> = {
  document_versions: 'document',
  document_template_versions: 'template',
  recordings: 'recording',
  import_batches: 'import',
  extension_versions: 'extension',
  card_files: 'card',
  meeting_attachments: 'meeting',
};

type Label = Pick<FileToCheck, 'title' | 'project' | 'reference' | 'version' | 'date'>;

/** Requête de libellé tolérante : une table ou une colonne absente (base ancienne) ne donne aucun libellé, jamais un échec. */
function rows<T>(db: Db, sql: string, ...args: unknown[]): T[] {
  try {
    return db.all<T>(sql, ...args);
  } catch {
    return [];
  }
}

/** Libellé lisible d'une pièce : nom du document, du modèle, de l'élément ou du fichier ; projet ; version ; date. */
function labelOf(db: Db, p: FileProblem): Label {
  type Row = { title: string | null; project: string | null; reference: string | null; version: number | string | null; date: string | null };
  const queries: Record<string, string> = {
    document_versions: `SELECT i.title AS title, pr.name AS project, i.ref AS reference, v.version AS version, v.created_at AS date
      FROM document_versions v LEFT JOIN items i ON i.id = v.document_id LEFT JOIN projects pr ON pr.id = i.project_id WHERE v.relative_path = ?`,
    document_template_versions: `SELECT t.name AS title, NULL AS project, NULL AS reference, v.version AS version, v.created_at AS date
      FROM document_template_versions v LEFT JOIN document_templates t ON t.id = v.template_id WHERE v.relative_path = ?`,
    recordings: `SELECT r.file_name AS title, pr.name AS project, NULL AS reference, NULL AS version, r.created_at AS date
      FROM recordings r LEFT JOIN projects pr ON pr.id = r.project_id WHERE r.file_path = ?`,
    import_batches: `SELECT b.file_name AS title, pr.name AS project, NULL AS reference, NULL AS version, b.created_at AS date
      FROM import_batches b LEFT JOIN projects pr ON pr.id = b.project_id WHERE b.stored_path = ?`,
    extension_versions: `SELECT e.extension_id AS title, NULL AS project, NULL AS reference, e.version AS version, e.installed_at AS date
      FROM extension_versions e WHERE 'files/' || e.stored_path = ?`,
    card_files: `SELECT c.file_name AS title, pr.name AS project, i.ref AS reference, NULL AS version, c.added_at AS date
      FROM card_files c LEFT JOIN items i ON i.id = c.item_id LEFT JOIN projects pr ON pr.id = c.project_id
      WHERE 'files/cards/' || c.item_id || '/' || c.id || '-' || c.file_name = ?`,
    meeting_attachments: `SELECT a.file_name AS title, pr.name AS project, i.ref AS reference, NULL AS version, a.added_at AS date
      FROM meeting_attachments a LEFT JOIN items i ON i.id = a.meeting_id LEFT JOIN projects pr ON pr.id = i.project_id WHERE a.relative_path = ?`,
  };
  const sql = queries[p.table];
  const r = sql ? rows<Row>(db, sql, p.path)[0] : undefined;
  const fallback = p.path.split('/').pop() ?? p.path;
  return {
    title: r?.title ?? fallback,
    project: r?.project ?? null,
    reference: r?.reference ?? null,
    version: r?.version === null || r?.version === undefined ? null : String(r.version),
    date: r?.date ?? null,
  };
}

/**
 * Liste relevée à l'ouverture, sans les documents si un dossier des documents a été réglé depuis sur ce poste (leur contrôle
 * relève alors de ce dossier, et ils ne s'écrivent plus dans l'espace).
 */
const current = (db: Db): readonly FileProblem[] =>
  documentsFolderOf(db) === null ? damagedFilesOf(db) : damagedFilesOf(db).filter((p) => !p.path.startsWith(DOCUMENTS_FILES_PREFIX) || inStore(db, p));
/** Document que l'Espace de travail garde dans son magasin (D-500), même abîmé. */
const inStore = (db: Db, p: FileProblem): boolean => p.sha256 !== null && p.table.startsWith('document_') && keptDocument(db, { rel: p.path, sha256: p.sha256 }) !== null;

/** Versions immuables (documents, modèles) en lecture seule ; les autres pièces restent modifiables pour pouvoir être retirées (Windows). */
const modeOf = (table: string): number => (table === 'document_versions' || table === 'document_template_versions' ? 0o444 : 0o644);

const describe = (db: Db, p: FileProblem): FileToCheck => ({ path: p.path, kind: KIND_OF_TABLE[p.table] ?? 'other', problem: p.problem, ...labelOf(db, p), declarable: canDeclareLost(p) });

/** Liste « Fichiers à vérifier » de l'espace ouvert : une ligne par chemin, dans l'ordre du relevé. */
export function filesToCheck(db: Db): FileToCheck[] {
  const seen = new Set<string>();
  const out: FileToCheck[] = [];
  for (const p of current(db)) {
    if (seen.has(p.path)) continue;
    seen.add(p.path);
    out.push(describe(db, p));
  }
  return out;
}

/** Copie en cours : fichier provisoire voisin de la cible, empreinte et taille des octets réellement écrits. */
class Staged {
  readonly path: string;
  private fd: number;
  private readonly hash = createHash('sha256');
  size = 0;
  constructor(target: string, private readonly limit: number | null, private readonly onTooLong: () => PosError) {
    this.path = join(dirname(target), `.remplacement-${randomUUID()}${TEMP_SUFFIX}`);
    this.fd = openSync(this.path, 'wx', 0o600);
  }
  write(chunk: Buffer): void {
    // Plus long que la pièce attendue : arrêt immédiat, jamais un disque rempli par un fichier choisi par erreur.
    if (this.limit !== null && this.size + chunk.length > this.limit) throw this.onTooLong();
    this.hash.update(chunk);
    let done = 0;
    while (done < chunk.length) done += writeSync(this.fd, chunk, done, chunk.length - done);
    this.size += chunk.length;
  }
  finish(): string {
    fsyncSync(this.fd);
    closeSync(this.fd);
    this.fd = -1;
    return this.hash.digest('hex');
  }
  discard(): void {
    if (this.fd >= 0) {
      try { closeSync(this.fd); } catch { /* déjà fermé */ }
      this.fd = -1;
    }
    try {
      chmodSync(this.path, 0o600);
    } catch {
      /* absent */
    }
    try { unlinkSync(this.path); } catch { /* absent */ }
  }
}

/** Refus commun d'un candidat dont l'empreinte ou la taille diffère de la pièce enregistrée. */
const notTheSameFile = (title: string, from: 'file' | 'backup') =>
  new PosError(
    'VALIDATION',
    from === 'backup'
      ? `La sauvegarde choisie ne contient pas la pièce « ${title} » telle qu’elle a été enregistrée (empreinte différente ou pièce absente de la sauvegarde). Rien n’a été remplacé. Essayez une sauvegarde plus ancienne.`
      : `Le fichier choisi n’est pas la pièce « ${title} » telle qu’elle a été enregistrée : son empreinte ou sa taille diffère. Rien n’a été remplacé.`,
    { mismatch: true },
  );

export interface ReplaceInput {
  path: string;
  from: 'file' | 'backup';
  source: string;
  password?: string;
  resolveKey?: (keyId: string) => string | null | Promise<string | null>;
}

/**
 * Remplace une pièce de la liste par des octets d'empreinte identique, puis la contrôle de nouveau. Trace au Journal de
 * l'espace (`file_replaced`). Rend la pièce remplacée et la liste restante.
 */
export async function replaceDamagedFile(session: WorkspaceSession, input: ReplaceInput): Promise<{ replaced: FileToCheck; remaining: FileToCheck[] }> {
  const db = session.db;
  const directory = session.info.directory;
  const entries = current(db).filter((p) => p.path === input.path);
  const expected = entries[0];
  if (!expected) throw new PosError('NOT_FOUND', 'Cette pièce n’est pas dans la liste des fichiers à vérifier : rien n’a été remplacé.', { path: input.path });
  const label = describe(db, expected);
  // Cible dans le dossier de l'espace, chemin relu de la base (déjà validé par le relevé : `files/…`, sans « .. » ni « : »).
  const target = join(directory, ...expected.path.split('/'));
  // Ce fichier va dans le magasin : la copie se prépare hors de l'Espace de travail, où rien ne doit rester en clair.
  const contents = STORED_TABLES.includes(expected.table) && expected.sha256 !== null ? keptContentsOf(db) : null;
  try {
    if (lstatSync(target).isDirectory()) throw new PosError('VALIDATION', `Un dossier a pris la place de la pièce « ${label.title} » : retirez-le, puis réessayez. Rien n’a été remplacé.`, { path: expected.path });
  } catch (e) {
    if (PosError.is(e)) throw e;
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  const sizes = new Set(entries.map((e) => e.size));
  const limit = sizes.size === 1 && entries[0]!.size !== null ? entries[0]!.size : null;
  const tooLong = () => notTheSameFile(label.title, input.from);
  // Ancêtres et racine contrôlés avant toute création (fonction commune : aucun lien ni jonction dans l'espace).
  const probe = join(dirname(target), `.remplacement${TEMP_SUFFIX}`);
  requireConfinedPath(probe, directory);
  session.requireLockOwned();
  if (contents === null) {
    mkdirSync(dirname(target), { recursive: true });
    requireConfinedPath(probe, directory);
  }
  const staged = new Staged(contents === null ? target : join(contents.privateDir(), 'piece'), limit, tooLong);
  const placeInWorkspace = (): void => {
    // Juste avant de poser : le dossier réel est toujours sous le dossier réel de l'espace (course avec un lien posé entre-temps).
    requireConfinedPath(staged.path, directory);
    const realRoot = realpathSync(directory);
    const rel = relative(realRoot, realpathSync(dirname(target)));
    if (rel.startsWith('..') || isAbsolute(rel)) throw new PosError('VALIDATION', 'Le dossier de la pièce sort de l’Espace de travail : rien n’a été remplacé.', { path: expected.path });
    // V-09 : espace repris ailleurs pendant la copie : la pièce n'est pas posée.
    session.requireLockOwned();
    // Ancienne pièce rendue modifiable (Windows refuse de remplacer un fichier en lecture seule), puis remplacée d'un geste.
    try {
      if (!lstatSync(target).isSymbolicLink()) makeWritable(target);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    renameSync(staged.path, target);
    try {
      chmodSync(target, modeOf(expected.table));
    } catch {
      /* droits : sans effet sur le contrôle d'empreinte ci-dessous */
    }
  };
  try {
    if (input.from === 'file') await copyFromFile(input.source, staged, limit, tooLong);
    else if (!(await copyFromBackup(input, expected, staged, limit, tooLong))) throw notTheSameFile(label.title, 'backup');
    const sha256 = staged.finish();
    const same = entries.every((e) => (e.size === null || e.size === staged.size) && (e.sha256 === null || e.sha256 === sha256));
    if (!same) throw notTheSameFile(label.title, input.from);
    if (contents === null) placeInWorkspace();
    else {
      session.requireLockOwned();
      contents.put({ sha256, size: staged.size }, { path: staged.path });
      staged.discard();
      // Le fichier abîmé resté en clair à l'ancienne place est remplacé, lui aussi.
      if (presentSync(target)) removeQuietly(target);
    }
  } catch (e) {
    staged.discard();
    throw e;
  }
  // Contrôle après coup, comme à l'ouverture : la pièce ne sort de la liste que si elle est désormais conforme.
  const still = entries.some((e) => checkFileOnDisk(db, directory, e) !== null);
  if (still) throw new PosError('INTERNAL', `La pièce « ${label.title} » a été copiée mais ne passe pas le contrôle : elle reste dans la liste.`, { path: expected.path });
  // Dans le magasin, un même contenu sert à plusieurs versions : toutes sont réparées.
  const repaired = (p: FileProblem) => p.path === expected.path || (contents !== null && p.sha256 === expected.sha256 && checkFileOnDisk(db, directory, p) === null);
  setDamagedFiles(db, damagedFilesOf(db).filter((p) => !repaired(p)));
  session.tx(() =>
    session.record({
      projectId: null,
      entityKind: 'workspace',
      entityId: session.info.id,
      action: 'file_replaced',
      data: {
        path: expected.path,
        from: input.from,
        summary: `Pièce ${expected.problem === 'missing' ? 'absente' : 'endommagée'} remplacée ${input.from === 'backup' ? 'depuis une sauvegarde' : 'par un fichier choisi'} : « ${label.title} »${label.version ? ` (version ${label.version})` : ''} — empreinte conforme`,
      },
    }),
  );
  return { replaced: label, remaining: filesToCheck(db) };
}

/**
 * Pièces dont l'absence bloque la sauvegarde (`requiredFiles`) : seules elles peuvent être déclarées perdues. Les pièces de
 * cartes et de réunions ne bloquent rien (D-372) : elles restent à remplacer.
 */
const DECLARABLE_TABLES: readonly string[] = ['document_versions', 'document_template_versions', 'recordings', 'import_batches', 'extension_versions'];
/** Écarts déclarables : pièce absente, ou présente mais d'une autre empreinte. Lien, dossier ou fichier retenu : à régler d'abord. */
const DECLARABLE_PROBLEMS: readonly FileProblemKind[] = ['missing', 'altered'];

/** Vrai si la pièce peut être déclarée perdue depuis « Fichiers à vérifier » (F2, DATA-R01). */
export const canDeclareLost = (p: Pick<FileProblem, 'table' | 'problem'>): boolean => DECLARABLE_TABLES.includes(p.table) && DECLARABLE_PROBLEMS.includes(p.problem);

/**
 * « Je n'ai aucune copie : déclarer la pièce perdue » (F2, DATA-R01). La pièce n'est plus exigée : la sauvegarde de tout le
 * reste redevient possible (à la main comme programmée) et la restauration ne la réclame pas. Rien n'est effacé : la ligne
 * reste dans la base (le document garde sa version, dont la lecture reste refusée) et un fichier modifié reste sur le disque.
 * Trace au Journal (`file_declared_lost`). Rend la pièce et la liste restante.
 */
export function declareFileLost(session: WorkspaceSession, path: string): { declared: FileToCheck; remaining: FileToCheck[] } {
  const db = session.db;
  const entries = current(db).filter((p) => p.path === path);
  const expected = entries[0];
  if (!expected) throw new PosError('NOT_FOUND', 'Cette pièce n’est pas dans la liste des fichiers à vérifier : rien n’a été changé.', { path });
  const label = describe(db, expected);
  const refused = entries.find((e) => !canDeclareLost(e));
  if (refused) {
    throw new PosError(
      'VALIDATION',
      refused.problem === 'unreadable'
        ? `La pièce « ${label.title} » est présente mais illisible (accès refusé ou fichier retenu par un antivirus) : attendez la fin de l’analyse ou rendez-lui l’accès, puis vérifiez les fichiers. Elle n’a pas été déclarée perdue.`
        : refused.problem === 'link' || refused.problem === 'not_file'
          ? `Un lien ou un dossier a pris la place de la pièce « ${label.title} » : retirez-le du dossier de l’Espace de travail, puis réessayez. Elle n’a pas été déclarée perdue.`
          : `La pièce « ${label.title} » ne bloque pas la sauvegarde : remplacez-la si vous en retrouvez une copie.`,
      { path },
    );
  }
  // Liste relevée plus tôt : la pièce a pu être remise à sa place entre-temps. Conforme : retirée de la liste, rien n'est déclaré.
  const directory = session.info.directory;
  if (entries.every((e) => checkFileOnDisk(db, directory, e) === null)) {
    setDamagedFiles(db, damagedFilesOf(db).filter((p) => p.path !== expected.path));
    throw new PosError('CONFLICT', `La pièce « ${label.title} » est de nouveau à sa place et conforme : elle n’a pas été déclarée perdue et sort de la liste.`, { path, recovered: true });
  }
  const at = new Date(session.now()).toISOString();
  session.tx(() => {
    for (const e of entries) writeDeclaredLost(db, { table: e.table, path: e.path, sha256: e.sha256, size: e.size, declaredAt: at });
    session.record({
      projectId: null,
      entityKind: 'workspace',
      entityId: session.info.id,
      action: 'file_declared_lost',
      data: {
        path: expected.path,
        problem: expected.problem,
        summary: `Pièce ${expected.problem === 'missing' ? 'absente' : 'endommagée'} déclarée perdue, faute de copie : ${pieceLabel(label, expected)} — les sauvegardes se font désormais sans elle`,
      },
    });
  });
  setDamagedFiles(db, damagedFilesOf(db).filter((p) => p.path !== expected.path));
  return { declared: label, remaining: filesToCheck(db) };
}

/** Nom d'une pièce dans un message : genre, référence, titre, version, projet (comme l'écran « Fichiers à vérifier »). */
function pieceLabel(label: Label, p: Pick<FileProblem, 'table'>): string {
  const kind: Record<FileToCheckKind, string> = {
    document: 'document', template: 'modèle de document', recording: 'enregistrement', import: 'fichier importé', extension: 'extension',
    card: 'pièce jointe d’une carte', meeting: 'pièce jointe d’une réunion', other: 'fichier',
  };
  const ref = label.reference ? `${label.reference} ` : '';
  return `${kind[KIND_OF_TABLE[p.table] ?? 'other']} ${ref}« ${label.title} »${label.version ? `, version ${label.version}` : ''}${label.project ? ` (projet « ${label.project} »)` : ''}`;
}

const BLOCKING_INTEGRITY: Readonly<Record<string, FileProblemKind>> = { missing_file: 'missing', altered_file: 'altered', file_unreadable: 'unreadable' };

/**
 * Refus d'une sauvegarde pour une pièce conservée absente, modifiée ou illisible (F2, DATA-R01) : la pièce rejoint « Fichiers
 * à vérifier » (si le contrôle en arrière-plan ne l'avait pas encore relevée) et le message la nomme et dit comment en sortir.
 * Toute autre erreur est rendue telle quelle.
 */
export function explainBackupRefusal(db: Db, e: unknown): unknown {
  if (!PosError.is(e) || e.code !== 'WORKSPACE_INVALID') return e;
  const d = e.details as { integrity?: unknown; path?: unknown; table?: unknown } | undefined;
  const problem = typeof d?.integrity === 'string' ? BLOCKING_INTEGRITY[d.integrity] : undefined;
  if (!problem || typeof d?.path !== 'string') return e;
  const path = d.path;
  const known = damagedFilesOf(db).find((p) => p.path === path);
  let piece: FileProblem | undefined = known;
  if (!piece) {
    const table = typeof d.table === 'string' ? d.table : 'other';
    piece = { path, table, sha256: null, size: null, problem };
    try {
      const rows = requiredFor(db, path);
      if (rows.length > 0) {
        setDamagedFiles(db, [...damagedFilesOf(db), ...rows.map((r) => ({ ...r, problem }))]);
        piece = { ...rows[0]!, problem };
      }
    } catch {
      /* liste non complétée : le message reste juste */
    }
  }
  const label = pieceLabel(labelOf(db, piece), piece);
  const what = problem === 'missing' ? 'est absente du dossier de l’Espace de travail' : problem === 'altered' ? 'ne correspond plus à ce qui a été enregistré' : 'ne peut pas être lue (accès refusé ou fichier retenu par un antivirus)';
  const exit =
    problem === 'unreadable'
      ? 'Attendez la fin de l’analyse de l’antivirus ou rendez l’accès au fichier, puis recommencez.'
      : 'Ouvrez « Fichiers à vérifier », en tête de l’Espace de travail : remplacez-la depuis une sauvegarde ou par le fichier d’origine, ou, si vous n’en avez aucune copie, choisissez « Je n’ai aucune copie » ; la sauvegarde de tout le reste sera alors possible.';
  return new PosError('WORKSPACE_INVALID', `Sauvegarde refusée : la pièce conservée ${label} ${what}. Une sauvegarde n’enregistre jamais une pièce abîmée comme bonne. ${exit} Rien n’a été écrit.`, {
    ...(e.details as object),
    filesToCheck: true,
  });
}

/** Pièces exigées du chemin `path` (une même pièce peut être citée par plusieurs lignes). */
function requiredFor(db: Db, path: string): Omit<FileProblem, 'problem'>[] {
  return requiredFiles(db).filter((f) => f.path === path);
}

/** Copie d'un fichier choisi, sans suivre de lien. */
async function copyFromFile(source: string, staged: Staged, limit: number | null, tooLong: () => PosError): Promise<void> {
  let fd: number;
  try {
    fd = openNoFollowSync(source, READ_NONBLOCK);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('NOT_FOUND', 'Le fichier choisi est introuvable ou illisible : rien n’a été remplacé.', { code: (e as NodeJS.ErrnoException).code ?? null });
  }
  try {
    if (limit !== null && fstatSync(fd).size !== limit) throw tooLong();
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    for (;;) {
      const n = readSync(fd, buffer, 0, buffer.length, null);
      if (!n) break;
      staged.write(buffer.subarray(0, n));
    }
  } finally {
    closeSync(fd);
  }
}

/**
 * Extraction d'une seule pièce d'une sauvegarde : l'entrée du même chemin, sinon une entrée dont le manifeste annonce la même
 * empreinte (pièce renommée entre-temps). `false` : aucune entrée candidate.
 */
async function copyFromBackup(input: ReplaceInput, expected: FileProblem, staged: Staged, limit: number | null, tooLong: () => PosError): Promise<boolean> {
  const opened = await openArchiveSource(input.source, {
    ...(input.password !== undefined ? { password: input.password } : {}),
    ...(input.resolveKey ? { resolveKey: input.resolveKey } : {}),
  });
  try {
    const manifest = await readManifestEntry(opened.reader);
    const declared = manifest.entries.find((e) => e.path === expected.path) ?? (expected.sha256 ? manifest.entries.find((e) => e.sha256 === expected.sha256 && e.path !== BACKUP_MANIFEST_ENTRY) : undefined);
    const entry = declared ? opened.reader.find(declared.sameAs ?? declared.path) : undefined;
    if (!entry) return false;
    if (limit !== null && entry.size !== limit) throw tooLong();
    await opened.reader.readEntry(entry, (chunk) => staged.write(chunk));
    return true;
  } finally {
    opened.reader.close();
  }
}
