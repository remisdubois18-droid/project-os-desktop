/**
 * Sauvegarde, vérification et restauration d'un espace (UC-03), format « project-os/backup » v1
 * (src/core/backup/format.ts).
 *
 * Garanties :
 * - l'instantané de la base est cohérent (`VACUUM INTO`) et contrôlé (`quick_check`) ;
 * - l'archive est écrite dans un fichier temporaire voisin, relue et vérifiée, puis renommée ;
 * - une restauration n'écrit que dans un dossier vide ou inexistant, après extraction complète dans un
 *   dossier temporaire voisin et contrôle de toutes les empreintes, de la base et des migrations ;
 *   en cas d'échec, rien ne subsiste (ni dossier temporaire, ni dossier cible créé).
 */
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import {
  BACKUP_FORMAT,
  BACKUP_FORMAT_VERSION,
  BACKUP_MANIFEST_ENTRY,
  DB_ENTRY,
  FILES_PREFIX,
  WORKSPACE_MANIFEST_ENTRY,
  compareEntries,
  isExcludedFromBackup,
  isSafeEntryPath,
  migrationCompatibility,
  parseBackupManifest,
  type BackupEntry,
  type BackupManifest,
  type BackupReason,
  type BackupSummary,
} from '../../../core/backup/format';
import type { BackupInfo } from '../../../core/contracts/api/backup';
import { PosError } from '../../../core/contracts/errors';
import { SqliteDb, type Db } from '../../db/sqlite';
import { sha256 } from '../../util/hash';
import { ManifestSchema, WORKSPACE_FORMAT_VERSION, workspacePaths } from '../../workspace/layout';
import { ZipReader, ZipWriter } from '../../util/zip';

/* ------------------------------------------------------------------ Lecture de la base */

function tableExists(db: Db, name: string): boolean {
  return !!db.get(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?`, name);
}

function countRows(db: Db, table: string): number {
  return tableExists(db, table) ? Number(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`)?.n ?? 0) : 0;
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

function quickCheck(db: Db): void {
  const r = db.get<{ quick_check: string }>('PRAGMA quick_check');
  if (r?.quick_check !== 'ok') throw new Error(r?.quick_check ?? 'contrôle impossible');
}

/* ------------------------------------------------------------------ Fichiers gérés */

/** Fichiers gérés de l'espace (chemins relatifs `files/…`), hors sauvegardes automatiques. */
export function listManagedFiles(directory: string): { rel: string; abs: string }[] {
  const root = workspacePaths(directory).files;
  if (!existsSync(root)) return [];
  const out: { rel: string; abs: string }[] = [];
  const walk = (abs: string, rel: string) => {
    for (const name of readdirSync(abs).sort()) {
      const childAbs = join(abs, name);
      const childRel = `${rel}/${name}`;
      if (isExcludedFromBackup(childRel)) continue;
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

/* ------------------------------------------------------------------ Création */

export interface CreateArchiveInput {
  db: Db;
  directory: string;
  destination: string;
  appVersion: string;
  createdBy: { id: string; name: string } | null;
  reason: BackupReason;
  pendingMigrations?: string[];
  now?: Date;
}

const errMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function createArchive(input: CreateArchiveInput): BackupInfo {
  const destination = resolve(input.destination);
  const destDir = dirname(destination);
  if (!existsSync(destDir) || !statSync(destDir).isDirectory()) {
    throw new PosError('VALIDATION', 'Le dossier de destination de la sauvegarde est introuvable.', { destination });
  }
  if (existsSync(destination) && !statSync(destination).isFile()) {
    throw new PosError('VALIDATION', 'Un dossier porte déjà ce nom : choisissez un autre nom de fichier.', { destination });
  }
  const now = input.now ?? new Date();
  let tmp: string;
  try {
    tmp = mkdtempSync(join(destDir, '.posbackup-'));
  } catch (e) {
    throw new PosError('VALIDATION', 'Impossible d’écrire dans le dossier de destination de la sauvegarde.', { destination, message: errMessage(e) });
  }
  try {
    // 1. Instantané cohérent de la base, contrôlé.
    const snapshot = join(tmp, DB_ENTRY);
    input.db.run('VACUUM INTO ?', snapshot);
    const files = listManagedFiles(input.directory);
    let meta: Record<string, string>;
    let migrations: { id: string; module: string }[];
    let summary: BackupSummary;
    const snap = new SqliteDb(snapshot, { readOnly: true });
    try {
      quickCheck(snap);
      meta = readMeta(snap);
      migrations = readMigrations(snap);
      summary = summarize(snap, files.length);
    } finally {
      snap.close();
    }
    const wsManifestRaw = readFileSync(workspacePaths(input.directory).manifest);
    const wsManifest = ManifestSchema.parse(JSON.parse(wsManifestRaw.toString('utf8')));

    // 2. Archive : manifeste de l'espace, base, fichiers, puis manifeste de sauvegarde.
    const zipPath = join(tmp, 'archive.zip');
    const entries: BackupEntry[] = [];
    const writer = new ZipWriter(zipPath);
    try {
      const add = (path: string, data: Buffer, mtime?: Date) => {
        writer.add(path, data, mtime);
        entries.push({ path, size: data.length, sha256: sha256(data) });
      };
      add(WORKSPACE_MANIFEST_ENTRY, wsManifestRaw);
      add(DB_ENTRY, readFileSync(snapshot));
      for (const f of files) add(f.rel, readFileSync(f.abs), statSync(f.abs).mtime);
      const manifest: BackupManifest = {
        format: BACKUP_FORMAT,
        formatVersion: BACKUP_FORMAT_VERSION,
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
        entries,
      };
      writer.add(BACKUP_MANIFEST_ENTRY, Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'), now);
      writer.finish();
    } finally {
      writer.close();
    }

    // 3. Relecture complète de l'archive écrite avant de la mettre à sa place.
    const verified = verifyArchive(zipPath, { known: null, workDir: tmp });
    renameSync(zipPath, destination);
    return toInfo(destination, verified.manifest);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', `La sauvegarde n’a pas pu être créée : ${errMessage(e)}`, { destination });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

export function toInfo(path: string, m: BackupManifest): BackupInfo {
  return {
    path,
    size: statSync(path).size,
    createdAt: m.createdAt,
    createdBy: m.createdBy,
    appVersion: m.appVersion,
    reason: m.reason,
    workspace: { id: m.workspace.id, name: m.workspace.name, createdAt: m.workspace.createdAt },
    migrations: m.migrations.map((x) => x.id),
    pendingMigrations: m.pendingMigrations,
    summary: m.summary,
  };
}

/* ------------------------------------------------------------------ Vérification */

export interface VerifyOptions {
  /** Migrations connues du logiciel ; `null` = ne pas contrôler la compatibilité (relecture après écriture). */
  known: string[] | null;
  /** Dossier de travail temporaire (la base y est extraite pour contrôle). */
  workDir: string;
  /** Si fourni, toutes les entrées (sauf le manifeste de sauvegarde) y sont extraites. */
  extractTo?: string;
}

export interface VerifiedArchive {
  manifest: BackupManifest;
  migrationsToApply: string[];
  checks: string[];
}

const invalid = (message: string, details?: unknown) => new PosError('WORKSPACE_INVALID', message, details);

/** Lit le manifeste de sauvegarde seul (liste des sauvegardes automatiques) ; ne contrôle pas le contenu. */
export function readArchiveManifest(path: string): BackupManifest {
  const reader = ZipReader.open(path);
  try {
    return readManifestEntry(reader);
  } finally {
    reader.close();
  }
}

function readManifestEntry(reader: ZipReader): BackupManifest {
  const entry = reader.find(BACKUP_MANIFEST_ENTRY);
  if (!entry) throw invalid('Ce fichier n’est pas une sauvegarde Project OS (manifeste de sauvegarde absent).');
  let raw: unknown;
  try {
    raw = JSON.parse(reader.read(entry).toString('utf8'));
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw invalid('Le manifeste de la sauvegarde est illisible.');
  }
  const parsed = parseBackupManifest(raw);
  if (!parsed.ok) throw new PosError(parsed.reason === 'too-new' ? 'WORKSPACE_TOO_NEW' : 'WORKSPACE_INVALID', parsed.message);
  return parsed.manifest;
}

export function verifyArchive(path: string, opts: VerifyOptions): VerifiedArchive {
  const reader = ZipReader.open(path);
  const checks: string[] = [];
  let manifest: BackupManifest;
  const dbPath = opts.extractTo ? join(opts.extractTo, DB_ENTRY) : join(opts.workDir, `controle-${DB_ENTRY}`);
  let wsManifestRaw: Buffer | null = null;
  try {
    manifest = readManifestEntry(reader);
    checks.push('Format de sauvegarde reconnu (project-os/backup v1).');

    // Chemins, sommes de contrôle et empreintes de chaque entrée.
    const actual: BackupEntry[] = [];
    // Noms comparés sans tenir compte de la casse : deux entrées « a » et « A » se chevaucheraient sous Windows.
    const seen = new Set<string>();
    for (const entry of reader.entries) {
      if (entry.name === BACKUP_MANIFEST_ENTRY) continue;
      if (!isSafeEntryPath(entry.name)) throw invalid(`La sauvegarde contient un chemin non autorisé : ${entry.name}.`, { path: entry.name });
      const folded = entry.name.toLowerCase();
      if (seen.has(folded)) throw invalid(`La sauvegarde contient deux fois le même élément : ${entry.name}.`, { path: entry.name });
      seen.add(folded);
      const data = reader.read(entry);
      actual.push({ path: entry.name, size: data.length, sha256: sha256(data) });
      if (entry.name === WORKSPACE_MANIFEST_ENTRY) wsManifestRaw = data;
      if (opts.extractTo) {
        const target = join(opts.extractTo, ...entry.name.split('/'));
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, data, { flag: 'wx' });
      } else if (entry.name === DB_ENTRY) {
        writeFileSync(dbPath, data, { flag: 'wx' });
      }
    }
    const issues = compareEntries(manifest.entries, actual);
    if (issues.length > 0) {
      throw invalid(`La sauvegarde a été modifiée ou est endommagée : ${issues[0]!.message}`, { issues });
    }
    checks.push(`Empreintes SHA-256 conformes (${actual.length} éléments).`);
  } finally {
    reader.close();
  }

  // Manifeste de l'espace.
  let wsManifest;
  try {
    wsManifest = ManifestSchema.parse(JSON.parse(wsManifestRaw?.toString('utf8') ?? ''));
  } catch {
    throw invalid('Le manifeste de l’espace contenu dans la sauvegarde n’est pas reconnu.');
  }
  if (wsManifest.formatVersion > WORKSPACE_FORMAT_VERSION) {
    throw new PosError('WORKSPACE_TOO_NEW', 'Cette sauvegarde contient un espace au format plus récent que ce logiciel. Mettez le logiciel à jour pour la restaurer.');
  }
  if (wsManifest.id !== manifest.workspace.id) throw invalid('Le manifeste de l’espace ne correspond pas à la sauvegarde.');

  // Base : intégrité, identité, migrations, résumé.
  let db: SqliteDb;
  try {
    db = new SqliteDb(dbPath, { readOnly: true });
  } catch (e) {
    throw invalid('La base de données contenue dans la sauvegarde est illisible.', { message: errMessage(e) });
  }
  let migrationsToApply: string[] = [];
  try {
    try {
      quickCheck(db);
    } catch (e) {
      throw invalid('La base de données contenue dans la sauvegarde est endommagée.', { message: errMessage(e) });
    }
    checks.push('Base de données intègre (quick_check).');
    const meta = readMeta(db);
    if (meta.id !== manifest.workspace.id) throw invalid('La base de données ne correspond pas à l’espace décrit par la sauvegarde.');
    const applied = readMigrations(db).map((m) => m.id);
    if (applied.join('\n') !== manifest.migrations.map((m) => m.id).join('\n')) {
      throw invalid('Les migrations de la base ne correspondent pas au manifeste de la sauvegarde.');
    }
    if (opts.known) {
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
          ? `Compatible : ${compat.pending.length} mise(s) à jour de structure seront appliquées à l’ouverture.`
          : 'Compatible avec cette version du logiciel.',
      );
    }
    const summary = summarize(db, manifest.entries.filter((e) => e.path.startsWith(FILES_PREFIX)).length);
    if (JSON.stringify(summary) !== JSON.stringify(manifest.summary)) {
      throw invalid('Le contenu de la base ne correspond pas au résumé de la sauvegarde.', { expected: manifest.summary, actual: summary });
    }
    checks.push('Contenu conforme au résumé de la sauvegarde.');
  } finally {
    db.close();
  }
  return { manifest, migrationsToApply, checks };
}

/** Vérification complète sans rien modifier (extraction de contrôle dans un dossier temporaire du système). */
export function inspectArchive(path: string, known: string[]): VerifiedArchive {
  const work = mkdtempSync(join(tmpdir(), 'pos-controle-'));
  try {
    return verifyArchive(resolve(path), { known, workDir: work });
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/* ------------------------------------------------------------------ Restauration */

export function restoreArchive(path: string, directoryInput: string, known: string[]): { directory: string; manifest: BackupManifest } {
  const target = resolve(directoryInput);
  if (existsSync(target)) {
    if (!statSync(target).isDirectory()) throw new PosError('WORKSPACE_EXISTS', 'Un fichier porte déjà ce nom : choisissez un dossier vide ou un nouveau dossier.', { directory: target });
    if (readdirSync(target).length > 0) {
      throw new PosError(
        'WORKSPACE_EXISTS',
        'Le dossier choisi n’est pas vide. Une restauration n’écrase jamais un espace ou des fichiers existants : choisissez un dossier vide ou un nouveau dossier.',
        { directory: target },
      );
    }
  }
  const parent = dirname(target);
  let createdRoot: string | undefined;
  let staging: string | null = null;
  try {
    createdRoot = mkdirSync(parent, { recursive: true });
    staging = mkdtempSync(join(parent, `.${basename(target)}.restauration-`));
    const verified = verifyArchive(resolve(path), { known, workDir: staging, extractTo: staging });
    mkdirSync(join(staging, 'files'), { recursive: true });
    if (existsSync(target)) rmdirSync(target); // dossier vide vérifié ci-dessus ; rmdir échoue s'il ne l'est plus
    renameSync(staging, target);
    staging = null;
    return { directory: target, manifest: verified.manifest };
  } catch (e) {
    if (staging) rmSync(staging, { recursive: true, force: true });
    if (createdRoot) rmSync(createdRoot, { recursive: true, force: true });
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', `La restauration a échoué : ${errMessage(e)}. Aucun espace n’a été créé.`, { directory: target });
  }
}
