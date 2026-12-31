/**
 * Service des points d’avancement (UC-15). Le serveur prend le cliché et fige les valeurs du rapport à la création (D-288).
 * Le rapport d’un point ne lit rien du jour ; un point sans valeurs figées est dit « historique incomplet ».
 * Météo et commentaire changent sous la règle de révision ; l’annexe (éditions, pièces ajoutées) est en ajout seul.
 */
import { basename } from 'node:path';
import {
  reportFrozenSchema,
  reportRecordSchema,
  type ReportRecordParams,
  reportScopeSchema,
  reportSnapshotSchema,
  type LatestReport,
  type ReportFrozen,
  type ReportFrozenGaps,
  type ReportFrozenRisk,
  reportAnnexSchema,
  reportDeckOptionsSchema,
  type ProgressReport,
  type ProgressReportSummary,
  type ReportAnnex,
  type ReportEdition,
  type ProjectWeather,
  type ReportBudgetTotals,
  type ReportContextValues,
  type ReportExport,
  type ReportSection,
  type ReportSnapshotItem,
  type WeatherLevel,
} from '../../../core/contracts/api/reports';
import { REPORT_EDITIONS_MAX, REPORT_PIECES_MAX, REPORT_SECTIONS, type CommitteeIndicators, type ReportDeckOptions, type ReportFrozenPiece } from '../../../core/contracts/api/reports';
import { whiteboardImageBytes } from '../../../core/diagrams/whiteboard-image';
import type { Item, Project } from '../../../core/contracts/entities';
import { computeProgressMeasures, type ProgressMeasures } from '../../../core/domain/cockpit';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { PosError } from '../../../core/contracts/errors';
import { lateUnitOf } from '../../../core/ui/layout';
import { contextRisk, REPORT_STANDARD_KEY, reportStandardCopy, standardCommunication, type CommunicationTemplate } from '../../../core/communications';
import { printedBy, printHtml } from '../../../core/documents/print-html';
import { documentXmlOf, minimalPackageParts } from '../../../core/documents/wordml-build';
import { formatDateFr } from '../../../core/domain/dates';
import { calendarsForProject } from '../../../core/domain/workcal-lent';
import { calendarFor } from '../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../core/domain/workdays';
import {
  AUTHOR_PARTIAL_SCOPE,
  budgetGapLine,
  buildReportFrozen,
  buildReportSnapshot,
  frozenBaselineGaps,
  gapLinesOf,
  HISTORY_INCOMPLETE,
  pointAnnexBlocks,
  pointCommunicationContext,
  pointDeckInput,
  pointIndicators,
  readableAnnex,
  readableFrozen,
  readableSnapshot,
  renderedBlocks,
  reportContextValues,
  type ReportScope,
  reportDeckSlides,
  reportPrintDocument,
  toLibraryBlocks,
  validateReportInput,
  WEATHER_DISPLAY,
} from '../../../core/reports';
import { buildDeckParts, type DeckMediaPart, type DeckPart } from '../../../core/presentations/deck-build';
import { pointMilestones, type ReportDeckImage, type ReportDeckInput } from '../../../core/reports/deck';
import { editionsOutOfProgress } from '../../../core/reports/edition-progress';
import { awaitedSentence } from '../../../core/domain/team-files';
import type { BackendApp } from '../../app/backend-app';
import type { PrintPort } from '../../app/print-gate';
import { prepareExportTarget, writeExportFile, type ExportTarget } from '../../util/export-target';
import { ZipWriter } from '../../util/zip';
import { meetingHoursOf } from '../../workspace/meeting-hours';
import type { WorkspaceSession } from '../../workspace/session';
import { scrubPurgedJson, type TrashEntry } from '../../../core/trash';
import { markAiFile } from '../../workspace/ai-mark';
import type { PurgeOwned } from '../types';
import { charterDeck, charterPrint } from '../documents/charter';

type RecordParams = ReportRecordParams;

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
  /** Tranche l3-4b : annexe JSON (éditions diffusées, pièces ajoutées), ou `NULL`. */
  annex: string | null;
  /** Tranche b3-editeur : choix du diaporama gardés avec le point (JSON), ou `NULL`. */
  deck: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  rev: number;
  /** D-326 : point en corbeille (date, auteur), ou `NULL`. */
  deleted_at?: string | null;
  deleted_by?: string | null;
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
  // Tranche l3-1 (L3.8-h) : présent seulement quand l'historique du point est incomplet.
  ...(historyComplete(r) ? {} : { historyIncomplete: true as const }),
});

/**
 * Historique du point complet (tranche l3-1, L3.8-h) : portée du cliché connue **et** valeurs du rapport figées, lisibles. Lecture
 * sans les éléments du cliché (listes) ; une ligne illisible est incomplète (côté prudent).
 */
function historyComplete(r: Row): boolean {
  try {
    const raw: unknown = JSON.parse(r.snapshot);
    if (Array.isArray(raw) || typeof raw !== 'object' || raw === null) return false;
    const env = raw as { scope?: unknown; frozen?: unknown };
    return reportScopeSchema.safeParse(env.scope).success && env.frozen !== undefined && reportFrozenSchema.safeParse(env.frozen).success;
  } catch {
    return false;
  }
}

/**
 * Cliché stocké relu, avec la portée lue par son créateur (relance 1) : colonne `snapshot` = `{ scope, items }`. Ancienne
 * forme (tableau seul, points de la branche avant la relance 1) : portée inconnue, prise comme vide (rien de comparable,
 * côté prudent). Une ligne illisible (base abîmée) donne un cliché vide de portée vide, jamais une exception.
 * `scopeKnown` (COORD-FUITES-D268, relance 5, m5) : la portée a été gardée avec le cliché ; faux pour l'ancienne forme et pour une
 * ligne illisible — la portée vide est alors un repli prudent de la comparaison, pas un fait sur ce que lisait l'auteur.
 */
function storedSnapshot(r: Row): { items: ReportSnapshotItem[]; scope: ReportScope; scopeKnown: boolean; frozen: ReportFrozen | null } {
  try {
    const raw: unknown = JSON.parse(r.snapshot);
    if (Array.isArray(raw)) {
      const parsed = reportSnapshotSchema.safeParse(raw);
      return { items: parsed.success ? parsed.data : [], scope: [], scopeKnown: false, frozen: null };
    }
    const env = raw as { items?: unknown; scope?: unknown; frozen?: unknown };
    const items = reportSnapshotSchema.safeParse(env.items);
    const scope = reportScopeSchema.safeParse(env.scope);
    if (!items.success || !scope.success) return { items: [], scope: [], scopeKnown: false, frozen: null };
    // Tranche l3-1 : valeurs figées gardées avec le cliché ; absentes ou illisibles : `null` (historique incomplet), jamais refaites.
    const frozen = env.frozen === undefined ? null : reportFrozenSchema.safeParse(env.frozen);
    return { items: items.data, scope: scope.data, scopeKnown: true, frozen: frozen?.success ? frozen.data : null };
  } catch {
    return { items: [], scope: [], scopeKnown: false, frozen: null };
  }
}

function storedBudget(r: Row): ReportBudgetTotals | null {
  if (r.budget === null) return null;
  try {
    const parsed = reportRecordSchema.shape.budget.safeParse(JSON.parse(r.budget));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Annexe gardée d'un point (tranche l3-4b) : `null` sans annexe ; une ligne illisible (base abîmée) donne aussi `null`, jamais une
 * exception (côté prudent : rien n'est affirmé du point).
 */
function storedAnnex(r: Pick<Row, 'annex'>): ReportAnnex | null {
  if (r.annex === null || r.annex === undefined) return null;
  try {
    const parsed = reportAnnexSchema.safeParse(JSON.parse(r.annex));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Choix du diaporama gardés avec un point (tranche b3-editeur) : `null` sans choix ; une ligne illisible (base abîmée) donne aussi
 * `null` (le diaporama d'avant), jamais une exception.
 */
function storedDeck(r: Pick<Row, 'deck'>): ReportDeckOptions | null {
  if (r.deck === null || r.deck === undefined) return null;
  try {
    const parsed = reportDeckOptionsSchema.unwrap().safeParse(JSON.parse(r.deck));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Le point a-t-il été diffusé en diaporama (édition `.pptx` dans son annexe) ? Ses choix sont alors ceux de cette diffusion. */
const deckDiffused = (r: Pick<Row, 'annex'>) => (storedAnnex(r)?.editions ?? []).some((e) => /\.pptx$/i.test(e.fileName));

/** Choix gardés dans leur forme canonique (même JSON pour les mêmes choix). */
const deckJson = (d: ReportDeckOptions | null) => (d === null ? null : JSON.stringify(reportDeckOptionsSchema.unwrap().parse(d)));

const ORDER = 'ORDER BY report_date DESC, created_at DESC, id DESC';
/** Colonnes d'une liste de points : toutes sauf les choix du diaporama (`deck`, rendue `NULL`). */
const LIST_COLUMNS = 'id, project_id, report_date, weather, weather_note, snapshot, baseline_id, budget, annex, NULL AS deck, created_at, created_by, updated_at, updated_by, rev';

/**
 * Documents des éditions diffusées de tous les points du projet ; une annexe illisible n’en donne aucun.
 * Lecture unique : création d’un point et port de session des éditions (`core/reports/edition-port.ts`).
 */
export function editionDocumentIdsOf(s: WorkspaceSession, projectId: string): string[] {
  // Relecture (constat 2) : seule la colonne `annex` des points qui en ont une est lue (ni cliché ni budget), dans l'ordre des points.
  const rows = s.db.all<Pick<Row, 'annex'>>(`SELECT annex FROM progress_reports WHERE project_id = ? AND annex IS NOT NULL AND deleted_at IS NULL ${ORDER}`, projectId);
  return rows.flatMap((r) => storedAnnex(r)?.editions.map((e) => e.documentId) ?? []);
}

/**
 * Paquet OOXML en mémoire, parties dans l'ordre donné (types de contenu en tête), comme les autres paquets du produit. Tranche
 * b3-notes : une partie binaire (image du diaporama, `ppt/media/`) est écrite telle quelle.
 */
function packageBytes(parts: readonly (DeckPart | DeckMediaPart)[]): Buffer {
  const w = ZipWriter.inMemory();
  for (const part of parts) w.add(part.name, 'bytes' in part ? Buffer.from(part.bytes) : Buffer.from(part.text, 'utf8'));
  w.finish();
  return w.bytes();
}

/**
 * Choix du diaporama (tranche b3-notes) en entrées de `reportDeckSlides` : notes par diapositive, provenance, frise, images
 * décodées (base64 canonique, règle du tableau blanc). Une image illisible est refusée nommée, avant toute écriture.
 */
function deckChoices(deck: ReportDeckOptions | undefined, milestones: () => ReportDeckInput['milestones']): Pick<ReportDeckInput, 'speakerNotes' | 'notes' | 'milestones' | 'images'> {
  if (!deck) return {};
  const images = (deck.images ?? []).map((i): ReportDeckImage => {
    const read = whiteboardImageBytes(i.data);
    if (!read.ok) throw new PosError('VALIDATION', `Image de la diapositive « ${i.title} » refusée : ${read.problem} Rien n’a été produit.`, { reason: 'deck_image' });
    return { after: i.after, title: i.title, alt: i.alt, caption: i.caption, image: read.bytes };
  });
  return {
    speakerNotes: deck.provenanceNotes === true,
    notes: Object.fromEntries((deck.notes ?? []).map((n) => [n.slide, n.text])),
    milestones: deck.milestones ? milestones() : undefined,
    images,
  };
}

export class ReportService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly app: BackendApp,
    /** Port d'impression du module (étape 2 b, `report.exportPdf`) ; `UNSUPPORTED` hors de l'application de bureau. */
    private readonly print: PrintPort,
  ) {}

  /* ------------------------------------------------------------------ lectures des éléments */

  /** Éléments du projet hors corbeille, lus en base : une fiche qui ne se lit plus existe toujours, un point déjà enregistré la garde. */
  private liveIds(projectId: string): Set<string> {
    return new Set(this.s.db.all<{ id: string }>('SELECT id FROM items WHERE project_id = ? AND deleted_at IS NULL', projectId).map((r) => r.id));
  }

  /* ------------------------------------------------------------------ lignes */

  private row(id: string, opts: { deleted?: boolean } = {}): Row {
    const row = this.s.db.get<Row>(`SELECT * FROM progress_reports WHERE id = ? AND deleted_at IS ${opts.deleted ? 'NOT NULL' : 'NULL'}`, id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce point d’avancement n’existe pas (il a peut-être été supprimé).', { id });
    return row;
  }

  private rows(projectId: string): Row[] {
    // Tranche b3-editeur : les choix du diaporama (images comprises, plusieurs Mio) ne sont lus que pour un point (`row`), jamais en liste.
    return this.s.db.all<Row>(`SELECT ${LIST_COLUMNS} FROM progress_reports WHERE project_id = ? AND deleted_at IS NULL ${ORDER}`, projectId);
  }

  private async full(r: Row): Promise<ProgressReport> {
    const readable = this.liveIds(r.project_id);
    return {
      ...toSummary(r),
      snapshot: readableSnapshot(storedSnapshot(r).items, readable),
      baselineId: r.baseline_id,
      budget: storedBudget(r),
      ...(await this.pointValues(r, readable)),
      ...this.annexOf(r, readable),
      // Tranche b3-editeur : choix du diaporama gardés, et figés par une diffusion en diaporama.
      ...this.deckOf(r),
      ...(deckDiffused(r) ? { deckFrozen: true as const } : {}),
    };
  }

  /** Annexe du point, nombre de documents supprimés compris ; aucune clé pour un point sans annexe. */
  private annexOf(r: Row, readable: ReadonlySet<string>): { annex?: ReportAnnex } {
    const stored = storedAnnex(r);
    return stored ? { annex: readableAnnex(stored, readable) } : {};
  }

  /** Choix du diaporama gardés avec le point. */
  private deckOf(r: Row): { deck?: ReportDeckOptions } {
    const deck = storedDeck(r);
    return deck ? { deck } : {};
  }

  /** Valeurs figées du point et ses valeurs de rapport, toutes sections comprises : l’onglet « Communications » les reprend. */
  private async pointValues(
    r: Row,
    readable: ReadonlySet<string>,
  ): Promise<{ frozen: ReportFrozen | null; context: ReportContextValues; indicators: CommitteeIndicators | null }> {
    const frozen = this.frozenFor(r, readable, REPORT_SECTIONS);
    // Tranche l3-4 (L3.7-b, S31) : indicateurs de comité du point, photographie au jour du point.
    const indicators = pointIndicators(frozen, readableSnapshot(storedSnapshot(r).items, readable));
    return { frozen, context: this.contextOf(r, REPORT_SECTIONS, readable), indicators };
  }

  /** Valeurs figées du point pour les sections demandées ; `null` : historique incomplet. */
  private frozenFor(r: Row, readable: ReadonlySet<string>, sections: readonly ReportSection[]): ReportFrozen | null {
    const stored = storedSnapshot(r);
    if (!stored.frozen || !stored.scopeKnown) return null;
    return readableFrozen(stored.frozen, readable, { risks: sections.includes('risks'), baseline: sections.includes('baseline') }, stored.items);
  }

  /* ------------------------------------------------------------------ lectures */

  /** Points du projet, chacun avec les documents de ses éditions diffusées (`editionDocumentIds`), à retirer de l’avancement du jour. */
  async list(projectId: string): Promise<ProgressReportSummary[]> {
    this.s.projects.get(projectId);
    const rows = this.rows(projectId);
    const annexes = rows.map(storedAnnex);
    if (!annexes.some((a) => a && a.editions.length > 0)) return rows.map(toSummary);
    return rows.map((r, i) => {
      const a = annexes[i];
      const ids = a ? [...new Set(a.editions.map((e) => e.documentId))] : [];
      return ids.length > 0 ? { ...toSummary(r), editionDocumentIds: ids } : toSummary(r);
    });
  }

  async get(id: string): Promise<ProgressReport> {
    const r = this.row(id);
    this.s.projects.get(r.project_id);
    return this.full(r);
  }

  /** Dernier point et ses valeurs de rapport, pour les seules sections demandées. */
  async latest(projectId: string, sections: readonly ReportSection[] = []): Promise<LatestReport | null> {
    this.s.projects.get(projectId);
    const r = this.s.db.get<Row>(`SELECT * FROM progress_reports WHERE project_id = ? AND deleted_at IS NULL ${ORDER} LIMIT 1`, projectId);
    if (!r) return null;
    return { report: toSummary(r), context: this.contextOf(r, sections, this.liveIds(projectId)) };
  }

  /**
   * Dernière météo des projets demandés (portefeuille) : projet inconnu ou sans point : absent, sans le dire. Ordre de la demande, sans doublon.
   */
  latestByProject(projectIds: readonly string[]): ProjectWeather[] {
    const out: ProjectWeather[] = [];
    for (const id of new Set(projectIds)) {
      if (!this.s.db.get('SELECT 1 AS x FROM projects WHERE id = ?', id)) continue;
      const r = this.s.db.get<Row>(`SELECT * FROM progress_reports WHERE project_id = ? AND deleted_at IS NULL ${ORDER} LIMIT 1`, id);
      if (r) out.push({ projectId: id, reportId: r.id, reportDate: r.report_date, weather: r.weather });
    }
    return out;
  }

  /** Point qui précède celui-ci dans l'ordre des points (jour, puis création), ou `undefined` pour le premier. */
  private previousRow(r: Row): Row | undefined {
    return this.s.db.get<Row>(
      `SELECT * FROM progress_reports WHERE project_id = ? AND deleted_at IS NULL AND (report_date < ? OR (report_date = ? AND (created_at < ? OR (created_at = ? AND id < ?)))) ${ORDER} LIMIT 1`,
      r.project_id,
      r.report_date,
      r.report_date,
      r.created_at,
      r.created_at,
      r.id,
    );
  }

  /**
   * Valeurs du rapport d’un point : météo, « fait depuis », écarts des sections demandées, figés au jour du point.
   * Point sans valeurs figées : aucun écart recalculé au jour même ; la mention « historique incomplet » suit les écarts gardés.
   */
  private contextOf(r: Row, sections: readonly ReportSection[], readable: ReadonlySet<string>): ReportContextValues {
    const prev = this.previousRow(r);
    const cur = storedSnapshot(r);
    const complete = cur.scopeKnown && cur.frozen !== null;
    let gaps: string[] | null = null;
    if (sections.includes('baseline') && complete && cur.frozen!.baselineGaps) {
      gaps = gapLinesOf(cur.frozen!.baselineGaps, readable);
    }
    const budget = storedBudget(r);
    // Point ancien pris par une personne qui ne lisait pas tout le projet (portée gardée, non nulle) : la ligne du budget le dit.
    if (sections.includes('budget') && budget) gaps = [...(gaps ?? []), budgetGapLine(budget, r.report_date, cur.scopeKnown && cur.scope !== null)];
    if (!complete) gaps = [...(gaps ?? []), HISTORY_INCOMPLETE];
    else if (cur.frozen!.incompleteParts.length > 0) gaps = [...(gaps ?? []), AUTHOR_PARTIAL_SCOPE];
    const before = prev ? storedSnapshot(prev) : null;
    const here = new Set(cur.items.map((i) => i.id));
    return reportContextValues({
      report: toSummary(r),
      snapshot: readableSnapshot(cur.items, readable),
      scope: cur.scope,
      previous: prev && before ? { reportDate: prev.report_date, snapshot: readableSnapshot(before.items, readable), scope: before.scope, gone: before.items.filter((i) => !here.has(i.id)) } : null,
      gaps,
    });
  }

  /**
   * Calendrier de l’équipe pour ce projet, comme l’onglet « Références ». Non lu (copie prêtée illisible, échec) : `null`,
   * les écarts restent en jours du calendrier et c’est dit.
   */
  private async teamCalendar(projectId: string): Promise<WorkCalendar | null> {
    try {
      return calendarFor(null, calendarsForProject(await this.app.call('workcal.get'), projectId)).calendar;
    } catch {
      return null;
    }
  }

  /** Copie du projet du texte « Rapport d'avancement ou de comité » (la plus récente, non archivée) ; sinon le texte fourni. */
  private async reportTemplate(projectId: string): Promise<CommunicationTemplate> {
    try {
      const own = reportStandardCopy(await this.app.call('communications.list', { projectId }));
      if (own) return { title: own.title, subject: own.subject, body: own.body };
    } catch {
      /* texte fourni */
    }
    const std = standardCommunication(REPORT_STANDARD_KEY);
    if (!std) throw new PosError('NOT_FOUND', 'Le texte « Rapport d’avancement ou de comité » est introuvable.');
    return std;
  }

  /** Risques ouverts lus à la création d’un point (`risks.register`) ; registre non configuré ou lecture en échec : `null`. */
  private async openRisksAtCreation(projectId: string): Promise<ReportFrozenRisk[] | null> {
    try {
      const reg = await this.app.call('risks.register', { projectId, scope: 'open' });
      if (!reg.configured) return null;
      return reg.rows.map((x) => ({ id: x.id, ...contextRisk(x) }));
    } catch {
      return null;
    }
  }

  /** Écarts à la dernière référence lus à la création d’un point (`baselines.compare`), en jours de travail ; en échec : `null`. */
  private async baselineGapsAtCreation(projectId: string, baselineId: string | null, readable: ReadonlySet<string>): Promise<ReportFrozenGaps | null> {
    if (!baselineId) return null;
    try {
      const c = await this.app.call('baselines.compare', { projectId, baselineId });
      return frozenBaselineGaps(c, await this.teamCalendar(projectId), readable);
    } catch {
      return null;
    }
  }

  /**
   * Contexte d’un rapport refait par le serveur (Word, PDF et diaporama, mêmes données) : rien du jour, seulement les valeurs du point
   * et les sections demandées, par le même chemin que l’onglet « Communications ».
   */
  private async reportContext(projectId: string, reportId: string, sections: readonly ReportSection[]) {
    const r = this.row(reportId);
    if (r.project_id !== projectId) throw new PosError('NOT_FOUND', 'Ce point d’avancement n’existe pas dans ce projet.', { id: reportId });
    const project = this.s.projects.get(r.project_id);
    const readable = this.liveIds(project.id);
    const frozen = this.frozenFor(r, readable, sections);
    const snapshot = readableSnapshot(storedSnapshot(r).items, readable);
    // Retards comptés comme à l'écran (D-620).
    const unit = lateUnitOf((await this.app.call('ui.getPreferences')).entries);
    const team = unit === 'work' ? await this.teamCalendar(project.id) : null;
    const context = pointCommunicationContext({
      base: { projectName: project.name, projectCode: project.code, author: this.s.actor.name, calendarOf: team ? () => team : null },
      reportDate: r.report_date,
      frozen,
      snapshot,
      report: this.contextOf(r, sections, readable),
    });
    const indicators = pointIndicators(frozen, snapshot);
    // Tranche l3-4b : pièces ajoutées après le point, partie distincte des pièces du point.
    const stored = storedAnnex(r);
    const annex = stored ? readableAnnex(stored, readable) : null;
    return { r, project, frozen, snapshot, indicators, context, annex };
  }

  private written(target: ExportTarget, bytes: Buffer, failure: string): ReportExport {
    const w = writeExportFile(target, markAiFile(this.s, bytes), failure);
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
    const { project, context, frozen, indicators, annex } = await this.reportContext(p.projectId, p.reportId, p.sections ?? []);
    const rendered = renderedBlocks(await this.reportTemplate(project.id), context);
    // Tranche l3-4 : indicateurs de comité et pièces du point à la suite du texte (même ajout que le PDF) ; l3-4b : pièces ajoutées.
    const blocks = [...rendered.blocks, ...pointAnnexBlocks(indicators, frozen, annex)];
    return this.written(target, packageBytes(minimalPackageParts(documentXmlOf(toLibraryBlocks(rendered.subject, blocks)))), 'Le rapport n’a pas pu être écrit à cet emplacement.');
  }

  /**
   * Diaporama de comité d'un point (étape 4) : mêmes données que le rapport, une diapositive par partie, paquet neutre de
   * l'écrivain de présentation du produit (aucun modèle, aucun repère). Destination R-41 ; jamais rangé dans l'espace.
   */
  async exportDeck(p: {
    projectId: string;
    reportId: string;
    targetPath: string;
    overwrite?: boolean | undefined;
    sections?: readonly ReportSection[] | undefined;
    deck?: ReportDeckOptions | undefined;
  }): Promise<ReportExport> {
    const target = prepareExportTarget(p.targetPath, {
      workspaceDir: this.s.info.directory,
      overwrite: p.overwrite,
      what: 'Le diaporama exporté',
      example: 'C:\\Users\\vous\\Documents\\comite.pptx',
      extension: '.pptx',
    });
    const { r, project, frozen, snapshot, indicators, context, annex } = await this.reportContext(p.projectId, p.reportId, p.sections ?? []);
    const projectLabel = project.code ? `${project.code} — ${project.name}` : project.name;
    // Relecture R5 et tranche l3-4 : aucun nom gardé (pas de colonne « Responsable ») ; retards inconnus ou limités : « à compléter » ;
    // décisions figées du point reliées à leurs objets (L2bis-B9) ; indicateurs de comité et pièces du point.
    // Tranche b3-notes : notes de l'orateur, frise des jalons du cliché et images ; tout refus avant l'écriture.
    // Tranche b3-editeur : sans choix envoyés, ceux gardés avec le point (aucun : le diaporama d'avant).
    const choices = p.deck ?? storedDeck(r) ?? undefined;
    const slides = reportDeckSlides({ projectLabel, reportDate: r.report_date, context, ...pointDeckInput(frozen, snapshot, indicators, annex), ...deckChoices(choices, () => pointMilestones(this.s.projects.methodOf(project), snapshot)) });
    return this.written(target, packageBytes(buildDeckParts(slides, charterDeck(this.s, project))), 'Le diaporama n’a pas pu être écrit à cet emplacement.');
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
    const { project, context, frozen, indicators, annex } = await this.reportContext(p.projectId, p.reportId, p.sections ?? []);
    const rendered = renderedBlocks(await this.reportTemplate(project.id), context);
    const doc = reportPrintDocument(rendered.subject, [...rendered.blocks, ...pointAnnexBlocks(indicators, frozen, annex)], printedBy(new Date()));
    // Bornes du document imprimable (lignes, cellules, octets) contrôlées par `printHtml` avant tout appel au port.
    const pdf = Buffer.from(await this.print.htmlToPdf(charterPrint(this.s, printHtml(doc), project), { orientation: 'portrait', pageSize: 'A4' }));
    if (pdf.subarray(0, 5).toString('latin1') !== '%PDF-') throw new PosError('VALIDATION', 'L’impression du rapport n’a pas produit un PDF ; rien n’a été écrit.');
    return this.written(target, pdf, 'Le rapport n’a pas pu être écrit à cet emplacement.');
  }

  /* ------------------------------------------------------------------ écritures */

  /**
   * Nouveau point. Ordre : contrôles (projet modifiable, saisie), lectures (éléments, dernière référence et totaux du budget),
   * cliché, puis écriture (`apply`).
   */
  async create(p: { projectId: string; reportDate: string; weather: WeatherLevel; weatherNote: string; pieces?: readonly string[] | undefined }): Promise<ProgressReport> {
    const project = this.s.projects.get(p.projectId);
    this.s.projects.assertWritable(project);
    const input = validateReportInput(p);
    if (!input.ok) throw new PosError('VALIDATION', input.message, [{ path: input.field, message: input.message }]);
    this.s.items.requireWhole(project.id);
    const items = await this.app.call('items.list', { projectId: project.id });
    const readable = new Set(items.map((i) => i.id));
    const snap = buildReportSnapshot(this.s.projects.methodOf(project), items);
    if (!snap.ok) throw new PosError('VALIDATION', snap.message, [{ path: 'snapshot', message: snap.message }]);
    const baselineId = await this.latestBaselineId(project);
    const budget = await this.budgetTotals(project);
    // Tranche l3-4 (L3.8-d) : pièces choisies, vérifiées avant toute écriture (documents du projet).
    const pieces = await this.checkedPieces(project, p.pieces ?? []);
    // Tranche l3-5 (D-291 Q26) : éditions diffusées des points du projet qui ne portent aucun document attendu par la méthode, retirées
    // de l'avancement du point (et de ses mesures), gardées avec ses valeurs figées.
    const progressExcluded = editionsOutOfProgress(this.s.projects.methodOf(project), items, editionDocumentIdsOf(this.s, project.id));
    // Tranche l3-1 (L3.8-b) : valeurs du rapport au jour du point, avec le responsable de chaque retard, seul nom gardé.
    const frozen = buildReportFrozen(this.s.projects.methodOf(project), items, {
      reportDate: input.value.reportDate,
      phase: project.currentPhase,
      risks: await this.openRisksAtCreation(project.id),
      baselineGaps: await this.baselineGapsAtCreation(project.id, baselineId, readable),
      // Tranche l3-4 (L3.7-b) : mesures de l'encart « Avancement » sur les mêmes éléments.
      measures: await this.measuresAtCreation(project, items, progressExcluded),
      ...(pieces.length > 0 ? { pieces } : {}),
      progressExcluded,
      meetings: { hours: meetingHoursOf(this.s.db, project.id), now: new Date(this.s.now()) },
    });
    const params = reportRecordSchema.parse({ ...input.value, projectId: project.id, snapshot: snap.snapshot, snapshotScope: null, baselineId, budget, frozen });
    const id = this.apply(params);
    const row = this.row(id);
    return { ...toSummary(row), snapshot: params.snapshot, baselineId: params.baselineId, budget: params.budget, ...(await this.pointValues(row, readable)) };
  }

  /**
   * Mesures de l’encart « Avancement » au jour du point ; tableau « Temps » lu seulement si la méthode suit la charge.
   * Lecture en échec : réalisé et reste dits « non lus », jamais 0.
   */
  private async measuresAtCreation(project: Project, items: readonly Item[], excluded: ReadonlySet<string>): Promise<ProgressMeasures> {
    const def = this.s.projects.methodOf(project);
    let times = null;
    if (resolveFinanceConfig(def).config?.workload) {
      try {
        times = await this.app.call('timesheets.summary', { projectId: project.id });
      } catch {
        times = null;
      }
    }
    return computeProgressMeasures(def, items, times, excluded);
  }

  /** Documents du projet non supprimés, archivés compris. */
  private async projectDocuments(project: Project) {
    return new Map((await this.app.call('documents.list', { projectId: project.id, includeArchived: true })).map((d) => [d.item.id, d]));
  }

  /**
   * Pièces d’un point (création et ajout) : chaque identifiant doit être un document du projet, sinon refus et rien n’est enregistré.
   * Gardées : référence, titre et version courante ; aucun contenu.
   */
  private async checkedPieces(project: Project, ids: readonly string[], path = 'pieces'): Promise<ReportFrozenPiece[]> {
    if (ids.length === 0) return [];
    const refuse = (message: string) => new PosError('VALIDATION', message, [{ path, message }]);
    const docs = await this.projectDocuments(project);
    return ids.map((id) => {
      const d = docs.get(id);
      if (!d) throw refuse('Une pièce choisie n’est plus un document de ce projet : elle a peut-être été supprimée. Rien n’a été enregistré.');
      return { id, ref: d.item.ref, title: d.item.title, version: d.currentVersion, ...(d.currentVersionId ? { versionId: d.currentVersionId } : {}) };
    });
  }

  /** Dernière référence du projet ; aucune, ou lecture en échec : `null`. */
  private async latestBaselineId(project: Project): Promise<string | null> {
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
    try {
      const b = await this.app.call('finance.budget', { projectId: project.id });
      if (!b.configured) return null;
      return { currency: b.currency, planned: b.totals.planned, committed: b.totals.committed, actual: b.totals.actual };
    } catch {
      return null;
    }
  }

  /** Chemin unique d'écriture d'un point. */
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
        JSON.stringify(p.frozen === undefined ? { scope: p.snapshotScope, items: p.snapshot } : { scope: p.snapshotScope, items: p.snapshot, frozen: p.frozen }),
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

  /**
   * Édition diffusée à rattacher, relue avant la transaction : document du projet, puis version (numéro, nom, empreinte, taille, date).
   * Version inconnue ou fichier altéré : refus, rien n’est écrit.
   */
  private async editionOf(project: Project, e: { documentId: string; versionId: string }): Promise<ReportEdition> {
    const refuse = (message: string) => new PosError('VALIDATION', message, [{ path: 'edition', message }]);
    const docs = await this.projectDocuments(project);
    if (!docs.has(e.documentId)) throw refuse('Le document de l’édition n’est plus dans ce projet : il a peut-être été supprimé. Rien n’a été enregistré.');
    const detail = await this.app.call('documents.get', { documentId: e.documentId });
    const v = detail.versions.find((x) => x.id === e.versionId);
    if (!v) throw refuse('Cette version n’existe pas dans ce document : l’édition n’est pas rattachée. Rien n’a été enregistré.');
    if (v.awaited) throw refuse(`${awaitedSentence('Le fichier de cette version', v.awaited)} L’édition n’est pas rattachée.`);
    if (!v.intact) throw refuse('Le fichier de cette version a disparu ou a été altéré : l’édition n’est pas rattachée. Rien n’a été enregistré.');
    return { documentId: e.documentId, versionId: v.id, version: v.version, fileName: v.fileName, sha256: v.sha256, size: v.size, at: v.createdAt };
  }

  /**
   * Change la météo et le commentaire (jamais le cliché), ou ajoute à l’annexe une édition diffusée et des pièces.
   * Déjà rattachées et rien d’autre à changer : le point est rendu tel quel, sans contrôle de la révision (reprise).
   */
  async update(id: string, weather: WeatherLevel, weatherNote: string, rev: number, extra: { edition?: { documentId: string; versionId: string } | undefined; addedPieces?: readonly string[] | undefined; deck?: ReportDeckOptions | null | undefined } = {}): Promise<ProgressReportSummary> {
    const annexWanted = !!extra.edition || (extra.addedPieces?.length ?? 0) > 0;
    let edition: ReportEdition | null = null;
    let added: ReportFrozenPiece[] = [];
    if (annexWanted) {
      const pre = this.row(id);
      const project = this.s.projects.get(pre.project_id);
      this.s.projects.assertWritable(project);
      const frozen = new Set((storedSnapshot(pre).frozen?.pieces ?? []).map((x) => x.id));
      const again = (extra.addedPieces ?? []).filter((x) => frozen.has(x));
      if (again.length > 0) {
        const message = 'Une pièce choisie est déjà une pièce du point, figée à sa création : elle n’est pas ajoutée une seconde fois. Rien n’a été enregistré.';
        throw new PosError('VALIDATION', message, [{ path: 'addedPieces', message }]);
      }
      if (extra.edition) edition = await this.editionOf(project, extra.edition);
      added = await this.checkedPieces(project, extra.addedPieces ?? [], 'addedPieces');
    }
    return this.s.tx(() => {
      const before = this.row(id);
      this.s.projects.assertWritable(this.s.projects.get(before.project_id));
      const input = validateReportInput({ reportDate: before.report_date, weather, weatherNote });
      if (!input.ok) throw new PosError('VALIDATION', input.message, [{ path: input.field, message: input.message }]);
      const after = input.value;
      const old = storedAnnex(before) ?? { editions: [], addedPieces: [] };
      const editions = edition && !old.editions.some((e) => e.versionId === edition.versionId) ? [...old.editions, edition] : old.editions;
      const known = new Set(old.addedPieces.map((x) => x.id));
      const addedPieces = [...old.addedPieces, ...added.filter((x) => !known.has(x.id))];
      const changes = [
        ...(before.weather !== after.weather ? [{ field: 'weather', before: before.weather, after: after.weather }] : []),
        ...(before.weather_note !== after.weatherNote ? [{ field: 'weatherNote', before: before.weather_note, after: after.weatherNote }] : []),
        ...(editions.length !== old.editions.length ? [{ field: 'editions', before: old.editions.length, after: editions.length }] : []),
        ...(addedPieces.length !== old.addedPieces.length ? [{ field: 'addedPieces', before: old.addedPieces.length, after: addedPieces.length }] : []),
      ];
      // Tranche b3-editeur : choix du diaporama (absent : inchangés). L'événement dit seulement qu'ils ont changé (ni notes ni images).
      const deck = extra.deck === undefined ? before.deck : deckJson(extra.deck);
      if (deck !== before.deck) {
        if (deckDiffused(before)) {
          const message = 'Ce point a été diffusé en diaporama : ses notes et images sont celles de cette diffusion et ne changent plus. Corrigez le diaporama diffusé dans « Documents », « Modifier dans Project OS ». Rien n’a été enregistré.';
          throw new PosError('VALIDATION', message, [{ path: 'deck', message }]);
        }
        changes.push({ field: 'deck', before: before.deck === null ? 'aucun choix' : 'choix gardés', after: deck === null ? 'aucun choix' : 'choix gardés' });
      }
      // Tranche l3-4b : édition ou pièces déjà rattachées et rien d'autre à changer — reprise sans effet, sans contrôle de révision.
      if (annexWanted && changes.length === 0) return toSummary(before);
      if (rev !== Number(before.rev)) {
        throw new PosError('CONFLICT', 'Ce point d’avancement a été modifié entre-temps : rechargez-le avant d’enregistrer.', { currentRev: Number(before.rev) });
      }
      if (changes.length === 0) return toSummary(before);
      const frozenCount = storedSnapshot(before).frozen?.pieces?.length ?? 0;
      if (frozenCount + addedPieces.length > REPORT_PIECES_MAX) {
        const message = `Un point garde ${REPORT_PIECES_MAX} pièces au plus, pièces du point et pièces ajoutées comprises. Rien n’a été enregistré.`;
        throw new PosError('VALIDATION', message, [{ path: 'addedPieces', message }]);
      }
      if (editions.length > REPORT_EDITIONS_MAX) {
        const message = `Un point garde ${REPORT_EDITIONS_MAX} éditions diffusées au plus. Rien n’a été enregistré.`;
        throw new PosError('VALIDATION', message, [{ path: 'edition', message }]);
      }
      const annex = editions !== old.editions || addedPieces.length !== old.addedPieces.length ? JSON.stringify(reportAnnexSchema.parse({ editions, addedPieces })) : before.annex;
      this.s.db.run(
        'UPDATE progress_reports SET weather = ?, weather_note = ?, annex = ?, deck = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?',
        after.weather,
        after.weatherNote,
        annex,
        deck,
        this.s.now(),
        this.s.actor.name,
        id,
      );
      const day = formatDateFr(before.report_date);
      const what =
        editions.length !== old.editions.length
          ? `édition diffusée rattachée (version ${editions[editions.length - 1]!.version})`
          : addedPieces.length !== old.addedPieces.length
            ? `${addedPieces.length - old.addedPieces.length === 1 ? 'pièce ajoutée' : 'pièces ajoutées'} après le point`
            : changes.length === 1 && changes[0]!.field === 'deck'
              ? deck === null
                ? 'choix du diaporama retirés'
                : 'choix du diaporama enregistrés'
              : `météo « ${WEATHER_DISPLAY[after.weather].label} »`;
      this.s.record({
        projectId: before.project_id,
        entityKind: ENTITY,
        entityId: id,
        action: 'updated',
        changes,
        data: { ref: REF, title: day, summary: `Point d’avancement du ${day} : ${what}` },
      });
      return toSummary(this.row(id));
    });
  }

  /** Suppression (DATA-03, D-326) : le point passe en corbeille, restaurable avec son contenu (`trash.restore`). */
  remove(id: string): { removed: true } {
    return this.s.tx(() => {
      const before = this.row(id);
      this.s.projects.assertWritable(this.s.projects.get(before.project_id));
      this.s.db.run('UPDATE progress_reports SET deleted_at = ?, deleted_by = ?, rev = rev + 1 WHERE id = ?', this.s.now(), this.s.actor.name, id);
      this.s.record({
        projectId: before.project_id,
        entityKind: ENTITY,
        entityId: id,
        action: 'deleted',
        data: { ref: REF, title: formatDateFr(before.report_date), summary: `Point d’avancement du ${formatDateFr(before.report_date)} mis à la corbeille` },
      });
      return { removed: true as const };
    });
  }



}

/* ------------------------------------------------------------------ corbeille commune (DATA-03, D-326) */

function reportTrashEntry(r: Row): TrashEntry {
  return {
    kind: 'report',
    id: r.id,
    projectId: r.project_id,
    ref: null,
    title: `Point d’avancement du ${formatDateFr(r.report_date)}`,
    typeLabel: REF,
    deletedAt: r.deleted_at ?? r.updated_at,
    deletedBy: r.deleted_by ?? r.updated_by,
  };
}

/** Points d'avancement en corbeille d'un projet. */
export function reportsInTrash(s: WorkspaceSession, projectId: string): TrashEntry[] {
  return s.db.all<Row>(`SELECT ${LIST_COLUMNS}, deleted_at, deleted_by FROM progress_reports WHERE project_id = ? AND deleted_at IS NOT NULL`, projectId).map(reportTrashEntry);
}

/** Suppression définitive de points en corbeille (appelée par `trash`, dans sa transaction). */
export function purgeReports(s: WorkspaceSession, projectId: string, ids: readonly string[]): PurgeOwned {
  for (const id of ids) s.db.run('DELETE FROM progress_reports WHERE id = ? AND project_id = ? AND deleted_at IS NOT NULL', id, projectId);
  return {};
}

/** Éléments effacés définitivement : retirés des clichés, annexes et choix du diaporama des points du projet. */
export function purgeReportItemData(s: WorkspaceSession, projectId: string, itemIds: readonly string[]): PurgeOwned {
  const ids = new Set(itemIds);
  for (const r of s.db.all<{ id: string; snapshot: string; annex: string | null; deck: string | null }>('SELECT id, snapshot, annex, deck FROM progress_reports WHERE project_id = ?', projectId)) {
    const snapshot = scrubPurgedJson(r.snapshot, ids);
    const annex = scrubPurgedJson(r.annex, ids);
    const deck = scrubPurgedJson(r.deck, ids);
    if (snapshot === null && annex === null && deck === null) continue;
    s.db.run('UPDATE progress_reports SET snapshot = ?, annex = ?, deck = ? WHERE id = ?', snapshot ?? r.snapshot, annex ?? r.annex, deck ?? r.deck, r.id);
  }
  return {};
}

/** Restauration depuis la corbeille (D-326) : le point revient tel qu'il était. */
export function restoreReport(s: WorkspaceSession, id: string): TrashEntry {
  return s.tx(() => {
    const before = s.db.get<Row>('SELECT * FROM progress_reports WHERE id = ? AND deleted_at IS NOT NULL', id);
    if (!before) throw new PosError('NOT_FOUND', 'Ce point d’avancement n’est pas dans la corbeille.', { id });
    s.projects.assertWritable(s.projects.get(before.project_id));
    s.db.run('UPDATE progress_reports SET deleted_at = NULL, deleted_by = NULL, rev = rev + 1 WHERE id = ?', id);
    s.record({
      projectId: before.project_id,
      entityKind: ENTITY,
      entityId: id,
      action: 'restored',
      data: { ref: REF, title: formatDateFr(before.report_date), summary: `Point d’avancement du ${formatDateFr(before.report_date)} restauré` },
    });
    return reportTrashEntry(before);
  });
}
