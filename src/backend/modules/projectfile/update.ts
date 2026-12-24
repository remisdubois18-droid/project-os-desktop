/**
 * Mettre à jour un projet déjà présent par un fichier du projet (F3, étape 6, UC-42 partiel) : la seule fonction qui
 * **modifie des lignes existantes** à partir d'un fichier reçu. Rien n'est écrasé tant que toutes les gardes ne sont pas vraies :
 * U3 (une ligne de relais de ce poste porte un état commun), U4 (l'état d'ici **est** cet état commun, recalculé sur la
 * **même projection** que le don : `collectProject`), U5 (le fichier est strictement plus récent), U6 (chaque événement d'ici est
 * dans le fichier, identique), U7 (tables en ajout seul : lignes nouvelles et rien d'autre ; les autres : ajout, modification,
 * retrait de lignes **de la projection**), U8 (aucune clé du fichier ne désigne une ligne d'un autre projet ou hors projection),
 * U9 (colonnes propres au poste jamais écrasées), U10 (contrôles d'intégrité dans la transaction), U11 (Dossier des documents).
 * `planUpdate` ne lit que : il sert à l'aperçu puis, rejoué dans la transaction, à l'application (`writeUpdate`).
 * Aucun octet de document, de pièce ou d'enregistrement n'est lu, écrit ou supprimé (U12).
 *
 * **Copie du dossier du projet** (`folder`, D-485). Aucune ligne de relais ne porte d'état commun : l'historique d'ici en tient lieu, il doit
 * être tout entier dans la copie (U5, U6). `replace` : la personne a vu deux suites différentes et choisit celle du dossier ; les lignes que
 * seule l'autre portait sont retirées, ses événements restent au Journal, notés à part (`aside.ts`). L'appelant a gardé une copie de l'autre.
 */
import { allJsonGuards } from '../../workspace/json-guards';
import { extendEventChain, forgetChainCheck, lastEventSeq as lastSeqWritten } from '../../workspace/event-chain';
import type { ProjectFileBlocker } from '../../../core/contracts/api/projectfile';
import { PROJECT_FILE_PHRASES, type ProjectFileBody, type ProjectFileHeader } from '../../../core/contracts/project-file';
import { PosError } from '../../../core/contracts/errors';
import { canonicalRows, summarizeAbsence, type AbsenceEvent, type AbsenceSummary } from '../../../core/domain/project-relay';
import { historyRelation } from '../../../core/domain/project-file';
import { documentsFolderOf, requireDataIntegrity } from '../../workspace/integrity';
import type { WorkspaceSession } from '../../workspace/session';
import { sha256 } from '../../util/hash';
import type { BackendModule } from '../types';
import { isPurgedEventData, scrubPurgedJson } from '../../../core/trash';
import { formatDateFr } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { notePendingFiles } from '../trash/pending-files';
import { purgeableFile, withProtectionsLifted } from '../trash/purge';
import { dropItemData } from '../trash/purge-project';
import { asideContent, asideEvents, asidePlace, eventContent, FILE_TABLES, keepFileAside, keepRowAside, keepValueAside, liveEvent, moveAside, purgeAside, returnFiles, returnRows } from '../../workspace/aside-events';
import { keptDocument, originalContents } from '../../workspace/document-contents';
import { fileError } from './read';
import { ownerColumns } from './references';
import { RELAY_TABLE, commonStateRelay, offerOf, ownOfferIds, type RelayRow } from './relay';
import { collectProject, commonStateTables, orderByDependencies, outgoingRefs, type OutgoingRef, type Value } from './select';
import { primaryKeyOf, readSchema, type Schema } from './schema-info';
import { isStationHistory, stationDataOf } from './station-data';

export interface UpdateCounts {
  inserted: number;
  modified: number;
  retired: number;
}

interface TablePlan {
  name: string;
  columns: string[];
  key: string[];
  insert: Value[][];
  modify: { key: Value[]; set: [string, Value][] }[];
  retire: Value[][];
  /** Lignes modifiées retirées puis réinsérées (permutation de valeurs uniques, table sans enfant). */
  parked: { key: Value[]; row: Value[] }[];
}

export interface UpdatePlan {
  /** Ligne de relais qui porte l'état commun ; `null` : copie du dossier du projet. */
  line: RelayRow | null;
  counts: Record<string, UpdateCounts>;
  tables: TablePlan[];
  eventColumns: string[];
  newEvents: Value[][];
  absence: AbsenceSummary;
  /** Événements qui rejoignent la suite d'aujourd'hui (ils étaient notés à part) ou la quittent. */
  aside: { back: string[]; out: { id: string; content: string }[] };
  /** Événements d'ici dont le contenu a été effacé pour de bon dans l'autre suite : le jeton qui le remplace. */
  erased: { id: string; data: string }[];
  /** Objets d'ici que l'autre suite a supprimés pour de bon, et les lignes qui partent avec eux. */
  erasedItems: ReadonlySet<string>;
  /** Parmi eux, ceux que la personne a supprimés : éléments, points d'avancement, sondages. */
  erasedRoots: { table: string; id: string }[];
  /** Leurs titres : dits avant le choix. */
  erasedTitles: string[];
  /** Brouillons d'ici, jamais dans une copie, dont la réunion reçoit un autre brouillon : mis de côté. */
  displaced: string[];
  /**
   * Ce que seul ce poste garde d'un élément retiré, par table. Copie du dossier : il reste ici, hors du projet (`files` : documents et pièces
   * jointes). Retour d'un prêt : il part avec l'élément supprimé pour de bon.
   */
  left: Record<string, number>;
  /** Titres des éléments supprimés pour de bon ici, que l'autre suite contient encore. */
  returning: string[];
  /** Nombre de versions de documents que le fichier ajoute (le Dossier des documents doit être réglé, U11). */
  newDocumentVersions: number;
}

export interface Planned {
  blockers: ProjectFileBlocker[];
  plan: UpdatePlan | null;
}

export interface PlanInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  header: ProjectFileHeader;
  body: ProjectFileBody;
  /** La copie vient du dossier du projet. */
  folder?: { replace: boolean } | undefined;
}

/** Tables du poste rattachées à un élément sans clé étrangère, et la colonne qui le désigne. */
const ATTACHED: readonly (readonly [table: string, column: string])[] = [
  ['timesheets_entries', 'item_id'],
  ['timesheets_remaining', 'item_id'],
  ['resources_assignments', 'item_id'],
  ['meeting_private_notes', 'meeting_id'],
  ['recordings', 'meeting_id'],
  ['recording_transcripts', 'meeting_id'],
];
const DRAFTS = 'meeting_minutes_drafts';
/** Bulletins anonymes d'un sondage, gardés sur ce poste seulement. */
const BALLOTS = ['survey_ballot_answers', 'survey_ballot_counts'];
/** Ce que la corbeille supprime pour de bon. */
const TRASHED_TABLES: ReadonlySet<string> = new Set(['items', 'progress_reports', 'survey_defs']);

const hostile = (): PosError => fileError('hostile');
/** Tout identifiant cité dans un texte. */
export const UUID_IN_TEXT = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;
const keyText = (values: readonly Value[]): string => JSON.stringify(values);
const blocker = (reason: 'handed_back_update' | 'update_unknown' | 'changed_here' | 'already_current' | 'history_older' | 'history_diverged' | 'in_trash'): Planned => ({ blockers: [{ reason, message: PROJECT_FILE_PHRASES[reason] }], plan: null });

const stationColumns = (modules: readonly BackendModule[], table: string): string[] => modules.flatMap((m) => (m.replication?.stationColumns ?? []).filter((c) => c.table === table).map((c) => c.column));

/**
 * Colonnes propres au poste ou à l'Espace de travail d'une table : jamais comparées ni écrites sur une ligne existante. Un lien vers un modèle de
 * document se vide là où le modèle manque : au retour d'un prêt, celui d'ici reste, dans une table en ajout seul comme dans une autre.
 */
function ignoredColumns(modules: readonly BackendModule[], table: string, models: readonly OutgoingRef[]): Set<string> {
  const out = new Set<string>([...stationColumns(modules, table), ...models.filter((r) => r.table === table).map((r) => r.column)]);
  if (table === 'project_migrations') out.add('event_seq');
  return out;
}

/** Tables en ajout seul : un déclencheur refuse la modification ou la suppression (lu de `sqlite_master`, jamais listé en dur). */
function appendOnlyTables(session: WorkspaceSession): Set<string> {
  const out = new Set<string>();
  // Une garde JSON (D-397) refuse une valeur abîmée, pas une modification : sa table n'est pas en ajout seul.
  const guards = new Set(allJsonGuards().map((g) => g.name));
  for (const t of session.db.all<{ name: string; tbl_name: string; sql: string }>("SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL")) {
    if (guards.has(t.name)) continue;
    if (/\bBEFORE\s+(UPDATE|DELETE)\b/i.test(t.sql)) out.add(t.tbl_name);
  }
  return out;
}

/** Index uniques d'une table (colonnes nommées seulement ; un index d'expression est laissé à la contrainte de la base). */
function uniqueIndexes(session: WorkspaceSession, table: string): string[][] {
  const out: string[][] = [];
  for (const idx of session.db.all<{ name: string; unique: number; partial: number }>('SELECT name, "unique", partial FROM pragma_index_list(?)', table)) {
    if (idx.unique !== 1) continue;
    const cols = session.db.all<{ name: string | null }>('SELECT name FROM pragma_index_info(?) ORDER BY seqno', idx.name).map((c) => c.name);
    if (cols.some((c) => c === null)) continue;
    out.push(cols as string[]);
  }
  return out;
}

/** Suppression définitive qui a remplacé le contenu d'un événement par son jeton ; `null` : contenu intact. */
function erasureOf(data: unknown): string | null {
  if (typeof data !== 'string') return null;
  try {
    const value: unknown = JSON.parse(data);
    return isPurgedEventData(value) ? value.purged : null;
  } catch {
    return null;
  }
}
const isErased = (data: unknown): boolean => erasureOf(data) !== null;

/**
 * Suppressions définitives faites dans l'autre suite, d'après le Journal qu'elle porte. Celui d'un fichier prêté ou rendu dit aussi qui a
 * supprimé et quand (`purged`) : sans cette ligne, un contenu effacé n'est pas accepté. `ids` : les objets dont un événement a été effacé.
 */
export function erasuresOf(events: { columns: readonly string[]; rows: readonly (readonly Value[])[] }, folder: boolean): { accepts(row: readonly Value[]): boolean; ids: ReadonlySet<string> } {
  const [action, changes, data, entity] = ['action', 'changes', 'data', 'entity_id'].map((c) => events.columns.indexOf(c)) as [number, number, number, number];
  const told = new Set(events.rows.filter((r) => r[action] === 'purged').map((r) => (JSON.parse(String(r[data])) as { purgeId?: unknown } | null)?.purgeId));
  const accepts = (r: readonly Value[]): boolean => {
    const erasure = erasureOf(r[data]);
    return erasure !== null && r[changes] === '[]' && (folder || told.has(erasure));
  };
  return { accepts, ids: new Set(events.rows.filter(accepts).map((r) => String(r[entity]))) };
}

const q = (s: string): string => `"${s.replace(/"/g, '""')}"`;

/** Plan de mise à jour : lecture seule. Les refus d'un fichier hostile sont des erreurs ; les autres gardes sont des obstacles. */
export function planUpdate(input: PlanInput): Planned {
  const { session, modules, header, body } = input;
  const db = session.db;
  const P = header.project.id;
  const present = db.get<{ deleted_at: string | null }>('SELECT deleted_at FROM projects WHERE id = ?', P);
  if (!present) throw new PosError('INTERNAL', 'Le projet à mettre à jour est absent.');
  if (present.deleted_at) return blocker('in_trash');

  // F3D (Q2) : sur une copie rendue depuis ce poste, seul un nouveau prêt ou don se reprend ; tout autre fichier est refusé dès l'aperçu.
  const offer = offerOf(header);
  if (offer?.kind !== 'give' && session.handedBack(P)) return blocker('handed_back_update');

  // U3 : la ligne qui porte l'état commun (celle à laquelle le fichier répond si ce relais est de ce poste, sinon la plus récente).
  const replies = offer?.kind === 'return' && offer.inReplyTo !== null && ownOfferIds(session).has(offer.inReplyTo) ? offer.inReplyTo : null;
  const line = input.folder ? null : commonStateRelay(session, P, replies);
  if (!input.folder && (!line || line.state_rows_sha256 === null)) return blocker('update_unknown');

  // U4 : l'état d'ici, sur la forme collectée (la projection du don), est l'état commun.
  const local = collectProject(db, modules, P);
  if (line) {
    const here = { head: local.head?.eventId ?? null, events: local.eventIds.length, rows: sha256(Buffer.from(canonicalRows(commonStateTables(local.tables)), 'utf8')) };
    if (here.head !== line.state_head_event_id || here.events !== line.state_events || here.rows !== line.state_rows_sha256) return blocker('changed_here');
  }

  // U5 : le fichier est strictement plus récent.
  const fileEvents = body.tables.find((t) => t.name === 'events');
  if (!fileEvents) throw hostile();
  const fileIds = fileEvents.rows.map((r) => String(r[fileEvents.columns.indexOf('id')]));
  const relation = historyRelation(local.eventIds, fileIds);
  if (relation === 'identical') return blocker('already_current');
  if (relation === 'local-newer') return blocker('history_older');
  const replace = input.folder?.replace === true;
  if (relation === 'diverged' && !replace) return blocker('history_diverged');

  const schema: Schema = readSchema(db);
  const appendOnly = appendOnlyTables(session);
  const models = outgoingRefs(schema, local.classes).clearable;
  const localTables = new Map(local.tables.map((t) => [t.name, t]));
  const items = localTables.get('items');
  const localItems = new Set(items?.rows.map((r) => String(r[items.columns.indexOf('id')])));
  const counts: Record<string, UpdateCounts> = {};
  const plans: TablePlan[] = [];
  let newEvents: Value[][] = [];
  let eventColumns: string[] = [];
  let newDocumentVersions = 0;
  const aside: UpdatePlan['aside'] = { back: [], out: [] };
  const erased: UpdatePlan['erased'] = [];
  /** Ce que l'autre suite a effacé, d'après le Journal qu'elle porte. */
  const purgedThere = new Set<string>();
  /** Ce que désignait et citait ici chaque événement que l'autre suite a effacé. */
  const forgotten: { entity: string; cited: string[] }[] = [];
  const retired: Retired[] = [];
  const protectedChanges: { mine: Value; theirs: Value }[] = [];
  const displaced = new Set<string>();
  const left: Record<string, number> = {};
  let returning: string[] = [];
  const setAside = asideEvents(db, P);
  const fileTables = new Map(body.tables.map((t) => [t.name, t]));

  for (const name of orderByDependencies([...localTables.keys()], schema)) {
    const lt = localTables.get(name)!;
    const ft = fileTables.get(name);
    if (!ft) throw hostile();
    const info = schema.get(name)!;
    const pk = primaryKeyOf(info);
    const key = pk.length > 0 && pk.every((c) => lt.columns.includes(c)) ? pk : lt.columns.includes('id') ? ['id'] : [...lt.columns];
    const keyIdx = key.map((c) => lt.columns.indexOf(c));
    const toLocal = (row: readonly Value[]): Value[] => lt.columns.map((c) => row[ft.columns.indexOf(c)] as Value);
    const keyOf = (row: readonly Value[]): Value[] => keyIdx.map((i) => row[i] as Value);
    const ignored = ignoredColumns(modules, name, models);
    const compared = lt.columns.map((c, i) => [c, i] as const).filter(([c]) => !ignored.has(c));
    const localByKey = new Map(lt.rows.map((r) => [keyText(keyOf(r)), r] as const));
    const fileRows = ft.rows.map(toLocal);
    const fileByKey = new Map(fileRows.map((r) => [keyText(keyOf(r)), r] as const));
    const plan: TablePlan = { name, columns: lt.columns, key, insert: [], modify: [], retire: [], parked: [] };
    const append = appendOnly.has(name);

    if (name === 'events') {
      // U6 : chaque événement d'ici est dans le fichier, avec le même contenu (toutes colonnes).
      eventColumns = lt.columns;
      const [idAt, changesAt, dataAt, entityAt] = ['id', 'changes', 'data', 'entity_id'].map((c) => lt.columns.indexOf(c)) as [number, number, number, number];
      const content = (r: readonly Value[]): string => eventContent(r[changesAt], r[dataAt]);
      const erasures = erasuresOf({ columns: lt.columns, rows: fileRows }, input.folder !== undefined);
      /** Une suppression définitive passée d'un seul côté a remplacé le contenu par un jeton : l'effacement l'emporte. */
      const same = (mine: readonly Value[], theirs: readonly Value[]): boolean => {
        const differing = compared.filter(([, i]) => theirs[i] !== mine[i]);
        if (differing.length === 0) return true;
        if (differing.some(([, i]) => i !== changesAt && i !== dataAt)) return false;
        if (isErased(mine[dataAt])) return input.folder !== undefined;
        if (!erasures.accepts(theirs)) return false;
        erased.push({ id: String(mine[idAt]), data: theirs[dataAt] as string });
        purgedThere.add(String(mine[entityAt]));
        forgotten.push({ entity: String(mine[entityAt]), cited: mine.flatMap((v) => (typeof v === 'string' ? (v.match(UUID_IN_TEXT) ?? []) : [])) });
        return true;
      };
      for (const [k, r] of localByKey) {
        const f = fileByKey.get(k);
        if (!f && replace) aside.out.push({ id: String(r[idAt]), content: content(r) });
        else if (!f || !same(r, f)) throw hostile();
      }
      newEvents = fileRows.filter((r) => !localByKey.has(keyText(keyOf(r))));
      if (setAside.size > 0) {
        // Suite gardée à part que l'on reprend : ses événements sont déjà au Journal.
        const selected = lt.columns.map(q).join(', ');
        const known = newEvents.filter((r) => setAside.has(String(r[idAt])));
        for (const r of known) {
          const mine = db.get<Record<string, Value>>(`SELECT ${selected} FROM events WHERE id = ?`, r[idAt] as Value);
          if (!mine) throw hostile();
          const row = lt.columns.map((c) => mine[c] as Value);
          // La copie porte l'événement sans ses liens vers d'autres projets ni ses citations : son contenu d'alors fait foi.
          if (content(r) === asideContent(db, String(r[idAt]))) [row[changesAt], row[dataAt]] = [r[changesAt]!, r[dataAt]!];
          if (!same(row, r)) throw hostile();
          aside.back.push(String(r[idAt]));
        }
        newEvents = newEvents.filter((r) => !setAside.has(String(r[idAt])));
      }
      if (newEvents.length > 0) counts.events = { inserted: newEvents.length, modified: 0, retired: 0 };
      continue;
    }

    for (const r of fileRows) {
      const mine = localByKey.get(keyText(keyOf(r)));
      if (!mine) plan.insert.push(r);
      else {
        const differing = compared.filter(([, i]) => r[i] !== mine[i]);
        if (differing.length === 0) continue;
        if (append) protectedChanges.push(...differing.map(([, i]) => ({ mine: mine[i]!, theirs: r[i]! })));
        plan.modify.push({ key: keyOf(r), set: differing.map(([c, i]) => [c, r[i] as Value]) });
      }
    }
    for (const [k, r] of localByKey) if (!fileByKey.has(k)) {
      retired.push({ table: name, protectedRow: append, columns: lt.columns, row: r });
      plan.retire.push(keyOf(r));
    }

    // U8 : une ligne nouvelle ne prend la clé ni une valeur unique d'une ligne qui n'est pas de la projection de ce projet.
    const written = [...plan.insert, ...plan.modify.map((m) => fileByKey.get(keyText(m.key))!)];
    const selectKey = key.map(q).join(', ');
    for (const r of plan.insert) {
      const hit = db.get(`SELECT 1 AS x FROM ${q(name)} WHERE ${key.map((c) => `${q(c)} IS ?`).join(' AND ')} LIMIT 1`, ...keyOf(r));
      if (!hit) continue;
      // Un brouillon tiré d'un enregistrement ne voyage pas : celui d'ici, dans ce même projet, laisse la place à celui de la copie.
      const meeting = String(r[lt.columns.indexOf('meeting_id')]);
      if (name !== DRAFTS || !input.folder || !localItems.has(meeting)) throw hostile();
      displaced.add(meeting);
    }
    for (const cols of uniqueIndexes(session, name)) {
      if (cols.some((c) => !lt.columns.includes(c))) continue;
      for (const r of written) {
        const values = cols.map((c) => r[lt.columns.indexOf(c)] as Value);
        if (values.some((v) => v === null)) continue;
        for (const other of db.all<Record<string, Value>>(`SELECT ${selectKey} FROM ${q(name)} WHERE ${cols.map((c) => `${q(c)} = ?`).join(' AND ')}`, ...values)) {
          const owner = key.map((c) => other[c] as Value);
          if (!localByKey.has(keyText(owner)) && !(name === DRAFTS && displaced.has(String(owner[0])))) throw hostile();
        }
      }
    }
    // Permutation de valeurs uniques : une ligne modifiée dont une valeur unique est prise par une autre ligne du projet (table sans enfant) est retirée puis réinsérée.
    const referenced = [...schema.values()].some((t) => t.name !== name && t.foreignKeys.some((fk) => fk.table === name));
    if (plan.modify.length > 0 && !referenced) {
      const uniques = uniqueIndexes(session, name).flat();
      const moving = plan.modify.filter((m) => m.set.some(([c]) => uniques.includes(c)));
      if (moving.length > 1) {
        plan.parked = moving.map((m) => ({ key: m.key, row: fileByKey.get(keyText(m.key))! }));
        plan.modify = plan.modify.filter((m) => !moving.includes(m));
      }
    }
    if (name === 'items') {
      const idAt = lt.columns.indexOf('id');
      const purgedHere = (id: Value) => db.all<{ data: string | null }>('SELECT data FROM events WHERE entity_id = ? AND project_id = ?', id, P).some((e) => isErased(e.data));
      if (input.folder) returning = plan.insert.filter((r) => purgedHere(r[idAt]!)).map((r) => String(r[lt.columns.indexOf('title')]));
    }
    if (name === 'document_versions') newDocumentVersions = plan.insert.length;
    if (plan.insert.length + plan.modify.length + plan.retire.length + plan.parked.length > 0) {
      counts[name] = { inserted: plan.insert.length, modified: plan.modify.length + plan.parked.length, retired: plan.retire.length };
      plans.push(plan);
    }
  }

  const { roots: erasedRoots, all: erasedItems, leaves } = erasedRows(retired, purgedThere);
  const rootIds = new Set(erasedRoots.map((r) => r.id));
  // Un prêt n'efface du Journal d'ici que ce qui parlait d'un objet parti pour de bon : le passé de ce qui reste ne se réécrit pas.
  if (!input.folder && forgotten.some(({ entity, cited }) => !erasedItems.has(entity) && !cited.some((id) => rootIds.has(id)))) throw hostile();
  const erasedTitles = retired.filter((r) => TRASHED_TABLES.has(r.table) && rootIds.has(String(r.row[r.columns.indexOf('id')]))).flatMap(titleOf);
  // U7 : une ligne en ajout seul ne part qu'avec l'objet supprimé pour de bon qui la possède, et ne change que de ce qui le citait.
  const scrubbed = (v: Value): Value => (typeof v !== 'string' ? v : rootIds.has(v) ? null : (scrubPurgedJson(v, rootIds) ?? v));
  if (!replace && (protectedChanges.some((c) => scrubbed(c.mine) !== c.theirs) || retired.some((r) => r.protectedRow && !leaves(r)))) throw hostile();

  const count = (table: string, n: number) => {
    if (n > 0) left[table] = (left[table] ?? 0) + n;
  };
  const rowsOn = (from: string, id: string) => db.get<{ n: number }>(`SELECT count(*) AS n FROM ${from} = ?`, id)!.n;
  const countAttached = (id: string) => {
    for (const [table, column] of ATTACHED) if (schema.has(table)) count(table, rowsOn(`${q(table)} WHERE ${q(column)}`, id));
  };
  const countPersonal = (id: string) => {
    count('personal_reminders', rowsOn('personal_reminders WHERE item_id', id));
    count('links', rowsOn('links l JOIN items i ON i.id = l.to_id AND i.project_id <> l.project_id WHERE l.from_id', id));
    count('links', db.get<{ n: number }>('SELECT count(*) AS n FROM links WHERE to_id = ? AND project_id <> ?', id, P)!.n);
  };
  if (input.folder) {
    const gone = new Set(retired.filter((r) => r.table === 'items').map((r) => String(r.row[r.columns.indexOf('id')])));
    for (const id of gone) {
      countAttached(id);
      if (erasedItems.has(id)) continue;
      countPersonal(id);
      if (!localTables.get(DRAFTS)?.rows.some((r) => r.includes(id))) count(DRAFTS, rowsOn(`${DRAFTS} WHERE meeting_id`, id));
    }
    count(DRAFTS, displaced.size);
    const others = (table: string, column: string, inGone: boolean | null) =>
      retired.filter((r) => r.table === table && !leaves(r) && (inGone === null || gone.has(String(r.row[r.columns.indexOf(column)])) === inGone)).length;
    for (const [table, column] of [['document_details', 'document_id'], ['card_files', 'item_id'], ['meeting_attachments', 'meeting_id']] as const) count('files', others(table, column, null));
    count('document_versions', others('document_versions', 'document_id', false));
  } else {
    for (const { table, id } of erasedRoots) {
      if (table !== 'items') continue;
      countAttached(id);
      countPersonal(id);
    }
  }

  // Synthèse « pendant votre absence » : les événements du fichier absents d'ici, par jour et par personne, sans texte saisi.
  const col = (c: string): number => fileEvents.columns.indexOf(c);
  const localIds = new Set(local.eventIds);
  const events: AbsenceEvent[] = fileEvents.rows.map((r) => {
    const e = { id: String(r[col('id')]), at: String(r[col('at')]), actorName: String(r[col('actor_name')] ?? ''), actorId: String(r[col('actor_id')] ?? ''), entityKind: String(r[col('entity_kind')]), action: String(r[col('action')]) };
    return { ...e, ...takeOverOf(e.action, r[col('changes')]) };
  });
  const absence = summarizeAbsence(events, localIds, line ? (line.closed_at ?? line.opened_at) : null);
  return { blockers: [], plan: { line, counts, tables: plans, eventColumns, newEvents, absence, aside, erased, erasedItems, erasedRoots, erasedTitles, displaced: [...displaced], left, returning, newDocumentVersions } };
}

/** Titre de ce que la corbeille sait supprimer pour de bon : élément, point d'avancement, sondage. */
function titleOf({ table, columns, row }: { table: string; columns: readonly string[]; row: Value[] }): string[] {
  const of = (column: string) => String(row[columns.indexOf(column)]);
  if (table === 'items' || table === 'survey_defs') return [of('title')];
  return table === 'progress_reports' ? [`Point d’avancement du ${formatDateFr(of('report_date'))}`] : [];
}

interface Retired {
  table: string;
  protectedRow: boolean;
  columns: readonly string[];
  row: Value[];
}

/**
 * Objets supprimés pour de bon dans l'autre suite, et les lignes qui partent avec eux : celles qu'ils possèdent (`ownerColumns`), jamais celles qui
 * ne font que les citer. `leaves` : cette ligne part avec l'un d'eux.
 */
function erasedRows(retired: readonly Retired[], purged: ReadonlySet<string>): { roots: UpdatePlan['erasedRoots']; all: ReadonlySet<string>; leaves(r: Retired): boolean } {
  const cell = (r: Retired, column: string) => r.row[r.columns.indexOf(column)];
  const idOf = (r: Retired) => String(cell(r, 'id'));
  const roots = retired.filter((r) => TRASHED_TABLES.has(r.table) && purged.has(idOf(r))).map((r) => ({ table: r.table, id: idOf(r) }));
  // Proposition encore en attente ici, acceptée là-bas : l'élément qu'elle y a créé, inconnu d'ici, l'a emportée.
  const decidedThere = retired.filter((r) => r.table === 'proposals' && cell(r, 'status') === 'pending' && purged.has(idOf(r))).map(idOf);
  const all = new Set([...roots.map((r) => r.id), ...decidedThere]);
  const leaves = (r: Retired) => ownerColumns(r.table, r.columns).some((c) => all.has(String(cell(r, c))));
  const others = retired.filter((r) => !TRASHED_TABLES.has(r.table) && r.columns.includes('id'));
  for (let before = -1; before !== all.size; ) {
    before = all.size;
    for (const r of others) if (leaves(r)) all.add(idOf(r));
  }
  return { roots, all, leaves };
}

/** Champ écrit au Journal par une reprise depuis un dossier : le compte qui y était passé avant. */
export const PREVIOUS_ACCOUNT = 'previousAccount';

/** Motif d'une reprise, et si elle a été faite depuis le dossier du projet. */
export function takeOverOf(action: string, changes: unknown): Pick<AbsenceEvent, 'motive' | 'fromFolder'> {
  if (action !== 'relay_taken_over' || typeof changes !== 'string') return {};
  try {
    const list: unknown = JSON.parse(changes);
    const field = (name: string) => (Array.isArray(list) ? (list as ({ field?: unknown; after?: unknown } | null)[]).find((c) => c?.field === name) : undefined);
    const motive = field('motive')?.after;
    return { ...(typeof motive === 'string' ? { motive } : {}), ...(field(PREVIOUS_ACCOUNT) ? { fromFolder: true } : {}) };
  } catch {
    return {}; // texte illisible : aucun motif
  }
}

/* ------------------------------------------------------------------ Écriture (dans la transaction) ----------- */

export interface WriteInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  plan: UpdatePlan;
  projectId: string;
  /** Appelé dans la transaction après les événements du fichier : écrit la trace et rend le numéro de son dernier événement. */
  trace: (ctx: { lastEventSeq: number }) => number;
  authors: readonly { id: string; name: string }[];
  afterTable?: ((name: string) => void) | undefined;
}

/** Applique le plan (déjà jugé dans cette transaction par `planUpdate`) : événements, trace, retraits, modifications, ajouts. */
export function writeUpdate(input: WriteInput): { cleared: number } {
  // Seule une copie choisie par la personne contre la suite d'ici retire des lignes en ajout seul (références de planning, comptes rendus).
  const guarded = input.plan.aside.out.length > 0 || input.plan.erased.length > 0;
  return guarded ? withProtectionsLifted(input.session.db, () => writeRows(input)) : writeRows(input);
}

function writeRows(input: WriteInput): { cleared: number } {
  const { session, plan } = input;
  const db = session.db;
  const P = input.projectId;
  let cleared = 0;
  db.exec('PRAGMA defer_foreign_keys = ON');
  const insert = (name: string, cols: readonly string[], row: readonly Value[]): number =>
    db.run(`INSERT INTO ${q(name)} (${cols.map(q).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...row).lastInsertRowid;
  if (plan.aside.back.length + plan.aside.out.length > 0) moveAside(db, P, plan.aside, session.now());
  let lastEventSeq = db.get<{ s: number | null }>(`SELECT max(seq) AS s FROM events WHERE project_id = ? AND ${liveEvent(db, 'events')}`, P)?.s ?? 0;
  for (const e of plan.erased) db.run("UPDATE events SET changes = '[]', data = ? WHERE id = ?", e.data, e.id);
  // Contenus déjà vérifiés remplacés par le jeton (D-397).
  if (plan.erased.length > 0) forgetChainCheck(db);
  const chainFrom = lastSeqWritten(db);
  for (const row of plan.newEvents) lastEventSeq = insert('events', plan.eventColumns, row);
  // Lignes reprises chaînées avant la trace de la mise à jour (D-397).
  extendEventChain(db, chainFrom);
  input.afterTable?.('events');
  const traceSeq = input.trace({ lastEventSeq });

  const where = (key: readonly string[]): string => key.map((c) => `${q(c)} IS ?`).join(' AND ');
  // Retraits d'abord (enfants avant parents), puis modifications, puis ajouts (parents avant enfants).
  if (plan.line !== null && plan.counts.links && plan.counts.links.retired > 0 && db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'link_ends'") && db.get('SELECT 1 AS x FROM link_ends LIMIT 1')) throw fileError('changed_here');
  const folder = plan.line === null;
  if (folder) keepFiles(input);
  else dropErased(input);
  for (const id of plan.displaced) setRowAside(db, P, DRAFTS, 'meeting_id = ?', id, session.now());
  for (const t of [...plan.tables].reverse()) {
    for (const key of t.retire) db.run(`DELETE FROM ${q(t.name)} WHERE ${where(t.key)}`, ...key);
    for (const p of t.parked) db.run(`DELETE FROM ${q(t.name)} WHERE ${where(t.key)}`, ...p.key);
  }
  for (const t of plan.tables) {
    for (const m of t.modify) {
      // Une colonne que la projection a modifiée (propre au poste, citation neutralisée) n'est jamais écrite sur une ligne d'ici.
      if (!db.get(`SELECT 1 AS x FROM ${q(t.name)} WHERE ${where(t.key)}`, ...m.key)) throw new PosError('INTERNAL', 'Le projet n’a pas pu être mis à jour : rien n’a été modifié.');
      const kept = m.set.filter(([c]) => !(t.name === 'proposals' && c === 'source_excerpt'));
      if (kept.length === 0) continue;
      db.run(`UPDATE ${q(t.name)} SET ${kept.map(([c]) => `${q(c)} = ?`).join(', ')} WHERE ${where(t.key)}`, ...kept.map(([, v]) => v), ...m.key);
    }
    input.afterTable?.(t.name);
  }
  const seqCol = (cols: readonly string[]): number => cols.indexOf('event_seq');
  for (const t of plan.tables) {
    const rows = [...t.insert, ...t.parked.map((p) => p.row)];
    const tpl = t.name === 'document_details' ? t.columns.indexOf('template_id') : t.name === 'document_versions' ? t.columns.indexOf('template_version_id') : -1;
    const tplTable = t.name === 'document_details' ? 'document_templates' : 'document_template_versions';
    const idCol = t.columns.indexOf('id');
    for (const row of rows) {
      const values = [...row];
      if (tpl >= 0 && typeof values[tpl] === 'string' && !db.get(`SELECT 1 AS x FROM ${q(tplTable)} WHERE id = ?`, values[tpl])) {
        values[tpl] = null;
        cleared += 1;
      }
      if (t.name === 'project_migrations' && seqCol(t.columns) >= 0) {
        // Comme à l'application : la trace ne compte pas comme une modification (retour arrière de la méthode, UC-14).
        const own = db.get<{ s: number | null }>('SELECT min(seq) AS s FROM events WHERE project_id = ? AND correlation_id = ?', P, values[idCol])?.s ?? 0;
        values[seqCol(t.columns)] = own > 0 && own >= lastEventSeq ? traceSeq : own;
      }
      insert(t.name, t.columns, values);
    }
  }
  const now = session.now();
  for (const a of input.authors) {
    if (a.id === '') continue;
    db.run('INSERT INTO actors (id, name, first_seen_at, last_seen_at) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM actors WHERE id = ?)', a.id, a.name, now, now, a.id);
  }
  settleStrays(input);
  if (folder) {
    returnRows(db, P);
    returnFiles(db, P);
  }
  return { cleared };
}

/**
 * Retour d'un prêt, avant les retraits : ce que ce poste garde des objets supprimés pour de bon part comme par sa corbeille (temps passés, notes
 * privées, enregistrements, fichiers), et le contenu des événements que le fichier ne porte pas s'efface aussi.
 */
function dropErased({ session, modules, plan, projectId }: WriteInput): void {
  const { db } = session;
  const token = plan.erased.at(-1)?.data;
  if (plan.erasedRoots.length === 0 || token === undefined) return;
  const roots = plan.erasedRoots.map((r) => r.id);
  const items = plan.erasedRoots.filter((r) => r.table === 'items').map((r) => r.id);
  for (const id of roots) for (const table of BALLOTS) db.run(`DELETE FROM ${table} WHERE survey_id = ?`, id);
  const foreignLinks = items.flatMap((id) => db.all<{ id: string }>('SELECT id FROM links WHERE to_id = ?1 OR from_id = ?1', id)).map((l) => l.id);
  const owned = items.length === 0 ? [] : dropItemData(session, modules, projectId, newId(), items);
  const kinds = new Set(stationDataOf(modules).eventKinds);
  const aside = asideEvents(db, projectId);
  const erase = (where: string, ...values: Value[]) => {
    for (const e of db.all<{ id: string; project_id: string | null; action: string; entity_kind: string; data: string | null }>(`SELECT id, project_id, action, entity_kind, data FROM events WHERE ${where}`, ...values)) {
      // Les autres sont dans le fichier : leur contenu y est déjà jugé, événement par événement.
      if (isErased(e.data) || (e.project_id === projectId && !aside.has(e.id) && !isStationHistory(e, kinds))) continue;
      db.run("UPDATE events SET changes = '[]', data = ? WHERE id = ?", token, e.id);
    }
  };
  for (const id of new Set([...plan.erasedItems, ...owned, ...foreignLinks])) erase('entity_id = ?', id);
  for (const id of roots) erase('(project_id = ?1 OR project_id IS NULL) AND (instr(data, ?2) > 0 OR instr(changes, ?2) > 0)', projectId, id);
}

/**
 * Reprise d'un dossier, avant les retraits : les fichiers d'un élément supprimé pour de bon partent avec lui ; ceux des autres lignes retirées,
 * et leurs valeurs du poste, restent à la suite d'ici.
 */
function keepFiles({ session, modules, plan, projectId }: WriteInput): void {
  const { db } = session;
  /** Avec un dossier de documents commun (D-33), les fichiers ne sont pas à cet Espace de travail : aucun n'est déplacé. */
  const own = documentsFolderOf(db) === null;
  const purgeId = newId();
  /** Fichiers d'un élément supprimé pour de bon : notés ici, retirés après la transaction, comme par la corbeille. */
  const drop = (owner: string, files: readonly string[], contents: readonly string[]) =>
    notePendingFiles(session, purgeId, owner, [
      ...files.flatMap((rel) => purgeableFile(rel, plan.erasedItems)?.join('/') ?? []).map((path) => ({ kind: 'file' as const, path })),
      ...contents.map((path) => ({ kind: 'content' as const, path })),
    ]);
  for (const id of plan.erasedItems) {
    const aside = purgeAside(db, projectId, [id]);
    const working = db.get<{ path: string }>('SELECT working_path AS path FROM document_details WHERE document_id = ?', id)?.path;
    drop(id, [...aside.files, ...(working ? [working] : [])], aside.contents);
  }
  for (const t of plan.tables) {
    for (const column of stationColumns(modules, t.name)) {
      for (const [id] of t.retire) {
        const value = db.get<{ v: string | number | null }>(`SELECT ${q(column)} AS v FROM ${q(t.name)} WHERE id = ?`, id!)?.v ?? null;
        if (value !== null) keepValueAside(db, projectId, { table: t.name, column }, String(id), value, session.now());
      }
    }
    if (t.name === 'import_batches') {
      for (const [id] of t.retire) {
        const row = db.get<{ path: string; sha256: string }>('SELECT stored_path AS path, file_sha256 AS sha256 FROM import_batches WHERE id = ? AND stored_path IS NOT NULL AND file_sha256 IS NOT NULL', id!);
        if (row) keepFileAside(db, projectId, { ...row, origin: null }, session.now());
      }
    }
    if (!FILE_TABLES.some((name) => name === t.name)) continue;
    for (const key of t.retire) {
      const row = db.get<{ path: string; sha256: string } & Record<string, Value>>(`SELECT *, relative_path AS path FROM ${q(t.name)} WHERE ${t.key.map((c) => `${q(c)} IS ?`).join(' AND ')}`, ...key);
      const owner = row && (row.document_id ?? row.item_id ?? row.meeting_id);
      if (!row) continue;
      const { path, sha256: content } = row;
      // Le fichier d'origine gardé avec une version ne change pas de place : son dossier porte l'identifiant de la version.
      const originals = t.name === 'document_versions' ? originalContents(db, String(row.id)) : [];
      if (plan.erasedItems.has(String(owner))) {
        drop(String(owner), [path, ...originals.map((o) => o.rel)], [content, ...originals.map((o) => o.sha256)]);
        continue;
      }
      // Un contenu du magasin n'a pas de place à quitter : sa note en prend une à elle, que la suite suivante ne remplacera pas.
      const moves = t.name === 'document_versions' && (own || keptDocument(db, { rel: path, sha256: content, by: { source: 'document_versions', owner: String(row.id) } }) !== null);
      keepFileAside(db, projectId, { path: moves ? asidePlace(String(row.document_id), String(row.id)) : path, sha256: content, origin: moves ? path : null }, session.now());
      for (const { rel, sha256 } of originals) keepFileAside(db, projectId, { path: rel, sha256, origin: null }, session.now());
    }
  }
}

function setRowAside(db: WorkspaceSession['db'], projectId: string, table: string, where: string, value: Value, at: string): Record<string, Value> {
  const row = db.get<Record<string, Value>>(`SELECT * FROM ${q(table)} WHERE ${where}`, value)!;
  keepRowAside(db, projectId, table, row, at);
  db.run(`DELETE FROM ${q(table)} WHERE ${where}`, value);
  return row;
}

/** Lignes qu'aucune copie ne porte et dont l'élément vient d'être retiré : mises de côté, ou effacées avec un élément supprimé pour de bon. */
function settleStrays({ session, plan, projectId }: WriteInput): void {
  const { db } = session;
  const folder = plan.line === null;
  // Un lien venu d'un autre projet n'a pas de clé étrangère vers l'élément qu'il vise.
  for (const id of plan.erasedItems) {
    db.run('DELETE FROM link_ends WHERE link_id IN (SELECT id FROM links WHERE to_id = ?)', id);
    db.run('DELETE FROM links WHERE to_id = ?', id);
    db.run('DELETE FROM personal_reminders WHERE item_id = ?', id);
  }
  const gone = new Map(plan.tables.map((t) => [t.name, new Set(t.retire.map((k) => String(k[0])))]));
  for (;;) {
    let settled = 0;
    for (const { table, rowid, parent, fkid } of db.all<{ table: string; rowid: number | null; parent: string; fkid: number }>('PRAGMA foreign_key_check')) {
      const { column } = db.get<{ column: string }>('SELECT "from" AS column FROM pragma_foreign_key_list(?) WHERE id = ?', table, fkid)!;
      const row = rowid === null ? undefined : db.get<Record<string, Value>>(`SELECT * FROM ${q(table)} WHERE rowid = ?`, rowid);
      const cited = String(row?.[column]);
      if (!row || !gone.get(parent)?.has(cited) || (!folder && !plan.erasedItems.has(cited))) continue;
      if (plan.erasedItems.has(cited)) db.run(`DELETE FROM ${q(table)} WHERE rowid = ?`, rowid);
      else setRowAside(db, projectId, table, 'rowid = ?', rowid, session.now());
      gone.set(table, (gone.get(table) ?? new Set()).add(String(row.id)));
      settled += 1;
    }
    if (settled === 0) return;
  }
}

/** Contrôles de fin de transaction (U10). */
export function checkAfterUpdate(session: WorkspaceSession): void {
  if (session.db.all('PRAGMA foreign_key_check').length > 0) throw new PosError('INTERNAL', 'Le projet mis à jour contient une référence rompue : rien n’a été modifié.');
  requireDataIntegrity(session.db);
}

export { RELAY_TABLE };
