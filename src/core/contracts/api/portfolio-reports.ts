/**
 * CONTRAT DE MODULE « portfolio », partie « rapports » (D-577). Un **rapport** est une page de cadres composés par la personne sur les
 * projets, les éléments suivis et les demandes. Seule la composition est enregistrée : les valeurs sont recalculées à chaque lecture
 * (`core/portfolio/reporting.ts`), le même calcul servant l'écran, le détail d'une valeur et l'export.
 *
 * Une personne se choisit à la lecture et ne s'enregistre pas dans un rapport : la composition ne porte aucun nom de personne.
 */
import { z } from 'zod';
import type { Id, Timestamp, UnreadableCount } from '../entities';
import { idSchema, type ModuleApi } from './common';

export const REPORT_SOURCES = ['items', 'projects', 'requests'] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];

/** Façons de ranger les lignes. Le mois se change en année quand la période est longue. */
export const REPORT_DIMS = ['project', 'program', 'direction', 'person', 'type', 'state', 'category', 'situation', 'phase', 'method', 'urgency', 'due_month', 'created_month'] as const;
export type ReportDim = (typeof REPORT_DIMS)[number];

export const REPORT_MEASURES = ['count', 'done_share', 'late', 'blocked', 'planned', 'committed', 'actual', 'risks', 'cost', 'load_days'] as const;
export type ReportMeasure = (typeof REPORT_MEASURES)[number];

export type ReportUnit = 'count' | 'percent' | 'amount' | 'days';

/** Ce que chaque sorte de ligne permet : mesures et rangements. */
export const REPORT_SOURCE_DEFS: Record<ReportSource, { label: string; noun: [string, string]; measures: readonly ReportMeasure[]; dims: readonly ReportDim[] }> = {
  items: {
    label: 'Tâches et autres éléments suivis',
    noun: ['élément', 'éléments'],
    measures: ['count', 'done_share', 'late', 'blocked'],
    dims: ['project', 'person', 'situation', 'category', 'state', 'type', 'phase', 'program', 'direction', 'due_month', 'created_month'],
  },
  projects: {
    label: 'Projets',
    noun: ['projet', 'projets'],
    measures: ['count', 'done_share', 'late', 'blocked', 'risks', 'planned', 'committed', 'actual'],
    dims: ['project', 'program', 'direction', 'situation', 'phase', 'method', 'created_month'],
  },
  requests: {
    label: 'Demandes',
    noun: ['demande', 'demandes'],
    measures: ['count', 'cost', 'load_days'],
    dims: ['state', 'urgency', 'person', 'direction', 'program', 'due_month', 'created_month'],
  },
};

export const REPORT_MEASURE_DEFS: Record<ReportMeasure, { label: string; unit: ReportUnit }> = {
  count: { label: 'Nombre', unit: 'count' },
  done_share: { label: 'Part terminée', unit: 'percent' },
  late: { label: 'En retard', unit: 'count' },
  blocked: { label: 'Bloqués', unit: 'count' },
  risks: { label: 'Risques ouverts', unit: 'count' },
  planned: { label: 'Budget prévu', unit: 'amount' },
  committed: { label: 'Commandé', unit: 'amount' },
  actual: { label: 'Payé', unit: 'amount' },
  cost: { label: 'Coût prévu', unit: 'amount' },
  load_days: { label: 'Charge prévue', unit: 'days' },
};

export const REPORT_DIM_LABELS: Record<ReportDim, string> = {
  project: 'Projet',
  program: 'Programme',
  direction: 'Direction ou service',
  person: 'Personne',
  type: 'Type',
  state: 'Statut',
  category: 'Avancement',
  situation: 'Situation',
  phase: 'Étape',
  method: 'Méthode',
  urgency: 'Urgence',
  due_month: 'Mois de l’échéance',
  created_month: 'Mois de création',
};

/** Rangements communs à plusieurs sortes de lignes : un clic sur l'un d'eux filtre tous les cadres qui le connaissent. */
export const REPORT_SHARED_DIMS = ['project', 'program', 'direction', 'person'] as const satisfies readonly ReportDim[];

export const REPORT_WIDGET_KINDS = ['number', 'bar', 'line', 'table'] as const;
export type ReportWidgetKind = (typeof REPORT_WIDGET_KINDS)[number];

export const REPORT_WIDGETS_MAX = 20;
export const REPORTS_MAX = 60;

/** Les lignes dont la valeur de `dim` est l'une de `keys` ; clé vide : « Sans … ». */
const filterSchema = z.strictObject({ dim: z.enum(REPORT_DIMS), keys: z.array(z.string().max(300)).min(1, 'Choisissez au moins une valeur.').max(200, 'Au plus 200 valeurs dans un filtre.') });
export type ReportFilter = z.infer<typeof filterSchema>;

/** Filtre enregistré : jamais une personne (voir l'en-tête). */
const savedFilter = filterSchema.refine((f) => f.dim !== 'person', 'Une personne se choisit à la lecture du rapport : elle ne s’enregistre pas.');

const line = (label: string, max: number) => z.string().trim().max(max, `${label} : ${max} signes au plus.`).regex(/^[^\r\n]*$/, `${label} : sur une seule ligne.`);

const widgetSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9-]{1,40}$/, 'Identifiant de cadre invalide.'),
    /** Vide : titre écrit par l'application d'après les réglages. */
    title: line('Titre', 120),
    kind: z.enum(REPORT_WIDGET_KINDS),
    source: z.enum(REPORT_SOURCES),
    measures: z.array(z.enum(REPORT_MEASURES)).min(1, 'Choisissez ce que l’on compte.').max(4, 'Au plus quatre mesures dans un cadre.'),
    group: z.enum(REPORT_DIMS).nullable(),
    /** Détail de chaque barre ou ligne ; une seule mesure alors. */
    split: z.enum(REPORT_DIMS).nullable(),
    filters: z.array(savedFilter).max(8, 'Au plus huit filtres dans un cadre.'),
    wide: z.boolean(),
  })
  .superRefine((w, ctx) => {
    const src = REPORT_SOURCE_DEFS[w.source];
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (w.measures.some((m) => !src.measures.includes(m))) issue(`Cette mesure n’existe pas pour « ${src.label} ».`);
    if (new Set(w.measures).size !== w.measures.length) issue('La même mesure est choisie deux fois.');
    if ([w.group, w.split, ...w.filters.map((f) => f.dim)].some((d) => d !== null && !src.dims.includes(d))) issue(`Ce rangement n’existe pas pour « ${src.label} ».`);
    if (new Set(w.filters.map((f) => f.dim)).size !== w.filters.length) issue('Deux filtres portent sur la même chose.');
    if (w.kind === 'number' && (w.group !== null || w.split !== null || w.measures.length > 1)) issue('Un nombre montre une seule mesure, sans rangement.');
    if (w.kind !== 'number' && w.group === null) issue('Choisissez comment ranger les lignes.');
    if (w.split !== null && (w.split === w.group || w.measures.length > 1)) issue('Un détail demande une seule mesure et un autre rangement.');
    if (w.kind === 'line' && w.group !== 'due_month' && w.group !== 'created_month') issue('Une courbe suit les mois : rangez par mois.');
    if (w.kind !== 'table' && new Set(w.measures.map((m) => REPORT_MEASURE_DEFS[m].unit)).size > 1) issue('Un même graphique ne mélange pas des unités différentes : choisissez un tableau.');
  });
export type ReportWidget = z.infer<typeof widgetSchema>;

const definitionSchema = z.strictObject({
  /** Projets clôturés et archivés compris. */
  includeClosed: z.boolean(),
  /** Devise des montants ; les autres sont comptées à part et dites. */
  currency: line('Devise', 16).pipe(z.string().min(1, 'La devise est obligatoire.')),
  filters: z.array(savedFilter).max(4, 'Au plus quatre filtres de page.').refine((fs) => fs.every((f) => (REPORT_SHARED_DIMS as readonly ReportDim[]).includes(f.dim)), 'Ce filtre ne vaut que pour un cadre.'),
  widgets: z
    .array(widgetSchema)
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
  /** Réunion des petites catégories : ne se choisit pas d'un clic. */
  others: boolean;
  /** Clés réunies (année, ou « Autres »), pour le détail. */
  keys: string[];
}

export interface ReportSeries extends ReportKey {
  measure: ReportMeasure;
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
  /** Lignes retenues. */
  count: number;
  /** Ce qui n'est pas dans le résultat, en phrases (autre devise, montant absent, sans date…). */
  notes: string[];
  /** Filtres posés à la lecture que ce cadre ne connaît pas. */
  ignored: ReportDim[];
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
  /** Fiches qui ne se lisent pas (D-532), par projet : aucun cadre ne les compte ; absent s'il n'y en a pas, ou sans cadre sur les projets. */
  unreadable?: UnreadableCount[];
}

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
  rows: ReportRow[];
  /** Nombre de lignes, au-delà de celles rendues. */
  total: number;
}

export const REPORT_ROWS_MAX = 500;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
/** Filtres de lecture : posés d'un clic ou par le choix d'une personne, jamais enregistrés. */
const readingSchema = filterSchema.extend({
  /** Sorte de ligne du cadre où l'on a cliqué : un statut de demande ne filtre pas les tâches. Absent : toutes celles qui connaissent ce rangement. */
  source: z.enum(REPORT_SOURCES).optional(),
});
export type ReportReading = z.infer<typeof readingSchema>;
const reading = z.array(readingSchema).max(12, 'Trop de filtres.');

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
  /** Crée (sans `id`) ou modifie un rapport ; `rev` : version lue, obligatoire pour modifier. */
  'portfolio.saveReport': z.strictObject({
    id: idSchema.optional(),
    rev: z.number().int().min(1).optional(),
    name: line('Nom du rapport', 120).pipe(z.string().min(1, 'Nom du rapport obligatoire.')),
    definition: definitionSchema,
  }),
  'portfolio.archiveReport': z.strictObject({ id: idSchema, archived: z.boolean() }),
} as const;

export { definitionSchema as reportDefinitionSchema, reading as reportReadingSchema, widgetSchema as reportWidgetSchema };

export interface PortfolioReportResults {
  'portfolio.reports': PortfolioReport[];
  'portfolio.runReport': ReportRun;
  'portfolio.reportRows': ReportRows;
  'portfolio.saveReport': PortfolioReport;
  'portfolio.archiveReport': PortfolioReport;
}
export type PortfolioReportApi = ModuleApi<typeof portfolioReportParams, PortfolioReportResults>;
