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
import { basename } from 'node:path';
import type { ReportsApi } from '../../../core/contracts/api';
import {
  reportParams,
  reportScopeSchema,
  reportSnapshotSchema,
  type LatestReport,
  type ProgressReport,
  type ProgressReportSummary,
  type ProjectWeather,
  type ReportBudgetTotals,
  type ReportContextValues,
  type ReportExport,
  type ReportSection,
  type ReportSnapshotItem,
  type WeatherLevel,
} from '../../../core/contracts/api/reports';
import type { Item, Project } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { buildCommunicationContext, standardCommunication, type CommunicationTemplate, type ContextRisk } from '../../../core/communications';
import { printedBy, printHtml } from '../../../core/documents/print-html';
import { documentXmlOf, minimalPackageParts } from '../../../core/documents/wordml-build';
import { computeCockpit } from '../../../core/domain/cockpit';
import { formatDateFr, toIsoDate } from '../../../core/domain/dates';
import { newId } from '../../../core/domain/ids';
import {
  baselineGapLines,
  budgetGapLine,
  buildReportSnapshot,
  readableSnapshot,
  renderedBlocks,
  reportContextValues,
  type ReportScope,
  reportDeckSlides,
  reportPrintDocument,
  reportRecordBytes,
  reportTooLargeMessage,
  REPORT_MAX_REPLICATED_BYTES,
  toLibraryBlocks,
  validateReportInput,
  WEATHER_DISPLAY,
} from '../../../core/reports';
import { buildDeck } from '../../../core/presentations/deck-build';
import type { BackendApp } from '../../app/backend-app';
import type { PrintPort } from '../../app/print-gate';
import { prepareExportTarget, writeExportFile, type ExportTarget } from '../../util/export-target';
import { ZipWriter } from '../../util/zip';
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

/**
 * Cliché stocké relu, avec la portée lue par son créateur (relance 1) : colonne `snapshot` = `{ scope, items }`. Ancienne
 * forme (tableau seul, points de la branche avant la relance 1) : portée inconnue, prise comme vide (rien de comparable,
 * côté prudent). Une ligne illisible (base abîmée) donne un cliché vide de portée vide, jamais une exception.
 * `scopeKnown` (COORD-FUITES-D268, relance 5, m5) : la portée a été gardée avec le cliché ; faux pour l'ancienne forme et pour une
 * ligne illisible — la portée vide est alors un repli prudent de la comparaison, pas un fait sur ce que lisait l'auteur.
 */
function storedSnapshot(r: Row): { items: ReportSnapshotItem[]; scope: ReportScope; scopeKnown: boolean } {
  try {
    const raw: unknown = JSON.parse(r.snapshot);
    if (Array.isArray(raw)) {
      const parsed = reportSnapshotSchema.safeParse(raw);
      return { items: parsed.success ? parsed.data : [], scope: [], scopeKnown: false };
    }
    const env = raw as { items?: unknown; scope?: unknown };
    const items = reportSnapshotSchema.safeParse(env.items);
    const scope = reportScopeSchema.safeParse(env.scope);
    return items.success && scope.success ? { items: items.data, scope: scope.data, scopeKnown: true } : { items: [], scope: [], scopeKnown: false };
  } catch {
    return { items: [], scope: [], scopeKnown: false };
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

/** Paquet OOXML en mémoire, parties dans l'ordre donné (types de contenu en tête), comme les autres paquets du produit. */
function packageBytes(parts: readonly { name: string; text: string }[]): Buffer {
  const w = ZipWriter.inMemory();
  for (const part of parts) w.add(part.name, Buffer.from(part.text, 'utf8'));
  w.finish();
  return w.bytes();
}

export class ReportService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly app: BackendApp,
    /** Port d'impression du module (étape 2 b, `report.exportPdf`) ; `UNSUPPORTED` hors de l'application de bureau. */
    private readonly print: PrintPort,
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
   * Totaux du budget gardés avec un point (cliché pris par son créateur, jamais recalculé) et ligne d'écart du budget : rendus
   * seulement à un compte qui lit **tout le projet** — « Lire le budget » et la liste des éléments accordés sur le projet sans
   * restriction (décisions à blanc), **et** chaque élément du projet, supprimés compris (`readsEachItem`). COORD-FUITES-D268,
   * relance 3, D9 (CH-189) : un lecteur partiel du budget y lisait les totaux du projet entier, lignes non lues comprises ;
   * relance 5, Bq2 (CH-206) : la capacité `items.list` ne prouve pas que le compte lit chaque élément (la liste peut lui rendre des éléments qu'il ne lit
   * pas un par un, constat D23) —
   * un lecteur de la seule ligne « Licences » qui avait cette capacité recevait encore ces totaux ; supprimés compris, comme le
   * coût prévu d'une référence (une ligne jamais lue puis supprimée reste dans le cliché). Limite : un compte qui lit chaque
   * ligne par des portées étroites (type, élément) sans la liste des éléments du projet ne les reçoit pas non plus (côté
   * prudent ; `finance.budget` lui rend le budget recalculé du jour).
   */
  private readsStoredBudget(projectId: string): boolean {
    return this.may('finance.budget', projectId) && this.may('items.list', projectId) && this.readsEachItem(projectId, true);
  }

  /**
   * Le compte de l'appel lit-il chaque élément du projet (supprimés compris si `withDeleted`) ? Décisions à blanc d'`items.get`,
   * sans trace : tout le projet sans condition (raccourci, aucune ligne relue), sinon élément par élément avec ses valeurs (une
   * règle de portée porte sur le titre, l'état ou les valeurs) — la décision d'un appel direct d'`items.get`, comme les aides
   * `reads.ts` des autres modules. Ligne illisible ou décision qui échoue : non (côté prudent). Mode individuel : oui.
   */
  private readsEachItem(projectId: string, withDeleted: boolean): boolean {
    try {
      const actor = this.s.actor;
      const operation = { kind: REPORT_DECISION, operationId: this.s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
      const ask = (target: { projectId: string; typeKey?: string; objectId?: string; subject?: { title: string; state: string | null; fields: Item['fields'] } }) =>
        this.s.checkServiceWrite({ operation, action: 'update', method: 'items.get', target }).allowed;
      if (ask({ projectId })) return true;
      const rows = this.s.db.all<{ id: string; type_key: string; title: string; state: string | null; fields: string | null }>(
        `SELECT id, type_key, title, state, fields FROM items WHERE project_id = ?${withDeleted ? '' : ' AND deleted_at IS NULL'}`,
        projectId,
      );
      return rows.every((r) => {
        const fields: unknown = r.fields === null ? {} : JSON.parse(r.fields);
        if (fields === null || typeof fields !== 'object' || Array.isArray(fields)) return false;
        return ask({ projectId, typeKey: r.type_key, objectId: r.id, subject: { title: r.title, state: r.state, fields: fields as Item['fields'] } });
      });
    } catch {
      return false;
    }
  }

  /**
   * Éléments que le compte de l'appel lit **maintenant** dans le projet : `items.list` sous ses droits (résultat filtré par le
   * contrôle d'accès). Lecture de tout le projet décidée à blanc ; sinon, les seuls types qu'il lit (`typeKeys`, décision à blanc
   * par type de la méthode du projet) ; sinon rien. Limite écrite : une lecture accordée seulement sous une règle (« @moi »)
   * ne permet pas `items.list` : aucun élément du cliché n'est alors rendu (côté prudent).
   * EQUIPE-DROITS, étape 1b (décision 2 de la coordination, D-274 ; annonce P-6, passage CH-277) : la capacité `items.list` sur le
   * projet ne prouve pas que le compte lit chaque élément, et la liste ne lui rend plus que ceux qu'il lit. La portée n'est donc
   * « tout le projet » (`null`) que s'il lit chaque élément vivant (`readsEachItem`) ; sinon ce sont les types des éléments
   * rendus (comme à la création d'un point) — jamais un résultat partiel présenté comme celui du projet entier.
   */
  private async readableItems(project: Project): Promise<{ items: Item[]; scope: ReportScope }> {
    if (this.may('items.list', project.id)) {
      const items = await this.app.call('items.list', { projectId: project.id });
      return { items, scope: this.readsEachItem(project.id, false) ? null : [...new Set(items.map((i) => i.typeKey))].sort() };
    }
    const typeKeys = this.s.projects
      .methodOf(project)
      .objectTypes.map((t) => t.key)
      .filter((k) => this.may('items.list', project.id, k));
    return { items: typeKeys.length > 0 ? await this.app.call('items.list', { projectId: project.id, typeKeys }) : [], scope: typeKeys };
  }

  private async readableIds(projectId: string): Promise<Set<string>> {
    const { items } = await this.readableItems(this.s.projects.get(projectId));
    return new Set(items.map((i) => i.id));
  }

  /** Écritures retenues par le journal de synchronisation : espace d'équipe dont un point est configuré (comme les références). */
  private isJournaled(): boolean {
    try {
      if (this.s.db.get<{ value: string }>(`SELECT value FROM access_settings WHERE key = 'team'`)?.value !== '1') return false;
      return !!this.s.db.get(`SELECT 1 AS x FROM sync_point WHERE id = 'point'`);
    } catch {
      return false;
    }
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
    // Référence : rendue seulement au lecteur qui lit les références (décision à blanc) ; totaux du budget : `readsStoredBudget`.
    return {
      ...toSummary(r),
      snapshot: readableSnapshot(storedSnapshot(r).items, readable),
      baselineId: this.may('baselines.list', r.project_id) ? r.baseline_id : null,
      budget: this.readsStoredBudget(r.project_id) ? storedBudget(r) : null,
    };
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

  /** Dernier point et ses valeurs de rapport, pour les seules sections demandées et permises (décision à blanc). */
  async latest(projectId: string, sections: readonly ReportSection[] = []): Promise<LatestReport | null> {
    const project = this.s.projects.get(projectId);
    const r = this.s.db.get<Row>(`SELECT * FROM progress_reports WHERE project_id = ? ${ORDER} LIMIT 1`, projectId);
    if (!r) return null;
    const reader = await this.readableItems(project);
    return { report: toSummary(r), context: await this.contextOf(project, r, sections, { ids: new Set(reader.items.map((i) => i.id)), scope: reader.scope }) };
  }

  /**
   * Dernière météo des projets demandés que le compte lit (portefeuille) : projet inconnu, illisible (décision à blanc de
   * `report.latest`, sans trace) ou sans point : absent, sans le dire. Ordre de la demande, sans doublon.
   */
  latestByProject(projectIds: readonly string[]): ProjectWeather[] {
    const out: ProjectWeather[] = [];
    for (const id of new Set(projectIds)) {
      if (!this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', id)) continue;
      if (!this.may('report.latest', id)) continue;
      const r = this.s.db.get<Row>(`SELECT * FROM progress_reports WHERE project_id = ? ${ORDER} LIMIT 1`, id);
      if (r) out.push({ projectId: id, reportId: r.id, reportDate: r.report_date, weather: r.weather });
    }
    return out;
  }

  /** Point qui précède celui-ci dans l'ordre des points (jour, puis création), ou `undefined` pour le premier. */
  private previousRow(r: Row): Row | undefined {
    return this.s.db.get<Row>(
      `SELECT * FROM progress_reports WHERE project_id = ? AND (report_date < ? OR (report_date = ? AND (created_at < ? OR (created_at = ? AND id < ?)))) ${ORDER} LIMIT 1`,
      r.project_id,
      r.report_date,
      r.report_date,
      r.created_at,
      r.created_at,
      r.id,
    );
  }

  /**
   * Valeurs du rapport d'un point : météo, « fait depuis » (deux clichés réduits aux éléments que le lecteur lit), écarts des
   * seules sections demandées **et** permises au lecteur (décision à blanc, sans trace) : dates à la référence du point
   * (`baselines.compare`, éléments lus seulement) et totaux du budget lus au jour du point.
   */
  private async contextOf(project: Project, r: Row, sections: readonly ReportSection[], reader: { ids: ReadonlySet<string>; scope: ReportScope }): Promise<ReportContextValues> {
    const readable = reader.ids;
    const prev = this.previousRow(r);
    let gaps: string[] | null = null;
    if (sections.includes('baseline') && r.baseline_id && this.may('baselines.compare', project.id)) {
      try {
        const c = await this.app.call('baselines.compare', { projectId: project.id, baselineId: r.baseline_id });
        gaps = [...(gaps ?? []), ...baselineGapLines(c, readable)];
      } catch {
        /* référence illisible ou disparue : section non lue */
      }
    }
    const budget = storedBudget(r);
    const cur = storedSnapshot(r);
    // COORD-FUITES-D268, relance 4 (m6) : point créé par un compte qui ne lisait pas tout le projet (portée gardée avec le cliché,
    // non nulle) — ses totaux sont ceux des lignes qu'il lisait ; la ligne le dit à l'écran et aux exports (un seul chemin).
    // Relance 5 (m5) : seulement si la portée est connue ; un point d'ancienne forme (portée inconnue) ne porte pas la mention.
    if (sections.includes('budget') && budget && this.readsStoredBudget(project.id)) gaps = [...(gaps ?? []), budgetGapLine(budget, r.report_date, cur.scopeKnown && cur.scope !== null)];
    const before = prev ? storedSnapshot(prev) : null;
    return reportContextValues({
      report: toSummary(r),
      snapshot: readableSnapshot(cur.items, readable),
      scope: cur.scope,
      previous: prev && before ? { reportDate: prev.report_date, snapshot: readableSnapshot(before.items, readable), scope: before.scope } : null,
      readerScope: reader.scope,
      gaps,
    });
  }

  /** Copie du projet du texte « Rapport d'avancement ou de comité » (la plus récente, non archivée) si le compte la lit ; sinon le texte fourni. */
  private async reportTemplate(projectId: string): Promise<CommunicationTemplate> {
    if (this.may('communications.list', projectId)) {
      try {
        const own = (await this.app.call('communications.list', { projectId })).find((c) => c.standardKey === 'rapport_comite');
        if (own) return { title: own.title, subject: own.subject, body: own.body };
      } catch {
        /* texte fourni */
      }
    }
    const std = standardCommunication('rapport_comite');
    if (!std) throw new PosError('NOT_FOUND', 'Le texte « Rapport d’avancement ou de comité » est introuvable.');
    return std;
  }

  /** Risques ouverts (`risks.register`, même lecture que l'écran « Communications »), si demandés et permis ; sinon `null`. */
  private async openRisks(projectId: string, sections: readonly ReportSection[]): Promise<ContextRisk[] | null> {
    if (!sections.includes('risks') || !this.may('risks.register', projectId)) return null;
    try {
      const reg = await this.app.call('risks.register', { projectId, scope: 'open' });
      if (!reg.configured) return null;
      return reg.rows.map((x) => ({ ref: x.ref, title: x.title, level: x.level?.label ?? null, score: x.score }));
    } catch {
      return null;
    }
  }

  /**
   * Contexte d'un rapport refait par le serveur (Word et diaporama, mêmes données) : tableau de bord (`computeCockpit`) sur les
   * éléments que le compte lit, point et point précédent, sections demandées et permises, risques ouverts si permis.
   */
  private async reportContext(projectId: string, reportId: string, sections: readonly ReportSection[]) {
    const r = this.row(reportId);
    if (r.project_id !== projectId) throw new PosError('NOT_FOUND', 'Ce point d’avancement n’existe pas dans ce projet.', { id: reportId });
    const project = this.s.projects.get(r.project_id);
    const { items, scope } = await this.readableItems(project);
    const readable = new Set(items.map((i) => i.id));
    const today = toIsoDate(new Date(this.s.now()));
    const cockpit = computeCockpit(this.s.projects.methodOf(project), items, today);
    const context = buildCommunicationContext({
      projectName: project.name,
      projectCode: project.code,
      phase: project.currentPhase,
      today,
      author: this.s.actor.name,
      cockpit,
      risks: await this.openRisks(project.id, sections),
      report: await this.contextOf(project, r, sections, { ids: readable, scope }),
    });
    return { r, project, cockpit, context };
  }

  private written(target: ExportTarget, bytes: Buffer, failure: string): ReportExport {
    const w = writeExportFile(target, bytes, failure);
    return { fileName: basename(w.path), written: { path: w.path, size: w.size, sha256: w.sha256, replaced: w.replaced } };
  }

  /**
   * Fichier Word du rapport d'un point. Destination contrôlée avant toute lecture (R-41) ; texte rendu par le moteur des
   * communications ; paquet par l'écrivain Word minimal du produit.
   */
  async exportWord(p: { projectId: string; reportId: string; targetPath: string; overwrite?: boolean | undefined; sections?: readonly ReportSection[] | undefined }): Promise<ReportExport> {
    const target = prepareExportTarget(p.targetPath, {
      workspaceDir: this.s.info.directory,
      overwrite: p.overwrite,
      what: 'Le rapport exporté',
      example: 'C:\\Users\\vous\\Documents\\rapport.docx',
      extension: '.docx',
    });
    const { project, context } = await this.reportContext(p.projectId, p.reportId, p.sections ?? []);
    const rendered = renderedBlocks(await this.reportTemplate(project.id), context);
    return this.written(target, packageBytes(minimalPackageParts(documentXmlOf(toLibraryBlocks(rendered.subject, rendered.blocks)))), 'Le rapport n’a pas pu être écrit à cet emplacement.');
  }

  /**
   * Diaporama de comité d'un point (étape 4) : mêmes données que le rapport, une diapositive par partie, paquet neutre de
   * l'écrivain de présentation du produit (aucun modèle, aucun repère). Destination R-41 ; jamais rangé dans l'espace.
   */
  async exportDeck(p: { projectId: string; reportId: string; targetPath: string; overwrite?: boolean | undefined; sections?: readonly ReportSection[] | undefined }): Promise<ReportExport> {
    const target = prepareExportTarget(p.targetPath, {
      workspaceDir: this.s.info.directory,
      overwrite: p.overwrite,
      what: 'Le diaporama exporté',
      example: 'C:\\Users\\vous\\Documents\\comite.pptx',
      extension: '.pptx',
    });
    const { r, project, cockpit, context } = await this.reportContext(p.projectId, p.reportId, p.sections ?? []);
    const projectLabel = project.code ? `${project.code} — ${project.name}` : project.name;
    const slides = reportDeckSlides({ projectLabel, reportDate: r.report_date, context, overdue: cockpit.overdue });
    return this.written(target, packageBytes(buildDeck(slides)), 'Le diaporama n’a pas pu être écrit à cet emplacement.');
  }

  /**
   * Rapport d'un point en PDF (étape 2 b) : destination R-41 contrôlée avant toute lecture ; même texte que le fichier Word
   * (`renderedBlocks`), document imprimable de la brique commune (`reportPrintDocument` puis `printHtml`), impression par le
   * port du module (A4 portrait), contrôle `%PDF-` avant l'écriture. Sans imprimeur : `UNSUPPORTED` (port). Rien dans l'espace.
   */
  async exportPdf(p: { projectId: string; reportId: string; targetPath: string; overwrite?: boolean | undefined; sections?: readonly ReportSection[] | undefined }): Promise<ReportExport> {
    const target = prepareExportTarget(p.targetPath, {
      workspaceDir: this.s.info.directory,
      overwrite: p.overwrite,
      what: 'Le rapport exporté',
      example: 'C:\\Users\\vous\\Documents\\rapport.pdf',
      extension: '.pdf',
    });
    const { project, context } = await this.reportContext(p.projectId, p.reportId, p.sections ?? []);
    const rendered = renderedBlocks(await this.reportTemplate(project.id), context);
    const doc = reportPrintDocument(rendered.subject, rendered.blocks, printedBy(new Date()));
    // Bornes du document imprimable (lignes, cellules, octets) contrôlées par `printHtml` avant tout appel au port.
    const pdf = Buffer.from(await this.print.htmlToPdf(printHtml(doc), { orientation: 'portrait', pageSize: 'A4' }));
    if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression du rapport n’a pas produit un PDF ; rien n’a été écrit.');
    return this.written(target, pdf, 'Le rapport n’a pas pu être écrit à cet emplacement.');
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
    const read = await this.readableItems(project);
    const items = read.items;
    // COORD-FUITES-D268, relance 5 (m1 de la relecture r4) : la portée gardée suit ce que l'auteur lit vraiment. La liste des
    // éléments accordée sur le projet ne prouve pas qu'il lit chaque élément vivant (la liste peut lui rendre des éléments qu'il ne lit
    // pas un par un, constat D23) : s'il ne les lit pas tous, la portée gardée est celle des types des éléments listés, jamais « tout le projet » — ses totaux du budget sont
    // alors dits « lignes que lisait l'auteur du point », et la comparaison avec un autre point est dite limitée.
    const scope: ReportScope = read.scope === null && !this.readsEachItem(project.id, false) ? [...new Set(items.map((i) => i.typeKey))].sort() : read.scope;
    const snap = buildReportSnapshot(this.s.projects.methodOf(project), items);
    if (!snap.ok) throw new PosError('VALIDATION', snap.message, [{ path: 'snapshot', message: snap.message }]);
    const baselineId = await this.latestBaselineId(project);
    const budget = await this.budgetTotals(project);
    const params = reportParams['report.record'].parse({ ...input.value, projectId: project.id, snapshot: snap.snapshot, snapshotScope: scope, baselineId, budget });
    // Appel imbriqué : l'opération de premier niveau reste celle de l'appelant ; seul un geste direct se journalise ici.
    if (this.s.callInfo().depth === 0) {
      if (this.isJournaled()) {
        const bytes = reportRecordBytes(params);
        if (bytes > REPORT_MAX_REPLICATED_BYTES) throw new PosError('VALIDATION', reportTooLargeMessage(bytes), { bytes });
      }
      this.s.journalUnder('report.record', params);
    }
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
    const bytes = reportRecordBytes(params);
    if (bytes > REPORT_MAX_REPLICATED_BYTES) throw new PosError('VALIDATION', reportTooLargeMessage(bytes), { bytes });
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
        JSON.stringify({ scope: p.snapshotScope, items: p.snapshot }),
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
        action: 'created',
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
        action: 'updated',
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
        action: 'deleted',
        data: { ref: REF, title: formatDateFr(before.report_date), summary: `Point d’avancement du ${formatDateFr(before.report_date)} supprimé` },
      });
      return { removed: true as const };
    });
  }
}
