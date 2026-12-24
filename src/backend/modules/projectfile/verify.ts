/**
 * Vérification d'un fichier du projet reçu (F1A) : rien n'est écrit dans l'espace du receveur. Les fautes de structure,
 * d'intégrité et de sécurité sont des **erreurs** (`details.reason` stable, phrase française, aucune valeur du fichier
 * recopiée) ; ce qui est valide mais ne s'applique pas ici (projet déjà présent, code pris, méthode, Dossier des documents)
 * est rendu en **obstacles**. Ordre du moins cher au plus cher : recoupement en-tête et corps, compatibilité des versions,
 * base de contrôle en mémoire dont le schéma est copié de celui du receveur (contraintes, clés étrangères, JSON, portée de
 * chaque ligne), règles de ligne, comparaisons avec le receveur (en lecture).
 */
import type { ProjectFileBlocker, ProjectFileInspection, ProjectFileInspectedFile } from '../../../core/contracts/api/projectfile';
import type { Actor } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { PROJECT_FILE_LIMITS, PROJECT_FILE_PHRASES, type ProjectFileBody, type ProjectFileHeader, type ProjectFileReason } from '../../../core/contracts/project-file';
import { isPortableSegment, isSafeArchivePath, windowsReservedSegment } from '../../../core/domain/archive-paths';
import { UUID_PATTERN } from '../../../core/domain/ids';
import { hasDirectionControl } from '../../../core/domain/card-notes';
import { validateMethodDefinition } from '../../../core/domain/method-validation';
import { displayText, historyRelation, migrationSides, parseProjectFileBody } from '../../../core/domain/project-file';
import { plural } from '../../../core/domain/text';
import { isLibraryKey, libraryEntry, matchesLibrary } from '../../../core/studio/library';
import { SqliteDb, type Db } from '../../db/sqlite';
import { checksumOf } from '../../util/hash';
import { documentsFolderOf, requireDataIntegrity, requiredFiles } from '../../workspace/integrity';
import type { WorkspaceSession } from '../../workspace/session';
import { asideEvents } from '../../workspace/aside-events';
import { isStationHistory, stationDataOf } from './station-data';
import { rowVerdict, scopedTables, type ScopeReader } from './scopes';
import type { BackendModule } from '../types';
import { fileError, type ReadFile } from './read';
import { classifyTables, orderByDependencies, outgoingRefs, type OutgoingRef, type TableClass } from './select';
import { readSchema, type Schema } from './schema-info';
import { relayInspection } from './relay';
import { isErased, planUpdate, type UpdatePlan } from './update';
import { fileStatesOf } from './file-states';
import { signatureView } from './judge';
import { join } from 'node:path';
import { logTech } from '../../app/tech-log';

export interface VerifyInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  /** Profil de l'installation du receveur. */
  profile: Actor;
  path: string;
  read: ReadFile;
  /** F3 : un projet déjà présent est jugé pour une mise à jour (gardes U1 à U13 de `update.ts`) au lieu de l'obstacle `already_present`. */
  forUpdate?: boolean;
  /**
   * Copie reprise dans le dossier de son projet (D-485) : ses documents y sont déjà, aucun Dossier des documents n'est demandé et rien n'est
   * cherché sur ce poste. `replace` : la personne a vu deux suites différentes et choisit celle-ci.
   */
  folder?: FolderSource | undefined;
}

export interface FolderSource {
  replace: boolean;
  /** Base de contrôle, avec les lignes du fichier, avant sa fermeture : de quoi relever ce que le dossier doit contenir. */
  onRows?: (rows: Db) => void;
}

export interface Verified {
  inspection: ProjectFileInspection;
  header: ProjectFileHeader;
  body: ProjectFileBody;
  /** Plan de mise à jour (lecture seule) ; `null` : création, ou une garde de mise à jour est un obstacle. */
  plan: UpdatePlan | null;
}

const hostile = (): PosError => fileError('hostile');
// D-274 (réponse 9 du propriétaire, demande D6 de BAO-21) : les colonnes d'acteur (visas) désignent un ancien compte ou un profil,
// pas une ligne du fichier ; les visas partent avec le fichier du projet.
const ID_NOT_A_ROW = new Set(['actor_id', 'author_id', 'account_id', 'source_id', 'correlation_id', 'entity_id', 'decision_ref', 'template_id', 'template_version_id', 'decided_by_account_id', 'created_by_actor_id', 'ended_by_actor_id', 'given_by_actor_id', 'reviewer_account_id']);
const PATH_COLUMNS = new Set(['relative_path', 'working_path', 'stored_path', 'file_path']);
const DAY_MS = 86_400_000;
const UUID_IN_TEXT = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/* ------------------------------------------------------------------ Recoupement en-tête et corps ----------- */

function crossCheck(header: ProjectFileHeader, body: ProjectFileBody): void {
  const altered = (): never => {
    throw fileError('altered');
  };
  if (!sameJson(header.project, body.meta.project) || !sameJson(header.schema.migrations, body.meta.migrations) || !sameJson(header.history, body.meta.history) || !sameJson(header.counts, body.meta.counts)) altered();
  const actual = Object.fromEntries(body.tables.map((t) => [t.name, t.rows.length]));
  if (!sameJson(Object.entries(actual).sort(), Object.entries(header.counts).sort())) altered();
  const events = body.tables.find((t) => t.name === 'events');
  const eventRows = events?.rows ?? [];
  const last = eventRows[eventRows.length - 1];
  const idCol = events?.columns.indexOf('id') ?? -1;
  const atCol = events?.columns.indexOf('at') ?? -1;
  const head = last && idCol >= 0 ? { eventId: String(last[idCol]), at: String(last[atCol]) } : null;
  if (header.history.events !== eventRows.length || !sameJson(header.history.head, head)) altered();
  const projects = body.tables.find((t) => t.name === 'projects');
  const row = projects?.rows.length === 1 ? Object.fromEntries(projects.columns.map((c, i) => [c, projects.rows[0]![i]])) : null;
  const p = header.project;
  if (!row || row.id !== p.id || row.name !== p.name || (row.code ?? '') !== p.code || row.status !== p.status || row.method_key !== p.methodKey || row.method_version !== p.methodVersion) altered();
  // Projet supprimé (A5) : un fichier ne porte jamais de date de suppression (contenu reçu) ; refusé, jamais appliqué.
  if (row?.deleted_at !== undefined && row.deleted_at !== null) throw hostile();
  if (body.method.key !== p.methodKey || body.method.version !== p.methodVersion) throw hostile();
}

/* ------------------------------------------------------------------ Compatibilité des versions ------------- */

/**
 * Fichier fabriqué par un logiciel plus récent que celui de ce poste : versions de la base en avance, ou (SM-13) méthode d'un
 * format que ce poste ne sait pas lire.
 */
const FILE_NEWER_TEXT = 'Ce fichier a été fabriqué avec une version plus récente de Project OS que la vôtre : mettez le logiciel à jour ici, puis recommencez. Rien n’a été modifié.';

function checkCompatibility(session: WorkspaceSession, header: ProjectFileHeader, body: ProjectFileBody, schema: Schema, classes: ReadonlyMap<string, TableClass>): void {
  const side = migrationSides(
    session.db.all<{ id: string }>('SELECT id FROM _migrations').map((m) => m.id),
    header.schema.migrations,
  );
  // `details.side` nomme le côté en retard (seules les listes de versions le disent) ; absent quand les colonnes diffèrent à versions égales.
  const differs = (text: string, withSide?: Exclude<typeof side, 'same'>): never => {
    throw new PosError('VALIDATION', text, withSide ? { reason: 'schema_differs', side: withSide } : { reason: 'schema_differs' });
  };
  if (side === 'file-newer') differs(FILE_NEWER_TEXT, side);
  if (side === 'here-newer') differs('Ce fichier a été fabriqué avec une version plus ancienne de Project OS que la vôtre : demandez à son auteur de mettre son logiciel à jour et de refaire le fichier. Rien n’a été modifié.', side);
  if (side === 'both') differs('Ce fichier et votre logiciel ne sont pas à la même version : mettez le logiciel à jour des deux côtés, puis refaites le fichier. Rien n’a été modifié.', side);
  const carried = new Set([...classes].filter(([, c]) => c.kind === 'carried').map(([t]) => t));
  const inFile = new Set<string>();
  for (const t of body.tables) {
    if (!carried.has(t.name)) throw hostile();
    inFile.add(t.name);
    const expected = schema.get(t.name)!.columns.map((c) => c.name).filter((c) => !(t.name === 'events' && c === 'seq'));
    if (!sameJson([...expected].sort(), [...t.columns].sort())) differs(PROJECT_FILE_PHRASES.schema_differs);
  }
  for (const name of carried) if (!inFile.has(name)) differs(PROJECT_FILE_PHRASES.schema_differs);
}

/* ------------------------------------------------------------------ Base de contrôle ---------------------- */

function buildControl(session: WorkspaceSession, schema: Schema, header: ProjectFileHeader, body: ProjectFileBody, definition: Record<string, unknown>, checksum: string, clearable: readonly OutgoingRef[]): SqliteDb {
  const control = new SqliteDb(':memory:');
  try {
    const ddl = session.db.all<{ sql: string }>(
      "SELECT sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 ELSE 2 END, rowid",
    );
    for (const d of ddl) control.exec(d.sql);
    control.exec('PRAGMA foreign_keys = ON');
    control.transaction(() => {
      control.exec('PRAGMA defer_foreign_keys = ON');
      control.run(
        `INSERT INTO method_versions (method_key, version, status, origin, name, description, definition, checksum, created_at, created_by, published_at, published_by)
         VALUES (?, ?, 'published', 'imported', ?, ?, ?, ?, ?, 'fichier', ?, 'fichier')`,
        header.project.methodKey,
        header.project.methodVersion,
        String(definition.name ?? ''),
        String(definition.description ?? ''),
        JSON.stringify(definition),
        checksum,
        header.createdAt,
        header.createdAt,
      );
      for (const t of orderByDependencies(body.tables.map((x) => x.name), schema)) {
        const table = body.tables.find((x) => x.name === t)!;
        const sql = `INSERT INTO "${table.name}" (${table.columns.map((c) => `"${c}"`).join(', ')}) VALUES (${table.columns.map(() => '?').join(', ')})`;
        // Les lignes visées par ces clés (modèles de documents) ne sont pas dans le fichier : elles ne s'y jugent pas.
        const cleared = clearable.filter((r) => r.table === table.name).map((r) => table.columns.indexOf(r.column));
        for (const row of table.rows) control.run(sql, ...row.map((v, i) => (cleared.includes(i) ? null : v)));
      }
    });
    return control;
  } catch {
    control.close();
    throw hostile();
  }
}

/* ------------------------------------------------------------------ Règles de ligne ---------------------- */

// ATQ-03 (audit du 21/12/2026) : un nom qui inverse son affichage (« Compte-rendu‮fdp.chm ») rend le fichier reçu hostile.
const safeSegment = (s: string): boolean => isSafeArchivePath(s, 255) && !s.includes('/') && windowsReservedSegment(s) === null && isPortableSegment(s) && !hasDirectionControl(s);

function pathIsSafe(p: string): boolean {
  return isSafeArchivePath(p, 1024) && windowsReservedSegment(p) === null && !p.split('/').includes('.contents');
}

/**
 * Paires enfant → parent dont les deux lignes portent chacune `card` et doivent désigner la MÊME carte. Un fichier signé falsifié
 * ne peut pas ranger les cases d'une carte dans la liste d'une autre. Les autres paires relevées (modèles de carte, boutons, séries et
 * occurrences d'automatisation) n'ont pas de colonne carte des deux côtés : voir le journal de CORR-PROJETFILE-LISTES.
 */
const SAME_CARD_PAIRS: readonly { child: string; ref: string; parent: string; card: string }[] = [{ child: 'checklist_items', ref: 'list_id', parent: 'checklist_lists', card: 'item_id' }];

function judgeRows(control: SqliteDb, modules: readonly BackendModule[], header: ProjectFileHeader, body: ProjectFileBody, now: number, classes: ReadonlyMap<string, TableClass>): { uuids: Set<string>; owned: Set<string>; authors: Map<string, { name: string; events: number }> } {
  const P = header.project.id;
  const scoped = scopedTables(modules);
  const eventKinds = new Set(stationDataOf(modules).eventKinds);
  const uuids = new Set<string>();
  const owned = new Set<string>([P]);
  const refs: string[] = [];
  const authors = new Map<string, { name: string; events: number }>();
  const reader: ScopeReader = { get: (sql, ...params) => control.get(sql, ...params) };
  const inProject = { readableProjects: new Set([P]) };
  const nowhere = { readableProjects: new Set<string>() };

  for (const table of body.tables) {
    const cls = classes.get(table.name);
    const scope = cls?.kind === 'carried' ? scoped.get(table.name)?.scope : undefined;
    if (!scope) throw hostile();
    const colIndex = new Map(table.columns.map((c, i) => [c, i] as const));
    const cacheIn = new Map();
    const cacheOut = new Map();
    // Les lignes sont relues de la base de contrôle (valeurs telles que la base les a acceptées).
    const rows = control.all<Record<string, unknown>>(`SELECT * FROM "${table.name}"`);
    for (const r of rows) {
      // Portée : le projet du fichier est la seule vue ; une ligne de portée espace ou d'origine seule n'est pas du projet.
      if (rowVerdict(reader, scope, r, inProject, cacheIn) !== 'delivered' || rowVerdict(reader, scope, r, nowhere, cacheOut) !== 'out-of-scope') throw hostile();
      for (const [c, v] of Object.entries(r)) {
        if (typeof v !== 'string') continue;
        if ((c === 'id' || c.endsWith('_id')) && !ID_NOT_A_ROW.has(c) && !UUID_PATTERN.test(v)) throw hostile();
        if (c === 'id' && table.name !== 'events') owned.add(v);
        else if (c.endsWith('_id') && !ID_NOT_A_ROW.has(c)) refs.push(v);
        if (PATH_COLUMNS.has(c) && !pathIsSafe(v)) throw hostile();
        if (table.name !== 'events') for (const m of v.matchAll(UUID_IN_TEXT)) uuids.add(m[0]);
      }
      pathRules(table.name, r);
      if (table.name === 'events') eventRule(r, P, eventKinds, now, uuids, authors);
    }
    void colIndex;
  }
  // Toute référence d'une ligne désigne une ligne du fichier (ou le projet) : jamais un objet absent ou d'un autre projet.
  for (const ref of refs) if (!owned.has(ref)) throw hostile();
  // Cohérence parent-enfant : un enfant porte la même carte que le parent qu'il désigne (CORR-PROJETFILE-LISTES).
  for (const pair of SAME_CARD_PAIRS) {
    if (!classes.has(pair.child) || !classes.has(pair.parent)) continue;
    if (control.get(`SELECT 1 AS x FROM "${pair.child}" c JOIN "${pair.parent}" p ON p.id = c."${pair.ref}" WHERE c."${pair.card}" IS NOT p."${pair.card}" LIMIT 1`)) throw hostile();
  }
  return { uuids, owned, authors };
}

function pathRules(table: string, r: Record<string, unknown>): void {
  const s = (c: string): string => String(r[c] ?? '');
  switch (table) {
    case 'document_versions':
      if (s('relative_path') !== `files/documents/${s('document_id')}/versions/${s('file_name')}` || !s('file_name').startsWith(`v${s('version')}-`) || !safeSegment(s('file_name'))) throw hostile();
      break;
    case 'document_details': {
      const prefix = `files/documents/${s('document_id')}/`;
      const rest = s('working_path').slice(prefix.length);
      if (!s('working_path').startsWith(prefix) || !safeSegment(rest) || rest === 'versions') throw hostile();
      break;
    }
    case 'meeting_attachments':
      if (s('relative_path') !== `files/meetings/${s('meeting_id')}/${s('id')}-${s('file_name')}` || !safeSegment(s('file_name'))) throw hostile();
      break;
    case 'card_files':
      if (s('relative_path') !== `files/cards/${s('item_id')}/${s('id')}-${s('file_name')}` || !safeSegment(s('file_name'))) throw hostile();
      break;
    case 'import_batches':
      if (r.stored_path !== null) throw hostile();
      break;
    default:
      for (const c of PATH_COLUMNS) if (c in r && r[c] !== null) throw hostile();
  }
}

function eventRule(r: Record<string, unknown>, P: string, eventKinds: ReadonlySet<string>, now: number, uuids: Set<string>, authors: Map<string, { name: string; events: number }>): void {
  if (r.project_id !== P) throw hostile();
  if (isStationHistory({ action: String(r.action), entity_kind: String(r.entity_kind) }, eventKinds)) throw hostile();
  const entity = String(r.entity_id);
  if (!UUID_PATTERN.test(entity)) throw hostile();
  if (r.correlation_id !== null && !UUID_PATTERN.test(String(r.correlation_id))) throw hostile();
  const at = Date.parse(String(r.at));
  if (!Number.isFinite(at)) throw hostile();
  // Un événement daté au-delà de l'horloge d'ici + 1 jour : l'horloge de l'autre poste avance, ce n'est pas un fichier hostile.
  if (at > now + DAY_MS) throw fileError('clock_ahead');
  for (const m of entity.matchAll(UUID_IN_TEXT)) uuids.add(m[0]);
  for (const c of ['changes', 'data'] as const) {
    const text = r[c];
    if (typeof text !== 'string') continue;
    for (const m of text.matchAll(UUID_IN_TEXT)) uuids.add(m[0]);
    if (c === 'data') {
      let d: unknown;
      try {
        d = JSON.parse(text);
      } catch {
        throw hostile();
      }
      if (d && typeof d === 'object' && !Array.isArray(d) && 'toProjectId' in d && (d as { toProjectId: unknown }).toProjectId !== P) throw hostile();
    }
  }
  const who = String(r.actor_id ?? '');
  const entry = authors.get(who) ?? { name: String(r.actor_name ?? ''), events: 0 };
  entry.name = String(r.actor_name ?? entry.name);
  entry.events += 1;
  authors.set(who, entry);
}

/* ------------------------------------------------------------------ Comparaisons avec le receveur ---------- */

const chunks = <T>(list: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Lignes du receveur qui portent déjà l'une de ces valeurs dans `column` de `table` (lecture seule). */
function existingIn(session: WorkspaceSession, table: string, column: string, values: readonly string[]): string[] {
  const out: string[] = [];
  for (const part of chunks(values, 400)) {
    out.push(...session.db.all<{ v: string }>(`SELECT "${column}" AS v FROM "${table}" WHERE "${column}" IN (${part.map(() => '?').join(',')})`, ...part).map((r) => r.v));
  }
  return out;
}

/** Colonnes à valeur unique d'une table du receveur (clé primaire simple, index unique d'une seule colonne). */
export function uniqueColumns(session: WorkspaceSession, table: string): string[] {
  const cols = new Set<string>();
  const pk = session.db.all<{ name: string; pk: number }>('SELECT name, pk FROM pragma_table_info(?)', table).filter((c) => c.pk > 0);
  if (pk.length === 1) cols.add(pk[0]!.name);
  for (const idx of session.db.all<{ name: string; unique: number }>('SELECT name, "unique" FROM pragma_index_list(?)', table)) {
    if (idx.unique !== 1) continue;
    const info = session.db.all<{ name: string }>('SELECT name FROM pragma_index_info(?)', idx.name);
    if (info.length === 1) cols.add(info[0]!.name);
  }
  return [...cols];
}

function methodBlocker(session: WorkspaceSession, def: Record<string, unknown>, checksum: string): { blocker: ProjectFileBlocker | null; present: boolean } {
  const key = String(def.key);
  const version = String(def.version);
  const row = session.db.get<{ checksum: string; status: string }>('SELECT checksum, status FROM method_versions WHERE method_key = ? AND version = ?', key, version);
  const unavailable = (message: string): { blocker: ProjectFileBlocker; present: boolean } => ({ blocker: { reason: 'method_unavailable', message }, present: false });
  if (key.startsWith('builtin.')) {
    return row && row.checksum === checksum ? { blocker: null, present: true } : unavailable('La méthode de ce projet est fournie avec une autre version du logiciel : mettez Project OS à jour, puis recommencez. Rien n’a été modifié.');
  }
  if (isLibraryKey(key) && !matchesLibrary(def as never)) {
    return unavailable(
      libraryEntry(key, version)
        ? 'La méthode prête à l’emploi de ce projet ne correspond pas à celle de votre logiciel : mettez Project OS à jour, puis recommencez. Rien n’a été modifié.'
        : 'La méthode prête à l’emploi de ce projet n’existe pas dans votre version du logiciel : mettez Project OS à jour, puis recommencez. Rien n’a été modifié.',
    );
  }
  if (!row) return { blocker: null, present: false };
  if (row.checksum !== checksum) return { blocker: { reason: 'method_conflict', message: PROJECT_FILE_PHRASES.method_conflict }, present: true };
  if (row.status === 'draft') return unavailable('Une version de cette méthode existe ici en brouillon : publiez-la ou archivez-la, puis recommencez. Rien n’a été modifié.');
  return { blocker: null, present: true };
}

/* ------------------------------------------------------------------ Vérification complète ----------------- */

/**
 * Un fichier hostile peut déclencher une erreur que ce code n'a pas prévue : elle devient un refus générique (`hostile`), qui ne
 * recopie aucune valeur du fichier (le message d'une erreur système pourrait la citer, et la trace de l'appel avec lui).
 */
export async function verifyProjectFile(input: VerifyInput): Promise<Verified> {
  try {
    return await verifyUnguarded(input);
  } catch (e) {
    if (PosError.is(e)) throw e;
    throw hostile();
  }
}

async function verifyUnguarded(input: VerifyInput): Promise<Verified> {
  const { session, modules, read } = input;
  const header = read.header;
  const judged = parseProjectFileBody(read.bodyValue, read.limits);
  if (!judged.ok) throw hostile();
  const body = judged.body;
  crossCheck(header, body);
  const schema = readSchema(session.db);
  const { classes } = classifyTables(modules, schema);
  checkCompatibility(session, header, body, schema, classes);
  const checked = validateMethodDefinition(body.method);
  // Méthode d'un format inconnu de ce poste (SM-13, marqueur du lecteur) : le fichier vient d'un logiciel plus récent, il n'est pas
  // « hostile ». Une méthode seulement mal formée le reste.
  if (!checked.ok && checked.unknownFormat) throw new PosError('VALIDATION', FILE_NEWER_TEXT, { reason: 'schema_differs', side: 'file-newer' });
  if (!checked.ok || !checked.definition) throw hostile();
  const definition = body.method;
  const checksum = checksumOf(checked.definition);
  const now = Date.parse(session.now());

  const control = buildControl(session, schema, header, body, definition, checksum, outgoingRefs(schema, classes).clearable);
  let found: ReturnType<typeof judgeRows>;
  try {
    try {
      requireDataIntegrity(control, { fullJson: true });
      requiredFiles(control);
    } catch {
      throw hostile();
    }
    if (control.all('PRAGMA foreign_key_check').length > 0) throw hostile();
    found = judgeRows(control, modules, header, body, now, classes);
    input.folder?.onRows?.(control);
  } finally {
    control.close();
  }

  const P = header.project.id;
  const blockers: ProjectFileBlocker[] = [];
  const present = !!session.db.get('SELECT 1 AS x FROM projects WHERE id = ?', P);
  const eventTable = body.tables.find((t) => t.name === 'events')!;
  const fileEvents = eventTable.rows.map((r) => String(r[eventTable.columns.indexOf('id')]));
  let relation: ProjectFileInspection['relation'] = 'absent';
  let plan: UpdatePlan | null = null;
  if (present) {
    const kinds = new Set(stationDataOf(modules).eventKinds);
    const aside = asideEvents(session.db, P);
    const local = session.db
      .all<{ id: string; action: string; entity_kind: string }>('SELECT id, action, entity_kind FROM events WHERE project_id = ?', P)
      .filter((e) => !isStationHistory(e, kinds) && !aside.has(e.id))
      .map((e) => e.id);
    relation = historyRelation(local, fileEvents);
    if (!input.forUpdate) blockers.push({ reason: 'already_present', message: PROJECT_FILE_PHRASES.already_present });
    else {
      const planned = planUpdate({ session, modules, header, body, folder: input.folder });
      plan = planned.plan;
      blockers.push(...planned.blockers);
      // Un projet présent que ce poste n'a jamais donné ni rendu ne se met pas à jour : il reste aussi « déjà présent » (F1A, F2).
      if (planned.blockers.some((b) => b.reason === 'update_unknown')) blockers.push({ reason: 'already_present', message: PROJECT_FILE_PHRASES.already_present });
      const foreign = [...found.uuids].filter((u) => !found.owned.has(u));
      // Un élément supprimé pour de bon dans l'autre suite y est encore cité, alors qu'il est toujours ici, dans ce même projet : le Journal
      // de la copie du dossier le dit.
      const [entityAt, dataAt] = [eventTable.columns.indexOf('entity_id'), eventTable.columns.indexOf('data')];
      const purged = new Set(input.folder ? eventTable.rows.filter((r) => isErased(r[dataAt])).map((r) => String(r[entityAt])) : []);
      const ownItem = (id: string) => purged.has(id) && session.db.get('SELECT 1 AS x FROM items WHERE id = ? AND project_id = ?', id, P) !== undefined;
      if (existingIn(session, 'items', 'id', foreign).some((id) => !ownItem(id)) || existingIn(session, 'projects', 'id', foreign).length > 0) throw hostile();
    }
  } else {
    // Collisions : une clé du fichier déjà prise chez le receveur autrement que par ce projet (jamais l'écraser ni le toucher).
    for (const table of body.tables) {
      const idx = new Map(table.columns.map((c, i) => [c, i] as const));
      for (const col of uniqueColumns(session, table.name)) {
        if (!idx.has(col) || (table.name === 'projects' && col === 'code')) continue;
        const values = [...new Set(table.rows.map((r) => r[idx.get(col)!]).filter((v): v is string => typeof v === 'string'))];
        if (existingIn(session, table.name, col, values).length > 0) throw hostile();
      }
    }
    // Références croisées : un identifiant cité par le fichier qui est celui d'une ligne d'un autre projet du receveur.
    const foreign = [...found.uuids].filter((u) => !found.owned.has(u));
    for (const table of ['items', 'projects']) if (existingIn(session, table, 'id', foreign).length > 0) throw hostile();
  }
  const code = header.project.code;
  if (!present && code !== '' && session.db.get('SELECT 1 AS x FROM projects WHERE code = ? AND id <> ?', code, P)) blockers.push({ reason: 'code_taken', message: PROJECT_FILE_PHRASES.code_taken });
  const method = methodBlocker(session, definition, checksum);
  if (method.blocker) blockers.push(method.blocker);
  const documentsFolder = documentsFolderOf(session.db);
  const documentVersions = present && input.forUpdate ? (plan?.newDocumentVersions ?? 0) : (body.tables.find((t) => t.name === 'document_versions')?.rows.length ?? 0);
  if (documentVersions > 0 && documentsFolder === null && !input.folder) blockers.push({ reason: 'documents_folder_required', message: PROJECT_FILE_PHRASES.documents_folder_required });

  // État des fichiers chez le receveur (existence et taille seulement).
  const inspected = input.folder ? [] : body.files;
  const expected: { file: Omit<ProjectFileInspectedFile, 'state'>; path: string | null }[] = [];
  for (const f of inspected) {
    const t = body.tables.find((x) => x.name === f.table);
    const decl = modules.flatMap((m) => m.replication?.managedFiles ?? []).find((d) => d.table === f.table);
    const row = t?.rows.find((r) => String(r[t.columns.indexOf('id')]) === f.rowId);
    if (!t || !decl || !row) throw hostile();
    const relative = String(row[t.columns.indexOf(decl.pathColumn)]);
    const absolute = decl.locate ? decl.locate(session, relative, String(row[t.columns.indexOf(decl.sha256Column)]), f.rowId) : join(session.info.directory, ...relative.split('/'));
    expected.push({ file: { table: f.table, name: f.name, itemRef: f.itemRef, location: f.location, presentAtOrigin: f.presentAtOrigin }, path: absolute });
  }
  const states = await fileStatesOf(session, inspected.map((f, i) => ({ path: expected[i]!.path, size: f.size })));
  const files: ProjectFileInspectedFile[] = expected.map(({ file }, i) => ({ ...file, state: states[i]! }));

  // Auteurs et homonymes.
  const authors = [...found.authors].map(([id, a]) => ({ id, name: a.name, events: a.events })).sort((a, b) => b.events - a.events || a.id.localeCompare(b.id));
  const mine = input.profile;
  const homonyms: string[] = [];
  const sameName = authors.find((a) => a.id !== mine.id && a.name.trim().toLowerCase() === mine.name.trim().toLowerCase());
  // Constat neutre : la conduite (« vous pouvez encore changer votre nom une fois », « votre nom ne peut plus être changé ») dépend de l'état
  // du nom de ce poste et est écrite par l'écran, d'après `profile.nameStatus`.
  if (sameName) homonyms.push(`Des actions du fichier portent le même nom que le vôtre (« ${displayText(mine.name)} ») mais ont été faites sous un autre profil.`);
  const sameId = authors.find((a) => a.id === mine.id && a.name.trim().toLowerCase() !== mine.name.trim().toLowerCase());
  if (sameId) homonyms.push('Des actions du fichier portent votre profil sous un autre nom : si vous avez changé de nom depuis, tout va bien.');

  const items = body.tables.find((t) => t.name === 'items');
  const deletedItems = items ? items.rows.filter((r) => r[items.columns.indexOf('deleted_at')] !== null).length : 0;
  const warnings: string[] = [];
  // Relais (D-139 Q-RELAIS, ARB-R-21) : une méthode reçue avec une empreinte valide échappe aux contrôles de publication et d'import
  // (bornes, blocs de modules, prérequis impossible, contrôle « erreur » impossible). Le projet est repris ; la méthode est signalée
  // « à vérifier », et une ligne au journal technique du poste (SM-05 : code, méthode d'API, clé et version, nombre ; aucun texte).
  const methodProblems = session.methods.relayIssues(checked.definition);
  if (methodProblems.length > 0) {
    logTech({ code: 'METHOD_TO_VERIFY', method: session.callInfo().method ?? undefined, ref: `${checked.definition.key}@${checked.definition.version}`, count: methodProblems.length });
    warnings.push(
      `La méthode de ce projet est à vérifier : elle a été publiée avant les contrôles actuels et ${plural(methodProblems.length, 'point doit', 'points doivent')} être corrigé${methodProblems.length > 1 ? 's' : ''} (par exemple : ${displayText(methodProblems[0]!.message)}). Le projet est repris tel quel ; pour corriger, publiez une nouvelle version de la méthode, puis faites-y passer le projet.`,
    );
  }
  if (deletedItems > 0) warnings.push(`${plural(deletedItems, 'élément supprimé voyage', 'éléments supprimés voyagent')} avec le projet, avec leur contenu.`);
  const missing = files.filter((f) => f.state === 'missing' || f.state === 'size-differs' || f.state === 'unreachable').length;
  if (missing > 0) warnings.push(`${plural(missing, 'fichier', 'fichiers')} du projet ${missing > 1 ? 'ne sont pas retrouvés' : 'n’est pas retrouvé'} sur ce poste : ${missing > 1 ? 'ils apparaîtront' : 'il apparaîtra'} comme manquant${missing > 1 ? 's' : ''} jusqu’à ce que ${missing > 1 ? 'les fichiers soient rangés' : 'le fichier soit rangé'} dans le Dossier des documents.`);

  // Horloge d'un autre poste : un fichier daté de plus de 5 minutes dans le futur d'ici est signalé (jamais refusé : le refus est `clock_ahead`).
  const skew = Date.parse(header.createdAt) - now;
  if (Number.isFinite(skew) && skew > 5 * 60_000) warnings.push('Ce fichier est daté d’un moment qui n’est pas encore arrivé sur ce poste : vérifiez la date et l’heure des deux postes.');
  const { offerRaw: _offer, ...relayBase } = relayInspection(session, header, input.profile);
  void _offer;
  const updating = present && input.forUpdate === true;
  const relay = { ...relayBase, mode: updating ? ('update' as const) : ('create' as const), update: plan ? { counts: plan.counts, absence: plan.absence } : null };
  const p = header.project;
  const inspection: ProjectFileInspection = {
    path: input.path,
    signature: signatureView(read.signer, header),
    size: read.size,
    bodySha256: read.bodySha256,
    createdAt: header.createdAt,
    createdBy: header.createdBy,
    origin: header.origin,
    appVersion: header.appVersion,
    project: { id: p.id, name: p.name, code: p.code, status: p.status, methodKey: p.methodKey, methodVersion: p.methodVersion },
    counts: header.counts,
    events: header.history.events,
    head: header.history.head,
    notCarried: body.notCarried,
    authors,
    homonyms,
    method: { key: p.methodKey, version: p.methodVersion, status: method.present ? 'present' : 'to-add', name: displayText(String(definition.name ?? '')) },
    files,
    documentsFolderSet: documentsFolder !== null,
    deletedItems,
    relation,
    warnings,
    blockers,
    canApply: blockers.length === 0,
    relay,
  };
  void PROJECT_FILE_LIMITS;
  return { inspection, header, body, plan };
}

/**
 * Aperçu prêt à s'afficher : tout texte qui vient du fichier (auteurs, nom du projet, de l'espace d'origine, de la méthode, noms de
 * pièces, références, texte des homonymes) passe par `displayText` (contrôle et direction d'écriture retirés, coupé, idempotent).
 * Sur une **copie** : l'aperçu brut reste celui qu'`apply` emploie (les noms d'auteur y sont inscrits tels qu'ils sont dans le fichier).
 */
export function inspectionForDisplay(i: ProjectFileInspection): ProjectFileInspection {
  const text = displayText;
  return {
    ...i,
    createdBy: { id: text(i.createdBy.id), name: text(i.createdBy.name) },
    origin: { workspaceId: text(i.origin.workspaceId), workspaceName: text(i.origin.workspaceName) },
    appVersion: text(i.appVersion),
    project: { ...i.project, name: text(i.project.name), code: text(i.project.code), status: text(i.project.status), methodKey: text(i.project.methodKey), methodVersion: text(i.project.methodVersion) },
    authors: i.authors.map((a) => ({ ...a, id: text(a.id), name: text(a.name) })),
    homonyms: i.homonyms.map(text),
    method: { ...i.method, name: text(i.method.name) },
    files: i.files.map((f) => ({ ...f, name: text(f.name), itemRef: f.itemRef === null ? null : text(f.itemRef) })),
  };
}

export type { ProjectFileReason };
