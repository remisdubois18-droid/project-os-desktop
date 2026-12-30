/**
 * Format d'archive de sauvegarde « project-os/backup » v1 (chantier A, UC-03). Logique pure :
 * schéma du manifeste, règles de chemins, contrôle des entrées et de la compatibilité des migrations.
 *
 * Une sauvegarde est un fichier ZIP standard (extension `.posbackup`) dont le contenu reproduit le
 * dossier de l'espace, plus un manifeste de sauvegarde :
 *
 *   project-os-backup.json       manifeste de sauvegarde (ce fichier) — écrit en dernier
 *   project-os-workspace.json    manifeste de l'espace (copie exacte)
 *   project-os-key.json          fichier de clé de l'espace (D-315) : clé de la base chiffrée par le mot de passe de l'espace
 *   project-os-dbkey.json        clé de la base, seulement dans une sauvegarde chiffrée (POSENC) : restaurable ailleurs
 *   workspace.sqlite             instantané cohérent de la base (VACUUM INTO), chiffré avec la clé de l'espace
 *   files/…                      fichiers gérés, hors sauvegardes automatiques (files/backup/auto/)
 *
 * Le verrou d'ouverture n'est jamais inclus. Une archive de version 1 décompressée avec un outil ZIP quelconque
 * donne un dossier d'espace ouvrable (après suppression éventuelle du manifeste de sauvegarde).
 *
 * Version 2 (FSE-10) : un contenu présent à plusieurs places de `files/` n'est écrit qu'une fois ; les autres places sont déclarées dans
 * le manifeste avec `sameAs`. Écrite seulement quand il y a au moins un tel contenu, jamais pour la copie d'avant une mise à jour. Un
 * logiciel qui ne connaît que la version 1 la refuse sans rien écrire. Description : `docs/formats/SAUVEGARDE.md`.
 */
import { z } from 'zod';
import type { Issue } from '../contracts/errors';
import { isSafeArchivePath, windowsReservedSegment } from '../domain/archive-paths';

export const BACKUP_FORMAT = 'project-os/backup';
export const BACKUP_FORMAT_VERSION = 2;
/** Version écrite quand chaque élément déclaré a son entrée dans l'archive. */
export const BACKUP_BASE_FORMAT_VERSION = 1;
export const BACKUP_EXTENSION = 'posbackup';
export const BACKUP_MANIFEST_ENTRY = 'project-os-backup.json';
export const WORKSPACE_MANIFEST_ENTRY = 'project-os-workspace.json';
export const DB_ENTRY = 'workspace.sqlite';
/** Fichier de clé de l'espace (D-315) ; absent d'une sauvegarde faite avant le chiffrement (base en clair). */
export const KEY_FILE_ENTRY = 'project-os-key.json';
/**
 * Clé de la base, portée **seulement** par une sauvegarde chiffrée (POSENC, mot de passe de la sauvegarde) : une telle
 * sauvegarde se restaure sur un autre poste avec son seul mot de passe (D-315). Jamais dans une archive en clair.
 */
export const KEY_SECRET_ENTRY = 'project-os-dbkey.json';
export const FILES_PREFIX = 'files/';
/** Emplacement des sauvegardes automatiques, relatif au dossier de l'espace (exclu des sauvegardes). */
export const AUTO_BACKUP_DIR = 'files/backup/auto';

export const BACKUP_REASONS = ['manual', 'before-migration'] as const;
export type BackupReason = (typeof BACKUP_REASONS)[number];

/**
 * Nombre maximal d'entrées déclarées dans le manifeste (SEC-E-3) : chaque entrée validée serait contrôlée puis
 * écrite par la restauration ; un manifeste fabriqué en déclarerait des millions. La borne couvre le contenu
 * réaliste d'un espace (objets, documents et fichiers gérés) avec une large marge — un espace courant en
 * compte des milliers, jamais des centaines de milliers.
 */
export const BACKUP_MAX_ENTRIES = 200_000;

const sha256Schema = z.string().regex(/^[0-9a-f]{64}$/);

export const BackupEntrySchema = z.object({
  path: z.string().min(1).max(1024),
  size: z.number().int().nonnegative(),
  sha256: sha256Schema,
  /** Version 2 : ce fichier n'a pas d'entrée dans l'archive ; son contenu est celui de cette autre entrée déclarée. */
  sameAs: z.string().min(1).max(1024).optional(),
});
export type BackupEntry = z.infer<typeof BackupEntrySchema>;

export const BackupSummarySchema = z.object({
  projects: z.number().int().nonnegative(),
  items: z.number().int().nonnegative(),
  links: z.number().int().nonnegative(),
  proposals: z.number().int().nonnegative(),
  methods: z.number().int().nonnegative(),
  events: z.number().int().nonnegative(),
  lastEventSeq: z.number().int().nonnegative(),
  files: z.number().int().nonnegative(),
});
export type BackupSummary = z.infer<typeof BackupSummarySchema>;

export const BackupManifestSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  formatVersion: z.number().int().positive(),
  createdAt: z.string().min(1),
  createdBy: z.object({ id: z.string(), name: z.string() }).nullable(),
  appVersion: z.string().min(1),
  reason: z.enum(BACKUP_REASONS),
  workspace: z.object({
    id: z.string().min(1),
    name: z.string(),
    formatVersion: z.number().int().positive(),
    createdAt: z.string(),
  }),
  /** Migrations appliquées dans l'instantané, dans l'ordre. */
  migrations: z.array(z.object({ id: z.string().min(1), module: z.string().min(1) })),
  /** Sauvegarde automatique : migrations qui allaient être appliquées. */
  pendingMigrations: z.array(z.string()),
  summary: BackupSummarySchema,
  /**
   * V-11 (facultatif, ajouté le 22/12/2026, sans changer de version : un logiciel plus ancien l'ignore) : empreinte SHA-256 du fichier de
   * la base au moment de la copie. La base archivée est rechiffrée à chaque copie, son empreinte ne dit pas si l'état est le même.
   */
  sourceDatabase: sha256Schema.optional(),
  /**
   * D-1032 (facultatif, ajouté le 29/12/2026, sans changer de version : un logiciel plus ancien l'ignore) : sauvegarde incomplète, noms des
   * pièces conservées qui étaient absentes ou modifiées, et qui n'y sont pas. Sa base les note déclarées perdues : elle se restaure sans elles.
   */
  leftOut: z.array(z.string().min(1)).optional(),
  /** Toutes les entrées de l'archive sauf ce manifeste, avec empreinte SHA-256 du contenu (`BACKUP_MAX_ENTRIES`). */
  entries: z.array(BackupEntrySchema).max(BACKUP_MAX_ENTRIES),
});
export type BackupManifest = z.infer<typeof BackupManifestSchema>;

/**
 * État de l'espace qu'une copie contient, pour reconnaître deux copies du même (V-11) : base et fichiers identiques octet pour octet ;
 * `null` si la copie ne le dit pas. Un doute donne deux états différents : une copie de trop vaut mieux qu'une copie effacée à tort.
 */
export function archivedState(m: BackupManifest): string | null {
  if (m.sourceDatabase === undefined) return null;
  const rest = m.entries.filter((e) => e.path !== DB_ENTRY && e.path !== KEY_SECRET_ENTRY).map((e) => `${e.path} ${e.size} ${e.sha256}`);
  return [m.workspace.id, m.sourceDatabase, ...rest.sort()].join('\n');
}

/** Lecture tolérante : distingue « pas une sauvegarde », « format plus récent » et « manifeste abîmé ». */
export type ManifestParse =
  | { ok: true; manifest: BackupManifest }
  | { ok: false; reason: 'unknown-format' | 'too-new' | 'invalid'; message: string };

export function parseBackupManifest(raw: unknown): ManifestParse {
  const head = z.object({ format: z.string(), formatVersion: z.number() }).safeParse(raw);
  if (!head.success || head.data.format !== BACKUP_FORMAT) {
    return { ok: false, reason: 'unknown-format', message: 'Ce fichier n’est pas une sauvegarde Project OS (format inconnu).' };
  }
  if (head.data.formatVersion > BACKUP_FORMAT_VERSION) {
    return {
      ok: false,
      reason: 'too-new',
      message: `Cette sauvegarde utilise un format plus récent (version ${head.data.formatVersion}). Mettez le logiciel à jour pour la restaurer.`,
    };
  }
  const parsed = BackupManifestSchema.safeParse(raw);
  if (!parsed.success || !sharedEntriesValid(parsed.data)) return { ok: false, reason: 'invalid', message: 'Le manifeste de la sauvegarde est incomplet ou endommagé.' };
  return { ok: true, manifest: parsed.data };
}

/**
 * Renvois `sameAs` (version 2) : un fichier de l'espace renvoie à une entrée de l'archive, un autre fichier de l'espace de même taille et
 * de même empreinte, jamais à un autre renvoi.
 */
function sharedEntriesValid(m: BackupManifest): boolean {
  const written = new Map(m.entries.filter((e) => e.sameAs === undefined).map((e) => [e.path, e]));
  return m.entries.every((e) => {
    if (e.sameAs === undefined) return true;
    const source = written.get(e.sameAs);
    return m.formatVersion >= 2 && source !== undefined && source.size === e.size && source.sha256 === e.sha256 && e.path.startsWith(FILES_PREFIX) && source.path.startsWith(FILES_PREFIX);
  });
}

/** Entrées réellement écrites dans l'archive. */
export const writtenEntries = (m: BackupManifest): BackupEntry[] => m.entries.filter((e) => e.sameAs === undefined);

/**
 * Chemin d'entrée sûr : règle commune des archives (`isSafeArchivePath` : relatif, séparateur `/`, sans `..` ni
 * segment vide, sans caractère réservé, sans point ni espace final de segment), limité aux éléments du format
 * (manifestes, base, `files/…`). Un nom réservé par Windows n'y est pas refusé (NOUVEAU-C-1) : voir
 * `unwritableEntries`, contrôlé à la restauration sous Windows seulement.
 */
export function isSafeEntryPath(path: string): boolean {
  if (!isSafeArchivePath(path, 1024)) return false;
  if (path === BACKUP_MANIFEST_ENTRY || path === WORKSPACE_MANIFEST_ENTRY || path === DB_ENTRY || path === KEY_FILE_ENTRY || path === KEY_SECRET_ENTRY) return true;
  return path.startsWith(FILES_PREFIX) && path.split('/').length >= 2;
}

/**
 * Entrées qu'une restauration ne pourrait pas écrire sur le système `platform` : noms de périphériques réservés par
 * Windows (`nul.txt`, `COM1.docx`…), qu'un espace créé sous macOS ou Linux peut contenir. La sauvegarde reste valide
 * et restaurable ailleurs ; seule la restauration sous Windows est refusée, avant toute écriture (revue NOUVEAU-C-1).
 */
export function unwritableEntries(paths: string[], platform: string): string[] {
  if (platform !== 'win32') return [];
  return paths.filter((p) => windowsReservedSegment(p) !== null);
}

/** Vrai si le chemin (relatif à l'espace) fait partie des sauvegardes automatiques, exclues des archives. */
export function isExcludedFromBackup(relativePath: string): boolean {
  return relativePath === AUTO_BACKUP_DIR || relativePath.startsWith(`${AUTO_BACKUP_DIR}/`);
}

/**
 * Compare les entrées réellement présentes (taille, empreinte calculée) à celles du manifeste.
 * Toute différence (absente, en trop, taille ou empreinte) est une anomalie.
 */
export function compareEntries(expected: BackupEntry[], actual: BackupEntry[]): Issue[] {
  const issues: Issue[] = [];
  const exp = new Map<string, BackupEntry>();
  for (const e of expected) {
    if (exp.has(e.path)) issues.push({ path: e.path, message: `Entrée déclarée deux fois : ${e.path}.` });
    exp.set(e.path, e);
  }
  const seen = new Set<string>();
  for (const a of actual) {
    if (seen.has(a.path)) issues.push({ path: a.path, message: `Entrée présente deux fois dans l’archive : ${a.path}.` });
    seen.add(a.path);
    const e = exp.get(a.path);
    if (!e) {
      issues.push({ path: a.path, message: `Entrée non déclarée dans le manifeste : ${a.path}.` });
      continue;
    }
    if (e.size !== a.size) issues.push({ path: a.path, message: `Taille incorrecte pour ${a.path}.` });
    else if (e.sha256 !== a.sha256) issues.push({ path: a.path, message: `Empreinte incorrecte pour ${a.path} : contenu modifié ou endommagé.` });
  }
  for (const e of expected) if (!seen.has(e.path)) issues.push({ path: e.path, message: `Entrée manquante : ${e.path}.` });
  for (const required of [WORKSPACE_MANIFEST_ENTRY, DB_ENTRY]) {
    if (!exp.has(required)) issues.push({ path: required, message: `Élément obligatoire absent de la sauvegarde : ${required}.` });
  }
  return issues;
}

/** Compatibilité des migrations d'une archive avec le logiciel : inconnues (plus récentes) et à appliquer. */
export function migrationCompatibility(applied: readonly string[], known: readonly string[]): { unknown: string[]; pending: string[] } {
  const knownSet = new Set(known);
  const appliedSet = new Set(applied);
  return {
    unknown: applied.filter((id) => !knownSet.has(id)),
    pending: known.filter((id) => !appliedSet.has(id)),
  };
}
