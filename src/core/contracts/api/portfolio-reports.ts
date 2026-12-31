/**
 * CONTRAT DE MODULE « portfolio », partie « rapports » (D-577). Un **rapport** est une page de cadres composés par la personne sur les
 * projets, les éléments suivis et les demandes. Seule la composition est enregistrée : les valeurs sont recalculées à chaque lecture
 * (`core/portfolio/reporting.ts`), le même calcul servant l'écran, le détail d'une valeur et l'export.
 *
 * Une personne se choisit à la lecture et ne s'enregistre pas dans un rapport : la composition ne porte aucun nom de personne.
 */
import { z } from 'zod';
import type { Id, Timestamp, UnreadableCount } from '../entities';
import {
  PROJECT_CHARTS_MAX,
  projectChartSchema,
  REPORT_SHARED_DIMS,
  REPORT_SOURCES,
  reportFilterSchema,
  reportLine,
  reportWidgetSchema,
  savedReportFilterSchema,
  type ReportDim,
  type ReportField,
  type ReportMeasure,
  type ReportSource,
  type ReportUnit,
} from '../report-widget';
import { idSchema, type ModuleApi } from './common';
import type { ScreenExportFormat } from './documents-exports';
import { FlowRhythmSchema, type FlowRhythm } from './flows';

export * from '../report-widget';

export const REPORT_WIDGETS_MAX = 20;
export const REPORTS_MAX = 60;

const definitionSchema = z.strictObject({
  /** Projets clôturés et archivés compris. */
  includeClosed: z.boolean(),
  /** Devise des montants ; les autres sont comptées à part et dites. */
  currency: reportLine('Devise', 16).pipe(z.string().min(1, 'La devise est obligatoire.')),
  filters: z.array(savedReportFilterSchema).max(4, 'Au plus quatre filtres de page.').refine((fs) => fs.every((f) => (REPORT_SHARED_DIMS as readonly ReportDim[]).includes(f.dim)), 'Ce filtre ne vaut que pour un cadre.'),
  widgets: z
    .array(reportWidgetSchema)
    .max(REPORT_WIDGETS_MAX, `Au plus ${REPORT_WIDGETS_MAX} cadres dans un rapport.`)
    .refine((ws) => new Set(ws.map((w) => w.id)).size === ws.length, 'Deux cadres ont le même identifiant.'),
});
export type ReportDefinition = z.infer<typeof definitionSchema>;

export interface PortfolioReport {
  id: Id;
  name: string;
  definition: ReportDefinition;
  archivedAt: Timestamp | null;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
}

/* ------------------------------------------------------------------ Résultat */

export interface ReportKey {
  key: string;
  label: string;
}

export interface ReportGroup extends ReportKey {
  /** Une valeur par série, dans l'ordre de `series` ; null : rien à calculer (part sans dénominateur, montant absent). */
  values: (number | null)[];
  /** Valeur de la rangée entière, avec « Détailler par » (D-1538) : chaque ligne n'y compte qu'une fois. */
  total?: number | null;
  /** Réunion des petites catégories : ne se choisit pas d'un clic. */
  others: boolean;
  /** Clés réunies (année, ou « Autres »), pour le détail. */
  keys: string[];
}

/** Unité lue dans la méthode, avec son texte (« € HT », « h », « sur 5 »). */
export interface OwnUnit {
  unit: ReportUnit;
  text: string;
}

export interface ReportSeries extends ReportKey {
  measure: ReportMeasure;
  /** Champ ou temps passé (D-1388) : l'unité des lignes comptées. Absent : celle de la mesure, et la devise du rapport. */
  own?: OwnUnit;
  /** Clés réunies dans la série (« Autres »), pour le détail. */
  keys: string[];
}

export interface ReportWidgetResult {
  id: string;
  /** Titre à montrer : celui de la personne, sinon celui de l'application. */
  title: string;
  series: ReportSeries[];
  groups: ReportGroup[];
  /** Valeur de l'ensemble, par mesure du cadre. */
  totals: (number | null)[];
  /** Valeur de chaque colonne d'un détail (D-1538), dans l'ordre de `series`. */
  seriesTotals?: (number | null)[];
  /** Lignes retenues. */
  count: number;
  /** Ce qui n'est pas dans le résultat, en phrases (autre devise, montant absent, sans date…). */
  notes: string[];
  /** Filtres posés à la lecture que ce cadre ne connaît pas. */
  ignored: ReportDim[];
  /** Champs que cite le cadre, sous leur nom d'aujourd'hui (D-1388) ; absent : il n'en cite aucun. */
  fields?: ReportField[];
}

/** Champ que l'on peut choisir dans les réglages d'un encart (D-1388). */
export interface ReportFieldChoice extends ReportField {
  /** Champ d'un élément, ou de la fiche du projet. */
  source: 'items' | 'projects';
  /** Types d'éléments qui le portent, par leur nom ; vide pour la fiche du projet. */
  types: string[];
  /** Choix que prévoient les méthodes, par leur nom ; absent : ce n'est pas une liste de choix. */
  values?: string[];
  /** Une même méthode emploie cette clé pour plusieurs types : le choisir ne garde que les siens. */
  apart?: true;
}

/**
 * Valeur d'un filtre qu'aucune ligne comptée ne porte. `why` : projet clôturé ou archivé (`closed`), à la corbeille (`trash`), valeur
 * disparue (`gone`) ; null : la valeur existe, elle n'a seulement aucune ligne. Le nom dit déjà pourquoi.
 */
export interface ReportFilterName extends ReportKey {
  dim: ReportDim;
  why: 'closed' | 'trash' | 'gone' | null;
}

export interface ReportRun {
  widgets: ReportWidgetResult[];
  /** Valeurs présentes pour chaque filtre de page. */
  options: Partial<Record<ReportDim, ReportKey[]>>;
  /** Valeurs des filtres qui n'ont aucune ligne comptée. */
  filterNames: ReportFilterName[];
  /** Devises présentes, la plus fréquente d'abord. */
  currencies: string[];
  /** Champs des méthodes des projets comptés, et si l'une d'elles suit le temps passé. */
  fields: ReportFieldChoice[];
  time: boolean;
  /** Fiches qui ne se lisent pas (D-532), par projet : aucun cadre ne les compte ; absent s'il n'y en a pas, ou sans cadre sur les projets. */
  unreadable?: UnreadableCount[];
}

/** Graphiques d'un projet, dans l'ordre demandé ; `currency` : la devise du budget du projet, celle de ses montants. */
export type ProjectChartsRun = Pick<ReportRun, 'widgets' | 'options' | 'filterNames' | 'fields' | 'time'> & { currency: string };

/** Ligne d'origine d'une valeur. */
export interface ReportRow {
  source: ReportSource;
  id: Id;
  projectId: Id | null;
  ref: string | null;
  title: string;
  project: string | null;
  state: string | null;
  person: string | null;
  due: string | null;
  late: boolean;
  blocked: boolean;
  /** Valeurs des mesures du cadre, dans leur ordre. */
  values: (number | null)[];
}

export interface ReportRows {
  title: string;
  measures: ReportMeasure[];
  /** Nom et unité de chaque mesure, dans leur ordre. */
  columns: Pick<ReportSeries, 'label' | 'measure' | 'own'>[];
  rows: ReportRow[];
  /** Nombre de lignes, au-delà de celles rendues. */
  total: number;
}

export const REPORT_ROWS_MAX = 500;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
/** Filtres de lecture : posés d'un clic ou par le choix d'une personne, jamais enregistrés. */
const readingSchema = reportFilterSchema.extend({
  /** Sorte de ligne du cadre où l'on a cliqué : un statut de demande ne filtre pas les tâches. Absent : toutes celles qui connaissent ce rangement. */
  source: z.enum(REPORT_SOURCES).optional(),
});
export type ReportReading = z.infer<typeof readingSchema>;
const reading = z.array(readingSchema).max(12, 'Trop de filtres.');

const projectCharts = z.array(projectChartSchema).max(PROJECT_CHARTS_MAX, `Au plus ${PROJECT_CHARTS_MAX} graphiques à la fois.`);

export const portfolioReportParams = {
  'portfolio.reports': z.undefined(),
  /** Calcule un rapport, enregistré ou en cours de composition. */
  'portfolio.runReport': z.strictObject({ today: isoDate, definition: definitionSchema, reading }),
  /** Lignes d'origine d'un cadre, ou d'une de ses valeurs (`group`, `split`). */
  'portfolio.reportRows': z.strictObject({
    today: isoDate,
    definition: definitionSchema,
    reading,
    widgetId: z.string().max(40),
    group: z.string().max(300).optional(),
    split: z.string().max(300).optional(),
  }),
  /** Graphiques du tableau de bord d'un projet (D-699), calculés sur ce projet seul. */
  'portfolio.projectCharts': z.strictObject({ projectId: idSchema, today: isoDate, charts: projectCharts }),
  /** Lignes d'origine d'un de ces graphiques, ou d'une de ses valeurs. */
  'portfolio.projectChartRows': z.strictObject({ projectId: idSchema, today: isoDate, chart: projectChartSchema, group: z.string().max(300).optional(), split: z.string().max(300).optional() }),
  /** Crée (sans `id`) ou modifie un rapport ; `rev` : version lue, obligatoire pour modifier. */
  'portfolio.saveReport': z.strictObject({
    id: idSchema.optional(),
    rev: z.number().int().min(1).optional(),
    name: reportLine('Nom du rapport', 120).pipe(z.string().min(1, 'Nom du rapport obligatoire.')),
    definition: definitionSchema,
  }),
  'portfolio.archiveReport': z.strictObject({ id: idSchema, archived: z.boolean() }),
  /** Dépôts automatiques réglés sur cet ordinateur (D-1545). */
  'portfolio.reportDeposits': z.undefined(),
  /** Règle le dépôt d'un rapport ; `folderPath` absent : le dossier déjà choisi. */
  'portfolio.setReportDeposit': z.strictObject({
    reportId: idSchema,
    folderPath: z.string().min(1).max(1024).optional(),
    format: z.enum(['pdf', 'xlsx']),
    every: FlowRhythmSchema,
    at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure attendue, par exemple 08:00.'),
  }),
  'portfolio.stopReportDeposit': z.strictObject({ reportId: idSchema }),
  /** Dépose tout de suite, au même endroit. */
  'portfolio.depositReport': z.strictObject({ reportId: idSchema }),
} as const;

/** Dépôt automatique d'un rapport dans un dossier (D-1545) : réglage de cet ordinateur, jamais dans l'Espace de travail. */
export interface ReportDeposit {
  reportId: Id;
  name: string;
  folder: string;
  format: ScreenExportFormat;
  every: FlowRhythm;
  at: string;
  /** Prochain moment, à l'heure de l'ordinateur (« AAAA-MM-JJTHH:MM »). */
  nextAt: string | null;
  last: { at: Timestamp; path: string } | null;
  /** Dernier essai manqué, tant qu'aucun dépôt n'a réussi depuis. */
  problem: { at: Timestamp; message: string } | null;
  /** Rapport mis de côté : rien n'est déposé tant qu'il l'est. */
  setAside: boolean;
}

export { definitionSchema as reportDefinitionSchema, reading as reportReadingSchema };

export interface PortfolioReportResults {
  'portfolio.reports': PortfolioReport[];
  'portfolio.runReport': ReportRun;
  'portfolio.reportRows': ReportRows;
  'portfolio.projectCharts': ProjectChartsRun;
  'portfolio.projectChartRows': ReportRows & { currency: string };
  'portfolio.saveReport': PortfolioReport;
  'portfolio.archiveReport': PortfolioReport;
  'portfolio.reportDeposits': ReportDeposit[];
  'portfolio.setReportDeposit': ReportDeposit;
  'portfolio.stopReportDeposit': { stopped: boolean };
  'portfolio.depositReport': { path: string };
}
export type PortfolioReportApi = ModuleApi<typeof portfolioReportParams, PortfolioReportResults>;
