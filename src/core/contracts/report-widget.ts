/**
 * Un graphique composé par la personne : ce qu'il compte et comment il le montre. Partagé par les rapports sur tous les projets (D-577), le
 * tableau de bord d'un projet (D-699) et celui que compose une méthode (D-701) : un seul vocabulaire, un seul contrôle, un seul calcul
 * (`core/portfolio/reporting.ts`).
 */
import { z } from 'zod';
import { blockSizeSchema, type BlockSize } from './block-size';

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
  done_share: { label: 'Avancement', unit: 'percent' },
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

/** Les lignes dont la valeur de `dim` est l'une de `keys` ; clé vide : « Sans … ». */
export const reportFilterSchema = z.strictObject({ dim: z.enum(REPORT_DIMS), keys: z.array(z.string().max(300)).min(1, 'Choisissez au moins une valeur.').max(200, 'Au plus 200 valeurs dans un filtre.') });
export type ReportFilter = z.infer<typeof reportFilterSchema>;

/** Filtre enregistré : jamais une personne (voir l'en-tête). */
export const savedReportFilterSchema = reportFilterSchema.refine((f) => f.dim !== 'person', 'Une personne se choisit à la lecture du rapport : elle ne s’enregistre pas.');

export const reportLine = (label: string, max: number) => z.string().trim().max(max, `${label} : ${max} signes au plus.`).regex(/^[^\r\n]*$/, `${label} : sur une seule ligne.`);

/** Ce qu'un graphique compte et comment il le montre, sans sa place sur la page. */
const chartShape = {
  id: z.string().regex(/^[a-z0-9-]{1,40}$/, 'Identifiant de cadre invalide.'),
  /** Vide : titre écrit par l'application d'après les réglages. */
  title: reportLine('Titre', 120),
  kind: z.enum(REPORT_WIDGET_KINDS),
  source: z.enum(REPORT_SOURCES),
  measures: z.array(z.enum(REPORT_MEASURES)).min(1, 'Choisissez ce que l’on compte.').max(4, 'Au plus quatre mesures dans un cadre.'),
  group: z.enum(REPORT_DIMS).nullable(),
  /** Détail de chaque barre ou ligne ; une seule mesure alors. */
  split: z.enum(REPORT_DIMS).nullable(),
  filters: z.array(savedReportFilterSchema).max(8, 'Au plus huit filtres dans un cadre.'),
} as const;

type ChartShape = z.infer<z.ZodObject<typeof chartShape>>;

/** Un graphique impossible à calculer ou à lire est refusé avec sa raison. */
function checkChart(w: ChartShape, ctx: z.RefinementCtx): void {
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
}

/** Encart d'un rapport : `size` est posé à la souris (D-700) et l'emporte sur `wide`. */
export const reportWidgetSchema = z.strictObject({ ...chartShape, wide: z.boolean(), size: blockSizeSchema.optional() }).superRefine(checkChart);
export type ReportWidget = z.infer<typeof reportWidgetSchema>;
/** Place d'un encart : celle posée à la souris, sinon toute la largeur si elle est demandée, le quart pour un nombre, la moitié pour le reste. */
export const reportWidgetSize = (w: Pick<ReportWidget, 'size' | 'wide' | 'kind'>): BlockSize => w.size ?? { w: w.wide ? 12 : w.kind === 'number' ? 3 : 6 };

/** Graphiques calculés en une demande : les trente encarts d'une méthode et les douze d'une personne. */
export const PROJECT_CHARTS_MAX = 42;

/** Rangements qui n'ont qu'une valeur, ou aucune, dans un seul projet. */
export const PROJECT_CHART_DIMS = ['situation', 'state', 'category', 'type', 'person', 'phase', 'due_month', 'created_month'] as const satisfies readonly ReportDim[];
export const PROJECT_CHART_SOURCES = ['items', 'projects'] as const satisfies readonly ReportSource[];

/**
 * Graphique du tableau de bord d'un projet (D-699) : les éléments suivis du projet, ou un nombre du projet lui-même (budget, risques). Les
 * demandes n'y sont pas : elles ne sont à aucun projet, et restent entre administrateurs dans une équipe (D-543).
 */
export const projectChartSchema = z.strictObject(chartShape).superRefine((w, ctx) => {
  checkChart(w, ctx);
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (!(PROJECT_CHART_SOURCES as readonly ReportSource[]).includes(w.source)) issue('Les demandes ne se comptent pas dans un projet.');
  if (w.source === 'projects' && w.kind !== 'number') issue('Pour le projet lui-même, choisissez « Un nombre ».');
  if (w.source === 'projects' && w.measures.includes('count')) issue('Un projet ne se compte pas lui-même : choisissez une autre mesure.');
  if ([w.group, w.split, ...w.filters.map((f) => f.dim)].some((d) => d !== null && !(PROJECT_CHART_DIMS as readonly ReportDim[]).includes(d))) issue('Ce rangement n’a pas de sens dans un seul projet.');
});
export type ProjectChart = z.infer<typeof projectChartSchema>;

/** Ce qu'une sorte de lignes permet, dans un seul projet ou sur tous : les choix que proposent les réglages d'un graphique. */
export function chartChoices(source: ReportSource, inProject: boolean): { measures: readonly ReportMeasure[]; dims: readonly ReportDim[]; kinds: readonly ReportWidgetKind[] } {
  const { measures, dims } = REPORT_SOURCE_DEFS[source];
  if (!inProject) return { measures, dims, kinds: REPORT_WIDGET_KINDS };
  const own = dims.filter((d) => (PROJECT_CHART_DIMS as readonly ReportDim[]).includes(d));
  return source === 'projects' ? { measures: measures.filter((m) => m !== 'count'), dims: [], kinds: ['number'] } : { measures, dims: own, kinds: REPORT_WIDGET_KINDS };
}
