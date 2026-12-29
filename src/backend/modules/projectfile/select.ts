/**
 * Sélection des lignes d'un projet pour le fichier du projet (F1A). Le plan vient des **déclarations** des modules
 * (portées des tables, tables propres au poste, colonnes propres au poste) : aucune liste de tables ni de colonnes codée en
 * dur, hors les exclusions de principe nommées ci-dessous. Une table que ce code ne sait pas classer fait refuser la
 * fabrication si elle peut porter des données d'un projet (garde de complétude, aussi à l'essai).
 */
import { PosError } from '../../../core/contracts/errors';
import { UNSHARED_RECORDING_MENTION } from '../../../core/contracts/api/recordings';
import { AI_SUMMARY_SECTION_KEY, SPOKEN_SECTION_KEY } from '../../../core/meetings/spoken';
import type { Db } from '../../db/sqlite';
import { quoteIdent } from '../../db/sqlite';
import { scopedTables } from './scopes';
import { isStationHistory, stationDataOf } from './station-data';
import type { BackendModule, ProjectPath, TableScope } from '../types';
import { isBinaryType, primaryKeyOf, readSchema, type Schema, type TableInfo } from './schema-info';
import { RELAY_TABLE } from './relay';
import { asideEvents } from '../../workspace/aside-events';

/* ------------------------------------------------------------------ Classement des tables ------------------- */

/**
 * Tables que le fichier ne reprend **jamais**, quelle que soit leur portée déclarée, avec la raison (une phrase). Une table
 * de portée projet qui n'est pas ici est reprise : l'ajouter à cette carte est la seule façon de l'exclure.
 */
export const PRINCIPLE_EXCLUSIONS: Readonly<Record<string, string>> = {
  link_ends: 'extrémités de lien posées par l’ancien mode équipe : jamais reprises',
  connector_mail_accounts: 'messagerie du projet : adresses, serveurs et libellés saisis ne voyagent pas, le mot de passe est au coffre du poste',
  connector_mail_proposals: 'messagerie du projet : correspondances de messages et d’auteurs qui ne voyagent pas',
  connector_mail_files: 'messagerie du projet : correspondances entre un message reçu et un document ; le document, lui, voyage',
  connector_mail_sends: 'messagerie du projet : destinataires et objets de messages envoyés qui ne voyagent pas',
  ui_preferences: 'préférences d’interface, sans lien avec un projet',
  // BAO-17 (D-259, Q2, proposition prudente appliquée) : les notes de priorité restent dans l'espace.
  portfolio_scores: 'notes de priorité données par l’organisation : elles restent dans l’Espace de travail et ne voyagent pas avec le projet',
};

/**
 * Tables dont les lignes **ne voyagent que dans le fichier d'un prêt ou d'un retour** (CAL-i, D-136 Q5 (a), D-177) : instantané en lecture seule, jamais une
 * modification du projet. Une table de cette carte est reprise (portée projet, F1A) mais :
 * - **sort de l'état commun** (`commonStateTables`) : un prêt fait avant la mise à jour se rend après, une copie réécrite chez le prêteur ne gêne pas un
 *   retour attendu ;
 * - **ne garde ses lignes** (`fileTables`) **que** dans un fichier de prêt (offre `give` avec date de fin) ou de retour (offre `return`) ; tout autre
 *   fichier (« Enregistrer », « Exporter le projet », don définitif, aperçu) la porte présente mais vide, ce qui garde `checkCompatibility` vrai.
 */
export const LENT_COPY_TABLES: Readonly<Record<string, string>> = {
  workcal_project_copies: 'jours de travail portés par un prêt : instantané en lecture seule, jamais une modification du projet',
};

/** Tables de l'état commun d'un relais : sans les tables de `LENT_COPY_TABLES`. */
export function commonStateTables<T extends { name: string }>(tables: readonly T[]): T[] {
  return tables.filter((t) => !(t.name in LENT_COPY_TABLES));
}

/** Tables d'un fichier, d'après son offre : les lignes de `LENT_COPY_TABLES` ne restent que dans un prêt ou un retour. */
export function fileTables<T extends { name: string; rows: unknown[][] }>(tables: readonly T[], offer: { kind: string; until: string | null } | undefined): T[] {
  const keeps = offer !== undefined && ((offer.kind === 'give' && offer.until !== null) || offer.kind === 'return');
  return keeps ? [...tables] : tables.map((t) => (t.name in LENT_COPY_TABLES ? { ...t, rows: [] } : t));
}

/** Tables internes au moteur de migrations. */
const INTERNAL_TABLES: ReadonlySet<string> = new Set(['_migrations']);

export type TableClass =
  | { kind: 'carried'; scope: TableScope; module: string }
  | { kind: 'workspace' }
  | { kind: 'station' }
  | { kind: 'excluded'; reason: string }
  | { kind: 'internal' };

export interface Classification {
  classes: Map<string, TableClass>;
  /** Tables du schéma qu'aucune règle ne classe. */
  unclassified: string[];
}

/** Classe chaque table du schéma d'après les déclarations des modules. */
export function classifyTables(modules: readonly BackendModule[], schema: Schema): Classification {
  const scoped = scopedTables(modules);
  const station = new Set(stationDataOf(modules).tables);
  const workspaceScoped = new Set<string>();
  for (const m of modules) for (const [t, s] of Object.entries(m.tableScopes ?? {})) if (s.kind === 'workspace' || s.kind === 'account') workspaceScoped.add(t);
  const classes = new Map<string, TableClass>();
  const unclassified: string[] = [];
  for (const name of schema.keys()) {
    const exclusion = PRINCIPLE_EXCLUSIONS[name];
    const carried = scoped.get(name);
    if (INTERNAL_TABLES.has(name)) classes.set(name, { kind: 'internal' });
    else if (exclusion !== undefined) classes.set(name, { kind: 'excluded', reason: exclusion });
    else if (station.has(name)) classes.set(name, { kind: 'station' });
    // Une préférence de la personne (`account`) n'a aucune requête de projet : jamais reprise. Les exclusions de
    // principe passent avant (`ui_preferences` reste `excluded`).
    else if (carried && carried.scope.kind !== 'account') classes.set(name, { kind: 'carried', scope: carried.scope, module: carried.module });
    else if (workspaceScoped.has(name)) classes.set(name, { kind: 'workspace' });
    else unclassified.push(name);
  }
  return { classes, unclassified };
}

/** Vrai si la table peut porter des données d'un projet : colonne `project_id`, ou clé étrangère vers `projects`, `items` ou une table reprise. */
export function linkedToProject(table: string, schema: Schema, classes: ReadonlyMap<string, TableClass>): boolean {
  const info = schema.get(table);
  if (!info) return false;
  if (info.columns.some((c) => c.name === 'project_id')) return true;
  return info.foreignKeys.some((fk) => fk.table === 'projects' || fk.table === 'items' || classes.get(fk.table)?.kind === 'carried');
}

export interface OutgoingRef {
  table: string;
  column: string;
  /** Table visée (de portée espace) et sa colonne (la clé primaire `id` si la clé étrangère n'en nomme pas). */
  target: string;
  targetColumn: string;
}

/**
 * Clés étrangères des tables reprises vers une table qui n'est pas reprise. La méthode du projet est jointe (ligne de
 * `method_versions`) ; une clé vers une table de **portée espace** (modèles de documents) est conservée telle quelle à la
 * fabrication et **vidée à l'application** si la ligne manque chez le receveur ; toute autre clé sortante est une erreur de
 * classement qui fait refuser la fabrication (aucune dépendance ne disparaît en silence).
 */
export function outgoingRefs(schema: Schema, classes: ReadonlyMap<string, TableClass>): { clearable: OutgoingRef[]; unsupported: string[] } {
  const clearable: OutgoingRef[] = [];
  const unsupported: string[] = [];
  for (const [name, cls] of classes) {
    if (cls.kind !== 'carried') continue;
    const info = schema.get(name)!;
    for (const fk of info.foreignKeys) {
      const target = classes.get(fk.table);
      if (target?.kind === 'carried' || fk.table === 'method_versions') continue;
      const column = info.columns.find((c) => c.name === fk.from)!;
      if (target?.kind === 'workspace' && !column.notNull) {
        const targetInfo = schema.get(fk.table)!;
        clearable.push({ table: name, column: fk.from, target: fk.table, targetColumn: fk.to ?? primaryKeyOf(targetInfo)[0] ?? 'id' });
      } else unsupported.push(`${name}.${fk.from}`);
    }
  }
  return { clearable, unsupported };
}

/** Tables reprises, ordonnées d'après les clés étrangères entre elles (cycles tolérés : l'ordre d'arrivée sert de repli). */
export function orderByDependencies(names: readonly string[], schema: Schema): string[] {
  const set = new Set(names);
  const out: string[] = [];
  const state = new Map<string, 1 | 2>();
  const visit = (n: string): void => {
    if (state.has(n)) return;
    state.set(n, 1);
    for (const fk of schema.get(n)?.foreignKeys ?? []) if (fk.table !== n && set.has(fk.table)) visit(fk.table);
    state.set(n, 2);
    out.push(n);
  };
  for (const n of [...names].sort()) visit(n);
  return out;
}

/* ------------------------------------------------------------------ Requête de portée ----------------------- */

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
export const ident = (s: string): string => {
  if (!IDENT.test(s)) throw new PosError('INTERNAL', 'Nom de table ou de colonne invalide dans une déclaration de portée.');
  return quoteIdent(s);
};

interface Built {
  joins: string[];
  condition: string;
}

/** Condition « cette ligne est de ce projet » pour un chemin de portée : colonne propre, puis jonctions `via`. */
function pathCondition(path: ProjectPath, n: number): Built {
  const joins: string[] = [];
  let ref = `t.${ident(path.column)}`;
  let last = ref;
  (path.via ?? []).forEach((step, i) => {
    const alias = `j${n}_${i}`;
    joins.push(`JOIN ${ident(step.table)} ${alias} ON ${alias}.${ident(step.key)} = ${ref}`);
    ref = `${alias}.${ident(step.column)}`;
    last = ref;
  });
  return { joins, condition: `${last} = ?` };
}

/** `SELECT … FROM table WHERE <ligne du projet>` ; `mode: 'any'` : une seule extrémité d'un lien suffit. */
function scopeQuery(table: string, scope: TableScope, projectId: string, mode: 'all' | 'any'): { from: string; params: string[] } | null {
  const paths: ProjectPath[] = scope.kind === 'project' ? [scope.project] : scope.kind === 'link' ? [...scope.ends] : [];
  if (paths.length === 0) return null;
  const parts = paths.map((p, i) => pathCondition(p, i));
  const joinKind = mode === 'any' ? 'LEFT JOIN' : 'JOIN';
  const joins = parts.flatMap((p) => p.joins.map((j) => j.replace(/^JOIN/, joinKind)));
  const glue = mode === 'any' ? ' OR ' : ' AND ';
  return { from: `${ident(table)} t ${joins.join(' ')} WHERE ${parts.map((p) => `(${p.condition})`).join(glue)}`, params: parts.map(() => projectId) };
}

/* ------------------------------------------------------------------ Valeurs ------------------------------- */

export type Value = string | number | null;

function toValue(v: unknown, where: string): Value {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'number') return v;
  if (typeof v === 'bigint') {
    if (v > BigInt(Number.MAX_SAFE_INTEGER) || v < -BigInt(Number.MAX_SAFE_INTEGER))
      throw new PosError('VALIDATION', `Une valeur entière de ce projet dépasse ce qu’un fichier du projet peut porter (${where}) : le fichier n’a pas été fabriqué.`);
    return Number(v);
  }
  throw new PosError('VALIDATION', `Une valeur de ce projet ne peut pas être écrite dans un fichier du projet (${where}) : le fichier n’a pas été fabriqué.`);
}

/* ------------------------------------------------------------------ Citations d'enregistrement -------------- */

const LEGACY_CITATION = /^Assistant « [\s\S]*? — « ([\s\S]*) »$/;

/** Propositions d'origine enregistrement : celles des extractions (même transcription purgée) et celles d'ancienne forme. */
function recordingProposalIds(db: Db): Set<string> {
  const ids = new Set<string>();
  const has = db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'recording_extractions'");
  if (!has) return ids;
  for (const e of db.all<{ proposal_ids: string }>('SELECT proposal_ids FROM recording_extractions')) {
    try {
      const list: unknown = JSON.parse(e.proposal_ids);
      if (Array.isArray(list)) for (const id of list) if (typeof id === 'string') ids.add(id);
    } catch {
      /* ligne illisible : ignorée, la forme ancienne est reconnue par le texte */
    }
  }
  return ids;
}

/** Mention neutre à la place d'une citation : le début de la source (assistant, fournisseur, modèle) est gardé. */
function neutralExcerpt(text: string): string {
  if (text.includes(UNSHARED_RECORDING_MENTION)) return text;
  const i = text.indexOf(' — ');
  const prefix = i > 0 && text.startsWith('Assistant') ? text.slice(0, i) : 'Assistant';
  return `${prefix} — ${UNSHARED_RECORDING_MENTION}`;
}

/** Remplace, à toute profondeur d'un JSON, les chaînes qui reproduisent la citation d'origine ou une citation d'ancienne forme. */
function scrubJson(value: unknown, replacements: ReadonlyMap<string, string>): unknown {
  if (typeof value === 'string') {
    let s = value;
    for (const [from, to] of replacements) if (s.includes(from)) s = s.split(from).join(to);
    return LEGACY_CITATION.test(s) ? neutralExcerpt(s) : s;
  }
  if (Array.isArray(value)) return value.map((x) => scrubJson(x, replacements));
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubJson(v, replacements)]));
  return value;
}

/**
 * Événement d'un lien vers un autre projet : le lien n'est pas repris, l'événement reste dans l'historique du projet mais ne
 * cite plus ni l'objet ni le projet visés (identifiants d'un autre projet ; leur jointure à la lecture ferait apparaître un
 * faux événement dans l'historique d'un autre projet du receveur).
 */
function withoutForeignLink(data: unknown, projectId: string): unknown {
  if (typeof data !== 'string') return data;
  try {
    const parsed: unknown = JSON.parse(data);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const d = parsed as Record<string, unknown>;
      if (typeof d.toProjectId === 'string' && d.toProjectId !== projectId) {
        const { toId: _toId, toProjectId: _toProjectId, ...rest } = d;
        return JSON.stringify(rest);
      }
    }
  } catch {
    /* texte illisible : laissé tel quel, jugé à la vérification */
  }
  return data;
}

/* ------------------------------------------------------------------ Collecte ------------------------------ */

export interface CollectedTable {
  name: string;
  columns: string[];
  rows: Value[][];
}

export interface Collected {
  tables: CollectedTable[];
  /** Décomptes de ce qui n'est pas repris (nombres seulement). */
  notCarried: Record<string, number>;
  /** Événements repris : identifiants dans l'ordre d'origine. */
  eventIds: string[];
  head: { eventId: string; at: string } | null;
  /** Classement des tables (pour l'inventaire des fichiers). */
  classes: ReadonlyMap<string, TableClass>;
  schema: Schema;
}

const SPOKEN_KEYS = new Set([SPOKEN_SECTION_KEY, AI_SUMMARY_SECTION_KEY]);

/** Vrai si un brouillon de compte rendu reprend du texte parlé ou un résumé d'assistant (règle Q-1 : il ne voyage pas). */
function draftCarriesSpoken(db: Db, row: { meeting_id: unknown; sections: unknown }): boolean {
  const has = db.get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'meeting_minutes_choice'");
  if (has && db.get<{ drafted_spoken: number | null }>('SELECT drafted_spoken FROM meeting_minutes_choice WHERE meeting_id = ?', row.meeting_id)?.drafted_spoken === 1) return true;
  try {
    const sections: unknown = JSON.parse(String(row.sections));
    return Array.isArray(sections) && sections.some((x) => x && typeof x === 'object' && SPOKEN_KEYS.has((x as { key?: string }).key ?? '') && String((x as { body?: string }).body ?? '').trim() !== '');
  } catch {
    return true; // sections illisibles : par prudence, le brouillon ne voyage pas
  }
}

/** Table à reprendre : comment trouver ses lignes, et dans quel ordre. */
export interface PlannedTable {
  name: string;
  /** Colonnes écrites dans le fichier. */
  columns: string[];
  /** Colonnes lues, à placer après `SELECT`. */
  select: string;
  /** À placer après `FROM`, paramètres dans `params`. */
  from: string;
  params: string[];
  /** Colonnes de la clé primaire ; vide : `rowid`. */
  key: string[];
  /** Clé faite d'un seul entier : la table se lit par plages, sans tri. */
  byRange: boolean;
}

export interface ProjectPlan {
  tables: PlannedTable[];
  classes: ReadonlyMap<string, TableClass>;
  schema: Schema;
  /** Décomptes de ce qui n'est pas repris (liens vers d'autres projets, tables exclues, données du poste), une fois toutes les lignes lues. */
  leftOut(): Record<string, number>;
  /** Ligne lue de la base, telle qu'elle s'écrit dans le fichier ; `null` : elle n'est pas reprise. */
  values(table: PlannedTable, row: Record<string, unknown>): Value[] | null;
}

/** Un entier au-delà de ±2^53 est refusé par le port : le fichier ne sait pas le porter (aucune perte silencieuse). */
export function readingRows<T>(table: string, read: () => T): T {
  try {
    return read();
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_OUT_OF_RANGE')
      throw new PosError('VALIDATION', `Une valeur entière de ce projet dépasse ce qu’un fichier du projet peut porter (${table}) : le fichier n’a pas été fabriqué.`);
    throw e;
  }
}

export const orderOf = (table: PlannedTable): string => (table.key.length > 0 ? table.key.map((c) => `t.${ident(c)}`).join(', ') : 't.rowid');

/**
 * Tout ce qui se décide avant de lire les lignes : tables, colonnes, citations à remplacer, décompte de ce qui reste. `formerEvents` :
 * événements à compter bien qu'ils ne partent plus, pour retrouver un état commun noté par une version d'avant (`common-state.ts`).
 */
export function planProject(db: Db, modules: readonly BackendModule[], projectId: string, formerEvents: ReadonlySet<string> = new Set()): ProjectPlan {
  const schema = readSchema(db);
  const { classes, unclassified } = classifyTables(modules, schema);
  const notCarried: Record<string, number> = {};
  for (const t of unclassified.sort()) {
    if (linkedToProject(t, schema, classes))
      throw new PosError('VALIDATION', `Cette version du logiciel ne sait pas classer la table « ${t} » : le fichier n’a pas été fabriqué.`, { reason: 'unclassified', table: t });
    const n = db.get<{ n: number }>(`SELECT count(*) AS n FROM ${quoteIdent(t)}`)!.n;
    if (n > 0) notCarried[`unclassified:${t}`] = n;
  }
  const carried = [...classes].filter(([, c]) => c.kind === 'carried').map(([t]) => t);
  const refs = outgoingRefs(schema, classes);
  if (refs.unsupported.length > 0)
    throw new PosError('VALIDATION', `Cette version du logiciel ne sait pas reprendre la dépendance « ${refs.unsupported[0]} » : le fichier n’a pas été fabriqué.`, { reason: 'unclassified', table: refs.unsupported[0] });

  const tables: PlannedTable[] = [];
  for (const name of orderByDependencies(carried, schema)) {
    const info: TableInfo = schema.get(name)!;
    const cls = classes.get(name) as Extract<TableClass, { kind: 'carried' }>;
    for (const c of info.columns) if (isBinaryType(c.type)) throw new PosError('VALIDATION', `Cette version du logiciel ne sait pas écrire la colonne « ${name}.${c.name} » (valeur binaire) : le fichier n’a pas été fabriqué.`);
    const q = scopeQuery(name, cls.scope, projectId, 'all');
    if (!q) continue;
    const key = primaryKeyOf(info);
    tables.push({
      name,
      columns: info.columns.map((c) => c.name).filter((c) => !(name === 'events' && c === 'seq')),
      select: info.columns.map((c) => `t.${ident(c.name)} AS ${ident(c.name)}`).join(', '),
      from: q.from,
      params: q.params,
      key,
      byRange: key.length === 1 && info.columns.find((c) => c.name === key[0])!.type.toUpperCase() === 'INTEGER',
    });
  }

  const stationColumns = new Set(modules.flatMap((m) => (m.replication?.stationColumns ?? []).map((c) => `${c.table}.${c.column}`)));
  const eventKinds = new Set(stationDataOf(modules).eventKinds);
  const aside = asideEvents(db, projectId);
  // Citations d'enregistrement : connues avant la première ligne, les événements qui les répètent sont lus dans n'importe quel ordre.
  const recordingProposals = recordingProposalIds(db);
  const replacements = new Map<string, string>();
  const quoted = new Set(recordingProposals);
  const proposals = tables.find((t) => t.name === 'proposals');
  if (proposals) {
    for (const { id, excerpt } of db.all<{ id: string; excerpt: string }>(`SELECT t.id AS id, t.source_excerpt AS excerpt FROM ${proposals.from} AND t.source_excerpt IS NOT NULL ORDER BY ${orderOf(proposals)}`, ...proposals.params)) {
      if (!recordingProposals.has(id) && !LEGACY_CITATION.test(excerpt)) continue;
      const neutral = neutralExcerpt(excerpt);
      if (neutral === excerpt) continue;
      replacements.set(excerpt, neutral);
      quoted.add(id);
    }
  }
  const scrub = (text: unknown, unreadable: string | null): unknown => {
    if (typeof text !== 'string') return text;
    try {
      return JSON.stringify(scrubJson(JSON.parse(text), replacements));
    } catch {
      return unreadable; // JSON illisible : une citation pourrait y rester, la valeur n'est pas reprise
    }
  };

  return {
    tables,
    classes,
    schema,
    leftOut() {
      const links = classes.get('links');
      if (links?.kind === 'carried') {
        const all = scopeQuery('links', links.scope, projectId, 'all')!;
        const any = scopeQuery('links', links.scope, projectId, 'any')!;
        const nAll = db.get<{ n: number }>(`SELECT count(*) AS n FROM ${all.from}`, ...all.params)!.n;
        const nAny = db.get<{ n: number }>(`SELECT count(*) AS n FROM ${any.from}`, ...any.params)!.n;
        if (nAny - nAll > 0) notCarried.links = nAny - nAll;
      }
      for (const [name, cls] of classes) {
        if (cls.kind === 'excluded') {
          const scope = scopedTables(modules).get(name)?.scope;
          const q = scope ? scopeQuery(name, scope, projectId, 'all') : null;
          if (!q) continue;
          const n = db.get<{ n: number }>(`SELECT count(*) AS n FROM ${q.from}`, ...q.params)!.n;
          if (n > 0) notCarried[name] = n;
        } else if (cls.kind === 'station' && name !== RELAY_TABLE && schema.get(name)!.columns.some((c) => c.name === 'project_id')) {
          const n = db.get<{ n: number }>(`SELECT count(*) AS n FROM ${quoteIdent(name)} WHERE project_id = ?`, projectId)!.n;
          if (n > 0) notCarried[`station:${name}`] = n;
        }
      }
      // Tables sans colonne de projet du poste, ou de l'Espace de travail, que la personne croirait parties avec le projet.
      const notes = db.get<{ n: number }>('SELECT count(*) AS n FROM meeting_private_notes n JOIN items i ON i.id = n.meeting_id WHERE i.project_id = ?', projectId)!.n;
      if (notes > 0) notCarried['station:meeting_private_notes'] = notes;
      if (db.get('SELECT 1 FROM portfolio_project_class WHERE project_id = ?', projectId)) notCarried['workspace:portfolio_project_class'] = 1;
      // Matériel et salles, communs à tous les projets (D-806) : la réservation reste ici, la personne le sait (D-854).
      const bookings = db.get<{ n: number }>('SELECT count(*) AS n FROM bookings_slots WHERE project_id = ? OR item_id IN (SELECT id FROM items WHERE project_id = ?)', projectId, projectId)!.n;
      if (bookings > 0) notCarried['workspace:bookings_slots'] = bookings;
      return notCarried;
    },
    values({ name, columns }, r) {
      if (name === 'events') {
        const id = String(r.id);
        if (aside.has(id) || (isStationHistory({ action: String(r.action), entity_kind: String(r.entity_kind) }, eventKinds) && !formerEvents.has(id))) return null;
        r.data = withoutForeignLink(r.data, projectId);
        if (quoted.has(String(r.entity_id))) {
          r.changes = scrub(r.changes, '[]');
          r.data = scrub(r.data, null);
        }
      }
      if (name === 'meeting_minutes_drafts' && draftCarriesSpoken(db, r as { meeting_id: unknown; sections: unknown })) {
        notCarried.meeting_minutes_drafts = (notCarried.meeting_minutes_drafts ?? 0) + 1;
        return null;
      }
      if (name === 'proposals' && typeof r.source_excerpt === 'string' && quoted.has(String(r.id))) r.source_excerpt = replacements.get(r.source_excerpt) ?? r.source_excerpt;
      return columns.map((c) => toValue(stationColumns.has(`${name}.${c}`) ? null : r[c], `${name}.${c}`));
    },
  };
}

export function collectProject(db: Db, modules: readonly BackendModule[], projectId: string, formerEvents?: ReadonlySet<string>): Collected {
  const plan = planProject(db, modules, projectId, formerEvents);
  const tables: CollectedTable[] = [];
  let eventIds: string[] = [];
  let head: Collected['head'] = null;
  for (const t of plan.tables) {
    const raw = readingRows(t.name, () => db.all<Record<string, unknown>>(`SELECT ${t.select} FROM ${t.from} ORDER BY ${orderOf(t)}`, ...t.params));
    const rows: Value[][] = [];
    for (const r of raw) {
      const values = plan.values(t, r);
      if (values) rows.push(values);
    }
    tables.push({ name: t.name, columns: t.columns, rows });
    if (t.name === 'events') {
      const idCol = t.columns.indexOf('id');
      const atCol = t.columns.indexOf('at');
      eventIds = rows.map((r) => String(r[idCol]));
      const last = rows[rows.length - 1];
      head = last ? { eventId: String(last[idCol]), at: String(last[atCol]) } : null;
    }
  }
  return { tables, notCarried: plan.leftOut(), eventIds, head, classes: plan.classes, schema: plan.schema };
}

/** « 312 000 lignes, 250 000 au plus. » */
export function tooBigText(what: string, got: number, max: number): string {
  return `Ce projet est trop volumineux pour un fichier du projet : ${got.toLocaleString('fr-FR')} ${what}, ${max.toLocaleString('fr-FR')} au plus.`;
}

/* ------------------------------------------------------------------ Effacement d'un projet (D-379) ------------ */

/** Lignes d'un projet dans une table : `from` à placer après `SELECT … FROM`, paramètres liés. */
export interface ProjectRowQuery {
  table: string;
  from: string;
  params: string[];
  /** Colonnes qui désignent une ligne (clé primaire) ; vide : `rowid`. */
  key: string[];
  /** Table de l'espace qui cite le projet par une colonne facultative : la colonne est vidée, la ligne gardée. */
  nullify?: string;
}

/**
 * D-379 (DATA-N07, effacement définitif d'un projet supprimé) : pour chaque table qui peut porter des lignes du projet, la
 * requête qui les trouve, par la **même** classification que le fichier du projet (portées déclarées des modules, sans liste
 * codée en dur). Tables reprises et tables exclues du fichier par principe (messagerie du projet, notes de priorité) : leur
 * portée déclarée, une seule extrémité suffit pour un lien ; tables propres au poste : colonne `project_id`. L'historique
 * (`events`) n'est pas rendu : il garde sa suite, son effacement est propre à la corbeille. Une table que ce code ne sait pas
 * classer et qui peut porter des données d'un projet fait tout refuser (rien n'est effacé à moitié).
 */
export function projectRowQueries(db: Db, modules: readonly BackendModule[], projectId: string): ProjectRowQuery[] {
  const schema = readSchema(db);
  const { classes, unclassified } = classifyTables(modules, schema);
  for (const t of unclassified.sort()) {
    if (linkedToProject(t, schema, classes))
      throw new PosError('VALIDATION', `Cette version du logiciel ne sait pas classer la table « ${t} » : rien n’a été effacé.`, { reason: 'unclassified', table: t });
  }
  const scoped = scopedTables(modules);
  const out: ProjectRowQuery[] = [];
  for (const name of orderByDependencies([...classes.keys()], schema).reverse()) {
    if (name === 'events') continue;
    const cls = classes.get(name)!;
    const info = schema.get(name)!;
    const pk = primaryKeyOf(info);
    if (cls.kind === 'carried' || cls.kind === 'excluded') {
      const scope = cls.kind === 'carried' ? cls.scope : scoped.get(name)?.scope;
      const q = scope ? scopeQuery(name, scope, projectId, 'any') : null;
      if (q) out.push({ table: name, from: q.from, params: q.params, key: pk });
    } else if (cls.kind === 'station' && info.columns.some((c) => c.name === 'project_id')) {
      out.push({ table: name, from: `${ident(name)} t WHERE t.project_id = ?`, params: [projectId], key: pk });
    } else {
      // Tables de l'espace (portefeuille…) ou du poste qui citent le projet ou l'un de ses éléments par une clé étrangère :
      // colonne facultative vidée (la ligne appartient à l'espace), sinon ligne effacée.
      for (const fk of info.foreignKeys) {
        if (fk.table !== 'projects' && fk.table !== 'items') continue;
        const col = info.columns.find((c) => c.name === fk.from);
        if (!col) continue;
        const from = fk.table === 'projects'
          ? `${ident(name)} t WHERE t.${ident(col.name)} = ?`
          : `${ident(name)} t WHERE t.${ident(col.name)} IN (SELECT id FROM items WHERE project_id = ?)`;
        out.push({ table: name, from, params: [projectId], key: pk, ...(!col.notNull && col.pk === 0 ? { nullify: col.name } : {}) });
      }
    }
  }
  return out;
}
