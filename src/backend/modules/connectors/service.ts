/**
 * Service des connecteurs (UC-39) : connexions par fichier, analyse sans écriture, application confirmée.
 *
 * - `analyse` lit le fichier et les objets, puis calcule la synchronisation par la logique pure (`core/connectors`) :
 *   aucune écriture, ni en base ni dans le fichier. Une empreinte couvre le fichier lu, les objets (révisions), la
 *   connexion, le dernier état synchronisé et les choix : c'est cette analyse, montrée à un humain, qui s'applique.
 * - `apply` refait l'analyse ; si l'empreinte diffère, refus (CONFLICT). Sinon, une seule transaction : écritures par
 *   les services du noyau (révision optimiste, workflows, contrôles bloquants, `correlationId` = synchronisation),
 *   dernier état synchronisé, trace, événement d'historique, puis **en dernier** le fichier (temporaire puis renommage,
 *   version précédente copiée sous `files/connectors/<connexion>/`). Une erreur annule tout ; l'échec est tracé à part
 *   avec sa cause, et reprendre = relancer l'analyse.
 */
import { join, basename, extname, isAbsolute, relative } from 'node:path';
import type {
  CalendarConfig,
  ConnectorAnalysis,
  ConnectorFileOutcome,
  ConnectorKind,
  ConnectorInspection,
  ConnectorSummary,
  ConnectorSync,
  ConnectorSyncCounts,
  ConnectorSyncDetail,
  ConnectorSyncRow,
  SpreadsheetConfig,
  SyncChoices,
} from '../../../core/contracts/api/connectors';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError, errorMessages, type Issue } from '../../../core/contracts/errors';
import type { MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import {
  buildIcs,
  buildSheetFile,
  sheetText,
  configProblems,
  connectorTargets,
  itemValue,
  planCalendar,
  planSheetSync,
  predictedItem,
  type CalendarLinkBase,
  type PlannedSheetRow,
  type SheetLink,
  type TargetValue,
} from '../../../core/connectors';
import { newId } from '../../../core/domain/ids';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { importTargets, suggestMapping } from '../../../core/imports';
import { checksumOf, sha256 } from '../../util/hash';
import { isWithinDirectory } from '../../util/paths';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import { requireRev } from '../core/errors';
import {
  backupFileName,
  DEFAULT_SHEET_NAME,
  encodeExchange,
  EXCHANGE_FORMAT_MESSAGE,
  exchangeFormat,
  readBytes,
  readExchange,
  renderWorkbook,
  writeExchange,
  type ExchangeFile,
  type ExchangeFormat,
} from './files';

/**
 * Tableur rendu : octets, changement d'encodage (CSV) ; classeur (XLSX) : cellules calculées bloquantes, lignes à retirer
 * bloquées, lignes vidées et ajoutées, tableaux mis en forme.
 */
interface RenderedSheet {
  bytes: Uint8Array;
  converted: boolean;
  note: string | null;
  blocked: string[];
  blockedRows: { line: number; cells: string[] }[];
  cleared: number[];
  tables: number;
  appended: number;
}

const cellList = (cells: string[]) => cells.slice(0, 10).join(', ') + (cells.length > 10 ? ` (et ${cells.length - 10} autre(s))` : '');

/** Cellules calculées qu'une synchronisation devrait modifier (EC-30) : problème qui bloque avant confirmation. */
function formulaProblem(sheet: string, cells: string[]): string {
  return `Feuille « ${sheet} » : ${cells.length === 1 ? 'la cellule' : 'les cellules'} ${cellList(cells)} ${cells.length === 1 ? 'contient une formule' : 'contiennent une formule'} (ou un résultat de formule matricielle), que Project OS ne remplace jamais. Rien ne sera écrit : remplacez la formule par une valeur dans votre tableur, ou choisissez le fichier comme maître de cette colonne.`;
}

/** Ligne à retirer qui contient une cellule calculée (NOUVEAU-D-3) : elle n'est pas vidée, l'analyse bloque. */
function removedRowProblem(sheet: string, line: number, cells: string[]): string {
  return `Feuille « ${sheet} » : la ligne ${line} à retirer contient une formule (${cellList(cells)}), que Project OS ne vide jamais. Rien ne sera écrit : gardez cette ligne (décision de la ligne), ou retirez-la vous-même dans votre tableur.`;
}

/** Issue réelle d'une synchronisation pour le fichier (NOUVEAU-J3-1). */
function fileOutcomeOf(r: Pick<SyncRow, 'file_before' | 'file_after'>): ConnectorFileOutcome {
  if (!r.file_after || r.file_after === r.file_before) return 'intact';
  return r.file_before ? 'rewritten' : 'created';
}

export const CONNECTOR_ENTITY = 'connector';
export const CONNECTOR_SYNC_ENTITY = 'connector_sync';

interface ConnectionRow {
  id: string;
  project_id: string;
  kind: ConnectorKind;
  label: string;
  file_path: string;
  config: string;
  rev: number;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  archived_at: string | null;
  archived_by: string | null;
  archive_reason: string | null;
}

interface LinkRow {
  connection_id: string;
  entry_key: string;
  item_id: string | null;
  row_key: string | null;
  base: string;
  sync_id: string;
}

interface SyncRow {
  id: string;
  connection_id: string;
  project_id: string;
  at: string;
  by_name: string;
  outcome: 'applied' | 'failed';
  error: string | null;
  file_name: string;
  file_before: string | null;
  file_after: string | null;
  previous_copy: string | null;
  counts: string;
  pending_conflicts: number;
  details: string;
  decision_confirmation: string | null;
}

type Config = { spreadsheet: SpreadsheetConfig } | { calendar: CalendarConfig };

/** Analyse complète : résultat public et données d'exécution. */
interface Analysis {
  public: ConnectorAnalysis;
  conn: ConnectionRow;
  project: Project;
  def: MethodDefinition;
  items: Item[];
  sheet?: { type: ObjectTypeDef; config: SpreadsheetConfig; file: ExchangeFile | null; rows: PlannedSheetRow[] };
  calendar?: { config: CalendarConfig; ics: (stamp: string) => string; links: Map<string, CalendarLinkBase & { itemId: string | null }> };
  fileSha: string | null;
  /** Changement d'encodage annoncé par l'analyse (`null` : aucun) ; l'application refuse un encodage réel différent. */
  encodingNote?: string | null;
}

const EMPTY_COUNTS: ConnectorSyncCounts = { toProject: 0, toFile: 0, unchanged: 0, conflicts: 0, unresolved: 0, errors: 0, signals: 0 };

/** Ligne publique (sans les données d'exécution). */
function publicRow(r: ConnectorSyncRow & Partial<PlannedSheetRow>): ConnectorSyncRow {
  const { fileIndex: _f, op: _o, fileOp: _fo, linkOp: _l, ...row } = r;
  return row;
}

export class ConnectorService {
  constructor(private readonly s: WorkspaceSession) {}

  /* ------------------------------------------------------------------------------ Connexions */

  private row(id: string): ConnectionRow {
    const r = this.s.db.get<ConnectionRow>('SELECT * FROM connector_connections WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', `Connexion introuvable : ${id}`);
    return r;
  }

  private config(r: ConnectionRow): Config {
    return parseJson<Config>(r.config, r.kind === 'spreadsheet' ? ({ spreadsheet: { typeKey: '', idColumn: 'Référence', fields: [] } } as Config) : ({ calendar: { calendarName: r.label, include: { actions: true, milestones: true, meetings: true } } } as Config));
  }

  private lastSync(connectionId: string, outcome?: 'applied'): SyncRow | undefined {
    return this.s.db.get<SyncRow>(
      `SELECT * FROM connector_syncs WHERE connection_id = ? ${outcome ? 'AND outcome = ?' : ''} ORDER BY at DESC, rowid DESC LIMIT 1`,
      ...(outcome ? [connectionId, outcome] : [connectionId]),
    );
  }

  private summary(r: ConnectionRow): ConnectorSummary {
    const project = this.s.projects.get(r.project_id);
    const cfg = this.config(r);
    const spreadsheet = 'spreadsheet' in cfg ? cfg.spreadsheet : null;
    let typeLabel: string | null = null;
    if (spreadsheet) {
      try {
        typeLabel = findType(this.s.projects.methodOf(project), spreadsheet.typeKey)?.label ?? spreadsheet.typeKey;
      } catch {
        typeLabel = spreadsheet.typeKey;
      }
    }
    const last = this.lastSync(r.id);
    const applied = last?.outcome === 'applied' ? last : this.lastSync(r.id, 'applied');
    const linked = this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM connector_links WHERE connection_id = ?', r.id)?.n ?? 0;
    return {
      id: r.id,
      projectId: r.project_id,
      projectName: project.name,
      kind: r.kind,
      label: r.label,
      filePath: r.file_path,
      fileName: basename(r.file_path),
      typeKey: spreadsheet?.typeKey ?? null,
      typeLabel,
      spreadsheet,
      calendar: 'calendar' in cfg ? cfg.calendar : null,
      rev: Number(r.rev),
      createdAt: r.created_at,
      createdBy: r.created_by,
      updatedAt: r.updated_at,
      archivedAt: r.archived_at,
      archivedBy: r.archived_by,
      archiveReason: r.archive_reason,
      lastSync: last ? { id: last.id, at: last.at, by: last.by_name, outcome: last.outcome, fileOutcome: fileOutcomeOf(last), error: last.error, counts: parseJson(last.counts, EMPTY_COUNTS) } : null,
      lastAppliedAt: applied?.at ?? null,
      linked: Number(linked),
      pendingConflicts: applied ? Number(applied.pending_conflicts) : 0,
    };
  }

  list(p: { projectId?: string | undefined; includeArchived?: boolean | undefined } = {}): ConnectorSummary[] {
    if (p.projectId) this.s.projects.get(p.projectId);
    return this.s.db
      .all<ConnectionRow>(
        `SELECT * FROM connector_connections WHERE (? IS NULL OR project_id = ?) AND (? = 1 OR archived_at IS NULL) ORDER BY created_at, id`,
        p.projectId ?? null,
        p.projectId ?? null,
        p.includeArchived ? 1 : 0,
      )
      .map((r) => this.summary(r));
  }

  get(id: string): ConnectorSummary {
    return this.summary(this.row(id));
  }

  /** Contrôles communs à la création et à la modification d'une connexion. */
  private validate(project: Project, kind: ConnectorKind, filePath: string, cfg: Config, selfId: string | null): void {
    const issues: string[] = [];
    if (!isAbsolute(filePath)) issues.push('Choisissez un fichier par son chemin complet.');
    const ext = extname(filePath).toLowerCase();
    if (kind === 'spreadsheet' && !exchangeFormat(filePath)) issues.push(EXCHANGE_FORMAT_MESSAGE);
    if (kind === 'spreadsheet' && 'spreadsheet' in cfg && cfg.spreadsheet.sheet && exchangeFormat(filePath) !== 'xlsx') {
      issues.push('Le choix d’une feuille ne vaut que pour un classeur Excel (.xlsx) : retirez-le ou choisissez un classeur.');
    }
    if (kind === 'calendar' && ext !== '.ics') issues.push('L’agenda est un fichier iCalendar (extension .ics).');
    if (isWithinDirectory(this.s.info.directory, filePath)) issues.push('Le fichier d’échange doit être hors du dossier de l’espace (celui-ci est géré par Project OS).');
    const same = this.s.db
      .all<{ id: string; label: string; file_path: string }>('SELECT id, label, file_path FROM connector_connections WHERE archived_at IS NULL')
      // Même fichier : chacun « dans » l'autre, selon la règle commune (chemin réel, casse sous Windows).
      .find((c) => c.id !== selfId && isWithinDirectory(c.file_path, filePath) && isWithinDirectory(filePath, c.file_path));
    if (same) issues.push(`Ce fichier est déjà utilisé par la connexion « ${same.label} » : un fichier n’appartient qu’à une connexion.`);
    if (kind === 'spreadsheet') {
      if (!('spreadsheet' in cfg)) issues.push('Décrivez les correspondances du tableur d’échange.');
      else {
        const def = this.s.projects.methodOf(project);
        const type = findType(def, cfg.spreadsheet.typeKey);
        if (!type) issues.push(`Le type « ${cfg.spreadsheet.typeKey} » n’existe pas dans la méthode du projet.`);
        else issues.push(...configProblems(def, type, cfg.spreadsheet));
      }
    } else if (!('calendar' in cfg)) issues.push('Décrivez les événements de l’agenda.');
    else if (!Object.values(cfg.calendar.include).some(Boolean)) issues.push('Choisissez au moins un genre d’événement à exporter.');
    if (issues.length) throw new PosError('VALIDATION', 'La connexion est incomplète ou invalide.', issues.map((message) => ({ message })));
  }

  private configOf(kind: ConnectorKind, p: { spreadsheet?: SpreadsheetConfig | undefined; calendar?: CalendarConfig | undefined }): Config {
    if (kind === 'spreadsheet') {
      if (p.calendar) throw new PosError('VALIDATION', 'Une connexion à un tableur ne décrit pas d’agenda.');
      return { spreadsheet: p.spreadsheet! };
    }
    if (p.spreadsheet) throw new PosError('VALIDATION', 'Une connexion à un agenda ne décrit pas de correspondances de tableur.');
    return { calendar: p.calendar! };
  }

  /**
   * Classeur XLSX : la feuille synchronisée est toujours enregistrée (revue NOUVEAU-D-2), pour ne jamais passer sur une
   * autre feuille si l'ordre des onglets change. Sans feuille choisie : la première du classeur existant, sinon le nom
   * par défaut d'un nouveau classeur ; classeur illisible : rien n'est choisi, l'analyse le demandera.
   */
  private withSheet(cfg: Config, filePath: string): Config {
    if (!('spreadsheet' in cfg) || cfg.spreadsheet.sheet || exchangeFormat(filePath) !== 'xlsx') return cfg;
    let sheet: string | null = null;
    try {
      const read = readExchange(filePath, false);
      sheet = read ? (read.workbook?.sheet ?? null) : DEFAULT_SHEET_NAME;
    } catch {
      sheet = null;
    }
    return sheet ? { spreadsheet: { ...cfg.spreadsheet, sheet } } : cfg;
  }

  create(p: {
    projectId: string;
    kind: ConnectorKind;
    label: string;
    filePath: string;
    spreadsheet?: SpreadsheetConfig | undefined;
    calendar?: CalendarConfig | undefined;
  }): ConnectorSummary {
    const id = newId();
    this.s.tx(() => {
      const project = this.s.projects.get(p.projectId);
      this.s.projects.assertWritable(project);
      const cfg = this.withSheet(this.configOf(p.kind, p), p.filePath);
      this.validate(project, p.kind, p.filePath, cfg, null);
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO connector_connections (id, project_id, kind, label, file_path, config, rev, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`,
        id,
        project.id,
        p.kind,
        p.label.trim(),
        p.filePath,
        JSON.stringify(cfg),
        now,
        who,
        now,
        who,
      );
      this.s.record({
        projectId: project.id,
        entityKind: CONNECTOR_ENTITY,
        entityId: id,
        action: 'created',
        data: { ref: 'Connecteur', title: p.label.trim(), summary: `Connexion « ${p.label.trim()} » créée (${p.kind === 'spreadsheet' ? 'tableur d’échange' : 'agenda'} : ${basename(p.filePath)})`, config: cfg, filePath: p.filePath },
      });
    });
    return this.get(id);
  }

  update(p: {
    id: string;
    rev: number;
    label?: string | undefined;
    filePath?: string | undefined;
    spreadsheet?: SpreadsheetConfig | undefined;
    calendar?: CalendarConfig | undefined;
  }): ConnectorSummary {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se modifie plus.');
      const project = this.s.projects.get(r.project_id);
      this.s.projects.assertWritable(project);
      const before = this.config(r);
      let cfg = p.spreadsheet || p.calendar ? this.configOf(r.kind, p) : before;
      // Correspondances de valeurs (NOUVEAU-J-6) : une modification qui ne les mentionne pas les garde ; seule une
      // modification qui fournit `valueMappings` les remplace (un objet vide les retire explicitement).
      if ('spreadsheet' in cfg && 'spreadsheet' in before && cfg.spreadsheet.valueMappings === undefined && before.spreadsheet.valueMappings && cfg.spreadsheet.typeKey === before.spreadsheet.typeKey) {
        cfg = { spreadsheet: { ...cfg.spreadsheet, valueMappings: before.spreadsheet.valueMappings } };
      }
      if ('spreadsheet' in cfg && 'spreadsheet' in before && cfg.spreadsheet.typeKey !== before.spreadsheet.typeKey && this.lastSync(r.id, 'applied')) {
        throw new PosError('VALIDATION', 'Le type d’objet d’une connexion déjà synchronisée ne change pas : créez une nouvelle connexion.');
      }
      const filePath = p.filePath ?? r.file_path;
      const label = p.label?.trim() ?? r.label;
      cfg = this.withSheet(cfg, filePath);
      this.validate(project, r.kind, filePath, cfg, r.id);
      this.s.db.run(
        'UPDATE connector_connections SET label = ?, file_path = ?, config = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?',
        label,
        filePath,
        JSON.stringify(cfg),
        this.s.now(),
        this.s.actor.name,
        r.id,
      );
      // Type changé (connexion jamais synchronisée) : les correspondances de valeurs de l'ancien type ne s'appliquent plus.
      const droppedValueMappings =
        'spreadsheet' in cfg && 'spreadsheet' in before && cfg.spreadsheet.typeKey !== before.spreadsheet.typeKey && !!before.spreadsheet.valueMappings && Object.keys(before.spreadsheet.valueMappings).length > 0 && !cfg.spreadsheet.valueMappings;
      const what = [
        label !== r.label ? 'nom' : null,
        filePath !== r.file_path ? 'fichier' : null,
        JSON.stringify(cfg) !== JSON.stringify(before) ? 'correspondances' : null,
        droppedValueMappings ? 'correspondances de valeurs de l’ancien type retirées' : null,
      ].filter(Boolean);
      this.s.record({
        projectId: r.project_id,
        entityKind: CONNECTOR_ENTITY,
        entityId: r.id,
        action: 'updated',
        data: { ref: 'Connecteur', title: label, summary: `Connexion « ${label} » modifiée${what.length ? ` (${what.join(', ')})` : ''}`, config: cfg, filePath },
      });
    });
    return this.get(p.id);
  }

  archive(p: { id: string; rev: number; reason: string }): ConnectorSummary {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) return;
      const now = this.s.now();
      this.s.db.run(
        'UPDATE connector_connections SET archived_at = ?, archived_by = ?, archive_reason = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?',
        now,
        this.s.actor.name,
        p.reason.trim(),
        now,
        this.s.actor.name,
        r.id,
      );
      this.s.record({
        projectId: r.project_id,
        entityKind: CONNECTOR_ENTITY,
        entityId: r.id,
        action: 'archived',
        data: { ref: 'Connecteur', title: r.label, summary: `Connexion « ${r.label} » retirée — motif : « ${p.reason.trim()} » (objets, fichier et historique conservés)`, reason: p.reason.trim() },
      });
    });
    return this.get(p.id);
  }

  /* -------------------------------------------------------------------------------- Préparation */

  inspect(p: { projectId: string; typeKey: string; filePath?: string | undefined; sheet?: string | undefined }): ConnectorInspection {
    const project = this.s.projects.get(p.projectId);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, p.typeKey);
    if (!type) throw new PosError('VALIDATION', `Le type « ${p.typeKey} » n’existe pas dans la méthode du projet.`);
    const targets = connectorTargets(def, type);
    const problems: string[] = [];
    let file: ConnectorInspection['file'] = null;
    let suggestion: SpreadsheetConfig = {
      typeKey: type.key,
      idColumn: 'Référence',
      fields: targets.map((t) => ({ target: t.key, column: t.label, master: 'project' as const })),
    };
    if (p.filePath) {
      try {
        // En-tête reconnu sous une éventuelle ligne de titre : libellés des champs et colonne des références proposée.
        const read = readExchange(p.filePath, false, p.sheet, ['Référence', ...importTargets(def, type).map((t) => t.label)]);
        file = {
          path: p.filePath,
          exists: !!read,
          format: read?.format ?? exchangeFormat(p.filePath) ?? 'csv',
          headers: read?.table.headers ?? [],
          dataRows: read?.table.rows.length ?? 0,
          sheets: read?.workbook?.sheets ?? [],
          sheet: read?.workbook?.sheet ?? null,
        };
        if (read && read.table.headers.length) {
          const suggested = suggestMapping(read.table.headers, importTargets(def, type));
          const idColumn = read.table.headers[suggested.indexOf('ref')] ?? 'Référence';
          const fields = read.table.headers
            .map((h, i) => ({ target: suggested[i]!, column: h, master: 'project' as const }))
            .filter((f) => f.target !== '' && f.target !== 'ref');
          suggestion = { typeKey: type.key, idColumn, fields };
          if (!fields.some((f) => f.target === 'title')) problems.push('Aucune colonne n’a été reconnue comme titre : associez-en une.');
        }
      } catch (e) {
        problems.push(...errorMessages(e));
      }
    }
    return { type: { key: type.key, label: type.label }, targets, file, suggestion, problems };
  }

  /* ------------------------------------------------------------------------------------ Analyse */

  private analyseFull(id: string, choices: SyncChoices): Analysis {
    const conn = this.row(id);
    if (conn.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se synchronise plus.');
    const project = this.s.projects.get(conn.project_id);
    const def = this.s.projects.methodOf(project);
    const items = this.s.items.list({ projectId: project.id, includeDeleted: true });
    const links = this.s.db.all<LinkRow>('SELECT * FROM connector_links WHERE connection_id = ? ORDER BY entry_key', id);
    const lastApplied = this.lastSync(id, 'applied');
    const first = !lastApplied;
    const cfg = this.config(conn);
    const summary = this.summary(conn);
    const fileName = basename(conn.file_path);
    const writable = project.status === 'active';
    // Contrôle refait à chaque analyse (donc à chaque application) : le dossier a pu changer depuis la création.
    const insideWorkspace = isWithinDirectory(this.s.info.directory, conn.file_path)
      ? ['Le fichier d’échange se trouve désormais dans le dossier de l’espace (lien ou dossier déplacé) : rien n’est écrit. Choisissez un fichier hors de l’espace.']
      : [];
    let result: Analysis;

    if ('spreadsheet' in cfg) {
      const config = cfg.spreadsheet;
      const type = findType(def, config.typeKey);
      if (!type) throw new PosError('VALIDATION', `Le type « ${config.typeKey} » n’existe plus dans la méthode du projet.`);
      let file: ExchangeFile | null = null;
      const problems: string[] = [];
      const format: ExchangeFormat = exchangeFormat(conn.file_path) ?? 'csv';
      if (format === 'xlsx' && !config.sheet) {
        problems.push('Choisissez la feuille synchronisée du classeur (« Modifier » la connexion) : sans elle, un changement d’ordre des onglets ferait synchroniser une autre feuille.');
      } else {
        try {
          file = readExchange(conn.file_path, !first, config.sheet, [config.idColumn, ...config.fields.map((f) => f.column)]);
        } catch (e) {
          problems.push(...errorMessages(e));
        }
      }
      const plan = planSheetSync({
        def,
        type,
        config,
        table: problems.length ? { headers: [], headerLine: 0, rows: [], emptyLines: 0, issues: [] } : file?.table ?? null,
        unreadable: problems.length > 0,
        items,
        links: links.map((l) => ({ itemId: l.item_id!, rowKey: l.row_key ?? '', base: parseJson<SheetLink['base']>(l.base, {}) })),
        first,
        choices,
        projectWritable: writable,
        fileName,
        currentPhase: project.currentPhase,
      });
      const allProblems = [...insideWorkspace, ...problems, ...plan.problems];
      const rows = allProblems.length ? [] : plan.rows;
      const warnings = [...plan.warnings];
      // Blocages dus au classeur (cellule calculée) : les lignes restent affichées, pour changer une décision (NOUVEAU-D-3).
      const fileProblems: string[] = [];
      let encodingNote: string | null = null;
      if (file && rows.some((r) => r.fileOp)) {
        // Réécritures qui ne tiennent pas à une cellule : montrées avant confirmation (C-J-6). Un objet créé est rendu
        // tel que le noyau le créera (valeurs par défaut, statut, phase ; NOUVEAU-J2-2).
        const byId = new Map(items.map((i) => [i.id, i]));
        const preview = this.renderSheet(def, type, config, format, file, rows, items, (r) => {
          if (r.itemId) return byId.get(r.itemId) ?? null;
          return r.op?.kind === 'create' ? predictedItem(def, type, r.op, project.currentPhase, 'X-0') : null;
        });
        encodingNote = preview.note;
        if (preview.note) warnings.push(`Réécriture de l’encodage : ${preview.note}.`);
        // Classeur (EC-30) : une cellule calculée n'est jamais remplacée ; l'analyse bloque avant toute confirmation.
        const sheetName = file.workbook?.sheet ?? '';
        if (preview.blocked.length) fileProblems.push(formulaProblem(sheetName, preview.blocked));
        for (const b of preview.blockedRows) fileProblems.push(removedRowProblem(sheetName, b.line, b.cells));
        if (format === 'xlsx' && preview.cleared.length) {
          warnings.push(
            `Classeur : ${preview.cleared.length === 1 ? `la ligne ${preview.cleared[0]} sera vidée` : `les lignes ${preview.cleared.join(', ')} seront vidées`} entièrement, colonnes non synchronisées comprises, sans décaler les suivantes.`,
          );
        }
        if (preview.tables > 0 && preview.appended > 0) {
          warnings.push('La feuille contient un tableau mis en forme : les lignes ajoutées le suivent sans l’étendre ; étendez-le depuis votre tableur si besoin.');
        }
      }
      result = {
        conn,
        project,
        def,
        items,
        fileSha: file?.sha256 ?? null,
        encodingNote,
        sheet: { type, config, file, rows },
        public: {
          connection: summary,
          first,
          file: {
            path: conn.file_path,
            fileName,
            exists: !!file,
            format,
            sheet: format === 'xlsx' ? (file?.workbook?.sheet ?? config.sheet ?? DEFAULT_SHEET_NAME) : null,
            size: file?.size ?? null,
            sha256: file?.sha256 ?? null,
            headers: file?.table.headers ?? [],
            dataRows: file?.table.rows.length ?? 0,
            changedOutside: !!(file && lastApplied?.file_after && lastApplied.file_after !== file.sha256),
          },
          rows: rows.map(publicRow),
          valueChoices: plan.valueChoices,
          counts: allProblems.length ? EMPTY_COUNTS : plan.counts,
          decisionsTaken: allProblems.length ? 0 : plan.decisionsTaken,
          problems: [...allProblems, ...fileProblems],
          warnings,
          // Un problème bloquant n'est jamais présenté comme « rien à synchroniser » (lignes vidées par le blocage).
          nothingToDo:
            allProblems.length === 0 &&
            fileProblems.length === 0 &&
            !first &&
            rows.every((r) => !r.op && !r.fileOp && (!r.linkOp || r.linkOp.kind === 'set')) &&
            rows.every((r) => r.status === 'unchanged' || r.status === 'signal' || r.status === 'skip'),
          fingerprint: '',
        },
      };
    } else {
      const config = cfg.calendar;
      const problems: string[] = [...insideWorkspace];
      if (!writable) problems.push('Ce projet est clôturé ou archivé : il est consultable mais plus modifiable, la synchronisation est impossible.');
      let bytes: Uint8Array | null = null;
      try {
        bytes = readBytes(conn.file_path);
      } catch (e) {
        problems.push(...errorMessages(e));
      }
      const fileSha = bytes ? sha256(bytes) : null;
      const previous = new Map(links.map((l) => [l.entry_key, parseJson<CalendarLinkBase>(l.base, { hash: '', sequence: 0, summary: '', date: '' })]));
      const plan = planCalendar({
        def,
        projectId: project.id,
        projectName: project.name,
        config,
        items,
        phases: def.phases.length ? this.s.phases.overview(project.id).phases : [],
        previous,
      });
      const warnings: string[] = [];
      const changedOutside = !!(bytes && (lastApplied ? lastApplied.file_after !== fileSha : true));
      if (changedOutside) {
        warnings.push(
          lastApplied
            ? `Le fichier « ${fileName} » a été modifié hors de Project OS depuis le dernier export : Project OS est maître de l’agenda, il sera remplacé (la version actuelle est conservée dans l’espace).`
            : `Un fichier « ${fileName} » existe déjà à cet emplacement : il sera remplacé par l’agenda (la version actuelle est conservée dans l’espace).`,
        );
      }
      const rows = problems.length ? [] : plan.rows;
      result = {
        conn,
        project,
        def,
        items,
        fileSha,
        calendar: { config, ics: (stamp) => buildIcs({ calendarName: config.calendarName, events: plan.events, stamp }), links: plan.links },
        public: {
          connection: summary,
          first,
          file: { path: conn.file_path, fileName, exists: !!bytes, format: 'ics', sheet: null, size: bytes?.length ?? null, sha256: fileSha, headers: [], dataRows: plan.events.length, changedOutside },
          rows,
          valueChoices: [],
          counts: {
            ...EMPTY_COUNTS,
            toFile: rows.filter((r) => r.status !== 'unchanged').length,
            unchanged: rows.filter((r) => r.status === 'unchanged').length,
          },
          decisionsTaken: 0,
          problems,
          warnings,
          nothingToDo: problems.length === 0 && !!bytes && !changedOutside && rows.every((r) => r.status === 'unchanged'),
          fingerprint: '',
        },
      };
    }
    const { fingerprint: _omit, connection: _c, ...shown } = result.public;
    result.public.fingerprint = checksumOf({
      shown,
      connection: [conn.id, conn.rev],
      file: result.fileSha,
      revisions: items.map((i) => [i.id, i.rev, i.deletedAt]),
      project: [project.id, project.rev, project.status],
      links: links.map((l) => [l.entry_key, l.base, l.row_key]),
    });
    return result;
  }

  analyse(id: string, choices: SyncChoices = {}): ConnectorAnalysis {
    return this.analyseFull(id, choices).public;
  }

  /* -------------------------------------------------------------------------------- Application */

  apply(p: { id: string; fingerprint: string; choices?: SyncChoices | undefined; confirmDecisionsTaken?: boolean | undefined }): ConnectorSyncDetail {
    const a = this.analyseFull(p.id, p.choices ?? {});
    const pub = a.public;
    if (pub.problems.length) throw new PosError('VALIDATION', 'La synchronisation ne peut pas être appliquée.', pub.problems.map((message) => ({ message })));
    if (pub.fingerprint !== p.fingerprint) {
      throw new PosError('CONFLICT', 'Le fichier, les objets du projet ou la connexion ont changé depuis l’analyse : rien n’a été modifié. Vérifiez la nouvelle analyse puis confirmez à nouveau.');
    }
    if (pub.decisionsTaken > 0 && p.confirmDecisionsTaken !== true) {
      throw new PosError('VALIDATION', `${pub.decisionsTaken} décision(s) arrivent dans un état terminé : cochez la confirmation distincte avant d’appliquer. Rien n’a été modifié.`);
    }
    const syncId = newId();
    const decisionConfirmation = pub.decisionsTaken > 0 ? { count: pub.decisionsTaken, confirmedBy: this.s.actor.name, confirmedAt: this.s.now() } : null;
    const backupAbs = join(this.s.info.directory, 'files', 'connectors', a.conn.id, backupFileName(syncId, a.conn.file_path));
    let written: ReturnType<typeof writeExchange> | null = null;
    try {
      this.s.tx(() => {
        const rows = a.sheet ? this.applySheet(a, syncId) : this.applyCalendar(a, syncId);
        const counts = pub.counts;
        const pending = rows.reduce((n, r) => n + r.changes.filter((c) => c.direction === 'conflict' && (c.resolution === null || c.resolution === 'ignore')).length, 0);
        // Le fichier, en dernier.
        let fileAfter: string | null = null;
        let previousCopy: string | null = null;
        const rendered = a.sheet ? this.sheetContent(a, rows as PlannedSheetRow[]) : null;
        if (rendered && (rendered.blocked.length || rendered.blockedRows.length)) {
          const sheetName = a.sheet!.file?.workbook?.sheet ?? '';
          throw new PosError('VALIDATION', 'La synchronisation ne peut pas être appliquée.', [
            ...(rendered.blocked.length ? [{ message: formulaProblem(sheetName, rendered.blocked) }] : []),
            ...rendered.blockedRows.map((b) => ({ message: removedRowProblem(sheetName, b.line, b.cells) })),
          ]);
        }
        if (rendered && rendered.note !== (a.encodingNote ?? null)) {
          throw new PosError('CONFLICT', `L’encodage du fichier réécrit diffère de celui annoncé par l’analyse${rendered.note ? ` (${rendered.note})` : ''} : rien n’a été modifié. Relancez l’analyse.`);
        }
        const content = a.sheet ? (rendered?.bytes ?? null) : new TextEncoder().encode(a.calendar!.ics(this.s.now()));
        if (content !== null && (a.calendar ? !pub.nothingToDo : true)) {
          written = writeExchange(a.conn.file_path, content, a.fileSha, backupAbs);
          fileAfter = written.sha256;
          previousCopy = written.previousCopy ? this.relativeCopy(written.previousCopy) : null;
        }
        this.insertSync({
          id: syncId,
          connection_id: a.conn.id,
          project_id: a.project.id,
          at: this.s.now(),
          by_name: this.s.actor.name,
          outcome: 'applied',
          error: null,
          file_name: basename(a.conn.file_path),
          file_before: a.fileSha,
          file_after: fileAfter ?? a.fileSha,
          previous_copy: previousCopy,
          counts: JSON.stringify(counts),
          pending_conflicts: pending,
          details: JSON.stringify({ rows: rows.map(publicRow), warnings: pub.warnings }),
          decision_confirmation: decisionConfirmation ? JSON.stringify(decisionConfirmation) : null,
        });
        this.s.record({
          projectId: a.project.id,
          entityKind: CONNECTOR_SYNC_ENTITY,
          entityId: syncId,
          action: 'created',
          data: {
            ref: 'Connecteur',
            title: a.conn.label,
            summary: this.summaryText(a, counts, pending) + (decisionConfirmation ? ` — dont ${decisionConfirmation.count} décision(s) arrivant dans un état terminé, confirmation distincte de ${decisionConfirmation.confirmedBy}` : ''),
            connectionId: a.conn.id,
            counts,
            fileBefore: a.fileSha,
            fileAfter,
          },
          correlationId: syncId,
        });
      });
    } catch (e) {
      // Le fichier n'a été renommé que si tout le reste a réussi ; si la validation de la transaction échoue ensuite,
      // la version précédente est remise en place.
      const w = written as ReturnType<typeof writeExchange> | null;
      const restoreError = w ? w.restore() : null;
      const cause = errorMessages(e).join(' ; ');
      if (w && restoreError) {
        // Le fichier a été réécrit et n'a pas pu être remis en place (NOUVEAU-J2-3) : le dire exactement, et tracer
        // l'empreinte écrite et la copie de la version précédente.
        const message = `La synchronisation a échoué après l’écriture du fichier : ${cause}. Project OS n’a pas été modifié, mais le fichier « ${basename(a.conn.file_path)} » ${w.previousCopy ? 'a été réécrit' : 'a été créé'} et ${restoreError}.`;
        this.recordFailure(a, syncId, message, { fileAfter: w.sha256, previousCopy: w.previousCopy ? this.relativeCopy(w.previousCopy) : null });
        throw new PosError('INTERNAL', message);
      }
      this.recordFailure(a, syncId, cause);
      if (PosError.is(e)) throw e;
      throw new PosError('INTERNAL', `La synchronisation a échoué : ${cause}. Rien n’a été modifié.`);
    }
    return this.getSync(syncId);
  }

  private summaryText(a: Analysis, c: ConnectorSyncCounts, pending: number): string {
    const file = basename(a.conn.file_path);
    if (a.calendar) return `Agenda « ${a.conn.label} » exporté dans « ${file} » : ${a.public.file.dataRows} événement(s), ${c.toFile} changement(s)`;
    return (
      `Synchronisation « ${a.conn.label} » (${file}) : ${c.toProject} ligne(s) reportée(s) dans le projet, ${c.toFile} dans le fichier, ` +
      `${c.conflicts} conflit(s)${pending ? ` dont ${pending} en attente` : ''}, ${c.errors} en erreur, ${c.signals} signalée(s)`
    );
  }

  /** Écritures d'une synchronisation de tableur par les services du noyau. Rend les lignes (objets créés compris). */
  private applySheet(a: Analysis, syncId: string): PlannedSheetRow[] {
    const { conn, sheet } = a;
    const label = conn.label;
    const fileName = basename(conn.file_path);
    const created = new Map<string, Item>();
    for (const row of sheet!.rows) {
      const op = row.op;
      if (!op) continue;
      try {
        if (op.kind === 'create') {
          let item = this.s.items.create({
            projectId: a.project.id,
            typeKey: sheet!.type.key,
            title: op.title,
            fields: op.fields,
            ...(op.phase !== undefined ? { phase: op.phase } : {}),
            origin: { kind: 'connector', connectionId: conn.id, syncId, sourceLabel: `connexion « ${label} », ${op.sourceLabel}` },
            correlationId: syncId,
          });
          for (const to of op.path) item = this.s.items.transition({ id: item.id, rev: item.rev, to, comment: `Synchronisation confirmée de « ${label} » : statut repris de « ${fileName} »`, correlationId: syncId });
          created.set(row.id, item);
        } else if (op.kind === 'update') {
          let item = this.s.items.get(op.itemId);
          if (op.title !== undefined || Object.keys(op.fields).length || op.phase !== undefined) {
            item = this.s.items.update({
              id: item.id,
              rev: op.rev,
              correlationId: syncId,
              ...(op.title !== undefined ? { title: op.title } : {}),
              ...(Object.keys(op.fields).length ? { fields: op.fields } : {}),
              ...(op.phase !== undefined ? { phase: op.phase } : {}),
            });
          } else requireRev(item.rev, op.rev);
          for (const to of op.path) item = this.s.items.transition({ id: item.id, rev: item.rev, to, comment: `Synchronisation confirmée de « ${label} » : statut repris de « ${fileName} »`, correlationId: syncId });
        } else {
          this.s.items.delete({ id: op.itemId, rev: op.rev, correlationId: syncId });
        }
      } catch (e) {
        throw new PosError('CONFLICT', `${row.line ? `Ligne ${row.line}` : row.ref ?? row.title}${row.ref ? ` (${row.ref})` : ''} : ${errorMessages(e).join(' ; ')}. Rien n’a été modifié ; relancez l’analyse.`);
      }
    }
    // Dernier état synchronisé.
    const itemsNow = new Map(this.s.items.list({ projectId: a.project.id, includeDeleted: true }).map((i) => [i.id, i]));
    for (const row of sheet!.rows) {
      const link = row.linkOp;
      if (!link) continue;
      const item = created.get(row.id) ?? (row.itemId ? itemsNow.get(row.itemId) : undefined);
      if (!item) continue;
      if (link.kind === 'unlink') {
        this.s.db.run('DELETE FROM connector_links WHERE connection_id = ? AND entry_key = ?', conn.id, item.id);
        continue;
      }
      const base: Record<string, TargetValue> =
        link.kind === 'set' ? link.base : Object.fromEntries(sheet!.config.fields.map((f) => [f.target, itemValue(item, f.target)]));
      this.s.db.run(
        `INSERT INTO connector_links (connection_id, entry_key, item_id, row_key, base, sync_id) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (connection_id, entry_key) DO UPDATE SET row_key = excluded.row_key, base = excluded.base, sync_id = excluded.sync_id`,
        conn.id,
        item.id,
        item.id,
        item.ref,
        JSON.stringify(base),
        syncId,
      );
      if (created.has(row.id)) {
        row.itemId = item.id;
        row.ref = item.ref;
      }
    }
    return sheet!.rows;
  }

  /** Octets du tableur après application, `null` si le fichier ne change pas. */
  private sheetContent(a: Analysis, rows: PlannedSheetRow[]): RenderedSheet | null {
    const { sheet } = a;
    if (!rows.some((r) => r.fileOp) && sheet!.file) return null;
    const items = this.s.items.list({ projectId: a.project.id, includeDeleted: true });
    const byId = new Map(items.map((i) => [i.id, i]));
    const format = exchangeFormat(a.conn.file_path) ?? 'csv';
    return this.renderSheet(a.def, sheet!.type, sheet!.config, format, sheet!.file, rows, items, (r) => (r.itemId ? byId.get(r.itemId) ?? null : null));
  }

  /**
   * Rendu du tableur. CSV : séparateur, fins de ligne, encodage et BOM d'origine conservés (nouveau fichier : `;`,
   * CRLF, UTF-8 avec BOM). Classeur XLSX (EC-30) : seules les cellules synchronisées de la feuille changent, le reste du
   * classeur est repris (nouveau fichier : classeur d'une feuille) ; `blocked` : cellules à formule qui devaient changer.
   */
  private renderSheet(
    def: MethodDefinition,
    type: ObjectTypeDef,
    config: SpreadsheetConfig,
    format: ExchangeFormat,
    file: ExchangeFile | null,
    rows: PlannedSheetRow[],
    items: Item[],
    itemFor: (r: PlannedSheetRow) => Item | null,
  ): RenderedSheet {
    const out = buildSheetFile({ table: file?.table ?? null, config, ctx: { def, type, items, valueMappings: config.valueMappings }, rows, itemFor, eol: file?.eol ?? '\r\n' });
    if (format === 'xlsx') {
      // Lignes vidées : seulement celles retirées sur choix explicite (NOUVEAU-D-4).
      const removed = rows.filter((r) => r.fileOp?.kind === 'remove' && r.fileIndex !== null).map((r) => file!.table.rows[r.fileIndex!]!.line);
      const w = renderWorkbook(file, out.parts, config.sheet ?? DEFAULT_SHEET_NAME, removed);
      return { bytes: w.bytes, converted: false, note: null, blocked: w.blocked, blockedRows: w.blockedRows, cleared: w.cleared, tables: w.tables, appended: w.appended };
    }
    return { ...encodeExchange(sheetText(out.parts, file?.delimiter ?? ';'), file), blocked: [], blockedRows: [], cleared: [], tables: 0, appended: 0 };
  }

  private applyCalendar(a: Analysis, syncId: string): ConnectorSyncRow[] {
    const { conn, calendar } = a;
    this.s.db.run('DELETE FROM connector_links WHERE connection_id = ?', conn.id);
    for (const [uid, link] of calendar!.links) {
      const { itemId, ...base } = link;
      this.s.db.run(
        'INSERT INTO connector_links (connection_id, entry_key, item_id, row_key, base, sync_id) VALUES (?, ?, ?, ?, ?, ?)',
        conn.id,
        uid,
        itemId,
        uid,
        JSON.stringify(base),
        syncId,
      );
    }
    return a.public.rows;
  }

  private insertSync(r: SyncRow): void {
    this.s.db.run(
      `INSERT INTO connector_syncs (id, connection_id, project_id, at, by_name, outcome, error, file_name, file_before, file_after, previous_copy, counts, pending_conflicts, details, decision_confirmation)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.id,
      r.connection_id,
      r.project_id,
      r.at,
      r.by_name,
      r.outcome,
      r.error,
      r.file_name,
      r.file_before,
      r.file_after,
      r.previous_copy,
      r.counts,
      r.pending_conflicts,
      r.details,
      r.decision_confirmation,
    );
  }

  /** Trace d'une application échouée (rien n'a été modifié), avec sa cause. */
  private relativeCopy(path: string): string {
    return relative(this.s.info.directory, path).split('\\').join('/');
  }

  private recordFailure(a: Analysis, syncId: string, cause: string, file: { fileAfter: string; previousCopy: string | null } | null = null): void {
    try {
      this.s.tx(() => {
        this.insertSync({
          id: syncId,
          connection_id: a.conn.id,
          project_id: a.project.id,
          at: this.s.now(),
          by_name: this.s.actor.name,
          outcome: 'failed',
          error: cause,
          file_name: basename(a.conn.file_path),
          file_before: a.fileSha,
          file_after: file?.fileAfter ?? null,
          previous_copy: file?.previousCopy ?? null,
          counts: JSON.stringify(a.public.counts),
          pending_conflicts: 0,
          details: JSON.stringify({ rows: a.public.rows, warnings: a.public.warnings }),
          decision_confirmation: null,
        });
        this.s.record({
          projectId: a.project.id,
          entityKind: CONNECTOR_SYNC_ENTITY,
          entityId: syncId,
          action: 'created',
          data: { ref: 'Connecteur', title: a.conn.label, summary: file
              ? `Synchronisation « ${a.conn.label} » échouée : Project OS inchangé, mais le fichier « ${basename(a.conn.file_path)} » ${file.previousCopy ? 'réécrit' : 'créé'} n’a pas pu être remis en état — ${cause}`
              : `Synchronisation « ${a.conn.label} » échouée, rien n’a été modifié : ${cause}`, connectionId: a.conn.id, error: cause },
          correlationId: syncId,
        });
      });
    } catch {
      /* la cause est rendue à l'appelant même si la trace n'a pas pu être écrite */
    }
  }

  /* ---------------------------------------------------------------------------------- Historique */

  private toSync(r: SyncRow): ConnectorSync {
    return {
      fileOutcome: fileOutcomeOf(r),
      id: r.id,
      connectionId: r.connection_id,
      projectId: r.project_id,
      at: r.at,
      by: r.by_name,
      outcome: r.outcome,
      error: r.error,
      fileName: r.file_name,
      fileBefore: r.file_before,
      fileAfter: r.file_after,
      previousCopy: r.previous_copy,
      counts: parseJson(r.counts, EMPTY_COUNTS),
      decisionConfirmation: parseJson(r.decision_confirmation ?? 'null', null),
    };
  }

  syncs(connectionId: string): ConnectorSync[] {
    this.row(connectionId);
    return this.s.db.all<SyncRow>('SELECT * FROM connector_syncs WHERE connection_id = ? ORDER BY at DESC, rowid DESC', connectionId).map((r) => this.toSync(r));
  }

  getSync(id: string): ConnectorSyncDetail {
    const r = this.s.db.get<SyncRow>('SELECT * FROM connector_syncs WHERE id = ?', id);
    if (!r) throw new PosError('NOT_FOUND', `Synchronisation introuvable : ${id}`);
    const details = parseJson<{ rows: ConnectorSyncRow[]; warnings: string[] }>(r.details, { rows: [], warnings: [] });
    return { ...this.toSync(r), rows: details.rows, warnings: details.warnings };
  }
}
