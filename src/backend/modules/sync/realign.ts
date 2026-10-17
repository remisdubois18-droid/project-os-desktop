/**
 * Réalignement de la copie locale sur la portée du compte (R-48, ADR-K11 v5 §B.1 ; lot L2-c de K) :
 * la copie servie par le point (état réduit au numéro n, `GET /v1/snapshot?reduced=1`) remplace la copie
 * courante après report **dans la copie préparée, jamais ouverte**, des données propres au poste :
 *
 * - journal complet (`sync_ops` avec **nouveaux `local_seq`**, ordre préservé ; `sync_received`,
 *   `sync_received_entities`, `sync_divergences`, `sync_conflicts` filtrés par portée) — une opération en
 *   attente dont **tous** les objets désignés sont d'une portée servie par le point et désormais absente est
 *   gardée `local` avec le motif « hors de votre portée (accès retiré) », jamais envoyée (§B.1, B.5) ;
 *   les autres opérations en attente sont **réappliquées** après réouverture (`reapplyAfterRealign`) ;
 * - `sync_state` (dont `last_seq := n`, `copy_id`/`copy_dir` conservés : même dossier, même nœud),
 *   `sync_point`, `sync_content_*`, `sync_outbox_attempts` ;
 * - **tout** l'historique propre au poste (`isStationHistory`, MC65-K-1), ajouté en fin d'`events` avec
 *   nouveaux numéros, ordre préservé, plage relevée `context = 'realign'` (extension C-6, `sync.0013`) ;
 * - tables propres au poste de tous les modules : lignes sans `project_id` ou des projets encore en portée ;
 *   les lignes des projets perdus et leurs dépendantes par clé étrangère ne sont **pas** reportées (§B.3,
 *   MC65-K-2), leurs dossiers sous `files/` non plus — propriétaire d'une entrée de premier niveau résolu par une
 *   ligne qui désigne un fichier sous elle (`file_path`), par la ligne propre au poste de son module qui porte son nom
 *   en `id` (`files/connectors/<connexion>/`, second tour de `sync-fichiers-hors-portee`) ou par sa réunion ;
 * - puis `PRAGMA foreign_key_check` et audit de portée (« rien hors portée » : `rowVerdict` sur chaque ligne
 *   à portée déclarée de la copie) — une incohérence refuse l'échange, la copie courante est conservée ;
 * - tranche T1 de `sync-documents` (R-48 b) : dès sa restauration, la copie servie perd les dossiers propres au poste
 *   et, dans les dossiers de fichiers d'objets (`objectFileDirs`), les entrées qu'aucune ligne présente ne désigne
 *   (défense en profondeur face à un point plus ancien, qui servirait les fichiers d'un projet non lu ou ceux d'un autre
 *   poste) ; l'audit de portée couvre ensuite ces dossiers — une entrée restée sans ligne refuse l'échange.
 *
 * L'échange est fait par renommages sur le même volume : copie courante mise de côté, préparation renommée
 * à sa place, ancienne copie supprimée entière. `sync_authority_log` et `sync_entity_scope`, données du
 * point seulement, ne sont jamais reportées.
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { migrate } from '../../db/migrations';
import { quoteIdent, SqliteDb, type Db } from '../../db/sqlite';
import { MANIFEST_FILE, workspacePaths } from '../../workspace/layout';
import type { BackendModule, ModuleContext, TableScope } from '../types';
import type { WorkspaceSession } from '../../workspace/session';
import type { SyncService } from './service';
import {
  designatedContents,
  isStationHistory,
  objectFileOwners,
  objectFileStrays,
  preparationDirOf,
  pruneServedCopyFiles,
  renameSyncWithRetry,
  renameWithRetry,
  retiredDirOf,
  rmWithRetry,
  rmWithRetryAsync,
  stationDataOf,
  upgradeStationRangesForRealign,
} from './station';
import { checkTableScopes, linkEndStatus, objectFileDirsOf, rowScopesOf, rowVerdict, scopedLookup, scopedTables, type ScopeView, type ViaCache } from './scopes';

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;
const SHA256_NAME = /^[0-9a-f]{64}$/;
const ID_MAX_LENGTH = 64;

/** Résultat rendu à `syncNow` (message présenté dans le bilan du cycle). */
export interface RealignOutcome {
  /** `true` : l'échange a eu lieu (l'espace réaligné est rouvert, ou rouvrable). */
  realigned: boolean;
  message: string;
  /** Numéro d'ordre n de l'état servi (`null` si le réalignement n'a pas eu lieu). */
  lastSeq: number | null;
  /** Mesure du réalignement réussi (L2-g, arbitrage 8) : durée totale, archive reçue, copie préparée. */
  durationMs?: number;
  archiveBytes?: number;
  preparedBytes?: number;
}

/**
 * Marqueur posé dans `sync_state` de la copie préparée à la **toute fin** du report (`reportStationData`,
 * fichiers compris) — L2-g : une copie préparée sans cette marque est interrompue en cours de préparation,
 * jamais promue. Une copie qui porte encore la marque à l'ouverture n'a pas eu sa réapplication
 * (`reapplyAfterRealign`) : ses opérations « à envoyer » sont alors passées « à appliquer au retour » pour être
 * rejouées à leur remise du point, jamais sautées par la règle « connue ».
 */
export const REALIGN_PREPARED_KEY = 'realign_prepared';

/**
 * Dossiers d'espace (résolus) dont l'échange de réalignement est en cours **dans ce processus** (L2-g) : la
 * reprise des reliquats (`recoverRealignResidues`, appelée à l'ouverture et au démarrage) n'y touche jamais.
 */
export const realignDirsInProgress = new Set<string>();

/** Compte rendu du report dans la copie préparée (trace `sync.realigned`, bilan, essais). */
export interface RealignReport {
  /** Numéro d'ordre n de l'état réduit servi par le point. */
  seq: number;
  /** Migrations appliquées à la copie servie avant le report (point à un schéma plus ancien que ce poste). */
  schemaUpgraded?: number;
  /** Compte du jeton dont la portée fait foi. */
  accountId: string;
  keptProjects: string[];
  /** Projets présents dans l'ancienne copie et absents de la servie (perdus **ou** jamais servis). */
  removedProjects: string[];
  /** Projets de la copie servie absents de l'ancienne (gagnés). */
  addedProjects: string[];
  /** Tables propres au poste reportées : lignes copiées et lignes non reportées (portée). */
  stationTables: Record<string, { copied: number; dropped: number }>;
  /** Dossiers de fichiers propres au poste : entrées de premier niveau copiées et écartées (projet perdu). */
  stationFiles: { copied: number; dropped: number };
  /** Historique propre au poste ajouté à la copie : nombre et plage des nouveaux numéros. */
  stationEvents: { count: number; first: number | null; last: number | null };
  /** Journal : opérations copiées ; en attente reportées ; en attente passées « hors portée ». */
  ops: { total: number; pending: number; outOfScope: number };
  /** Conflits d'un projet perdu retirés (notés dans `sync.realigned`). */
  conflictsDropped: number;
  /** Divergences dont les objets n'ont plus que des portées perdues, retirées de même. */
  divergencesDropped: number;
  /** Suivis `sync_content_copies` d'un partage disparu (projet perdu), retirés (L2-f). */
  contentCopiesDropped: number;
  /** Lignes propres au poste retirées comme dépendantes orphelines (clé étrangère). */
  fkDropped: number;
  /** Contenus du magasin portés depuis l'ancienne copie (désignés par une ligne `managedFiles` locale). */
  contentsCarried: number;
  /**
   * Éléments retirés de la copie servie avant le report (T1 de `sync-documents`) : dossiers propres au poste servis et
   * entrées des dossiers de fichiers d'objets sans ligne présente — 0 face à un point à jour, qui ne les sert pas.
   */
  servedFilesDropped: number;
}

interface OpRowLike {
  id: string;
  method: string;
  params: string | null;
  created_ids: string;
  base_revs: string;
}

/** Tables de `sync_*` reportées par un geste dédié (jamais par la copie générique des tables propres). */
const EXPLICIT_SYNC_TABLES = new Set([
  'sync_point',
  'sync_ops',
  'sync_received',
  'sync_received_entities',
  'sync_state',
  'sync_divergences',
  'sync_conflicts',
  'sync_content_deposits',
  'sync_content_copies',
  'sync_outbox_attempts',
]);

/** Tables propres au poste **non** reportées : données du point seulement (revue §7 du dossier L2). */
const POINT_ONLY_TABLES = new Set(['sync_authority_log', 'sync_entity_scope']);

const tablesOf = (db: Db): Set<string> => new Set(db.all<{ name: string }>(`SELECT name FROM sqlite_master WHERE type = 'table'`).map((r) => r.name));

const columnsOf = (db: Db, table: string): Set<string> | null => {
  const cols = db.all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, table).map((c) => c.name);
  return cols.length ? new Set(cols) : null;
};

const stateGet = (db: Db, key: string): string | null => db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = ?`, key)?.value ?? null;

const stateSet = (db: Db, key: string, value: string): void => {
  db.run(`INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value`, key, value);
};

function insertRow(db: Db, table: string, columns: readonly string[], row: Record<string, unknown>): void {
  // Identifiants cités (CH-80, D-1) : noms issus de l'introspection du schéma, jamais interpolés bruts.
  db.run(`INSERT INTO ${quoteIdent(table)} (${columns.map(quoteIdent).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`, ...columns.map((c) => row[c]));
}

type Evidence = 'kept' | 'lost' | 'unknown' | null;

/**
 * Portée d'un objet désigné, résolue dans la **copie d'origine** (avant retrait) : `kept` = un projet encore en
 * portée, la portée espace ou le compte du jeton ; `lost` = projet servi par le point (`pointServed`) absent de
 * la copie nouvelle, ou ligne d'un autre compte ; `unknown` = objet jamais servi (création locale encore au
 * journal), « origine seule » ou portée non résolue ; `null` = aucune ligne à portée déclarée ne le désigne.
 */
function candidateEvidence(
  db: Db,
  lookup: Map<string, { scope: TableScope; key: string }>,
  id: string,
  kept: ReadonlySet<string>,
  pointServed: ReadonlySet<string>,
  accountId: string,
): Evidence {
  const saw = { kept: false, lost: false, unknown: false };
  let found = false;
  for (const [table, { scope, key }] of lookup) {
    for (const row of db.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(table)} WHERE ${quoteIdent(key)} = ? LIMIT 20`, id)) {
      found = true;
      const scopes = rowScopesOf(db, scope, row);
      if (scopes === null) {
        saw.unknown = true;
        continue;
      }
      for (const s of scopes) {
        if (s.kind === 'workspace') saw.kept = true;
        else if (s.kind === 'project') {
          if (kept.has(s.projectId)) saw.kept = true;
          else if (pointServed.has(s.projectId)) saw.lost = true;
          else saw.unknown = true;
        } else if (s.kind === 'account') {
          if (s.accountId === accountId) saw.kept = true;
          else saw.lost = true;
        }
      }
    }
  }
  if (!found) return null;
  if (saw.kept) return 'kept';
  if (saw.unknown) return 'unknown';
  return saw.lost ? 'lost' : null;
}

/**
 * Opération en attente « hors de votre portée (accès retiré) » (§B.1) : **tous** les objets qu'elle désigne
 * (`createdIds`, `baseRevs`, paramètres de premier niveau — mêmes sources que le journal du point) sont d'une
 * portée perdue. Toute autre preuve (portée gardée, jamais servie, non résolue) la fait garder « à envoyer » :
 * la réapplication décidera, et le point reste l'autorité en cas de doute (jamais une perte silencieuse).
 */
function opOutOfScope(
  db: Db,
  lookup: Map<string, { scope: TableScope; key: string }>,
  op: OpRowLike,
  kept: ReadonlySet<string>,
  pointServed: ReadonlySet<string>,
  accountId: string,
): boolean {
  const candidates = new Set<string>();
  try {
    for (const id of JSON.parse(op.created_ids) as unknown[]) if (typeof id === 'string') candidates.add(id);
  } catch {
    /* colonne illisible : les autres sources restent */
  }
  try {
    for (const id of Object.keys(JSON.parse(op.base_revs) as object)) if (id.length <= ID_MAX_LENGTH) candidates.add(id);
  } catch {
    /* idem */
  }
  try {
    const params = op.params === null ? null : (JSON.parse(op.params) as Record<string, unknown>);
    // Paramètres textuels, un niveau d'objet inclus (`scope.projectId` des accès ; `service.opCandidateIds` fait de même).
    if (params && typeof params === 'object') {
      for (const v of Object.values(params)) {
        if (typeof v === 'string' && v.length <= ID_MAX_LENGTH) candidates.add(v);
        else if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
          for (const v2 of Object.values(v)) if (typeof v2 === 'string' && v2.length <= ID_MAX_LENGTH) candidates.add(v2);
        }
      }
    }
  } catch {
    /* idem */
  }
  let lost = 0;
  for (const id of candidates) {
    if (candidateEvidence(db, lookup, id, kept, pointServed, accountId) !== 'lost') return false;
    lost += 1;
  }
  return lost > 0;
}

/**
 * Tables qui résolvent par son **nom** une entrée de premier niveau de chaque dossier propre au poste (second tour du
 * chantier `sync-fichiers-hors-portee`, relecture : `files/connectors/<connexion>/` d'une connexion sur un projet perdu
 * était reporté, le `file_path` d'une connexion étant un chemin externe que rien ne rattachait à l'entrée). Pour chaque
 * dossier `stationFileDirs` d'un module : les tables `stationTables` **du même module**, présentes dans la copie
 * d'origine, qui portent les colonnes `id` et `project_id` (`connector_connections` pour `connectors`). Jamais la table
 * d'un autre module : un identifiant égal par hasard n'y décide de rien. Convention générique, sans déclaration de
 * plus : un module qui nomme les entrées de son dossier par l'identifiant d'une ligne propre au poste est résolu.
 */
function stationDirIdTables(oldDb: Db, oldPresent: ReadonlySet<string>, modules: readonly BackendModule[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const m of modules) {
    const dirs = m.replication?.stationFileDirs ?? [];
    if (!dirs.length) continue;
    const tables = (m.replication?.stationTables ?? []).filter((t) => {
      if (!IDENT.test(t) || !oldPresent.has(t)) return false;
      const cols = columnsOf(oldDb, t);
      return !!cols?.has('id') && cols.has('project_id');
    });
    for (const d of dirs) out.set(d, [...new Set([...(out.get(d) ?? []), ...tables])]);
  }
  return out;
}

/**
 * Projet propriétaire d'une entrée de premier niveau d'un dossier propre au poste (`files/<d>/<name>`) ;
 * `null` : non résolu — l'entrée est conservée (jamais un retrait non prouvé). `filePathTables` : tables propres
 * au poste portant `project_id` et `file_path` dans la copie d'origine (recordings, recording_captures, §B.3) —
 * calculée une fois par le rapport ; `idTables` : tables du module déclarant qui nomment l'entrée par leur `id`
 * (`stationDirIdTables`).
 */
function stationFileOwner(oldDb: Db, prepDb: Db, prepPresent: ReadonlySet<string>, filePathTables: readonly string[], idTables: readonly string[], dir: string, name: string): string | null {
  // Une ligne qui désigne un fichier sous l'entrée donne le projet, dans la copie d'origine — y compris pour un
  // projet perdu (ses lignes sont absentes de la copie servie). Le nom d'entrée est échappé (revue CTRL nº7,
  // D3) : `%`/`_`/`\` ne doivent pas jouer dans le LIKE ; ordre posé pour une lecture déterministe.
  const escaped = name.replace(/[\\%_]/g, (c) => `\\${c}`);
  for (const t of filePathTables) {
    const hit = oldDb.get<{ project_id: string }>(`SELECT project_id FROM ${quoteIdent(t)} WHERE file_path LIKE ? ESCAPE '\\' ORDER BY project_id LIMIT 1`, `files/${dir}/${escaped}/%`);
    if (hit) return hit.project_id;
  }
  // Entrée nommée par l'identifiant d'une ligne propre au poste de son module (`files/connectors/<connexion>/`), lue
  // dans la copie d'origine — la ligne d'un projet perdu n'est pas reportée, son dossier ne l'est pas non plus.
  // Projet nul (ligne de portée espace) : rien n'est prouvé ici, les autres résolutions restent.
  for (const t of idTables) {
    const hit = oldDb.get<{ project_id: unknown }>(`SELECT project_id FROM ${quoteIdent(t)} WHERE id = ?`, name);
    if (hit && typeof hit.project_id === 'string') return hit.project_id;
  }
  // Entrée nommée par une réunion (`files/<d>/<réunion>/…`) : projet de la réunion dans la copie servie —
  // présente, son projet est en portée par construction.
  if (prepPresent.has('meeting_details')) {
    const m = prepDb.get<{ project_id: string }>(`SELECT project_id FROM meeting_details WHERE meeting_id = ?`, name);
    if (m) return m.project_id;
  }
  return null;
}

/**
 * Report des données propres au poste dans la copie préparée `prepDirectory` (état réduit du point restauré,
 * jamais ouverte), lues dans l'espace d'origine `oldDirectory` (fermé). Une seule transaction pour les tables
 * (clés étrangères suspendues puis contrôlées) ; les fichiers suivent, hors transaction. Un échec laisse la
 * copie préparée incomplète — elle n'est jamais échangée ni ouverte.
 */
/**
 * Copie servie d'un schéma plus ancien que l'espace d'origine (point resté à une version antérieure ; revue du
 * 2026-10-14, zone 2 M3) : ses migrations manquantes sont appliquées **avant** le report, comme le ferait son
 * ouverture — sinon les colonnes et tables récentes propres au poste (extractions, purges audio, pièces jointes…)
 * seraient perdues en silence par le report « colonnes communes ». Une migration de l'origine que ce logiciel ne
 * sait pas appliquer à la copie : refus, la copie courante est gardée.
 */
function alignPreparedSchema(oldDb: Db, prepDb: Db, modules: readonly BackendModule[], appVersion: string, now: string): number {
  const hasLog = (db: Db) => !!db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = '_migrations'`);
  if (!hasLog(oldDb) || !hasLog(prepDb)) return 0;
  const idsOf = (db: Db) => db.all<{ id: string }>(`SELECT id FROM _migrations ORDER BY rowid`).map((r) => r.id);
  const prepIds = new Set(idsOf(prepDb));
  const missing = idsOf(oldDb).filter((id) => !prepIds.has(id));
  if (!missing.length) return 0;
  const applied = migrate(prepDb, modules.map((m) => ({ module: m.id, migrations: m.migrations })), appVersion, now);
  const after = new Set(idsOf(prepDb));
  const still = missing.filter((id) => !after.has(id));
  if (still.length) {
    throw new PosError('CONFLICT', `La copie servie par le point ne peut pas être mise au niveau de ce poste (${still.join(', ')}) : réalignement refusé, la copie actuelle est gardée.`);
  }
  return applied.length;
}

export function reportStationData(opts: {
  oldDirectory: string;
  prepDirectory: string;
  modules: readonly BackendModule[];
  accountId: string;
  seq: number;
  now: string;
  appVersion?: string;
  /** Éléments déjà retirés de la copie servie (`pruneServedCopyFiles`), pour le compte rendu. */
  servedFilesDropped?: number;
}): RealignReport {
  const { oldDirectory, prepDirectory, modules, accountId, seq, now } = opts;
  const station = stationDataOf(modules);
  // Déclarations des dossiers d'objets contrôlées avant tout report : incohérentes, le réalignement est refusé.
  const objectDirs = objectFileDirsOf(modules);
  const oldPaths = workspacePaths(oldDirectory);
  const prepPaths = workspacePaths(prepDirectory);
  const oldDb = new SqliteDb(oldPaths.db, { readOnly: true });
  const prepDb = new SqliteDb(prepPaths.db);
  const report: RealignReport = {
    seq,
    accountId,
    keptProjects: [],
    removedProjects: [],
    addedProjects: [],
    stationTables: {},
    stationFiles: { copied: 0, dropped: 0 },
    stationEvents: { count: 0, first: null, last: null },
    ops: { total: 0, pending: 0, outOfScope: 0 },
    conflictsDropped: 0,
    divergencesDropped: 0,
    contentCopiesDropped: 0,
    fkDropped: 0,
    contentsCarried: 0,
    servedFilesDropped: opts.servedFilesDropped ?? 0,
  };
  try {
    if (opts.appVersion !== undefined) report.schemaUpgraded = alignPreparedSchema(oldDb, prepDb, modules, opts.appVersion, now);
    const oldPresent = tablesOf(oldDb);
    const prepPresent = tablesOf(prepDb);
    for (const t of ['projects', 'events', 'sync_state', 'sync_ops', 'sync_station_event_ranges']) {
      if (!prepPresent.has(t)) throw new PosError('VALIDATION', `État réduit reçu sans la table « ${t} » : réalignement refusé, la copie précédente est conservée.`);
    }
    const kept = new Set(prepDb.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id));
    report.keptProjects = [...kept].sort();
    const oldProjects = new Set(oldDb.all<{ id: string }>('SELECT id FROM projects').map((r) => r.id));
    report.removedProjects = [...oldProjects].filter((p) => !kept.has(p)).sort();
    report.addedProjects = [...kept].filter((p) => !oldProjects.has(p)).sort();
    // « Servi par le point » vu de ce poste : portée de la jonction (`served_scope`), complétée par les objets
    // créés par des opérations dont l'effet est déjà au point (`applied`, `in-point-state` à l'inscription
    // concordante). Un projet local jamais servi n'est pas « perdu » : ses écritures restent à envoyer.
    const pointServed = new Set<string>();
    const stored = oldPresent.has('sync_state') ? stateGet(oldDb, 'served_scope') : null;
    if (stored !== null) {
      try {
        const v = JSON.parse(stored) as { projects?: unknown };
        if (Array.isArray(v.projects)) for (const p of v.projects) if (typeof p === 'string') pointServed.add(p);
      } catch {
        /* portée stockée illisible : seules les preuves du journal restent */
      }
    }
    if (oldPresent.has('sync_ops')) {
      for (const r of oldDb.all<{ created_ids: string }>(`SELECT created_ids FROM sync_ops WHERE state = 'applied' OR reason = 'in-point-state'`)) {
        try {
          for (const id of JSON.parse(r.created_ids) as unknown[]) if (typeof id === 'string') pointServed.add(id);
        } catch {
          /* ligne illisible : ignorée */
        }
      }
    }
    const lookup = scopedLookup(oldDb, modules);
    // Déclarations de portée contrôlées contre le schéma de la copie servie (lot L0) : incohérence → refus.
    const scopeReport = checkTableScopes(modules, (t) => (prepPresent.has(t) ? [...columnsOf(prepDb, t)!] : null));
    if (scopeReport.problems.length) {
      throw new PosError('INTERNAL', `Portées de tables incohérentes avec la copie servie : ${scopeReport.problems.map((p) => `${p.module}.${p.table} : ${p.message}`).join(' ; ')}`);
    }
    /** Colonnes communes aux deux bases, dans l'ordre de la copie servie (schéma éventuellement plus ancien). */
    const common = (t: string): string[] => {
      const o = columnsOf(oldDb, t);
      if (!o) return [];
      return [...(columnsOf(prepDb, t) ?? new Set<string>())].filter((c) => o.has(c));
    };
    const eventKinds = new Set(station.eventKinds);
    // Historique propre au poste de la copie d'origine : **tout** `isStationHistory` (MC65-K-1), ordre gardé.
    const stationEvents = oldPresent.has('events')
      ? oldDb.all<Record<string, unknown>>(`SELECT * FROM events ORDER BY seq`).filter((e) => isStationHistory({ action: String(e.action), entity_kind: String(e.entity_kind) }, eventKinds))
      : [];
    const eventCols = common('events').filter((c) => c !== 'seq');
    prepDb.exec('PRAGMA foreign_keys = OFF');
    try {
      prepDb.transaction(() => {
        // 1. Contexte « realign » admis par le CHECK (archive possiblement antérieure à sync.0013 / sync.0011).
        upgradeStationRangesForRealign(prepDb);
        // 2. État et adresse du point ; identité de la copie conservée (même dossier : `copy_id`/`copy_dir`).
        //    Deux clés vécues par l'ancienne copie ne sont **jamais** reportées (CTRL nº8) : `pending_link_ends`,
        //    file d'extrémités en attente — l'état servi fait foi pour `link_ends`, une extrémité encore justifiée
        //    est re-servie au prochain tirage (la mémoire du point est réécrite au report) ; `realign_prepared`,
        //    marque d'une copie déjà promue — reportée, elle ferait passer une préparation incomplète pour complète.
        if (oldPresent.has('sync_state'))
          for (const r of oldDb.all<Record<string, unknown>>(`SELECT key, value FROM sync_state WHERE key NOT IN ('pending_link_ends', ?)`, REALIGN_PREPARED_KEY)) stateSet(prepDb, String(r.key), String(r.value));
        {
          const cols = common('sync_point');
          if (cols.length && oldPresent.has('sync_point')) for (const r of oldDb.all<Record<string, unknown>>(`SELECT * FROM sync_point`)) insertRow(prepDb, 'sync_point', cols, r);
        }
        // `last_seq` := n (état servi) ; portée servie réécrite sur la copie nouvelle ; signal clos ; la demande
        // de réalignement n'est retirée qu'ici, dans la copie échangée (jamais avant l'échange).
        stateSet(prepDb, 'last_seq', String(seq));
        stateSet(prepDb, 'served_scope', JSON.stringify({ accountId, projects: [...kept].sort(), reduced: true }));
        const rawScope = stateGet(prepDb, 'scope_changed');
        if (rawScope !== null) {
          try {
            const rec = JSON.parse(rawScope) as { resolvedAt?: unknown };
            if (rec && typeof rec === 'object' && (rec.resolvedAt === null || rec.resolvedAt === undefined)) stateSet(prepDb, 'scope_changed', JSON.stringify({ ...rec, resolvedAt: now }));
          } catch {
            /* signal illisible : gardé tel quel */
          }
        }
        prepDb.run(`DELETE FROM sync_state WHERE key IN ('needs_realign', 'realign_requested')`);
        // 3. Journal des opérations : nouveaux `local_seq` dans l'ordre du journal ; `pending` dont tous les
        // objets sont d'une portée perdue → `local` / « hors de votre portée (accès retiré) » (§B.1). Même marque
        // pour une locale encore renvoyable (`old-node`, `not-registered`) entièrement perdue : jamais renvoyée.
        const opCols = common('sync_ops').filter((c) => c !== 'local_seq');
        if (opCols.length && oldPresent.has('sync_ops')) {
          for (const r of oldDb.all<Record<string, unknown>>(`SELECT * FROM sync_ops ORDER BY local_seq`)) {
            const row = { ...r };
            const resendable = row.state === 'local' && (row.reason === 'old-node' || row.reason === 'not-registered');
            if (row.state === 'pending' || resendable) {
              if (opOutOfScope(oldDb, lookup, r as unknown as OpRowLike, kept, pointServed, accountId)) {
                row.state = 'local';
                row.reason = 'out-of-scope';
                if (opCols.includes('updated_at')) row.updated_at = now;
                report.ops.outOfScope += 1;
              } else if (row.state === 'pending') report.ops.pending += 1;
            }
            insertRow(prepDb, 'sync_ops', opCols, row);
            report.ops.total += 1;
          }
        }
        // 4. Réceptions, entités empruntées (EC-56) et file (§B.1), verbatim ; conflits filtrés par projet encore
        // en portée ; divergences retirées quand tous les objets désignés sont d'une portée perdue.
        for (const t of ['sync_received', 'sync_received_entities', 'sync_content_deposits', 'sync_outbox_attempts']) {
          const cols = common(t);
          if (!cols.length || !oldPresent.has(t)) continue;
          for (const r of oldDb.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(t)}`)) insertRow(prepDb, t, cols, r);
        }
        // CH-99 : réception reportée d'une copie d'avant `sync.0015` — `account_id` arrive absent de la
        // source (colonne non commune) ; même remplissage que la migration (compte de l'opération du
        // journal, sinon compte relevé par objet touché EC-56 ; NULL sinon, repli nom au journal).
        if (columnsOf(prepDb, 'sync_received')?.has('account_id')) {
          prepDb.exec(`
            UPDATE sync_received SET account_id = (SELECT account_id FROM sync_ops WHERE sync_ops.id = sync_received.id)
              WHERE account_id IS NULL AND EXISTS (SELECT 1 FROM sync_ops WHERE sync_ops.id = sync_received.id);
            UPDATE sync_received SET account_id = (SELECT account_id FROM sync_received_entities WHERE sync_received_entities.op_id = sync_received.id ORDER BY seq LIMIT 1)
              WHERE account_id IS NULL AND EXISTS (SELECT 1 FROM sync_received_entities WHERE sync_received_entities.op_id = sync_received.id);
          `);
        }
        // 5. Copies de contenus partagés (L2-f, arbitrage 4) : `sync_content_copies` et les lignes
        // `direction='received'` des tables de contenu déclarées ne sont reportées que si la ligne de partage est
        // présente dans l'état réduit servi — un partage disparu avec le projet perdu retire la copie et son
        // suivi (l'orpheline est retirée, jamais gardée). États et notices des copies gardées : préservés.
        const servedShares = new Set<string>();
        const contentShares = new Map<string, ReadonlySet<string>>();
        for (const m of modules) {
          const q = m.replication?.sharedContent;
          if (!q || !IDENT.test(q.sharesTable) || !IDENT.test(q.contentTable)) continue;
          const shares = prepPresent.has(q.sharesTable) ? new Set(prepDb.all<{ id: string }>(`SELECT id FROM ${quoteIdent(q.sharesTable)}`).map((r) => r.id)) : new Set<string>();
          contentShares.set(q.contentTable, shares);
          for (const id of shares) servedShares.add(id);
        }
        {
          const cols = common('sync_content_copies');
          if (cols.length && oldPresent.has('sync_content_copies')) {
            for (const r of oldDb.all<Record<string, unknown>>(`SELECT * FROM sync_content_copies`)) {
              if (typeof r.share_id !== 'string' || !servedShares.has(r.share_id)) {
                report.contentCopiesDropped += 1;
                continue;
              }
              insertRow(prepDb, 'sync_content_copies', cols, r);
            }
          }
        }
        {
          const cols = common('sync_conflicts');
          if (cols.length && oldPresent.has('sync_conflicts')) {
            for (const r of oldDb.all<Record<string, unknown>>(`SELECT * FROM sync_conflicts`)) {
              if (typeof r.project_id === 'string' && !kept.has(r.project_id)) {
                report.conflictsDropped += 1;
                continue;
              }
              insertRow(prepDb, 'sync_conflicts', cols, r);
            }
          }
        }
        {
          const cols = common('sync_divergences');
          if (cols.length && oldPresent.has('sync_divergences')) {
            for (const r of oldDb.all<Record<string, unknown>>(`SELECT * FROM sync_divergences`)) {
              const e = typeof r.entity_id === 'string' ? candidateEvidence(oldDb, lookup, r.entity_id, kept, pointServed, accountId) : null;
              if (e === 'lost') {
                report.divergencesDropped += 1;
                continue;
              }
              insertRow(prepDb, 'sync_divergences', cols, r);
            }
          }
        }
        // 6. Tables propres au poste des modules : lignes sans `project_id` ou des projets encore en portée
        // (§B.3 : celles des projets perdus ne sont pas reportées — leurs dépendantes orphelines suivent au
        // point 8). Les tables `sync_*` sont traitées ci-dessus ; celles du point ne sont jamais reportées.
        for (const t of station.tables) {
          if (!IDENT.test(t) || EXPLICIT_SYNC_TABLES.has(t) || POINT_ONLY_TABLES.has(t) || !oldPresent.has(t) || t === 'events') continue;
          const cols = common(t);
          if (!cols.length) continue;
          let copied = 0;
          let dropped = 0;
          const hasProject = columnsOf(oldDb, t)!.has('project_id');
          for (const r of oldDb.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(t)}`)) {
            if (hasProject && typeof r.project_id === 'string' && !kept.has(r.project_id)) {
              dropped += 1;
              continue;
            }
            // Copie reçue (L2-f) : reportée seulement si sa ligne de partage est présente dans l'état réduit servi
            // — disparue avec le projet perdu, ou jamais servie : retirée, jamais gardée orpheline.
            const shares = contentShares.get(t);
            if (shares !== undefined && r.direction === 'received' && !shares.has(String(r.share_id))) {
              dropped += 1;
              continue;
            }
            insertRow(prepDb, t, cols, r);
            copied += 1;
          }
          report.stationTables[t] = { copied, dropped };
        }
        // 7. Historique propre au poste : ajouté en fin d'`events` (nouveaux numéros, ordre préservé), plage
        // relevée `context = 'realign'` — jamais aux anciens numéros (collisions), jamais modifié à l'origine.
        // Une ligne déjà dans la copie servie (événement partagé revenu du point par un autre poste) n'est pas
        // réinsérée : elle est présente, rien n'est perdu — les vraies erreurs d'insertion remontent et refusent.
        if (stationEvents.length && !eventCols.length) throw new PosError('VALIDATION', 'Copie servie sans colonnes d’historique communes : réalignement refusé, la copie précédente est conservée.');
        for (const e of stationEvents) {
          if (prepDb.get<{ x: number }>(`SELECT 1 AS x FROM events WHERE id = ?`, e.id)) continue;
          const r = prepDb.run(`INSERT INTO events (${eventCols.map(quoteIdent).join(', ')}) VALUES (${eventCols.map(() => '?').join(', ')})`, ...eventCols.map((c) => e[c]));
          if (report.stationEvents.first === null) report.stationEvents.first = r.lastInsertRowid;
          report.stationEvents.last = r.lastInsertRowid;
          report.stationEvents.count += 1;
        }
        if (report.stationEvents.count) {
          prepDb.run(`INSERT INTO sync_station_event_ranges (first_seq, last_seq, count, context, project_id, removed_at) VALUES (?, ?, ?, 'realign', NULL, ?)`, report.stationEvents.first, report.stationEvents.last, report.stationEvents.count, now);
        }
        // 8. Dépendantes orphelines des lignes non reportées (clé étrangère, §B.3) : retirées des tables propres
        // au poste seulement — une rupture ailleurs (table répliquée, reproduite) refuse la copie préparée.
        const stationSet = new Set(station.tables);
        for (;;) {
          const broken = prepDb.all<{ table: string; rowid: number | null; parent: string }>(`PRAGMA foreign_key_check`);
          if (!broken.length) break;
          const elsewhere = broken.filter((b) => !stationSet.has(b.table));
          if (elsewhere.length) {
            const shown = [...new Set(elsewhere.map((b) => `${b.table} → ${b.parent}`))].slice(0, 5).join(', ');
            throw new PosError('VALIDATION', `Copie préparée incohérente : clés étrangères rompues hors des données propres au poste (${shown}) : réalignement refusé, la copie précédente est conservée.`);
          }
          const byTable = new Map<string, number[]>();
          for (const b of broken) {
            if (b.rowid === null) throw new PosError('VALIDATION', `Table propre au poste « ${b.table} » sans rowid avec une clé étrangère rompue : réalignement refusé.`);
            const list = byTable.get(b.table) ?? [];
            list.push(b.rowid);
            byTable.set(b.table, list);
          }
          for (const [t, rids] of byTable) {
            const triggers = prepDb
              .all<{ name: string; sql: string }>(`SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = ?`, t)
              .filter((r) => /\bBEFORE\s+DELETE\b/i.test(r.sql));
            for (const tr of triggers) prepDb.exec(`DROP TRIGGER ${quoteIdent(tr.name)}`);
            for (const rid of rids) prepDb.run(`DELETE FROM ${quoteIdent(t)} WHERE rowid = ?`, rid);
            for (const tr of triggers) prepDb.exec(tr.sql);
            report.fkDropped += rids.length;
          }
        }
        // 9. Trace du réalignement dans la copie (événement propre au poste, `sync.*` : jamais envoyé au point).
        {
          let actor = { id: accountId, name: 'compte du jeton' };
          try {
            const acc = JSON.parse(stateGet(prepDb, 'token_account') ?? 'null') as { id?: unknown; name?: unknown } | null;
            if (acc && typeof acc.id === 'string' && typeof acc.name === 'string') actor = { id: acc.id, name: acc.name };
          } catch {
            /* titulaire illisible : le compte du jeton nomme l'événement */
          }
          const data = {
            summary: `Copie réalignée sur la portée du compte (état du point n°${seq}) : ${report.removedProjects.length} projet(s) retiré(s), ${report.addedProjects.length} ajouté(s) ; ${report.stationEvents.count} ligne(s) d’historique du poste reportée(s) ; ${report.ops.outOfScope} écriture(s) hors de votre portée gardée(s) au journal.`,
            seq,
            accountId,
            kept: report.keptProjects,
            removed: report.removedProjects,
            added: report.addedProjects,
            stationEvents: report.stationEvents,
            stationTables: report.stationTables,
            stationFiles: report.stationFiles,
            contentsCarried: report.contentsCarried,
            servedFilesDropped: report.servedFilesDropped,
            ops: report.ops,
            conflictsDropped: report.conflictsDropped,
            divergencesDropped: report.divergencesDropped,
            contentCopiesDropped: report.contentCopiesDropped,
            fkDropped: report.fkDropped,
          };
          const row: Record<string, unknown> = {
            id: newId(),
            at: now,
            actor_id: actor.id,
            actor_name: actor.name,
            project_id: null,
            entity_kind: 'sync_point',
            entity_id: 'point',
            action: 'sync.realigned',
            changes: JSON.stringify([{ field: 'served', before: JSON.stringify([...oldProjects].sort()), after: JSON.stringify(report.keptProjects) }]),
            data: JSON.stringify(data),
            correlation_id: null,
          };
          insertRow(prepDb, 'events', eventCols, row);
        }
        // 10. Audit de portée (« rien hors portée », §B.1) : chaque ligne à portée déclarée de la copie doit être
        // remise au compte — l'historique reporté (plage `realign`, poste seul) en est la seule exception, et un
        // lien `links` dont la cible est absente d'`items` n'est complet qu'avec son extrémité de remplacement
        // `link_ends` (complétude D1, lot L5-2 : « remis avec extrémité », jamais sans ; `rowVerdict` inchangé).
        {
          const view: ScopeView = { accountId, readableProjects: kept };
          const cache: ViaCache = new Map();
          const violations: string[] = [];
          const hasEnd = prepPresent.has('link_ends')
            ? (linkId: unknown) => prepDb.get<{ x: number }>(`SELECT 1 AS x FROM link_ends WHERE link_id = ?`, linkId) !== undefined
            : () => false;
          for (const [table, { scope }] of scopedTables(modules)) {
            if (!prepPresent.has(table)) continue;
            const ddl = prepDb.get<{ sql: string }>(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`, table)?.sql ?? '';
            const rows = /WITHOUT\s+ROWID/i.test(ddl)
              ? prepDb.all<Record<string, unknown>>(`SELECT * FROM ${quoteIdent(table)}`)
              : prepDb.all<Record<string, unknown>>(`SELECT rowid AS __rid, * FROM ${quoteIdent(table)}`);
            for (const row of rows) {
              if (table === 'events' && report.stationEvents.first !== null && typeof row.seq === 'number' && row.seq >= report.stationEvents.first && row.seq <= report.stationEvents.last!) continue;
              const v = rowVerdict(prepDb, scope, row, view, cache);
              if (v !== 'delivered') {
                const status = table === 'links' ? linkEndStatus(prepDb, scope, row, view, hasEnd, cache) : v;
                if (status === 'with-end') continue;
                violations.push(status === 'incomplete' ? 'links (cible absente sans extrémité de remplacement)' : `${table} (${status})`);
                if (violations.length >= 8) break;
              }
            }
            if (violations.length >= 8) break;
          }
          if (violations.length) {
            throw new PosError('VALIDATION', `Copie préparée hors de la portée du compte (${[...new Set(violations)].slice(0, 5).join(', ')}) : réalignement refusé, la copie précédente est conservée.`);
          }
          // Fichiers (T1 de `sync-documents`, fiche §2.13) : chaque entrée d'un dossier d'objets doit être désignée par
          // une ligne présente de la copie — lignes dont l'audit ci-dessus vient de vérifier la remise au compte.
          const strays = objectFileStrays(prepDirectory, objectFileOwners(prepDb, objectDirs, prepPresent));
          if (strays.length) {
            throw new PosError('VALIDATION', `Copie préparée hors de la portée du compte (fichiers sans ligne remise : ${strays.slice(0, 5).map((s) => s.rel).join(', ')}) : réalignement refusé, la copie précédente est conservée.`);
          }
        }
      });
    } finally {
      prepDb.exec('PRAGMA foreign_keys = ON');
    }
    // Fichiers propres au poste (hors transaction) : entrées de premier niveau des dossiers déclarés — écartées
    // quand leur projet résolu est perdu (§B.3) ; non résolue : conservée (jamais un retrait non prouvé).
    const filePathTables = station.tables.filter((t) => {
      if (!IDENT.test(t) || !oldPresent.has(t)) return false;
      const cols = columnsOf(oldDb, t);
      return !!cols?.has('project_id') && cols.has('file_path');
    });
    const idTablesByDir = stationDirIdTables(oldDb, oldPresent, modules);
    for (const d of station.fileDirs) {
      const src = join(oldPaths.files, d);
      if (!existsSync(src)) continue;
      const dst = join(prepPaths.files, d);
      const idTables = idTablesByDir.get(d) ?? [];
      for (const name of readdirSync(src)) {
        const owner = stationFileOwner(oldDb, prepDb, prepPresent, filePathTables, idTables, d, name);
        if (owner !== null && !kept.has(owner)) {
          report.stationFiles.dropped += 1;
          continue;
        }
        mkdirSync(dst, { recursive: true });
        cpSync(join(src, name), join(dst, name), { recursive: true });
        report.stationFiles.copied += 1;
      }
    }
    // Magasin des contenus : les contenus désignés par une ligne `managedFiles` de la copie d'origine et absents
    // de la copie servie sont portés (écritures encore au journal dont la ligne arrivera par la réapplication).
    if (existsSync(oldPaths.contents)) {
      const designated = designatedContents(oldDb, modules, oldPresent);
      for (const name of readdirSync(oldPaths.contents)) {
        if (!SHA256_NAME.test(name) || !designated.has(name)) continue;
        const dst = join(prepPaths.contents, name);
        if (existsSync(dst)) continue;
        mkdirSync(prepPaths.contents, { recursive: true });
        copyFileSync(join(oldPaths.contents, name), dst);
        report.contentsCarried += 1;
      }
    }
    // Marque de copie complète (L2-g) : posée en dernier, après les fichiers — une copie de préparation qui s'en
    // retrouve sans elle est une interruption en cours de report : jamais promue ni servie (`recoverRealignResidues`).
    stateSet(prepDb, REALIGN_PREPARED_KEY, String(seq));
    return report;
  } finally {
    oldDb.close();
    prepDb.close();
  }
}

/** Ce que la reprise des reliquats a fait pour ce dossier d'espace. */
export type RealignRecovery = 'none' | 'cleaned' | 'restored';

/**
 * Copie de préparation **complète** (marque `realign_prepared` posée à la fin du report, fichiers compris) :
 * promouvable à la place de l'espace si celui-ci a disparu entre le report et l'échange. Lecture seule de la
 * marque — la consommation se fait **après** le renommage, dans la copie promue (`markPromotedCopy`) : consommée
 * avant, un échec persistant du renommage ferait ensuite retirer une copie complète promouvable (CTRL nº8,
 * MC106-1). Faux sans la marque : copie interrompue en cours de préparation.
 */
function preparedCopyComplete(prep: string): boolean {
  let db: SqliteDb | null = null;
  try {
    db = new SqliteDb(workspacePaths(prep).db);
    return stateGet(db, REALIGN_PREPARED_KEY) !== null;
  } catch {
    return false;
  } finally {
    try {
      db?.close();
    } catch {
      /* fermeture de fortune : le reliquat reste, repris à la prochaine ouverture */
    }
  }
}

/**
 * Copie préparée promue à la place de l'espace : ses opérations encore « à envoyer » n'ont jamais été
 * réappliquées (`reapplyAfterRealign` ne tourne qu'après l'échange) — elles passent « à appliquer au retour »,
 * rejouées à leur remise par le point, jamais sautées par la règle « connue » (CTRL nº7, D2) ; la marque est
 * consommée. Marquage de fortune : en cas d'échec la marque reste — `onSessionOpen` la consomme et fait le même
 * marquage à l'ouverture suivante.
 */
function markPromotedCopy(dir: string): void {
  let db: SqliteDb | null = null;
  try {
    db = new SqliteDb(workspacePaths(dir).db);
    db.run(`UPDATE sync_ops SET reason = 'at-return', updated_at = ? WHERE state = 'pending'`, new Date().toISOString());
    db.run(`DELETE FROM sync_state WHERE key = ?`, REALIGN_PREPARED_KEY);
  } catch {
    /* la marque reste dans la copie promue : `onSessionOpen` la consommera avec le même marquage */
  } finally {
    try {
      db?.close();
    } catch {
      /* fermeture de fortune */
    }
  }
}

/**
 * Reliquats d'un réalignement interrompu autour de l'espace `directory` (R-48, lot L2-g) — dossiers voisins à nom
 * fixe `.<nom>.preparation-pos` et `.<nom>.realign-ancien` (arbitrage 2 : la présence de ces dossiers est le
 * marqueur de progression) — traités au démarrage (espaces connus et reliquats orphelins des dossiers connus,
 * `createSyncHandlers`) et à l'ouverture d'un espace présent (`onSessionOpen`), jamais pendant un échange en
 * cours dans ce processus (`realignDirsInProgress`) :
 *
 * - espace présent (manifeste lisible) : le dossier est la copie cohérente — tout reliquat est retiré ;
 * - espace absent, copie mise de côté présente : échange interrompu entre les deux renommages — l'ancienne copie
 *   cohérente est **remise en place** (elle porte le signal de portée encore ouvert et `needs_realign`), puis la
 *   préparation est retirée ;
 * - espace absent, préparation seule : marquée complète → promue à la place de l'espace (opérations « à envoyer »
 *   passées « à appliquer au retour ») ; non marquée → retirée : une préparation incomplète n'est jamais servie
 *   ni à moitié ouverte ;
 * - dossier présent mais pas un espace (manifeste absent) : rien n'est touché — l'ouverture refusera proprement.
 *
 * Rend ce qui a été fait ; lève en cas d'erreur système — le reliquat reste alors, repris à la prochaine
 * ouverture.
 */
export function recoverRealignResidues(directory: string): RealignRecovery {
  const dir = resolve(directory);
  if (realignDirsInProgress.has(dir)) return 'none';
  const prep = preparationDirOf(dir);
  const retired = retiredDirOf(dir);
  const hasPrep = existsSync(prep);
  const hasRetired = existsSync(retired);
  if (!hasPrep && !hasRetired) return 'none';
  if (existsSync(dir)) {
    if (!existsSync(join(dir, MANIFEST_FILE))) return 'none';
    if (hasPrep) rmWithRetry(prep);
    if (hasRetired) rmWithRetry(retired);
    return 'cleaned';
  }
  if (hasRetired) {
    renameSyncWithRetry(retired, dir);
    if (hasPrep) rmWithRetry(prep);
    return 'restored';
  }
  if (preparedCopyComplete(prep)) {
    renameSyncWithRetry(prep, dir);
    markPromotedCopy(dir);
    return 'restored';
  }
  rmWithRetry(prep);
  return 'cleaned';
}

/**
 * Cycle §B.1 complet, appelé par `syncNow` quand la dérive de portée est ouverte : état réduit du point
 * téléchargé (nœud annoncé : le point enregistre la portée servie à ce nœud), espace fermé, copie préparée
 * dans le dossier voisin puis échangée par renommages — l'ancienne copie n'est supprimée qu'après un report
 * vérifié. À la réouverture, les opérations encore « à envoyer » sont réappliquées (échec → « à appliquer au
 * retour »). Tout échec avant l'échange laisse la copie précédente en place et l'espace est rouvert.
 */
export async function realignWorkspace(ctx: ModuleContext, serviceOf: (session: WorkspaceSession) => SyncService, session: WorkspaceSession): Promise<RealignOutcome> {
  const directory = resolve(session.info.directory);
  // Le dossier est en échange jusqu'à la fin de ce geste : la reprise des reliquats (démarrage, `onSessionOpen`)
  // n'y touche pas (L2-g) — une ouverture qui atteindrait `onSessionOpen` pendant l'échange ne restaurerait pas
  // par-dessus.
  realignDirsInProgress.add(directory);
  try {
    return await realignWorkspaceInner(ctx, serviceOf, session, directory);
  } finally {
    realignDirsInProgress.delete(directory);
  }
}

async function realignWorkspaceInner(ctx: ModuleContext, serviceOf: (session: WorkspaceSession) => SyncService, session: WorkspaceSession, directory: string): Promise<RealignOutcome> {
  const svc = serviceOf(session);
  const t0 = Date.now();
  // Titulaire confirmé du jeton : la portée est la sienne (§7 dossier : jamais le compte choisi à l'écran).
  let accountId = svc.node().tokenAccountId ?? null;
  if (!accountId) {
    const raw = session.db.get<{ value: string }>(`SELECT value FROM sync_state WHERE key = 'scope_changed'`)?.value;
    try {
      const v = raw ? (JSON.parse(raw) as { served?: { accountId?: unknown } }) : null;
      if (typeof v?.served?.accountId === 'string') accountId = v.served.accountId;
    } catch {
      /* signal illisible : sans compte confirmé, le réalignement ne démarre pas */
    }
  }
  if (!accountId) {
    return { realigned: false, message: 'réalignement non exécuté : le titulaire du jeton n’est pas confirmé — synchronisez sous le compte du jeton, puis réessayez', lastSeq: null };
  }
  const snap = await svc.fetchReducedSnapshot(svc.pointToken());
  const tmp = mkdtempSync(join(tmpdir(), 'pos-realign-'));
  try {
    const archive = join(tmp, 'etat-reduit-du-point.zip');
    writeFileSync(archive, snap.body);
    const prep = preparationDirOf(directory);
    const retired = retiredDirOf(directory);
    await ctx.app.call('workspace.close');
    try {
      // Reliquats d'un cycle précédent : reprises d'un vrai verrou par attentes asynchrones (`rmWithRetryAsync`), le
      // fil du processus principal n'est jamais gelé pendant ces attentes (relecture ro-sync-station).
      if (existsSync(prep)) await rmWithRetryAsync(prep);
      if (existsSync(retired)) await rmWithRetryAsync(retired);
      await ctx.app.call('backup.restore', { path: archive, directory: prep });
      // Fichiers qu'un point à jour ne sert pas (point plus ancien : dossiers propres au poste, fichiers d'objets sans
      // ligne présente) : retirés avant tout report — les dossiers propres de ce poste sont ensuite reportés depuis
      // l'ancienne copie ; reprises asynchrones (fichiers en lecture seule compris), copie jamais ouverte avant.
      const servedFilesDropped = await pruneServedCopyFiles(prep, ctx.app.modules);
      const report = reportStationData({
        oldDirectory: directory,
        prepDirectory: prep,
        modules: ctx.app.modules,
        accountId,
        seq: snap.seq,
        now: new Date().toISOString(),
        appVersion: ctx.app.info().version,
        servedFilesDropped,
      });
      // Mesure (L2-g, arbitrage 8) : taille de la copie préparée avant échange, archive reçue, durée totale.
      const measure = { archiveBytes: snap.body.length, preparedBytes: dirSizeOf(prep), durationMs: 0 };
      // Échange par renommages sur le même volume : la copie courante est mise de côté puis la préparation prend
      // sa place ; l'ancienne copie est supprimée entière (§B.1 point 5) ou remise si le renommage échoue.
      await renameWithRetry(directory, retired);
      try {
        await renameWithRetry(prep, directory);
      } catch (e) {
        try {
          await renameWithRetry(retired, directory);
        } catch {
          // Repli impossible (revue CTRL nº7, D4) : l'ancienne copie reste dans « .realign-ancien » — le
          // message le nomme pour que l'opérateur la remette à sa place avant de rouvrir l'espace.
          throw new PosError('INTERNAL', `échange interrompu : la copie précédente est conservée dans le dossier « ${basename(retired)} » à côté de l'espace — remettez-la à sa place avant de le rouvrir`);
        }
        throw e;
      }
      // Ancienne copie non retirée (verrou durable) : retirée à la prochaine préparation, jamais servie — mais dite dans le
      // bilan, car elle peut garder des données de projets retirés de la portée du compte (relecture du 2026-10-16).
      let retiredLeft = '';
      try {
        await rmWithRetryAsync(retired);
      } catch (e) {
        // Point de montage dans l'ancienne copie (`removeTreeSync` refuse de le parcourir, EXDEV) : jamais retirée
        // d'elle-même — le prochain réalignement est refusé tant qu'elle reste (relecture du 2026-10-16).
        retiredLeft =
          (e as { code?: unknown } | null)?.code === 'EXDEV'
            ? `. La copie précédente n’a pas pu être supprimée : elle reste dans le dossier « ${basename(retired)} » à côté de l’espace (elle peut contenir des données de projets retirés de votre portée) et contient un volume ou un système de fichiers monté ; démontez-le puis supprimez-la à la main — le prochain réalignement sera refusé tant qu’elle reste`
            : `. La copie précédente n’a pas pu être supprimée : elle reste dans le dossier « ${basename(retired)} » à côté de l’espace (elle peut contenir des données de projets retirés de votre portée) ; supprimez-la, sinon elle sera retirée au prochain réalignement`;
      }
      // Réouverture de l'espace réaligné : identifiant de copie et nœud conservés (même dossier, même `copy_id`).
      try {
        await ctx.app.call('workspace.open', { directory });
      } catch (e) {
        const err = PosError.is(e) ? e : new PosError('INTERNAL', 'Erreur interne à la réouverture.');
        measure.durationMs = Date.now() - t0;
        return { realigned: true, message: `réalignement effectué ${measureText(measure)}, mais l’espace n’a pas pu être rouvert : ${err.message} Ouvrez-le de nouveau${retiredLeft}`, lastSeq: snap.seq, ...measure };
      }
      // Réapplication : son échec ne remet pas l'échange en cause — la copie réalignée est ouverte ; les
      // opérations non rejouées restent « à envoyer » au journal, dites dans le bilan.
      // Réapplication interrompue (revue CTRL nº7, D2) : les opérations « à envoyer » non traitées seraient
      // sautées à leur retour du point par la règle « connue » — marquées « à appliquer au retour » pour être
      // rejouées à la remise, jamais perdues en silence.
      const reapply = await serviceOf(ctx.app.requireSession())
        .reapplyAfterRealign()
        .then(
          (r) => r,
          () => {
            try {
              const db = ctx.app.requireSession().db;
              const n = db.run(`UPDATE sync_ops SET reason = 'at-return', updated_at = ? WHERE state = 'pending'`, new Date().toISOString()).changes;
              return { applied: 0, atReturn: n, present: 0 };
            } catch {
              return { applied: 0, atReturn: 0, present: 0 };
            }
          },
        );
      measure.durationMs = Date.now() - t0;
      return { realigned: true, message: realignMessage(report, reapply, measure) + retiredLeft, lastSeq: snap.seq, ...measure };
    } catch (e) {
      try {
        if (existsSync(prep)) await rmWithRetryAsync(prep);
      } catch {
        /* préparation retirée au prochain cycle ; jamais servie */
      }
      let reopened = '';
      if (!ctx.app.currentSession && existsSync(directory)) {
        reopened = await ctx.app.call('workspace.open', { directory }).then(
          () => ` L’espace précédent a été rouvert.`,
          () => ` L’espace précédent n’a pas pu être rouvert : ouvrez-le de nouveau.`,
        );
      }
      const err = PosError.is(e) ? e : new PosError('INTERNAL', `Erreur interne pendant le réalignement (${e instanceof Error ? e.message : String(e)}).`);
      return { realigned: false, message: `réalignement refusé : ${err.message}${reopened}`, lastSeq: null };
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function realignMessage(report: RealignReport, reapply: { applied: number; atReturn: number; present: number }, measure?: { durationMs: number; archiveBytes: number; preparedBytes: number }): string {
  const parts = [`réalignement effectué : copie remise à l’état du point n°${report.seq} (${report.removedProjects.length} projet(s) retiré(s), ${report.addedProjects.length} ajouté(s))`];
  if (reapply.applied || reapply.present) parts.push(`${reapply.applied + reapply.present} écriture(s) en attente réappliquée(s)`);
  if (reapply.atReturn) parts.push(`${reapply.atReturn} en attente de son retour du point`);
  if (report.ops.outOfScope) parts.push(`${report.ops.outOfScope} écriture(s) hors de votre portée gardée(s) au journal (jamais envoyées)`);
  if (report.stationEvents.count) parts.push(`${report.stationEvents.count} ligne(s) d’historique propre au poste reportée(s)`);
  if (report.conflictsDropped || report.divergencesDropped) parts.push(`${report.conflictsDropped + report.divergencesDropped} conflit(s)/divergence(s) de projet perdu retiré(s)`);
  if (report.contentCopiesDropped) parts.push(`${report.contentCopiesDropped} copie(s) de contenus partagés retirée(s) (partage disparu)`);
  if (report.stationFiles.dropped) parts.push(`${report.stationFiles.dropped} dossier(s)/fichier(s) de projet perdu non reporté(s)`);
  if (report.servedFilesDropped) parts.push(`${report.servedFilesDropped} dossier(s)/fichier(s) hors de votre portée ou propre(s) à un autre poste retiré(s) de l’état reçu du point`);
  if (measure) parts.push(measureText(measure));
  return parts.join(', ');
}

/** Mesure du réalignement, lisible dans le bilan du cycle et consignée au rapport (L2-g, arbitrage 8). */
function measureText(m: { durationMs: number; archiveBytes: number; preparedBytes: number }): string {
  return `en ${formatSeconds(m.durationMs)} (état reçu ${formatBytes(m.archiveBytes)}, copie préparée ${formatBytes(m.preparedBytes)})`;
}

function formatSeconds(ms: number): string {
  const s = ms / 1000;
  return `${(s < 10 ? s.toFixed(1) : String(Math.round(s))).replace('.', ',')} s`;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} o`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1).replace('.', ',')} Ko`;
  return `${(n / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

/** Taille totale d'un dossier (contenu, meilleur effort — un fichier parti entre-temps est ignoré). */
function dirSizeOf(dir: string): number {
  let total = 0;
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop()!;
    let entries;
    try {
      entries = readdirSync(d, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const p = join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else {
        try {
          total += statSync(p).size;
        } catch {
          /* fichier disparu entre-temps : ignoré */
        }
      }
    }
  }
  return total;
}
