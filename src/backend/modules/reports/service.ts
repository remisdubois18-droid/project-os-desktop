/**
 * Service des points d'avancement (BAO-7, UC-15). Un point = un jour, une météo **choisie par une personne**, un commentaire
 * et un cliché du projet pris **par le serveur** à la création (`items.list` lu sous les droits du compte, `ctx.app.call`).
 *
 * Réplication : `report.create` se journalise sous la méthode interne `report.record` (cliché, référence et totaux du budget
 * compris) **avant** toute transaction ; les autres postes écrivent le cliché reçu, revalidé, sans le recalculer. Identifiant
 * créé par `session.newEntityId()` (imposé au rejeu). `report.update` ne change que la météo et le commentaire, sous la règle de
 * révision commune (`rev` lue, sinon `CONFLICT`) ; le cliché ne change jamais.
 *
 * Lectures : le cliché n'est rendu que pour les éléments que le **lecteur** lit maintenant (`items.list` sous ses droits). Toute
 * lecture facultative est d'abord décidée **à blanc** (sans trace au Journal) : jamais un appel « pour voir ».
 *
 * Historique (leçon L1) : le résumé ne porte que la date et le mot de la météo, jamais le commentaire saisi.
 */
import type { ReportsApi } from '../../../core/contracts/api';
import {
  reportParams,
  reportSnapshotSchema,
  type LatestReport,
  type ProgressReport,
  type ProgressReportSummary,
  type ReportBudgetTotals,
  type ReportSnapshotItem,
  type WeatherLevel,
} from '../../../core/contracts/api/reports';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { formatDateFr } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import { buildReportSnapshot, readableSnapshot, validateReportInput, WEATHER_DISPLAY } from '../../../core/reports';
import type { BackendApp } from '../../app/backend-app';
import type { ServiceOperationKind } from '../../workspace/call-context';
import type { WorkspaceSession } from '../../workspace/session';

type RecordParams = ReportsApi['report.record']['parsed'];

/** Nature des décisions à blanc de ce module (lecture seule ; message jamais rendu). */
const REPORT_DECISION = 'report' as string as ServiceOperationKind;
const ENTITY = 'report';
const REF = 'Point d’avancement';

interface Row {
  id: string;
  project_id: string;
  report_date: string;
  weather: WeatherLevel;
  weather_note: string;
  snapshot: string;
  baseline_id: string | null;
  budget: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  rev: number;
}

const toSummary = (r: Row): ProgressReportSummary => ({
  id: r.id,
  projectId: r.project_id,
  reportDate: r.report_date,
  weather: r.weather,
  weatherNote: r.weather_note,
  createdAt: r.created_at,
  createdBy: r.created_by,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
  rev: Number(r.rev),
});

/** Cliché stocké relu : une ligne illisible (base abîmée) donne un cliché vide, jamais une exception. */
function storedSnapshot(r: Row): ReportSnapshotItem[] {
  try {
    const parsed = reportSnapshotSchema.safeParse(JSON.parse(r.snapshot));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

function storedBudget(r: Row): ReportBudgetTotals | null {
  if (r.budget === null) return null;
  try {
    const parsed = reportParams['report.record'].shape.budget.safeParse(JSON.parse(r.budget));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

const ORDER = 'ORDER BY report_date DESC, created_at DESC, id DESC';

export class ReportService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly app: BackendApp,
  ) {}

  /* ------------------------------------------------------------------ décisions à blanc */

  /** Le compte de l'appel a-t-il cette lecture sur le projet (ou sur ce type) ? Décision à blanc, sans trace ; échec : non. */
  private may(method: string, projectId: string, typeKey?: string): boolean {
    try {
      const actor = this.s.actor;
      const operation = { kind: REPORT_DECISION, operationId: this.s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
      return this.s.checkServiceWrite({ operation, action: 'update', method, target: typeKey ? { projectId, typeKey } : { projectId } }).allowed;
    } catch {
      return false;
    }
  }

  /**
   * Éléments que le compte de l'appel lit **maintenant** dans le projet : `items.list` sous ses droits (résultat filtré par le
   * contrôle d'accès). Lecture de tout le projet décidée à blanc ; sinon, les seuls types qu'il lit (`typeKeys`, décision à blanc
   * par type de la méthode du projet) ; sinon rien. Limite écrite : une lecture accordée seulement sous une règle (« @moi »)
   * ne permet pas `items.list` : aucun élément du cliché n'est alors rendu (côté prudent).
   */
  private async readableItems(project: Project): Promise<Item[]> {
    if (this.may('items.list', project.id)) return this.app.call('items.list', { projectId: project.id });
    const typeKeys = this.s.projects
      .methodOf(project)
      .objectTypes.map((t) => t.key)
      .filter((k) => this.may('items.list', project.id, k));
    return typeKeys.length > 0 ? this.app.call('items.list', { projectId: project.id, typeKeys }) : [];
  }

  private async readableIds(projectId: string): Promise<Set<string>> {
    const items = await this.readableItems(this.s.projects.get(projectId));
    return new Set(items.map((i) => i.id));
  }

  /* ------------------------------------------------------------------ lignes */

  private row(id: string): Row {
    const row = this.s.db.get<Row>('SELECT * FROM progress_reports WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce point d’avancement n’existe pas (il a peut-être été supprimé).', { id });
    return row;
  }

  private rows(projectId: string): Row[] {
    return this.s.db.all<Row>(`SELECT * FROM progress_reports WHERE project_id = ? ${ORDER}`, projectId);
  }

  private async full(r: Row): Promise<ProgressReport> {
    const readable = await this.readableIds(r.project_id);
    return { ...toSummary(r), snapshot: readableSnapshot(storedSnapshot(r), readable), baselineId: r.baseline_id, budget: storedBudget(r) };
  }

  /* ------------------------------------------------------------------ lectures */

  list(projectId: string): ProgressReportSummary[] {
    this.s.projects.get(projectId);
    return this.rows(projectId).map(toSummary);
  }

  async get(id: string): Promise<ProgressReport> {
    const r = this.row(id);
    this.s.projects.get(r.project_id);
    return this.full(r);
  }

  latest(projectId: string): LatestReport | null {
    this.s.projects.get(projectId);
    const r = this.s.db.get<Row>(`SELECT * FROM progress_reports WHERE project_id = ? ${ORDER} LIMIT 1`, projectId);
    return r ? { report: toSummary(r) } : null;
  }

  /* ------------------------------------------------------------------ écritures */

  /**
   * Nouveau point. Ordre : contrôles (projet modifiable, saisie), lectures sous les droits du compte (éléments, dernière
   * référence et totaux du budget s'il les lit), cliché, journalisation sous `report.record`, puis écriture par le même chemin
   * que le rejeu.
   */
  async create(p: { projectId: string; reportDate: string; weather: WeatherLevel; weatherNote: string }): Promise<ProgressReport> {
    const project = this.s.projects.get(p.projectId);
    this.s.projects.assertWritable(project);
    const input = validateReportInput(p);
    if (!input.ok) throw new PosError('VALIDATION', input.message, [{ path: input.field, message: input.message }]);
    const items = await this.readableItems(project);
    const snap = buildReportSnapshot(this.s.projects.methodOf(project), items);
    if (!snap.ok) throw new PosError('VALIDATION', snap.message, [{ path: 'snapshot', message: snap.message }]);
    const baselineId = await this.latestBaselineId(project);
    const budget = await this.budgetTotals(project);
    const params = reportParams['report.record'].parse({ ...input.value, projectId: project.id, snapshot: snap.snapshot, baselineId, budget });
    // Appel imbriqué : l'opération de premier niveau reste celle de l'appelant ; seul un geste direct se journalise ici.
    if (this.s.callInfo().depth === 0) this.s.journalUnder('report.record', params);
    const id = this.apply(params);
    return { ...toSummary(this.row(id)), snapshot: params.snapshot, baselineId: params.baselineId, budget: params.budget };
  }

  /** Dernière référence du projet, si le compte lit les références ; sinon `null`. */
  private async latestBaselineId(project: Project): Promise<string | null> {
    if (!this.may('baselines.list', project.id)) return null;
    try {
      const list = await this.app.call('baselines.list', { projectId: project.id });
      const last = [...list].sort((a, b) => b.number - a.number)[0];
      return last ? last.id : null;
    } catch {
      return null;
    }
  }

  /** Totaux prévu, engagé, réalisé du budget (`finance.budget`, aucun calcul nouveau), si configuré et lu ; sinon `null`. */
  private async budgetTotals(project: Project): Promise<ReportBudgetTotals | null> {
    if (!this.may('finance.budget', project.id)) return null;
    try {
      const b = await this.app.call('finance.budget', { projectId: project.id });
      if (!b.configured) return null;
      return { currency: b.currency, planned: b.totals.planned, committed: b.totals.committed, actual: b.totals.actual };
    } catch {
      return null;
    }
  }

  /**
   * Rejeu d'un point reçu d'un autre poste (`report.record`, jamais appelée directement : garde du dispatcher). Le cliché est
   * une entrée non fiable : schéma et borne revalidés (le dispatcher l'a déjà fait ; une seconde fois ici, sans frais).
   */
  record(p: RecordParams): { id: string } {
    const params = reportParams['report.record'].parse(p);
    return { id: this.apply(params) };
  }

  /** Chemin unique d'écriture d'un point (geste local et rejeu). Heure et auteur sont ceux de l'opération. */
  private apply(p: RecordParams): string {
    return this.s.tx(() => {
      const project = this.s.projects.get(p.projectId);
      this.s.projects.assertWritable(project);
      const id = this.s.newEntityId();
      const now = this.s.now();
      const actor = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO progress_reports (id, project_id, report_date, weather, weather_note, snapshot, baseline_id, budget, created_at, created_by, updated_at, updated_by, rev)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        id,
        project.id,
        p.reportDate,
        p.weather,
        p.weatherNote,
        JSON.stringify(p.snapshot),
        p.baselineId,
        p.budget === null ? null : JSON.stringify(p.budget),
        now,
        actor,
        now,
        actor,
      );
      this.s.record({
        projectId: project.id,
        entityKind: ENTITY,
        entityId: id,
        action: 'report.created',
        data: { ref: REF, title: formatDateFr(p.reportDate), summary: `Point d’avancement du ${formatDateFr(p.reportDate)} : météo « ${WEATHER_DISPLAY[p.weather].label} »` },
      });
      return id;
    });
  }

  /** Change la météo et le commentaire (jamais le cliché) ; `rev` lue, sinon `CONFLICT` (règle de révision commune). */
  update(id: string, weather: WeatherLevel, weatherNote: string, rev: number): ProgressReportSummary {
    return this.s.tx(() => {
      const before = this.row(id);
      this.s.projects.assertWritable(this.s.projects.get(before.project_id));
      const input = validateReportInput({ reportDate: before.report_date, weather, weatherNote });
      if (!input.ok) throw new PosError('VALIDATION', input.message, [{ path: input.field, message: input.message }]);
      if (rev !== Number(before.rev)) {
        throw new PosError('CONFLICT', 'Ce point d’avancement a été modifié entre-temps : rechargez-le avant d’enregistrer.', { currentRev: Number(before.rev) });
      }
      const after = input.value;
      const changes = [
        ...(before.weather !== after.weather ? [{ field: 'weather', before: before.weather, after: after.weather }] : []),
        ...(before.weather_note !== after.weatherNote ? [{ field: 'weatherNote', before: before.weather_note, after: after.weatherNote }] : []),
      ];
      if (changes.length === 0) return toSummary(before);
      this.s.db.run(
        'UPDATE progress_reports SET weather = ?, weather_note = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
        after.weather,
        after.weatherNote,
        this.s.now(),
        this.s.actor.name,
        id,
      );
      this.s.record({
        projectId: before.project_id,
        entityKind: ENTITY,
        entityId: id,
        action: 'report.updated',
        changes,
        data: { ref: REF, title: formatDateFr(before.report_date), summary: `Point d’avancement du ${formatDateFr(before.report_date)} : météo « ${WEATHER_DISPLAY[after.weather].label} »` },
      });
      return toSummary(this.row(id));
    });
  }

  remove(id: string): { removed: true } {
    return this.s.tx(() => {
      const before = this.row(id);
      this.s.projects.assertWritable(this.s.projects.get(before.project_id));
      this.s.db.run('DELETE FROM progress_reports WHERE id = ?', id);
      this.s.record({
        projectId: before.project_id,
        entityKind: ENTITY,
        entityId: id,
        action: 'report.removed',
        data: { ref: REF, title: formatDateFr(before.report_date), summary: `Point d’avancement du ${formatDateFr(before.report_date)} supprimé` },
      });
      return { removed: true as const };
    });
  }
}
