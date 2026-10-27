/**
 * Dossier de récupération (tranche T1c de la fiche `sync-documents`, §2.3 et §2.8 ; décision D-SD-9 A du propriétaire :
 * « le travail jamais accepté par le point (accès au projet perdu, écriture refusée) est gardé dans un dossier de
 * récupération propre au poste, présenté à la personne, exportable et effaçable par elle ; rien n'est retiré sans son
 * choix ») — responsable K.
 *
 * - **Où** : table `sync_recovery_items` et dossier `files/recovery/<id>/`, déclarés propres au poste (`stationTables`,
 *   `stationFileDirs` du module `sync`) : hors de l'état initial du point et de l'archive de `sync.join`, jamais servis ni
 *   déposés ; reportés **entiers** au réalignement (avec les tables `sync_*`, hors de l'étape 6) ; jamais retirés par
 *   `sync.leave` ni par une restauration comme copie ; dans les sauvegardes du poste (`files/` entier).
 * - **Quand** : au réalignement, **avant** l'échange des copies, dans la copie préparée et à partir de la copie d'origine
 *   encore entière (`RecoveryPlanner`, appelé par `reportStationData`) ; un échec arrête le réalignement, la copie
 *   d'origine reste entière. Sortes versées ici : `contents` (contenu du magasin d'une écriture non acceptée et non
 *   reportée), `operation` (écriture de ce poste ni acceptée ni réappliquée : seuls les champs déclarés saisis et
 *   réellement écrits, `recovery-fields.ts`), `refused-value` (valeur du poste d'un conflit ouvert ou pris en acte d'un
 *   projet gardé, remplacée par l'état servi : champs `mine` seulement, jamais `theirs`).
 * - **Dédoublonnage** : clé unique (`origin_operation_id`, `kind`, `item_key`), insertion « si absente » ; une entrée effacée
 *   garde sa ligne vide (`erased_at`) et n'est jamais versée de nouveau.
 * - **Écritures renvoyables d'un projet gardé** (`old-node`, `not-registered`) : jamais rejouées au réalignement ; marque
 *   `sync_ops.effect_absent` et entrée `operation` ; la suite (renvoi, tirage) est annotée (`outcome`), jamais un retrait.
 * - **Présentation** (`RecoveryService`) : entrées du **compte choisi** seulement ; nom du projet et titre de l'objet en
 *   place lus à l'affichage, seulement si le compte les lit encore ; exporter (fichier, ou JSON de la ligne stockée) ;
 *   effacer (seule action qui retire, avec confirmation).
 */
import { chmodSync, copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { CAPABILITY_PRECISIONS } from '../../../core/access/catalog';
import { fileRefsOf, matchesMethodPattern, STATION_METHOD_PATTERNS, type FileRef } from '../../../core/contracts/capture';
import type { SyncRecoveryItem, SyncRecoveryKind, SyncRecoveryList, SyncRecoveryOpened, SyncRecoveryOutcome } from '../../../core/contracts/api/sync';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { JOURNAL_REASON_LABELS, JOURNAL_STATE_LABELS, sameValue } from '../../../core/sync';
import type { Db } from '../../db/sqlite';
import { copyExportFile, prepareExportTarget, writeExportFile, type ExportTarget } from '../../util/export-target';
import { copyFileAtomic } from '../../util/files';
import { refuseInsideDirectory, requireAbsolute } from '../../util/paths';
import { workspacePaths } from '../../workspace/layout';
import type { WorkspaceSession } from '../../workspace/session';
import { enteredValues, hasNoReplicatedEffect, type RecoveryChange } from './recovery-fields';
import type { ObjectFileDir } from './scopes';
import { rmWithRetryAsync } from './station';

/** Dossier propre au poste du dossier de récupération, sous `files/`. */
export const RECOVERY_DIR = 'recovery';
/** Taille maximale du `payload` stocké (fiche §2.3) ; au-delà, les valeurs saisies vont dans un fichier de l'entrée. */
export const RECOVERY_PAYLOAD_MAX = 64 * 1024;
/** Fichier d'une version cédée gardé par le module `documents` (entrée de sorte `document`) : seul chemin que l'effacement retire. */
const DOCUMENT_KEPT_FILE = /^files\/documents\/[^/]+\/recovered\/[^/]+$/;
/** Nom du fichier des valeurs saisies d'une entrée dont le `payload` dépasserait la borne. */
const VALUES_FILE = 'saisie.json';

/**
 * Table du dossier de récupération et marque `sync_ops.effect_absent` — idempotent (règle du module, comme `sync.0013` et
 * `sync.0015`) : appelée par la migration `sync.0016_recovery` et par le report du réalignement sur la copie préparée
 * (copie servie par un point plus ancien que ce poste). Modifier cette fonction change la migration livrée.
 */
export function ensureRecoveryTables(db: Pick<Db, 'exec' | 'all' | 'get'>): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sync_recovery_items (
      id TEXT PRIMARY KEY,
      kind TEXT NOT NULL CHECK (kind IN ('contents', 'operation', 'refused-value', 'station-row', 'working-copy', 'document')),
      account_id TEXT,
      origin_project_id TEXT,
      entity_kind TEXT,
      entity_id TEXT,
      label TEXT NOT NULL,
      payload TEXT,
      size INTEGER,
      sha256 TEXT,
      file_path TEXT,
      reason TEXT,
      origin_operation_id TEXT NOT NULL,
      item_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      erased_at TEXT,
      outcome TEXT CHECK (outcome IS NULL OR outcome IN ('retained', 'retained-elsewhere', 'refused', 'replay-failed')),
      outcome_at TEXT,
      UNIQUE (origin_operation_id, kind, item_key)
    );
    CREATE INDEX IF NOT EXISTS sync_recovery_items_account ON sync_recovery_items (account_id, created_at);
  `);
  if (db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'sync_ops'`)) {
    if (!db.all<{ name: string }>(`SELECT name FROM pragma_table_info('sync_ops')`).some((c) => c.name === 'effect_absent')) {
      db.exec('ALTER TABLE sync_ops ADD COLUMN effect_absent INTEGER NOT NULL DEFAULT 0');
    }
  }
}

/** Ligne stockée du dossier. */
interface RecoveryRow {
  id: string;
  kind: SyncRecoveryKind;
  account_id: string | null;
  origin_project_id: string | null;
  entity_kind: string | null;
  entity_id: string | null;
  label: string;
  payload: string | null;
  size: number | null;
  sha256: string | null;
  file_path: string | null;
  reason: string | null;
  origin_operation_id: string;
  item_key: string;
  created_at: string;
  erased_at: string | null;
  outcome: SyncRecoveryOutcome | null;
  outcome_at: string | null;
}

const RECOVERY_COLUMNS = [
  'id',
  'kind',
  'account_id',
  'origin_project_id',
  'entity_kind',
  'entity_id',
  'label',
  'payload',
  'size',
  'sha256',
  'file_path',
  'reason',
  'origin_operation_id',
  'item_key',
  'created_at',
  'erased_at',
  'outcome',
  'outcome_at',
] as const;

/** Libellé d'une méthode (catalogue d'accès), sinon son nom. */
export function methodLabel(method: string | null | undefined): string {
  if (!method) return 'Écriture';
  return Object.prototype.hasOwnProperty.call(CAPABILITY_PRECISIONS, method) ? CAPABILITY_PRECISIONS[method]!.label : method;
}

const KIND_LABELS: Record<SyncRecoveryKind, string> = {
  contents: 'fichier',
  operation: 'écriture',
  'refused-value': 'valeur saisie',
  'station-row': 'donnée de ce poste',
  'working-copy': 'copie de travail',
  document: 'version de document non retenue',
};

/** Motif lisible d'une entrée (raison stockée). */
export function recoveryReasonLabel(reason: string | null): string | null {
  if (!reason) return null;
  if (reason === 'refused') return JOURNAL_STATE_LABELS.refused;
  if (reason === 'refused-value') return 'valeur du point rétablie par le réalignement ; votre valeur est gardée ici';
  if (reason === 'interrupted-partial') return 'appel interrompu après une écriture : écrite en partie ici, jamais envoyée';
  if (reason === 'effect-absent') return 'retirée de ce poste par le réalignement ; elle a peut-être déjà été retenue par l’équipe depuis un autre dossier : « Renvoyer » (journal) le vérifie';
  return (JOURNAL_REASON_LABELS as Record<string, string>)[reason] ?? reason;
}

/* ================================================================== Report au réalignement */

/** Copie de fichier décidée par le dossier (exécutée par le réalignement après sa transaction, avant l'échange). */
export interface RecoveryFileCopy {
  kind: 'file' | 'tree' | 'data';
  from?: string;
  to: string;
  data?: string;
}

/** Comptes de ce report (bilan et trace `sync.realigned`). */
export interface RecoveryCounts {
  contents: number;
  operation: number;
  refusedValue: number;
}

/** Opération du journal lue pour le dossier (copie d'origine, état après report). */
interface OpFacts {
  id: string;
  method: string;
  params: string | null;
  created_ids: string;
  account_id: string;
  at: string;
  state: string;
  reason: string | null;
  transactions: number;
  changes?: string | null;
  error?: string | null;
}

const parseJson = <T>(raw: unknown, fallback: T): T => {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

/** Conflits dont la valeur de ce poste est une saisie (jamais une référence attribuée, ni une décision du point). */
const VALUE_CONFLICT_KINDS = ['same-field', 'deleted-modified', 'transition-invalid', 'project-code', 'right-removed'];

/**
 * Planification du dossier dans la copie préparée d'un réalignement (`reportStationData`) : lignes écrites dans la
 * transaction du report ; fichiers copiés ensuite (`files`), avant l'échange. La copie d'origine n'est jamais modifiée.
 */
export class RecoveryPlanner {
  readonly files: RecoveryFileCopy[] = [];
  readonly counts: RecoveryCounts = { contents: 0, operation: 0, refusedValue: 0 };
  private readonly withRefusedValue = new Set<string>();
  /** Écritures « à envoyer » d'un projet perdu qui restent en attente après le report (`notePendingOnLostProject`). */
  private readonly pendingOnLost = new Set<string>();

  constructor(
    private readonly o: {
      oldDb: Db;
      prepDb: Db;
      oldPresent: ReadonlySet<string>;
      oldFiles: string;
      prepFiles: string;
      objectDirs: readonly ObjectFileDir[];
      /** Tables propres au poste des modules (projet d'une entité qui n'a pas d'historique : connexion d'un connecteur). */
      stationTables?: readonly string[];
      now: string;
    },
  ) {
    ensureRecoveryTables(o.prepDb);
  }

  get total(): number {
    return this.counts.contents + this.counts.operation + this.counts.refusedValue;
  }

  /**
   * Écriture en attente qui porte sur un projet perdu sans être tenue « hors de votre portée » par le report du journal :
   * son effet quitte la copie, sa réapplication échouera ; versée comme une écriture « hors de votre portée ».
   */
  notePendingOnLostProject(opId: string): void {
    this.pendingOnLost.add(opId);
  }

  /** Entrées déjà gardées par la copie d'origine : reportées entières (lignes vides des entrées effacées comprises). */
  carryExisting(): number {
    if (!this.o.oldPresent.has('sync_recovery_items')) return 0;
    const oldCols = new Set(this.o.oldDb.all<{ name: string }>(`SELECT name FROM pragma_table_info('sync_recovery_items')`).map((c) => c.name));
    const cols = RECOVERY_COLUMNS.filter((c) => oldCols.has(c));
    let n = 0;
    for (const r of this.o.oldDb.all<Record<string, unknown>>(`SELECT * FROM sync_recovery_items`)) {
      this.o.prepDb.run(`INSERT OR IGNORE INTO sync_recovery_items (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, ...cols.map((c) => r[c] ?? null));
      n += 1;
    }
    return n;
  }

  private exists(opId: string, kind: SyncRecoveryKind, itemKey: string): boolean {
    return !!this.o.prepDb.get(`SELECT 1 AS x FROM sync_recovery_items WHERE origin_operation_id = ? AND kind = ? AND item_key = ?`, opId, kind, itemKey);
  }

  private insert(row: Omit<RecoveryRow, 'created_at' | 'erased_at' | 'outcome' | 'outcome_at'>): void {
    this.o.prepDb.run(
      `INSERT INTO sync_recovery_items (id, kind, account_id, origin_project_id, entity_kind, entity_id, label, payload, size, sha256, file_path, reason, origin_operation_id, item_key, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      row.id,
      row.kind,
      row.account_id,
      row.origin_project_id,
      row.entity_kind,
      row.entity_id,
      row.label,
      row.payload,
      row.size,
      row.sha256,
      row.file_path,
      row.reason,
      row.origin_operation_id,
      row.item_key,
      this.o.now,
    );
  }

  /** `payload` borné : au-delà de la borne, les valeurs saisies vont dans `saisie.json` de l'entrée (rien n'est perdu). */
  private boundedPayload(id: string, payload: Record<string, unknown>): { text: string; spilled: boolean } {
    const text = JSON.stringify(payload);
    if (Buffer.byteLength(text, 'utf8') <= RECOVERY_PAYLOAD_MAX) return { text, spilled: false };
    this.files.push({ kind: 'data', to: join(this.o.prepFiles, RECOVERY_DIR, id, VALUES_FILE), data: JSON.stringify(payload, null, 2) });
    const { values: _values, ...rest } = payload;
    return { text: JSON.stringify({ ...rest, valuesFile: VALUES_FILE }), spilled: true };
  }

  /**
   * Contenu du magasin d'une écriture non acceptée et non reportée (T1b, nouveau (d)) : copié au dossier au lieu d'être
   * compté retiré. Faux si une entrée existe déjà (versée ou effacée) : rien n'est copié de nouveau.
   */
  addContents(sha256: string, from: string, op: { id: string; method: string; accountId: string; at: string; projectId: string | null; ref: FileRef | null }): boolean {
    if (this.exists(op.id, 'contents', sha256)) return false;
    const id = newId();
    const size = statSync(from).size;
    const name = op.ref?.fileName ?? sha256;
    const payload = { method: op.method, methodLabel: methodLabel(op.method), at: op.at, fileName: name, size, sha256, mediaType: op.ref?.mediaType ?? null };
    this.insert({
      id,
      kind: 'contents',
      account_id: op.accountId,
      origin_project_id: op.projectId,
      entity_kind: null,
      entity_id: null,
      label: name,
      payload: JSON.stringify(payload),
      size,
      sha256,
      file_path: `files/${RECOVERY_DIR}/${id}/${sha256}`,
      reason: 'contents-unsent',
      origin_operation_id: op.id,
      item_key: sha256,
    });
    this.files.push({ kind: 'file', from, to: join(this.o.prepFiles, RECOVERY_DIR, id, sha256) });
    this.counts.contents += 1;
    return true;
  }

  /**
   * Valeurs gardées (`refused-value`) : conflit ouvert, ou résolu par « prendre acte », d'un projet gardé (conflits déjà
   * reportés dans la copie préparée) dont la valeur du poste diffère de l'état servi — champs `mine` seulement ; le
   * conflit est marqué résolu `realigned`.
   */
  addRefusedValues(): void {
    const db = this.o.prepDb;
    if (!hasTable(db, 'sync_conflicts')) return;
    const rows = db.all<{ id: string; op_id: string; kind: string; entity_kind: string; entity_id: string; project_id: string | null; fields: string; account_id: string | null; detected_at: string }>(
      `SELECT id, op_id, kind, entity_kind, entity_id, project_id, fields, account_id, detected_at FROM sync_conflicts
        WHERE (state = 'open' OR (state = 'resolved' AND resolution = 'acknowledge')) ORDER BY detected_at, id`,
    );
    for (const c of rows) {
      if (!VALUE_CONFLICT_KINDS.includes(c.kind)) continue;
      const fields = parseJson<{ key: string; mine: unknown; theirs: unknown }[]>(c.fields, []);
      const kept = fields.filter((f) => f && typeof f.key === 'string' && f.mine !== undefined && differsFromServed(db, c.entity_kind, c.entity_id, f));
      if (!kept.length) continue;
      // Conflit d'une opération qui n'est pas une écriture de ce poste (opération **reçue** non appliquée ici :
      // `recordConflict(op.id, null, …)`, compte nul) : ce n'est pas un travail de ce poste jamais accepté, et une entrée
      // sans compte ne serait présentée à personne. Il reste reporté et ouvert, comme avant T1c (majeur 3 de la relecture
      // de T1c ; essai (14 ter)).
      const op = hasTable(this.o.oldDb, 'sync_ops') ? this.o.oldDb.get<{ method: string; account_id: string | null; at: string }>(`SELECT method, account_id, at FROM sync_ops WHERE id = ?`, c.op_id) : undefined;
      const accountId = c.account_id ?? op?.account_id ?? null;
      if (!op || !accountId) continue;
      if (this.exists(c.op_id, 'refused-value', c.id)) {
        this.withRefusedValue.add(c.op_id);
        continue;
      }
      // Écriture déjà gardée par une entrée `operation` (réalignement précédent, où la valeur servie égalait la sienne),
      // ligne effacée comprise : sa valeur est déjà au dossier, ou son effacement a été choisi — rien n'est versé de
      // nouveau ; le conflit reste tel quel (minor 1 de la seconde relecture de T1c, essai (17 ter)). Pendant de
      // `hasRefusedValue` : une seule entrée par écriture, dans les deux sens.
      if (this.exists(c.op_id, 'operation', 'operation')) continue;
      const id = newId();
      const payload = {
        method: op.method,
        methodLabel: methodLabel(op.method),
        at: op.at,
        conflictKind: c.kind,
        entity: { kind: c.entity_kind, id: c.entity_id },
        values: Object.fromEntries(kept.map((f) => [f.key, f.mine ?? null])),
      };
      const stored = this.boundedPayload(id, payload);
      this.insert({
        id,
        kind: 'refused-value',
        account_id: accountId,
        origin_project_id: c.project_id,
        entity_kind: c.entity_kind,
        entity_id: c.entity_id,
        label: methodLabel(op.method),
        payload: stored.text,
        size: null,
        sha256: null,
        file_path: stored.spilled ? `files/${RECOVERY_DIR}/${id}` : null,
        reason: 'refused-value',
        origin_operation_id: c.op_id,
        item_key: c.id,
      });
      db.run(`UPDATE sync_conflicts SET state = 'resolved', resolution = 'realigned', resolved_by = ?, resolved_at = ? WHERE id = ?`, 'Réalignement : valeur du point rétablie, la vôtre est dans le dossier de récupération', this.o.now, c.id);
      this.withRefusedValue.add(c.op_id);
      this.counts.refusedValue += 1;
    }
  }

  /**
   * Écritures de ce poste dont l'effet n'est, après le report, ni accepté ni réappliqué (état lu dans la copie préparée) :
   * `refused` ; `local` sauf `in-point-state` ; `interrupted` après au moins une transaction ; renvoyable (`old-node`,
   * `not-registered`) d'un projet gardé — jamais rejouée, marquée `effect_absent`. Sauf méthode « sans effet répliqué » et
   * écriture qui a déjà une entrée `refused-value` par son conflit.
   */
  addOperations(): void {
    const db = this.o.prepDb;
    if (!hasTable(db, 'sync_ops')) return;
    const cols = new Set(db.all<{ name: string }>(`SELECT name FROM pragma_table_info('sync_ops')`).map((c) => c.name));
    for (const op of db.all<OpFacts>(`SELECT * FROM sync_ops ORDER BY local_seq`)) {
      const resendable = op.state === 'local' && (op.reason === 'old-node' || op.reason === 'not-registered');
      let reason: string | null = null;
      if (op.state === 'refused') reason = 'refused';
      else if (resendable) reason = 'effect-absent';
      else if (op.state === 'local' && op.reason !== 'in-point-state') reason = op.reason ?? 'local';
      else if (op.state === 'interrupted' && Number(op.transactions) > 0) reason = 'interrupted-partial';
      else if (op.state === 'pending' && this.pendingOnLost.has(op.id)) reason = 'out-of-scope';
      // Méthodes du poste (`sync.*`, `access.selectAccount`… : `STATION_METHOD_PATTERNS`) : jamais captées ni versées
      // (un `sync.syncNow` interrompu par l'échange du réalignement reste au journal, sans effet répliqué).
      if (reason === null || hasNoReplicatedEffect(op.method) || matchesMethodPattern(op.method, STATION_METHOD_PATTERNS)) continue;
      if (resendable && cols.has('effect_absent')) db.run(`UPDATE sync_ops SET effect_absent = 1 WHERE id = ?`, op.id);
      if (this.hasRefusedValue(op.id) || this.exists(op.id, 'operation', 'operation')) continue;
      this.addOperation(op, reason);
    }
  }

  /**
   * Écriture déjà gardée par la valeur de son conflit (`refused-value`) : versée par ce report, ou par un réalignement
   * précédent (ligne reportée par `carryExisting`, **ligne effacée comprise**). Le conflit d'un réalignement précédent est
   * déjà `realigned` et n'est plus relu par `addRefusedValues` : sans la lecture de la table, l'écriture (`refused` au
   * journal) recevrait une seconde entrée, ou serait versée de nouveau après son effacement (bloquant 1 de la relecture
   * de T1c ; essai (17 bis)).
   */
  private hasRefusedValue(opId: string): boolean {
    return this.withRefusedValue.has(opId) || !!this.o.prepDb.get(`SELECT 1 AS x FROM sync_recovery_items WHERE origin_operation_id = ? AND kind = 'refused-value'`, opId);
  }

  private addOperation(op: OpFacts, reason: string): void {
    const id = newId();
    const params = parseJson<unknown>(op.params, null);
    const createdIds = parseJson<unknown[]>(op.created_ids, []).filter((x): x is string => typeof x === 'string');
    const changes = parseJson<RecoveryChange[] | null>(op.changes ?? null, null);
    const { values, counts } = enteredValues(op.method, params, { created: createdIds.length > 0, changes: Array.isArray(changes) ? changes : null, transactions: Number(op.transactions) });
    const entity = this.entityOf(params, createdIds);
    // Fichiers des objets créés présents dans la copie d'origine et absents de la copie préparée (`objectFileDirs`).
    const files: string[] = [];
    let size = 0;
    for (const created of createdIds) {
      for (const d of this.o.objectDirs) {
        const from = join(this.o.oldFiles, ...d.segments, created);
        if (!existsSync(from) || existsSync(join(this.o.prepFiles, ...d.segments, created))) continue;
        this.files.push({ kind: 'tree', from, to: join(this.o.prepFiles, RECOVERY_DIR, id, ...d.segments, created) });
        files.push(`${d.dir}/${created}`);
        size += treeSize(from);
      }
    }
    const error = parseJson<{ code?: unknown } | null>(op.error ?? null, null);
    const payload: Record<string, unknown> = {
      method: op.method,
      methodLabel: methodLabel(op.method),
      at: op.at,
      state: op.state,
      journalReason: op.reason,
      // Code du refus seulement : le message du point n'est jamais gardé (aucune donnée du point au dossier).
      ...(op.state === 'refused' && typeof error?.code === 'string' ? { refusal: error.code } : {}),
      entity: { kind: entity.kind, id: entity.id },
      values,
      ...(Object.keys(counts).length ? { counts } : {}),
      createdIds,
      files,
    };
    const stored = this.boundedPayload(id, payload);
    this.insert({
      id,
      kind: 'operation',
      account_id: op.account_id,
      origin_project_id: entity.projectId,
      entity_kind: entity.kind,
      entity_id: entity.id,
      label: methodLabel(op.method),
      payload: stored.text,
      size: files.length ? size : null,
      sha256: null,
      file_path: files.length || stored.spilled ? `files/${RECOVERY_DIR}/${id}` : null,
      reason,
      origin_operation_id: op.id,
      item_key: 'operation',
    });
    this.counts.operation += 1;
  }

  /** Entité d'une écriture : `params.id`, sinon premier objet créé, sinon projet ; genre et projet lus à l'historique. */
  private entityOf(params: unknown, createdIds: readonly string[]): { kind: string | null; id: string | null; projectId: string | null } {
    const p = params !== null && typeof params === 'object' && !Array.isArray(params) ? (params as Record<string, unknown>) : {};
    const candidates = [p.id, createdIds[0], p.meetingId, p.documentId, p.projectId].filter((v): v is string => typeof v === 'string' && v.length <= 64);
    const declaredProject = typeof p.projectId === 'string' ? p.projectId : null;
    for (const id of candidates) {
      const ev = this.o.oldPresent.has('events') ? this.o.oldDb.get<{ entity_kind: string; project_id: string | null }>(`SELECT entity_kind, project_id FROM events WHERE entity_id = ? ORDER BY seq DESC LIMIT 1`, id) : undefined;
      if (ev) return { kind: ev.entity_kind, id, projectId: ev.project_id ?? (ev.entity_kind === 'project' ? id : declaredProject) };
    }
    // Entité propre au poste (connexion d'un connecteur, `files/connectors/<connexion>/`) : projet lu dans sa ligne de la
    // copie d'origine, table propre au poste portant `id` et `project_id` (même convention que le report des dossiers).
    for (const id of candidates) {
      for (const t of this.o.stationTables ?? []) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(t) || !this.o.oldPresent.has(t)) continue;
        const cols = this.o.oldDb.all<{ name: string }>(`SELECT name FROM pragma_table_info(?)`, t).map((c) => c.name);
        if (!cols.includes('id') || !cols.includes('project_id')) continue;
        const hit = this.o.oldDb.get<{ project_id: unknown }>(`SELECT project_id FROM "${t}" WHERE id = ?`, id);
        if (hit && typeof hit.project_id === 'string') return { kind: t, id, projectId: hit.project_id };
      }
    }
    return { kind: null, id: candidates[0] ?? null, projectId: declaredProject };
  }
}

const hasTable = (db: Db, name: string): boolean => !!db.get<{ x: number }>(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?`, name);

/** Valeur du poste différente de l'état servi (copie préparée) ; clé non lue ici : comparée à celle du point. */
function differsFromServed(db: Db, entityKind: string, entityId: string, f: { key: string; mine: unknown; theirs: unknown }): boolean {
  const served = servedValue(db, entityKind, entityId, f.key);
  return !sameValue(f.mine ?? null, served.found ? served.value : (f.theirs ?? null));
}

function servedValue(db: Db, entityKind: string, entityId: string, key: string): { found: boolean; value: unknown } {
  try {
    if (entityKind === 'item') {
      const row = db.get<{ title: string; phase: string | null; state: string; fields: string; deleted_at: string | null }>('SELECT title, phase, state, fields, deleted_at FROM items WHERE id = ?', entityId);
      if (!row) return { found: true, value: null };
      if (key === 'title' || key === 'phase' || key === 'state') return { found: true, value: row[key] };
      if (key === 'deleted') return { found: true, value: row.deleted_at !== null };
      if (key.startsWith('fields.')) return { found: true, value: (parseJson<Record<string, unknown>>(row.fields, {}))[key.slice(7)] ?? null };
    }
    if (entityKind === 'project') {
      const row = db.get<{ name: string; code: string | null; description: string; fields: string; role_assignments: string | null }>('SELECT name, code, description, fields, role_assignments FROM projects WHERE id = ?', entityId);
      if (!row) return { found: true, value: null };
      if (key === 'name' || key === 'code' || key === 'description') return { found: true, value: row[key] };
      if (key.startsWith('fields.')) return { found: true, value: parseJson<Record<string, unknown>>(row.fields, {})[key.slice(7)] ?? null };
      if (key.startsWith('roles.')) {
        const account = key.endsWith('.accountId');
        const entry = parseJson<Record<string, { person?: unknown; accountId?: unknown }>>(row.role_assignments, {})[key.slice(6, account ? -'.accountId'.length : undefined)];
        return { found: true, value: (account ? entry?.accountId : entry?.person) ?? null };
      }
    }
  } catch {
    /* table ou colonne absente de la copie servie : comparaison avec la valeur du point */
  }
  return { found: false, value: null };
}

/** Taille d'un fichier ou d'un dossier (meilleur effort). */
function treeSize(path: string): number {
  const st = lstatSync(path, { throwIfNoEntry: false });
  if (!st) return 0;
  if (!st.isDirectory()) return st.size;
  let total = 0;
  for (const name of readdirSync(path)) total += treeSize(join(path, name));
  return total;
}

/** Exécute une copie décidée par le dossier (après la transaction du report, avant l'échange). */
export function runRecoveryCopy(c: RecoveryFileCopy): void {
  mkdirSync(join(c.to, '..'), { recursive: true });
  if (c.kind === 'data') writeFileSync(c.to, c.data ?? '');
  else if (c.kind === 'file') {
    copyFileSync(c.from!, c.to);
    // Contenu gardé ouvert en lecture seule (fiche §2.8) ; l'effacement le retire quand même (`rmWithRetryAsync`).
    chmodSync(c.to, 0o444);
  }
  else cpSync(c.from!, c.to, { recursive: true });
}

/** Références de fichier d'une opération (premier niveau), avec leur nom affiché. */
export function opFileRefsOf(params: unknown): FileRef[] {
  try {
    return fileRefsOf(typeof params === 'string' ? JSON.parse(params) : null);
  } catch {
    return [];
  }
}

/* ================================================================== Suite d'une écriture renvoyable (annotation) */

/**
 * Annote l'entrée `operation` d'une écriture renvoyable (jamais un retrait) : `retained`, `retained-elsewhere`, `refused`,
 * `replay-failed` ; `keep` garde une annotation déjà posée (« retenue ailleurs » vue au renvoi, puis rejouée au tirage).
 * Le motif d'un rejeu raté est ajouté au `payload` (`outcomeMessage`). Sans entrée (dossier absent) : rien.
 */
export function annotateRecoveryOutcome(db: Db, opId: string, outcome: SyncRecoveryOutcome, opts: { message?: string; keep?: boolean } = {}): void {
  try {
    const row = db.get<{ id: string; payload: string | null; outcome: string | null }>(`SELECT id, payload, outcome FROM sync_recovery_items WHERE origin_operation_id = ? AND kind = 'operation' AND erased_at IS NULL`, opId);
    if (!row) return;
    if (opts.keep && row.outcome) return;
    let payload = row.payload;
    if (opts.message !== undefined && payload !== null) {
      const p = parseJson<Record<string, unknown>>(payload, {});
      payload = JSON.stringify({ ...p, outcomeMessage: opts.message.slice(0, 2000) });
    }
    db.run(`UPDATE sync_recovery_items SET outcome = ?, outcome_at = ?, payload = ? WHERE id = ?`, outcome, new Date().toISOString(), payload, row.id);
  } catch {
    /* dossier absent (espace non migré) : rien à annoter */
  }
}

/* ================================================================== Présentation, export, effacement */

export interface RecoveryReaders {
  /** Nom du projet si le compte choisi le lit encore (contrôle d'accès ordinaire), sinon `null`. */
  projectName(projectId: string): Promise<string | null>;
  /** Titre en place de l'objet si le compte choisi le lit encore, sinon `null`. */
  objectTitle(entityId: string): Promise<string | null>;
}

/** Entrées du compte choisi sur ce poste (cloison de D4) : une entrée d'un autre compte n'existe pas pour lui. */
export class RecoveryService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly readers: RecoveryReaders,
  ) {}

  private get files(): string {
    return workspacePaths(this.s.info.directory).files;
  }

  private rows(): RecoveryRow[] {
    try {
      return this.s.db.all<RecoveryRow>(`SELECT * FROM sync_recovery_items WHERE account_id = ? AND erased_at IS NULL ORDER BY created_at DESC, id`, this.s.actor.id);
    } catch {
      return []; // espace non migré : dossier vide
    }
  }

  private row(id: string): RecoveryRow {
    let r: RecoveryRow | undefined;
    try {
      r = this.s.db.get<RecoveryRow>(`SELECT * FROM sync_recovery_items WHERE id = ? AND erased_at IS NULL`, id);
    } catch {
      r = undefined;
    }
    if (!r || r.account_id !== this.s.actor.id) throw new PosError('NOT_FOUND', 'Entrée introuvable dans le dossier de récupération du compte choisi sur ce poste.');
    return r;
  }

  private async present(r: RecoveryRow, names: Map<string, Promise<string | null>>): Promise<SyncRecoveryItem> {
    const payload = parseJson<Record<string, unknown> | null>(r.payload, null);
    const at = typeof payload?.at === 'string' ? payload.at : r.created_at;
    const method = typeof payload?.method === 'string' ? payload.method : null;
    const project = r.origin_project_id;
    let projectName: string | null = null;
    if (project) {
      if (!names.has(project)) names.set(project, this.readers.projectName(project).catch(() => null));
      projectName = await names.get(project)!;
    }
    // Titre en place : seulement d'un objet du noyau (réunion comprise), lu si le compte le lit encore.
    const objectTitle = r.entity_id && (r.entity_kind === 'item' || r.entity_kind === 'meeting') ? await this.readers.objectTitle(r.entity_id).catch(() => null) : null;
    const absolute = r.file_path ? join(this.s.info.directory, ...r.file_path.split('/')) : null;
    return {
      id: r.id,
      kind: r.kind,
      kindLabel: KIND_LABELS[r.kind] ?? r.kind,
      label: r.label,
      method,
      reason: r.reason,
      reasonLabel: recoveryReasonLabel(r.reason),
      at,
      createdAt: r.created_at,
      size: r.size,
      sha256: r.sha256,
      hasFile: !!absolute && existsSync(absolute),
      entityKind: r.entity_kind,
      entityId: r.entity_id,
      originProjectId: project,
      projectName,
      objectTitle,
      outcome: r.outcome,
      outcomeAt: r.outcome_at,
      groupKey: [r.kind, method ?? r.label, project ?? '', at.slice(0, 10)].join('|'),
    };
  }

  async list(): Promise<SyncRecoveryList> {
    const names = new Map<string, Promise<string | null>>();
    const items: SyncRecoveryItem[] = [];
    let totalBytes = 0;
    for (const r of this.rows()) {
      items.push(await this.present(r, names));
      totalBytes += r.size ?? 0;
    }
    return { items, totalBytes };
  }

  async open(id: string): Promise<SyncRecoveryOpened> {
    const r = this.row(id);
    const item = await this.present(r, new Map());
    const payload = parseJson<Record<string, unknown> | null>(r.payload, null);
    const absolute = r.file_path ? join(this.s.info.directory, ...r.file_path.split('/')) : null;
    return { item, payload, text: readableText(item, payload), absolutePath: absolute && existsSync(absolute) ? absolute : null };
  }

  /**
   * Export vers un dossier choisi : fichier pour un contenu, JSON de la ligne stockée pour une écriture ou une valeur, et
   * dossier des fichiers gardés d'une écriture. Règle commune des exports (R-41, V7-08, `util/export-target.ts`), majeur 4
   * de la relecture de T1c : jamais dans le dossier de l'espace ouvert (chemin réel) ; chaque nom est libre (« nom (2) »),
   * un nom déjà pris par **n'importe quelle** entrée du dossier, lien pendant compris, n'est jamais réutilisé ni suivi ;
   * chaque fichier est contrôlé par `prepareExportTarget` puis écrit par création atomique (`writeExportFile`,
   * `copyExportFile`, `copyFileAtomic`), jamais en remplaçant un fichier ; un lien dans un dossier gardé est refusé.
   * Tout est contrôlé avant la première écriture.
   */
  async export(ids: readonly string[], destination: string): Promise<{ files: string[] }> {
    const workspaceDir = this.s.info.directory;
    const dest = requireAbsolute(destination, EXPORT_EXAMPLE);
    refuseInsideDirectory(workspaceDir, dest, EXPORT_WHAT);
    if (!statSync(dest, { throwIfNoEntry: false })?.isDirectory()) {
      throw new PosError('VALIDATION', 'Choisissez un dossier existant pour l’export.', [{ path: 'destination', message: 'Dossier existant attendu.' }]);
    }
    const rows = [...new Set(ids)].map((id) => this.row(id));
    const reserved = new Set<string>();
    const target = (name: string) => prepareExportTarget(join(dest, freeName(dest, name, reserved)), { workspaceDir, what: EXPORT_WHAT, example: EXPORT_EXAMPLE });
    type Step = { kind: 'copy'; source: string; to: ExportTarget } | { kind: 'json'; text: string; to: ExportTarget } | { kind: 'tree'; source: string; to: string };
    const steps: Step[] = [];
    for (const r of rows) {
      const short = r.id.slice(0, 8);
      const source = r.file_path ? join(workspaceDir, ...r.file_path.split('/')) : null;
      if ((r.kind === 'contents' || r.kind === 'document') && source && existsSync(source)) {
        refuseLinks(source);
        steps.push({ kind: 'copy', source, to: target(safeName(r.label) || `${short}.bin`) });
        continue;
      }
      const stored = { id: r.id, kind: r.kind, label: r.label, reason: r.reason, createdAt: r.created_at, entity: { kind: r.entity_kind, id: r.entity_id }, originProjectId: r.origin_project_id, outcome: r.outcome, outcomeAt: r.outcome_at, payload: parseJson<unknown>(r.payload, null) };
      steps.push({ kind: 'json', text: `${JSON.stringify(stored, null, 2)}\n`, to: target(`${safeName(r.label) || 'entree'}-${short}.json`) });
      if (source && existsSync(source)) {
        refuseLinks(source);
        const dir = join(dest, freeName(dest, `${safeName(r.label) || 'entree'}-${short}`, reserved));
        refuseInsideDirectory(workspaceDir, dir, EXPORT_WHAT);
        steps.push({ kind: 'tree', source, to: dir });
      }
    }
    const written: string[] = [];
    for (const step of steps) {
      if (step.kind === 'copy') written.push((await copyExportFile(step.source, step.to, EXPORT_FAILURE)).path);
      else if (step.kind === 'json') written.push(writeExportFile(step.to, step.text, EXPORT_FAILURE).path);
      else {
        await copyTreeForExport(step.source, step.to);
        written.push(step.to);
      }
    }
    return { files: written };
  }

  /** Efface des entrées du compte choisi : fichiers et `payload` retirés, ligne vide gardée (`erased_at`). */
  async erase(p: { ids: readonly string[] } | { all: true }): Promise<{ erased: number }> {
    const rows = 'all' in p ? this.rows() : [...new Set(p.ids)].map((id) => this.row(id));
    let erased = 0;
    for (const r of rows) {
      // Fichiers d'abord : un retrait impossible lève, la ligne reste entière (jamais une entrée qui désigne un vide).
      const dir = join(this.files, RECOVERY_DIR, r.id);
      if (existsSync(dir)) await rmWithRetryAsync(dir);
      // Version de document cédée (DOC-1b) : le fichier gardé est celui du module `documents` (aucune copie ici) ; « Abandonner »
      // le retire — ce seul chemin, jamais un autre fichier de l'espace.
      if (r.kind === 'document' && r.file_path && DOCUMENT_KEPT_FILE.test(r.file_path)) {
        const kept = join(this.s.info.directory, ...r.file_path.split('/'));
        if (lstatSync(kept, { throwIfNoEntry: false })) await rmWithRetryAsync(kept);
      }
      this.s.tx(() =>
        this.s.db.run(`UPDATE sync_recovery_items SET payload = NULL, file_path = NULL, size = NULL, sha256 = NULL, label = '', erased_at = ? WHERE id = ? AND erased_at IS NULL`, new Date().toISOString(), r.id),
      );
      erased += 1;
    }
    return { erased };
  }
}

/** Lecture en texte d'une entrée (consultation). */
function readableText(item: SyncRecoveryItem, payload: Record<string, unknown> | null): string {
  const lines = [`${item.kindLabel} : ${item.label}`, `Date : ${item.at}`];
  if (item.reasonLabel) lines.push(`Motif : ${item.reasonLabel}`);
  lines.push(`Projet : ${item.projectName ?? (item.originProjectId ? 'projet dont l’accès a été retiré' : '—')}`);
  if (item.entityId) lines.push(`Objet : ${item.objectTitle ?? 'objet de ce projet'}`);
  if (item.kind === 'document' && typeof payload?.message === 'string') lines.push(payload.message);
  const values = payload?.values;
  if (values && typeof values === 'object') {
    const entries = Object.entries(values as Record<string, unknown>);
    lines.push(entries.length ? 'Valeurs saisies :' : 'Aucune valeur saisie gardée (libellé, date et motif seulement).');
    for (const [k, v] of entries) lines.push(`  ${k} : ${typeof v === 'string' ? v : JSON.stringify(v)}`);
  }
  if (payload?.counts && typeof payload.counts === 'object') for (const [k, v] of Object.entries(payload.counts as Record<string, unknown>)) lines.push(`Nombre (${k}) : ${String(v)}`);
  if (Array.isArray(payload?.files) && payload.files.length) lines.push(`Fichiers gardés : ${payload.files.join(', ')}`);
  if (item.outcome) lines.push(`Suite : ${OUTCOME_LABELS[item.outcome]}${typeof payload?.outcomeMessage === 'string' ? ` (${payload.outcomeMessage})` : ''}`);
  return lines.join('\n');
}

export const OUTCOME_LABELS: Record<SyncRecoveryOutcome, string> = {
  retained: 'acceptée ensuite par le point au renvoi',
  'retained-elsewhere': 'déjà retenue par l’équipe, envoyée depuis un autre dossier',
  refused: 'refusée par le point au renvoi',
  'replay-failed': 'acceptée par le point, mais son effet n’a pas pu être appliqué sur ce poste',
};

/** Nom de fichier sûr (aucun séparateur ni caractère réservé de Windows), borné. */
function safeName(name: string): string {
  return basename(name)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/, '')
    .slice(0, 120);
}

/** Nom libre dans un dossier : jamais d'écrasement (« nom (2).ext ») ; une entrée existante, lien pendant compris
 * (`lstat`, jamais suivi), ou un nom déjà retenu par cet export n'est jamais réutilisé. */
function freeName(dir: string, name: string, reserved: Set<string>): string {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  const taken = (n: string) => reserved.has(n) || !!lstatSync(join(dir, n), { throwIfNoEntry: false });
  let candidate = name;
  for (let i = 2; taken(candidate); i++) candidate = `${stem} (${i})${ext}`;
  reserved.add(candidate);
  return candidate;
}

const EXPORT_WHAT = 'L’export du travail non retenu';
const EXPORT_EXAMPLE = 'C:\\Dossier\\export';
const EXPORT_FAILURE = 'L’export du travail non retenu a échoué : rien n’a été remplacé.';

/** Un lien (symbolique, jonction) dans un fichier ou un dossier gardé n'est jamais suivi à l'export. */
function refuseLinks(path: string): void {
  const st = lstatSync(path);
  if (st.isSymbolicLink()) throw new PosError('CONFLICT', 'Un lien se trouve dans le travail gardé : rien n’a été exporté.', { path });
  if (st.isDirectory()) for (const name of readdirSync(path)) refuseLinks(join(path, name));
}

/** Copie d'un dossier gardé vers un **nouveau** dossier (création exclusive), fichier par fichier, par copie atomique. */
async function copyTreeForExport(source: string, target: string): Promise<void> {
  try {
    mkdirSync(target);
  } catch (e) {
    throw new PosError('CONFLICT', `Le dossier « ${basename(target)} » existe déjà : rien n’a été remplacé.`, { path: target, message: e instanceof Error ? e.message : String(e) });
  }
  for (const name of readdirSync(source)) {
    const from = join(source, name);
    const to = join(target, name);
    const st = lstatSync(from);
    if (st.isSymbolicLink()) throw new PosError('CONFLICT', 'Un lien se trouve dans le travail gardé : il n’est pas exporté.', { path: from });
    if (st.isDirectory()) await copyTreeForExport(from, to);
    else await copyFileAtomic(from, to, { failure: EXPORT_FAILURE });
  }
}

/** Lecture d'un fichier gardé (essais, consultation). */
export function readRecoveryFile(directory: string, filePath: string): Buffer {
  return readFileSync(join(directory, ...filePath.split('/')));
}
