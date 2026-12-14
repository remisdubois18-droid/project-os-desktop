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
 *
 * MANDAT-AUTONOMIE, tranche l3-1 (D-288 ; L3.8-a, L3.8-b, L3.8-g, L3.8-h, S07-b) : à la création, le serveur fige aussi les
 * valeurs du rapport au jour du point (`buildReportFrozen` : tableau de bord, risques ouverts, écarts à la référence en jours de
 * travail de l'équipe), gardées dans la colonne `snapshot` (`{ scope, items, frozen }`, aucune migration) et voyageant dans
 * `report.record`. Le rapport d'un point (exports, `report.get`, `report.latest`) ne lit plus rien du jour : il lit ces valeurs,
 * réduites au lecteur ; un point qui ne les a pas est « historique incomplet » (mention, parties « à compléter »).
 * Relecture R1 : un auteur qui ne lisait pas tout le projet laisse « à compléter » les parties qu'il ne pouvait pas voir entières
 * (`incompleteParts`), pour tout lecteur, et la mention `AUTHOR_PARTIAL_SCOPE` le dit.
 *
 * MANDAT-AUTONOMIE, tranche l3-4 (D-288 ; L3.7-b, L3.8-d, S31, L2bis-B9) : à la création, les valeurs figées gardent aussi les mesures
 * de la charge de l'encart « Avancement » (`computeProgressMeasures`, tableau « Temps » lu sous les droits de l'auteur) et les pièces
 * choisies (documents du projet que l'auteur lit, par identifiant, sans contenu). Le rapport d'un point rend ses indicateurs de
 * comité (`pointIndicators` : photographie au jour du point), repris par les fichiers Word et PDF (`pointAnnexBlocks`) et le
 * diaporama (`pointDeckInput` : décisions figées reliées à leurs objets, retards inconnus, aucune colonne « Responsable »).
 *
 * MANDAT-AUTONOMIE, tranche l3-4b (D-288 ; L3.8-e, L3.8-d, S31) : `report.update` rattache au point une **édition diffusée** (version
 * d'un document du projet, relue sous les droits du compte : `documents.list` puis `documents.get`, avant la transaction) et des
 * **pièces ajoutées après le point** (même contrôle que les pièces de la création, `readablePieces`). Les deux vont dans l'**annexe**
 * du point (colonne `annex`, migration `reports.0002_point_annex`), à part du cliché qui ne change jamais, en ajout seul, sans nom ;
 * la même version rattachée deux fois ne change rien (reprise d'un rattachement interrompu). Lecture réduite aux documents lus
 * (`readableAnnex`). Diffuser n'est pas approuver (Q16, choix de la session) : aucun état du document, aucun visa, aucune décision.
 *
 * MANDAT-AUTONOMIE, tranche l3-5 (D-288 ; D-291 Q26, D-290 Q13) : `report.list` rend les documents des éditions de chaque point que le
 * lecteur lit (`editionDocumentIds`) ; à la création, les éditions de tous les points, lues dans les annexes, qui ne portent aucun
 * document attendu par la méthode sont retirées de l'avancement et des mesures du point et gardées (`progressExcluded`) ; les valeurs
 * figées gardent le responsable de chaque retard, tel qu'écrit dans l'élément (`assignee`) : le diaporama d'un point retrouve sa
 * colonne « Responsable », et « Préparer le rapport » propose la relance.
 */
import { basename } from 'node:path';
import type { ReportsApi } from '../../../core/contracts/api';
import {
  reportFrozenSchema,
  reportParams,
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
import { REPORT_EDITIONS_MAX, REPORT_PIECES_MAX, type CommitteeIndicators, type ReportDeckOptions, type ReportFrozenPiece } from '../../../core/contracts/api/reports';
import { whiteboardImageBytes } from '../../../core/diagrams/whiteboard-image';
import type { Item, Project } from '../../../core/contracts/entities';
import { computeProgressMeasures, type ProgressMeasures } from '../../../core/domain/cockpit';
import { resolveFinanceConfig } from '../../../core/finance/config';
import { PosError } from '../../../core/contracts/errors';
import { REPORT_STANDARD_KEY, reportStandardCopy, standardCommunication, type CommunicationTemplate } from '../../../core/communications';
import { printedBy, printHtml } from '../../../core/documents/print-html';
import { documentXmlOf, minimalPackageParts } from '../../../core/documents/wordml-build';
import { formatDateFr } from '../../../core/domain/dates';
import { calendarsForProject } from '../../../core/domain/workcal-lent';
import { calendarFor } from '../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { newId } from '../../../core/domain/ids';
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
  reportRecordBytes,
  reportTooLargeMessage,
  REPORT_MAX_REPLICATED_BYTES,
  toLibraryBlocks,
  validateReportInput,
  WEATHER_DISPLAY,
} from '../../../core/reports';
import { buildDeckParts, type DeckMediaPart, type DeckPart } from '../../../core/presentations/deck-build';
import { pointMilestones, type ReportDeckImage, type ReportDeckInput } from '../../../core/reports/deck';
import { editionsOutOfProgress } from '../../../core/reports/edition-progress';
import type { BackendApp } from '../../app/backend-app';
import type { PrintPort } from '../../app/print-gate';
import { prepareExportTarget, writeExportFile, type ExportTarget } from '../../util/export-target';
import { ZipWriter } from '../../util/zip';
import type { ServiceOperationKind } from '../../workspace/call-context';
import type { WorkspaceSession } from '../../workspace/session';
import { scrubPurgedJson, type TrashEntry } from '../../../core/trash';
import type { PurgeOwned } from '../types';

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
    const parsed = reportParams['report.record'].shape.budget.safeParse(JSON.parse(r.budget));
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
 * Documents des éditions diffusées de tous les points du projet, lus dans les annexes (tranche l3-5) : une annexe illisible n'en donne
 * aucun (rien n'est retiré, côté prudent : le compte d'avant). Aucune réduction au lecteur. Tranche l3-5c : lecture unique, employée par
 * le service (création d'un point) et par le port de session des éditions (`core/reports/edition-port.ts`, inscrit par `index.ts`), lu
 * par le portefeuille et par la génération des documents.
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
   * Le compte de l'appel lit-il chaque élément du projet (supprimés compris si `withDeleted`) ? Une décision à blanc d'`items.get`,
   * sans trace : la réponse de l'aide unique du contrôle d'accès (`everyItem` ; EQUIPE-DROITS étape 2, annonce P-6, passage CH-294) —
   * tout le projet sans condition, sinon élément par élément avec ses valeurs, comme un appel direct d'`items.get`. Ligne illisible
   * ou décision qui échoue : non (côté prudent). Mode individuel : oui.
   */
  private readsEachItem(projectId: string, withDeleted: boolean): boolean {
    try {
      const actor = this.s.actor;
      const operation = { kind: REPORT_DECISION, operationId: this.s.callInfo().operationId ?? newId(), accountId: actor.id, accountName: actor.name };
      return this.s.checkServiceWrite({ operation, action: 'update', method: 'items.get', target: { projectId, everyItem: withDeleted ? 'withDeleted' : 'live' } }).allowed;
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
    return false; // V1 individuelle (D-313) : aucun journal de synchronisation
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
    const project = this.s.projects.get(r.project_id);
    const reader = await this.readableItems(project);
    const readable = new Set(reader.items.map((i) => i.id));
    // Référence : rendue seulement au lecteur qui lit les références (décision à blanc) ; totaux du budget : `readsStoredBudget`.
    return {
      ...toSummary(r),
      snapshot: readableSnapshot(storedSnapshot(r).items, readable),
      baselineId: this.may('baselines.list', r.project_id) ? r.baseline_id : null,
      budget: this.readsStoredBudget(r.project_id) ? storedBudget(r) : null,
      ...(await this.pointValues(project, r, { ids: readable, scope: reader.scope })),
      ...this.annexOf(r, readable),
      // Tranche b3-editeur : choix du diaporama gardés, et figés par une diffusion en diaporama.
      ...this.deckOf(r),
      ...(deckDiffused(r) ? { deckFrozen: true as const } : {}),
    };
  }

  /**
   * Annexe du point réduite au lecteur (tranche l3-4b) : documents qu'il lit (`readable`), nombre de supprimés au seul lecteur de tout le
   * projet, supprimés compris. Absente (aucune clé) pour un point sans annexe : sa réponse reste celle d'avant.
   */
  private annexOf(r: Row, readable: ReadonlySet<string>): { annex?: ReportAnnex } {
    const stored = storedAnnex(r);
    return stored ? { annex: readableAnnex(stored, readable, this.readsEachItem(r.project_id, true)) } : {};
  }

  /**
   * Choix du diaporama gardés (tranche b3-editeur), rendus seulement au lecteur qui lit tout le projet et ses totaux de budget (les
   * images peuvent porter le graphique du budget, les notes du chef de projet citer n'importe quel élément) ; autrement : rien.
   */
  private deckOf(r: Row): { deck?: ReportDeckOptions; deckHidden?: true } {
    if (!this.readsWholeDeck(r.project_id)) return { deckHidden: true };
    const deck = storedDeck(r);
    return deck ? { deck } : {};
  }

  private readsWholeDeck(projectId: string): boolean {
    return this.readsEachItem(projectId, true) && this.readsStoredBudget(projectId);
  }

  /** Sections du rapport que le compte de l'appel lit (décisions à blanc, sans trace) : celles que l'écran enverrait. */
  private readSections(projectId: string): ReportSection[] {
    return [
      ...(this.may('risks.register', projectId) ? (['risks'] as const) : []),
      ...(this.may('finance.budget', projectId) ? (['budget'] as const) : []),
      ...(this.may('baselines.compare', projectId) ? (['baseline'] as const) : []),
    ];
  }

  /**
   * Tranche l3-1 (L3.8-a) : valeurs figées du point réduites au lecteur, et ses valeurs de rapport, sections lues seulement —
   * ce que l'onglet « Communications » reprend pour préparer le rapport de **ce** point.
   */
  private async pointValues(
    project: Project,
    r: Row,
    reader: { ids: ReadonlySet<string>; scope: ReportScope },
  ): Promise<{ frozen: ReportFrozen | null; context: ReportContextValues; indicators: CommitteeIndicators | null }> {
    const sections = this.readSections(project.id);
    const whole = this.readsEachItem(project.id, true);
    const frozen = this.frozenFor(project.id, r, reader.ids, sections, whole);
    // Tranche l3-4 (L3.7-b, S31) : indicateurs de comité du point, photographie au jour du point, réduite au lecteur.
    const indicators = pointIndicators(frozen, readableSnapshot(storedSnapshot(r).items, reader.ids), !whole);
    return { frozen, context: await this.contextOf(project, r, sections, reader), indicators };
  }

  /**
   * Valeurs figées du point réduites aux éléments et aux sections que le lecteur lit ; `null` : historique incomplet.
   * Tranche l3-4 : `whole`, le lecteur lit chaque élément du projet, **supprimés compris** (`readsEachItem(…, true)`, même garde que
   * les totaux du budget) : à lui seul les sommes de charge et de temps, les comptes sur le cliché entier (relecture R2) et le nombre
   * de pièces supprimées depuis le point (R3). Un lecteur qui ne lit pas les supprimés lit une partie du point (sources « que votre
   * compte lit »).
   */
  private frozenFor(projectId: string, r: Row, readable: ReadonlySet<string>, sections: readonly ReportSection[], whole: boolean): ReportFrozen | null {
    const stored = storedSnapshot(r);
    if (!stored.frozen || !stored.scopeKnown) return null;
    return readableFrozen(stored.frozen, readable, {
      risks: sections.includes('risks') && this.may('risks.register', projectId),
      baseline: sections.includes('baseline') && this.may('baselines.compare', projectId),
      whole: whole ? { snapshot: stored.items } : undefined,
    });
  }

  /* ------------------------------------------------------------------ lectures */

  /**
   * Points du projet. Tranche l3-5 (D-291 Q26) : chaque point rend aussi `editionDocumentIds`, documents de ses éditions diffusées que
   * le lecteur lit (règle de l'annexe, `readableAnnex`), pour les retirer de l'avancement du jour (`editionsOutOfProgress`). Les
   * éléments du lecteur ne sont lus que si un point a une édition : sinon la réponse et les lectures restent celles d'avant.
   */
  async list(projectId: string): Promise<ProgressReportSummary[]> {
    this.s.projects.get(projectId);
    const rows = this.rows(projectId);
    const annexes = rows.map(storedAnnex);
    if (!annexes.some((a) => a && a.editions.length > 0)) return rows.map(toSummary);
    // Relecture (constat 3) : un lecteur de chaque élément du projet, **supprimés compris** (décision à blanc, sans trace ; relance 1 :
    // règle de `readableAnnex`, jamais les seuls vivants) reçoit les documents des éditions sans relire toute la liste des éléments.
    // Sinon : documents qu'il lit (`items.list` sous ses droits) ; une édition dont le document a été supprimé ne lui est pas rendue.
    const readable = this.readsEachItem(projectId, true) ? null : await this.readableIds(projectId);
    return rows.map((r, i) => {
      const a = annexes[i];
      const ids = a ? [...new Set((readable ? readableAnnex(a, readable, false) : a).editions.map((e) => e.documentId))] : [];
      return ids.length > 0 ? { ...toSummary(r), editionDocumentIds: ids } : toSummary(r);
    });
  }

  async get(id: string): Promise<ProgressReport> {
    const r = this.row(id);
    this.s.projects.get(r.project_id);
    return this.full(r);
  }

  /** Dernier point et ses valeurs de rapport, pour les seules sections demandées et permises (décision à blanc). */
  async latest(projectId: string, sections: readonly ReportSection[] = []): Promise<LatestReport | null> {
    const project = this.s.projects.get(projectId);
    const r = this.s.db.get<Row>(`SELECT * FROM progress_reports WHERE project_id = ? AND deleted_at IS NULL ${ORDER} LIMIT 1`, projectId);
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
   * Valeurs du rapport d'un point : météo, « fait depuis » (deux clichés réduits aux éléments que le lecteur lit), écarts des
   * seules sections demandées **et** permises au lecteur (décision à blanc, sans trace) : dates à la référence **figées au jour du
   * point** (tranche l3-1, L3.8-b ; éléments lus seulement, jours de travail de l'équipe, S07-b) et totaux du budget lus au jour du
   * point. Point sans valeurs figées (L3.8-h) : aucun écart recalculé à la date du jour ; la mention « historique incomplet » est
   * ajoutée après les écarts gardés.
   */
  private async contextOf(project: Project, r: Row, sections: readonly ReportSection[], reader: { ids: ReadonlySet<string>; scope: ReportScope }): Promise<ReportContextValues> {
    const readable = reader.ids;
    const prev = this.previousRow(r);
    const cur = storedSnapshot(r);
    const complete = cur.scopeKnown && cur.frozen !== null;
    let gaps: string[] | null = null;
    if (sections.includes('baseline') && complete && cur.frozen!.baselineGaps && this.may('baselines.compare', project.id)) {
      gaps = gapLinesOf(cur.frozen!.baselineGaps, readable);
    }
    const budget = storedBudget(r);
    // COORD-FUITES-D268, relance 4 (m6) : point créé par un compte qui ne lisait pas tout le projet (portée gardée avec le cliché,
    // non nulle) — ses totaux sont ceux des lignes qu'il lisait ; la ligne le dit à l'écran et aux exports (un seul chemin).
    // Relance 5 (m5) : seulement si la portée est connue ; un point d'ancienne forme (portée inconnue) ne porte pas la mention.
    if (sections.includes('budget') && budget && this.readsStoredBudget(project.id)) gaps = [...(gaps ?? []), budgetGapLine(budget, r.report_date, cur.scopeKnown && cur.scope !== null)];
    if (!complete) gaps = [...(gaps ?? []), HISTORY_INCOMPLETE];
    // Relecture R1 : l'auteur ne pouvait pas voir entières certaines parties ; elles restent « à compléter » et la mention le dit.
    else if (cur.frozen!.incompleteParts.length > 0) gaps = [...(gaps ?? []), AUTHOR_PARTIAL_SCOPE];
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

  /**
   * Calendrier de l'équipe pour ce projet (S07-b) : la lecture de l'onglet « Références » (`workcal.get` sous le compte, décision à
   * blanc, puis `calendarsForProject` et `calendarFor`, comme `loadTeamCalendar` de l'écran). Non lu (refus, copie prêtée
   * illisible, échec) : `null`, les écarts restent en jours du calendrier et c'est dit.
   */
  private async teamCalendar(projectId: string): Promise<WorkCalendar | null> {
    if (!this.may('workcal.get', projectId)) return null;
    try {
      return calendarFor(null, calendarsForProject(await this.app.call('workcal.get'), projectId)).calendar;
    } catch {
      return null;
    }
  }

  /** Copie du projet du texte « Rapport d'avancement ou de comité » (la plus récente, non archivée) si le compte la lit ; sinon le texte fourni. */
  private async reportTemplate(projectId: string): Promise<CommunicationTemplate> {
    if (this.may('communications.list', projectId)) {
      try {
        const own = reportStandardCopy(await this.app.call('communications.list', { projectId }));
        if (own) return { title: own.title, subject: own.subject, body: own.body };
      } catch {
        /* texte fourni */
      }
    }
    const std = standardCommunication(REPORT_STANDARD_KEY);
    if (!std) throw new PosError('NOT_FOUND', 'Le texte « Rapport d’avancement ou de comité » est introuvable.');
    return std;
  }

  /**
   * Risques ouverts lus **à la création** d'un point (`risks.register`, même lecture que l'écran « Communications »), si l'auteur
   * lit le registre ; sinon, ou registre non configuré : `null`. Tranche l3-1 (L3.8-b) : gardés dans les valeurs figées.
   */
  private async openRisksAtCreation(projectId: string): Promise<ReportFrozenRisk[] | null> {
    if (!this.may('risks.register', projectId)) return null;
    try {
      const reg = await this.app.call('risks.register', { projectId, scope: 'open' });
      if (!reg.configured) return null;
      return reg.rows.map((x) => ({ id: x.id, ref: x.ref, title: x.title, level: x.level?.label ?? null, score: x.score }));
    } catch {
      return null;
    }
  }

  /**
   * Écarts à la dernière référence lus **à la création** d'un point (`baselines.compare`), si l'auteur lit la comparaison, pour les
   * seuls éléments qu'il lit, en jours de travail de l'équipe (S07-b) ; sinon `null`. Tranche l3-1 (L3.8-b).
   */
  private async baselineGapsAtCreation(projectId: string, baselineId: string | null, readable: ReadonlySet<string>): Promise<ReportFrozenGaps | null> {
    if (!baselineId || !this.may('baselines.compare', projectId)) return null;
    try {
      const c = await this.app.call('baselines.compare', { projectId, baselineId });
      return frozenBaselineGaps(c, await this.teamCalendar(projectId), readable);
    } catch {
      return null;
    }
  }

  /**
   * Contexte d'un rapport refait par le serveur (Word, PDF et diaporama, mêmes données) — tranche l3-1 : rien du jour. Valeurs
   * figées du point réduites au lecteur (`pointCommunicationContext`, le même chemin que l'onglet « Communications »), point et
   * point précédent, sections demandées et permises. Retards comptés en jours de travail de l'équipe, comme l'écran.
   */
  private async reportContext(projectId: string, reportId: string, sections: readonly ReportSection[]) {
    const r = this.row(reportId);
    if (r.project_id !== projectId) throw new PosError('NOT_FOUND', 'Ce point d’avancement n’existe pas dans ce projet.', { id: reportId });
    const project = this.s.projects.get(r.project_id);
    const { items, scope } = await this.readableItems(project);
    const readable = new Set(items.map((i) => i.id));
    const whole = this.readsEachItem(project.id, true);
    const frozen = this.frozenFor(project.id, r, readable, sections, whole);
    const snapshot = readableSnapshot(storedSnapshot(r).items, readable);
    const team = await this.teamCalendar(project.id);
    const context = pointCommunicationContext({
      base: { projectName: project.name, projectCode: project.code, author: this.s.actor.name, calendarOf: team ? () => team : null },
      reportDate: r.report_date,
      frozen,
      snapshot,
      report: await this.contextOf(project, r, sections, { ids: readable, scope }),
    });
    const indicators = pointIndicators(frozen, snapshot, !whole);
    // Tranche l3-4b : pièces ajoutées après le point (annexe réduite au lecteur), partie distincte des pièces du point.
    const stored = storedAnnex(r);
    const annex = stored ? readableAnnex(stored, readable, whole) : null;
    return { r, project, frozen, snapshot, indicators, context, annex };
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
    // Tranche b3-notes : notes de l'orateur, frise des jalons du cliché (réduit au lecteur) et images ; tout refus avant l'écriture.
    // Tranche b3-editeur : sans choix envoyés, ceux gardés avec le point (aucun : le diaporama d'avant).
    const choices = p.deck ?? (this.readsWholeDeck(project.id) ? storedDeck(r) : null) ?? undefined;
    const slides = reportDeckSlides({ projectLabel, reportDate: r.report_date, context, ...pointDeckInput(frozen, snapshot, indicators, annex), ...deckChoices(choices, () => pointMilestones(this.s.projects.methodOf(project), snapshot)) });
    return this.written(target, packageBytes(buildDeckParts(slides)), 'Le diaporama n’a pas pu être écrit à cet emplacement.');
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
  async create(p: { projectId: string; reportDate: string; weather: WeatherLevel; weatherNote: string; pieces?: readonly string[] | undefined }): Promise<ProgressReport> {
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
    const everyItem = read.scope !== null || this.readsEachItem(project.id, false);
    const scope: ReportScope = everyItem ? read.scope : [...new Set(items.map((i) => i.typeKey))].sort();
    const snap = buildReportSnapshot(this.s.projects.methodOf(project), items);
    if (!snap.ok) throw new PosError('VALIDATION', snap.message, [{ path: 'snapshot', message: snap.message }]);
    const baselineId = await this.latestBaselineId(project);
    const budget = await this.budgetTotals(project);
    // Tranche l3-4 (L3.8-d) : pièces choisies, vérifiées avant toute écriture (documents du projet que l'auteur lit).
    const pieces = await this.readablePieces(project, p.pieces ?? []);
    // Tranche l3-5 (D-291 Q26) : éditions diffusées des points du projet qui ne portent aucun document attendu par la méthode, retirées
    // de l'avancement du point (et de ses mesures), gardées avec ses valeurs figées.
    const progressExcluded = editionsOutOfProgress(this.s.projects.methodOf(project), items, editionDocumentIdsOf(this.s, project.id));
    // Tranche l3-1 (L3.8-b) : valeurs du rapport au jour du point, sous les droits de l'auteur ; tranche l3-5 : avec le responsable
    // de chaque retard (Q13), seul nom gardé.
    const frozen = buildReportFrozen(this.s.projects.methodOf(project), items, {
      reportDate: input.value.reportDate,
      phase: project.currentPhase,
      risks: await this.openRisksAtCreation(project.id),
      baselineGaps: await this.baselineGapsAtCreation(project.id, baselineId, new Set(items.map((i) => i.id))),
      // Relecture R1 : ce que l'auteur lisait, pour dire « à compléter » les parties qu'il ne pouvait pas voir entières.
      author: { scope, everyItem },
      // Tranche l3-4 (L3.7-b) : mesures de l'encart « Avancement » sur les mêmes éléments, tableau « Temps » lu sous les droits de l'auteur.
      measures: await this.measuresAtCreation(project, items, progressExcluded),
      ...(pieces.length > 0 ? { pieces } : {}),
      progressExcluded,
    });
    const params = reportParams['report.record'].parse({ ...input.value, projectId: project.id, snapshot: snap.snapshot, snapshotScope: scope, baselineId, budget, frozen });
    // Appel imbriqué : l'opération de premier niveau reste celle de l'appelant ; seul un geste direct se journalise ici.
    if (this.s.callInfo().depth === 0) {
      if (this.isJournaled()) {
        const bytes = reportRecordBytes(params);
        if (bytes > REPORT_MAX_REPLICATED_BYTES) throw new PosError('VALIDATION', reportTooLargeMessage(bytes), { bytes });
      }
      this.s.journalUnder('report.record', params);
    }
    const id = this.apply(params);
    const row = this.row(id);
    const reader = { ids: new Set(items.map((i) => i.id)), scope: read.scope };
    return { ...toSummary(row), snapshot: params.snapshot, baselineId: params.baselineId, budget: params.budget, ...(await this.pointValues(project, row, reader)) };
  }

  /**
   * Mesures de l'encart « Avancement » au jour du point (tranche l3-4, L3.7-b) : la règle unique `computeProgressMeasures` sur les
   * éléments lus par l'auteur, avec le tableau « Temps » (`timesheets.summary`, décision à blanc, lu seulement si la méthode suit la
   * charge). Tableau non lu (refus, échec) : réalisé et reste « non lus », dits, jamais 0.
   */
  private async measuresAtCreation(project: Project, items: readonly Item[], excluded: ReadonlySet<string>): Promise<ProgressMeasures> {
    const def = this.s.projects.methodOf(project);
    let times = null;
    if (resolveFinanceConfig(def).config?.workload && this.may('timesheets.summary', project.id)) {
      try {
        times = await this.app.call('timesheets.summary', { projectId: project.id });
      } catch {
        times = null;
      }
    }
    return computeProgressMeasures(def, items, times, excluded);
  }

  /**
   * Documents du projet que le compte lit (tranches l3-4 et l3-4b) : `documents.list` (archivés compris, lecture décidée à blanc), qui
   * ne rend que les documents non supprimés dont il lit l'élément. Sans cette lecture : refus clair (`path` : le paramètre contrôlé),
   * rien n'est enregistré, aucun refus inscrit.
   */
  private async readableDocuments(project: Project, path: string, what: string) {
    if (!this.may('documents.list', project.id)) {
      const message = `Votre compte ne lit pas les documents de ce projet : ${what}. Rien n’a été enregistré.`;
      throw new PosError('VALIDATION', message, [{ path, message }]);
    }
    return new Map((await this.app.call('documents.list', { projectId: project.id, includeArchived: true })).map((d) => [d.item.id, d]));
  }

  /**
   * Pièces d'un point (tranche l3-4, L3.8-d ; l3-4b, pièces ajoutées après le point) : **seule** fonction de contrôle, pour `create`
   * comme pour `update`. Chaque identifiant doit être un document du projet que le compte lit (`readableDocuments`) ; sinon : refus
   * clair, rien n'est enregistré. Gardées : référence, titre et version courante ; aucun contenu.
   */
  private async readablePieces(project: Project, ids: readonly string[], path = 'pieces'): Promise<ReportFrozenPiece[]> {
    if (ids.length === 0) return [];
    const refuse = (message: string) => new PosError('VALIDATION', message, [{ path, message }]);
    const docs = await this.readableDocuments(project, path, 'aucune pièce ne peut être liée au point');
    return ids.map((id) => {
      const d = docs.get(id);
      if (!d) throw refuse('Une pièce choisie n’est plus un document lisible de ce projet (supprimée, ou non lue par votre compte). Rien n’a été enregistré.');
      return { id, ref: d.item.ref, title: d.item.title, version: d.currentVersion };
    });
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
   * Édition diffusée à rattacher (tranche l3-4b, L3.8-e), relue **avant** la transaction sous les droits du compte : le document est un
   * document du projet qu'il lit (`documents.list`, comme une pièce), puis la version est relue (`documents.get`) : numéro, nom du
   * fichier, empreinte, taille et date. Version inconnue ou fichier altéré : refus clair, rien n'est écrit. Aucun état, aucun visa.
   */
  private async editionOf(project: Project, e: { documentId: string; versionId: string }): Promise<ReportEdition> {
    const refuse = (message: string) => new PosError('VALIDATION', message, [{ path: 'edition', message }]);
    const docs = await this.readableDocuments(project, 'edition', 'l’édition ne peut pas être rattachée au point');
    if (!docs.has(e.documentId)) throw refuse('Le document de l’édition n’est plus un document lisible de ce projet (supprimé, ou non lu par votre compte). Rien n’a été enregistré.');
    const detail = await this.app.call('documents.get', { documentId: e.documentId });
    const v = detail.versions.find((x) => x.id === e.versionId);
    if (!v) throw refuse('Cette version n’existe pas dans ce document : l’édition n’est pas rattachée. Rien n’a été enregistré.');
    if (!v.intact) throw refuse('Le fichier de cette version a disparu ou a été altéré : l’édition n’est pas rattachée. Rien n’a été enregistré.');
    return { documentId: e.documentId, versionId: v.id, version: v.version, fileName: v.fileName, sha256: v.sha256, size: v.size, at: v.createdAt };
  }

  /**
   * Change la météo et le commentaire (jamais le cliché) ; `rev` lue, sinon `CONFLICT` (règle de révision commune).
   * Tranche l3-4b : rattache aussi une édition diffusée (`edition`) et des pièces ajoutées après le point (`addedPieces`) à l'annexe du
   * point, en ajout seul. Contrôles des documents **avant** la transaction (lectures sous les droits du compte) ; une pièce figée à la
   * création est refusée ; une version ou une pièce déjà rattachée ne change rien : rejouée sans autre changement, la demande rend le
   * point tel quel, sans contrôle de la révision (reprise d'un rattachement dont la réponse a été perdue).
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
      added = await this.readablePieces(project, extra.addedPieces ?? [], 'addedPieces');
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
        // Relance 1 (C2) : un compte qui ne lit pas tout le projet et son budget ne voit pas les choix gardés ; il ne les remplace pas.
        if (!this.readsWholeDeck(before.project_id)) {
          const message = 'Votre compte ne lit pas tout le projet et son budget : il ne voit pas les notes et images gardées avec ce point et ne peut pas les remplacer. Rien n’a été enregistré.';
          throw new PosError('VALIDATION', message, [{ path: 'deck', message }]);
        }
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
