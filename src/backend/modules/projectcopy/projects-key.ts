/**
 * Clé des projets et clé de chaque dossier, dans une base : lire, tirer, renouveler. Aucun dossier n'est touché ici : `keys.ts` pose ensuite.
 *
 * Ces fonctions reçoivent la base, et non l'Espace de travail ouvert : un renouvellement se fait dans la copie rechiffrée de la base, avant
 * qu'elle prenne la place de l'ancienne (`workspace/key-renewal.ts`). Toutes celles qui écrivent s'appellent dans une transaction.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_KEY_MAX_PREVIOUS, type ProjectKeyRefusal } from '../../../core/contracts/project-copy';
import type { Db } from '../../db/sqlite';
import { PROJECTS_KEY_DUE_META, PROJECTS_KEY_META } from '../../workspace/project-keys';
import { recoveryReference } from '../../workspace/recovery-file';
import { base64Of, copyError, KEY_BYTES, sha256Hex } from './crypto';
import { drawProjectKey, openWithWorkspace, parseKeyFile, renewedKeyFile, resealedForWorkspace, serializeKeyFile, type ProjectIdentity, type ProjectKeyFile, type ProjectKeyring, type ProjectsKey } from './key-file';

export interface KeyRow {
  folder_id: string;
  project_id: string;
  key_file: string;
  known_sha256: string;
  placed_sha256: string | null;
  refusal: ProjectKeyRefusal | null;
}

/** Clé des projets remplacée : elle ne ferme plus rien. */
export interface FormerProjectsKey extends ProjectsKey {
  /**
   * Ouvre encore un dossier sans preuve : remplacée après le retour à une sauvegarde. `false` : remplacée par un renouvellement, une autre
   * personne a pu la garder ; elle lit seulement ce que d'anciens rattachements ont laissé.
   */
  opens: boolean;
}
export interface ProjectsKeys {
  now: ProjectsKey;
  former: FormerProjectsKey[];
}

/** Contenus voulus dont l'empreinte est gardée : un par geste sur la clé de secours, la clé ou le mot de passe du projet. */
const KNOWN_MAX = 500;

const keyShape = { keyId: z.string().max(64), key: base64Of(KEY_BYTES) };
const ProjectsKeySchema = z.strictObject({ ...keyShape, createdAt: z.string().max(64), former: z.array(z.strictObject({ ...keyShape, opens: z.boolean() })).optional() });

export const identityOf = (row: { folder_id: string; project_id: string }): ProjectIdentity => ({ folderId: row.folder_id, projectId: row.project_id });

/* ------------------------------------------------------------------ Clé des projets */

export function readProjectsKeys(db: Db): ProjectsKeys | null {
  const row = db.get<{ value: string }>('SELECT value FROM workspace_meta WHERE key = ?', PROJECTS_KEY_META);
  if (!row) return null;
  const { keyId, key, former = [] } = ProjectsKeySchema.parse(JSON.parse(row.value));
  return { now: { keyId, key: Buffer.from(key, 'base64') }, former: former.map((f) => ({ ...f, key: Buffer.from(f.key, 'base64') })) };
}

/** Tire une clé des projets ; `former` : celles qu'elle remplace. */
function drawProjectsKey(db: Db, at: string, former: readonly FormerProjectsKey[]): ProjectsKey {
  const now = { keyId: randomUUID(), key: randomBytes(KEY_BYTES) };
  const text = JSON.stringify({ keyId: now.keyId, key: now.key.toString('base64'), createdAt: at, ...(former.length > 0 ? { former: former.map((f) => ({ ...f, key: f.key.toString('base64') })) } : {}) });
  db.run('INSERT INTO workspace_meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', PROJECTS_KEY_META, text);
  db.run('DELETE FROM workspace_meta WHERE key = ?', PROJECTS_KEY_DUE_META);
  return now;
}

/** Cette base vient d'une sauvegarde : sa clé des projets a pu être remplacée depuis, elle ne doit plus rien fermer. */
export const projectsKeyDue = (db: Db): boolean => db.get('SELECT 1 AS x FROM workspace_meta WHERE key = ?', PROJECTS_KEY_DUE_META) !== undefined;

/** La clé des projets qui ferme, tirée au premier besoin. */
export function ensureProjectsKey(db: Db, at: string): ProjectsKey {
  if (projectsKeyDue(db)) return replaceProjectsKey(db, at);
  return readProjectsKeys(db)?.now ?? drawProjectsKey(db, at, []);
}

/**
 * Cette base est revenue à un état d'avant : clé des projets neuve, même clé et même mot de passe pour chaque dossier. Celle d'avant ouvre
 * encore, sinon il faudrait une preuve pour chaque dossier rangé depuis la sauvegarde.
 */
export function replaceProjectsKey(db: Db, at: string): ProjectsKey {
  const before = readProjectsKeys(db);
  const opened = before === null ? [] : keyRows(db).flatMap((row) => openedQuietly(db, row) ?? []);
  const projects = drawProjectsKey(db, at, before === null ? [] : [{ ...before.now, opens: true }, ...before.former]);
  for (const { file, ring } of opened) storeKeyFile(db, resealedForWorkspace(file, ring, projects));
  return projects;
}

/* ------------------------------------------------------------------ Clé de chaque dossier */

const ROW = 'SELECT folder_id, project_id, key_file, known_sha256, placed_sha256, refusal FROM project_copy_keys WHERE key_file IS NOT NULL';
export const keyRow = (db: Db, folderId: string): KeyRow | null => db.get<KeyRow>(`${ROW} AND folder_id = ?`, folderId) ?? null;
export const keyRows = (db: Db): KeyRow[] => db.all<KeyRow>(`${ROW} ORDER BY folder_id`);

/** Fichier voulu et trousseau d'une ligne de la base. Une ligne que la clé des projets n'ouvre pas est une base abîmée. */
export function openedRow(db: Db, row: KeyRow): { file: ProjectKeyFile; ring: ProjectKeyring } {
  const reading = parseKeyFile(row.key_file, identityOf(row));
  const projects = readProjectsKeys(db)?.now;
  const ring = reading.kind === 'ok' && projects ? openWithWorkspace(reading.file, projects) : null;
  if (reading.kind !== 'ok' || !ring) throw copyError('keyDamaged');
  return { file: reading.file, ring };
}
function openedQuietly(db: Db, row: KeyRow): { file: ProjectKeyFile; ring: ProjectKeyring } | null {
  try {
    return openedRow(db, row);
  } catch {
    return null;
  }
}

/** Identifiant de la clé voulue pour ce dossier, sans l'ouvrir ; `null` : aucune, ou ligne illisible. */
export function wantedKeyId(db: Db, folderId: string): string | null {
  const row = keyRow(db, folderId);
  const reading = row && parseKeyFile(row.key_file, identityOf(row));
  return reading?.kind === 'ok' ? reading.file.keyId : null;
}

/** Note le contenu voulu du fichier de clé. `found` : contenu trouvé dans le dossier, que la personne vient de reprendre. */
export function storeKeyFile(db: Db, file: ProjectKeyFile, found?: Uint8Array): void {
  const text = serializeKeyFile(file);
  const row = keyRow(db, file.folderId);
  const known = JSON.parse(row?.known_sha256 ?? '[]') as string[];
  // Clé changée : la dernière copie est fermée avec celle d'avant, une autre est à faire, même après un arrêt.
  if (row && wantedKeyId(db, file.folderId) !== file.keyId) db.run('UPDATE project_copy_folders SET head_event = NULL WHERE folder_id = ?', file.folderId);
  const all = [...known, ...(found ? [sha256Hex(found)] : []), sha256Hex(text)].slice(-KNOWN_MAX);
  db.run(
    `INSERT INTO project_copy_keys (folder_id, project_id, key_file, known_sha256) VALUES (?, ?, ?, ?)
     ON CONFLICT (folder_id) DO UPDATE SET key_file = excluded.key_file, known_sha256 = excluded.known_sha256, refusal = NULL`,
    file.folderId,
    file.projectId,
    text,
    JSON.stringify(all),
  );
}

/** Clé neuve pour ce dossier, sans mot de passe ; s'il en avait un, la base retient que la personne doit en choisir un autre. */
export function renewRow(db: Db, row: KeyRow, projects: ProjectsKey, before: { file: ProjectKeyFile; ring: ProjectKeyring } | null, at: string, next?: ProjectKeyring): void {
  const sheet = recoveryReference(db);
  // Ligne abîmée : sa clé est déjà perdue, une neuve la remplace.
  storeKeyFile(db, before ? renewedKeyFile(before.file, before.ring, { projects, sheet }, PROJECT_KEY_MAX_PREVIOUS, next).file : drawProjectKey(identityOf(row), projects, sheet));
  if (before?.file.envelopes.password) db.run('UPDATE project_copy_keys SET password_dropped_at = ? WHERE folder_id = ?', at, row.folder_id);
}

/* ------------------------------------------------------------------ Renouvellement de tout */

/** Dossiers d'aujourd'hui dont le fichier de clé ne peut plus recevoir d'ancienne clé : sans eux, rien ne commence. */
export function refuseCrowded(db: Db): void {
  const held = new Map(db.all<{ folder_id: string; name: string }>('SELECT f.folder_id, p.name FROM project_folders f JOIN projects p ON p.id = f.project_id WHERE p.deleted_at IS NULL AND f.kept = 1').map((r) => [r.folder_id, r.name]));
  for (const row of keyRows(db)) {
    const name = held.get(row.folder_id);
    const reading = name === undefined ? null : parseKeyFile(row.key_file, identityOf(row));
    if (reading?.kind === 'ok') refuseFull(reading.file, name!);
  }
}
/** Une clé de plus ferait tomber la plus ancienne, et ce qu'elle seule ouvre. */
export function refuseFull(file: ProjectKeyFile, name: string): void {
  if (file.previous.length >= PROJECT_KEY_MAX_PREVIOUS) {
    throw new PosError('CONFLICT', `Le projet « ${name} » a déjà changé ${PROJECT_KEY_MAX_PREVIOUS} fois de clé : son dossier ne peut pas en recevoir une autre. Ramenez ce projet dans l’Espace de travail, puis rangez-le de nouveau dans son dossier. Le mot de passe peut être changé sans renouveler la clé. Aucune clé n’a changé.`, { reason: 'keyCrowded' });
  }
}

/**
 * Clé des projets neuve, et clé neuve pour chaque dossier, même ancien ou d'un projet à la corbeille : le reprendre un jour remettrait sinon
 * en service une clé qu'une autre personne a pu garder. Les clés d'avant lisent encore ce qu'elles ont fermé.
 */
export function renewEveryKey(db: Db, at: string): void {
  const before = readProjectsKeys(db);
  const rows = keyRows(db).map((row) => ({ row, opened: openedQuietly(db, row) }));
  if (before === null && rows.length === 0) return;
  const former = before === null ? [] : [before.now, ...before.former].map((key) => ({ keyId: key.keyId, key: key.key, opens: false }));
  const projects = drawProjectsKey(db, at, former);
  for (const { row, opened } of rows) renewRow(db, row, projects, opened, at);
  db.run("UPDATE project_copy_keys SET renewal = CASE WHEN key_file IS NOT NULL AND folder_id IN (SELECT folder_id FROM project_folders WHERE kept = 1) THEN 'due' END");
}
