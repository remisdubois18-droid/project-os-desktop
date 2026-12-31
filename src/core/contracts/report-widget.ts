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
export const REPORT_DIMS = ['project', 'program', 'direction', 'person', 'type', 'state', 'category', 'situation', 'phase', 'method', 'urgency', 'due_month', 'created_month', 'budget_year'] as const;
export type FixedDim = (typeof REPORT_DIMS)[number];

export const REPORT_MEASURES = ['count', 'done_share', 'late', 'blocked', 'planned', 'committed', 'actual', 'risks', 'cost', 'load_days', 'spent'] as const;
export type FixedMeasure = (typeof REPORT_MEASURES)[number];

/** `other` : un nombre avec sa propre unité (« h », « km », « sur 5 »), lue dans la méthode. */
export type ReportUnit = 'count' | 'percent' | 'amount' | 'days' | 'other';

/* ------------------------------------------------------------------ Champs de la méthode (D-1388) */

/**
 * Sortes de champ dont les valeurs rangent les lignes. Un texte libre n'en est pas : presque chaque ligne aurait la sienne. Une date se range par mois.
 */
export const FIELD_DIM_TYPES = ['enum', 'multienum', 'boolean', 'person', 'people', 'reference', 'references', 'date'] as const;
export type FieldDimType = (typeof FIELD_DIM_TYPES)[number];
/** Rangement par un champ : sa sorte fait partie de son identité, pour que deux méthodes qui nomment pareil deux champs différents ne se mélangent pas. */
export type FieldDim = `field:${FieldDimType}:${string}`;
/** Somme ou moyenne d'un champ « nombre ». */
export type FieldMeasure = `${FieldTotal}:${string}`;
export const FIELD_TOTALS = ['sum', 'avg'] as const;
export type FieldTotal = (typeof FIELD_TOTALS)[number];

export type ReportDim = FixedDim | FieldDim;
export type ReportMeasure = FixedMeasure | FieldMeasure;

/** Clé d'un champ, comme dans une méthode (`KEY_PATTERN` ; ce fichier ne peut pas la lire là-bas, la méthode cite les graphiques). */
const FIELD_KEY = '[a-z][a-z0-9_]*';
const DIM_PATTERN = new RegExp(`^field:(${FIELD_DIM_TYPES.join('|')}):(${FIELD_KEY})$`);
const MEASURE_PATTERN = new RegExp(`^(sum|avg):(${FIELD_KEY})$`);

export const fieldOfDim = (d: ReportDim | null): { type: FieldDimType; key: string } | null => {
  const m = d === null ? null : DIM_PATTERN.exec(d);
  return m ? { type: m[1] as FieldDimType, key: m[2]! } : null;
};
export const fieldOfMeasure = (m: ReportMeasure): { total: FieldTotal; key: string } | null => {
  const x = MEASURE_PATTERN.exec(m);
  return x ? { total: x[1] as FieldTotal, key: x[2]! } : null;
};
export const isFieldDim = (d: ReportDim | null): d is FieldDim => fieldOfDim(d) !== null;
export const isFieldMeasure = (m: ReportMeasure): m is FieldMeasure => fieldOfMeasure(m) !== null;

/** Champ tel qu'il s'appelait quand l'encart l'a choisi : un titre, un modèle ou une page Word le nomment sans relire la méthode. */
export const reportFieldSchema = z.strictObject({
  key: z.string().regex(new RegExp(`^${FIELD_KEY}$`)).max(120),
  type: z.enum([...FIELD_DIM_TYPES, 'number']),
  label: z.string().trim().min(1).max(120).regex(/^[^\r\n]*$/),
  /** Unité d'un nombre. */
  unit: z.string().trim().min(1).max(40).regex(/^[^\r\n]*$/).optional(),
});
export type ReportField = z.infer<typeof reportFieldSchema>;
/** Champs d'un encart : ceux que citent ses mesures, ses rangements et ses filtres. */
export type WithFields = { fields?: readonly ReportField[] | undefined };

const sameField = (key: string, type: ReportField['type']) => (f: ReportField) => f.key === key && f.type === type;
/** Le champ que cite un rangement ou une mesure ; absent : ce n'en est pas un, ou l'encart ne le connaît pas. */
export function fieldNamed(id: ReportDim | ReportMeasure, fields: readonly ReportField[] | undefined): ReportField | undefined {
  const dim = fieldOfDim(id as ReportDim);
  if (dim) return fields?.find(sameField(dim.key, dim.type));
  const measure = fieldOfMeasure(id as ReportMeasure);
  return measure ? fields?.find(sameField(measure.key, 'number')) : undefined;
}

/** Une personne, sous toutes ses formes : elle se choisit à la lecture, et le temps passé ne se compare pas entre personnes (D-553). */
export const isPersonDim = (d: ReportDim | null): boolean => d === 'person' || ['person', 'people'].includes(fieldOfDim(d)?.type ?? '');
export const isMonthDim = (d: ReportDim | null): boolean => d === 'due_month' || d === 'created_month' || fieldOfDim(d)?.type === 'date';
/** Rangement dont une valeur peut s'enregistrer dans un filtre. Une personne, un élément lié ou un mois se choisissent à la lecture : ils sont propres à un projet ou à un moment. */
export const canKeepFilter = (d: ReportDim): boolean => (isFieldDim(d) ? ['enum', 'multienum', 'boolean'].includes(fieldOfDim(d)!.type) : d !== 'person');

/** Ce que chaque sorte de ligne permet : mesures et rangements. */
export const REPORT_SOURCE_DEFS: Record<ReportSource, { label: string; noun: [string, string]; measures: readonly FixedMeasure[]; dims: readonly FixedDim[] }> = {
  items: {
    label: 'Tâches et autres éléments suivis',
    noun: ['élément', 'éléments'],
    measures: ['count', 'done_share', 'late', 'blocked', 'spent'],
    dims: ['project', 'person', 'situation', 'category', 'state', 'type', 'phase', 'program', 'direction', 'due_month', 'created_month'],
  },
  projects: {
    label: 'Projets',
    noun: ['projet', 'projets'],
    measures: ['count', 'done_share', 'late', 'blocked', 'risks', 'planned', 'committed', 'actual', 'spent'],
    dims: ['project', 'program', 'direction', 'situation', 'phase', 'method', 'created_month', 'budget_year'],
  },
  requests: {
    label: 'Demandes',
    noun: ['demande', 'demandes'],
    measures: ['count', 'cost', 'load_days'],
    dims: ['state', 'urgency', 'person', 'direction', 'program', 'due_month', 'created_month'],
  },
};

export const REPORT_MEASURE_DEFS: Record<FixedMeasure, { label: string; unit: ReportUnit }> = {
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
  spent: { label: 'Temps passé', unit: 'other' },
};

export const REPORT_DIM_LABELS: Record<FixedDim, string> = {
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
  budget_year: 'Année du budget',
};

const LOST_FIELD = 'Champ retiré';
/** Nom d'un rangement : celui de l'application, ou celui du champ. */
export const dimLabel = (d: ReportDim, fields?: readonly ReportField[]): string => (isFieldDim(d) ? (fieldNamed(d, fields)?.label ?? LOST_FIELD) : REPORT_DIM_LABELS[d]);
/** Nom d'une mesure : un champ se nomme seul pour sa somme, sa moyenne se dit. */
export function measureLabel(m: ReportMeasure, fields?: readonly ReportField[]): string {
  const own = fieldOfMeasure(m);
  if (!own) return REPORT_MEASURE_DEFS[m as FixedMeasure].label;
  const label = fieldNamed(m, fields)?.label ?? LOST_FIELD;
  return own.total === 'avg' ? `${label} (moyenne)` : label;
}
/** Deux mesures d'un même graphique partagent leur axe : même genre d'unité, et même unité pour deux champs. */
export const axisOf = (m: ReportMeasure, fields?: readonly ReportField[]): string => (isFieldMeasure(m) ? `champ ${fieldNamed(m, fields)?.unit ?? ''}` : m === 'spent' ? m : REPORT_MEASURE_DEFS[m as FixedMeasure].unit);

/** Rangements communs à plusieurs sortes de lignes : un clic sur l'un d'eux filtre tous les cadres qui le connaissent. */
export const REPORT_SHARED_DIMS = ['project', 'program', 'direction', 'person'] as const satisfies readonly FixedDim[];

const dimSchema = z.union([z.enum(REPORT_DIMS), z.templateLiteral(['field:', z.enum(FIELD_DIM_TYPES), ':', z.string().max(120)]).refine((v) => DIM_PATTERN.test(v), 'Rangement inconnu.')]);
const measureSchema = z.union([z.enum(REPORT_MEASURES), z.templateLiteral([z.enum(FIELD_TOTALS), ':', z.string().max(120)]).refine((v) => MEASURE_PATTERN.test(v), 'Mesure inconnue.')]);

/** Finesse d'un rangement par mois (D-1538) ; absente, l'application passe seule du mois à l'année quand la période est longue. */
export const REPORT_PERIODS = ['month', 'quarter', 'year'] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export const REPORT_WIDGET_KINDS = ['number', 'bar', 'line', 'table'] as const;
export type ReportWidgetKind = (typeof REPORT_WIDGET_KINDS)[number];

/** Les lignes dont la valeur de `dim` est l'une de `keys` ; clé vide : « Sans … ». */
export const reportFilterSchema = z.strictObject({ dim: dimSchema, keys: z.array(z.string().max(300)).min(1, 'Choisissez au moins une valeur.').max(200, 'Au plus 200 valeurs dans un filtre.') });
export type ReportFilter = z.infer<typeof reportFilterSchema>;

/** Filtre enregistré : jamais une personne (voir l'en-tête). */
export const savedReportFilterSchema = reportFilterSchema
  .refine((f) => !isPersonDim(f.dim), 'Une personne se choisit à la lecture du rapport : elle ne s’enregistre pas.')
  .refine((f) => isPersonDim(f.dim) || canKeepFilter(f.dim), 'Ce champ se filtre à la lecture du rapport : son filtre ne s’enregistre pas.');

export const reportLine = (label: string, max: number) => z.string().trim().max(max, `${label} : ${max} signes au plus.`).regex(/^[^\r\n]*$/, `${label} : sur une seule ligne.`);

/** Ce qu'un graphique compte et comment il le montre, sans sa place sur la page. */
const chartShape = {
  id: z.string().regex(/^[a-z0-9-]{1,40}$/, 'Identifiant de cadre invalide.'),
  /** Vide : titre écrit par l'application d'après les réglages. */
  title: reportLine('Titre', 120),
  kind: z.enum(REPORT_WIDGET_KINDS),
  source: z.enum(REPORT_SOURCES),
  measures: z.array(measureSchema).min(1, 'Choisissez ce que l’on compte.').max(4, 'Au plus quatre mesures dans un cadre.'),
  group: dimSchema.nullable(),
  /** Détail de chaque barre ou ligne ; une seule mesure alors. */
  split: dimSchema.nullable(),
  /** Pour un rangement ou un détail par mois ; absent : l'application choisit. */
  period: z.enum(REPORT_PERIODS).optional(),
  filters: z.array(savedReportFilterSchema).max(8, 'Au plus huit filtres dans un cadre.'),
  /** Champs de la méthode que cite l'encart (D-1388) ; absent : il n'en cite aucun. */
  fields: z.array(reportFieldSchema).min(1).max(14).optional(),
} as const;

type ChartShape = z.infer<z.ZodObject<typeof chartShape>>;

export const NO_TIME_BY_PERSON = 'Le temps passé ne se compare pas entre personnes : rangez autrement.';

type Cited = Pick<ChartShape, 'measures' | 'group' | 'split'> & { filters: readonly { dim: ReportDim }[] };
export const dimsOf = (w: Cited): ReportDim[] => [w.group, w.split, ...w.filters.map((f) => f.dim)].filter((d) => d !== null);
/** Champs que cite un encart, dans l'ordre de ses réglages, une fois chacun ; `null` : l'encart n'en connaît pas le nom. */
export function citedFields(w: Cited & WithFields): (ReportField | null)[] {
  const all = [...w.measures.filter(isFieldMeasure), ...dimsOf(w).filter(isFieldDim)].map((id) => fieldNamed(id, w.fields) ?? null);
  return all.filter((f, i) => all.indexOf(f) === i);
}
/** L'encart cite un champ ou le temps passé : il compte aussi les éléments sans statut ni échéance, comme une ligne de budget (D-1388). */
export const usesFields = (w: Cited): boolean => w.measures.some((m) => m === 'spent' || isFieldMeasure(m)) || dimsOf(w).some(isFieldDim);

/** Seuls ces montants se répartissent par année du budget (D-1537) : un retard ou un risque n'a pas d'année de dépense. */
export const isBudgetMeasure = (m: ReportMeasure): m is 'planned' | 'committed' | 'actual' => m === 'planned' || m === 'committed' || m === 'actual';
export const usesBudgetYear = (w: Cited): boolean => dimsOf(w).includes('budget_year');
export const ranksByMonth = (w: Pick<ChartShape, 'group' | 'split'>): boolean => isMonthDim(w.group) || isMonthDim(w.split);
const PERIOD_WORDS: Record<ReportPeriod, string> = { month: 'Mois', quarter: 'Trimestre', year: 'Année' };
/** Nom d'un rangement dans l'encart : « Trimestre de l'échéance » quand la personne a choisi le trimestre. */
export const placeLabel = (d: ReportDim, w: { period?: ReportPeriod | undefined } & WithFields): string =>
  w.period && (d === 'due_month' || d === 'created_month') ? REPORT_DIM_LABELS[d].replace('Mois', PERIOD_WORDS[w.period]) : dimLabel(d, w.fields);

/** Un graphique impossible à calculer ou à lire est refusé avec sa raison. */
function checkChart(w: ChartShape, ctx: z.RefinementCtx): void {
  const src = REPORT_SOURCE_DEFS[w.source];
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  // Une demande n'a pas de méthode, donc aucun champ.
  const known = (id: ReportDim | ReportMeasure): boolean => w.source !== 'requests' && fieldNamed(id, w.fields) !== undefined;
  const cited = citedFields(w);
  if (cited.length !== (w.fields?.length ?? 0) || w.fields?.some((f) => !cited.includes(f))) issue('Les champs de l’encart ne vont pas avec ses réglages.');
  if (w.measures.includes('spent') && dimsOf(w).some(isPersonDim)) issue(NO_TIME_BY_PERSON);
  if (w.measures.some((m) => !(isFieldMeasure(m) ? known(m) : src.measures.includes(m)))) issue(`Cette mesure n’existe pas pour « ${src.label} ».`);
  if (new Set(w.measures).size !== w.measures.length) issue('La même mesure est choisie deux fois.');
  if (dimsOf(w).some((d) => !(isFieldDim(d) ? known(d) : src.dims.includes(d)))) issue(`Ce rangement n’existe pas pour « ${src.label} ».`);
  if (new Set(w.filters.map((f) => f.dim)).size !== w.filters.length) issue('Deux filtres portent sur la même chose.');
  if (w.kind === 'number' && (w.group !== null || w.split !== null || w.measures.length > 1)) issue('Un nombre montre une seule mesure, sans rangement.');
  if (w.kind !== 'number' && w.group === null) issue('Choisissez comment ranger les lignes.');
  if (w.split !== null && (w.split === w.group || w.measures.length > 1)) issue('Un détail demande une seule mesure et un autre rangement.');
  if (w.kind === 'line' && !isMonthDim(w.group)) issue('Une courbe suit les mois : rangez par mois.');
  if (usesBudgetYear(w) && !w.measures.every(isBudgetMeasure)) issue('L’année du budget ne range que le prévu, le commandé et le payé.');
  if (w.period !== undefined && !ranksByMonth(w)) issue('La période ne vaut que pour un rangement par mois.');
  if (w.kind !== 'table' && new Set(w.measures.map((m) => axisOf(m, w.fields))).size > 1) issue('Un même graphique ne mélange pas des unités différentes : choisissez un tableau.');
}

/** Encart d'un rapport : `size` est posé à la souris (D-700) et l'emporte sur `wide`. */
export const reportWidgetSchema = z.strictObject({ ...chartShape, wide: z.boolean(), size: blockSizeSchema.optional() }).superRefine(checkChart);
export type ReportWidget = z.infer<typeof reportWidgetSchema>;
/** Place d'un encart : celle posée à la souris, sinon toute la largeur si elle est demandée, le quart pour un nombre, la moitié pour le reste. */
export const reportWidgetSize = (w: Pick<ReportWidget, 'size' | 'wide' | 'kind'>): BlockSize => w.size ?? { w: w.wide ? 12 : w.kind === 'number' ? 3 : 6 };

/** Graphiques calculés en une demande : les trente encarts d'une méthode et les douze d'une personne. */
export const PROJECT_CHARTS_MAX = 42;

/** Rangements qui n'ont qu'une valeur, ou aucune, dans un seul projet. */
export const PROJECT_CHART_DIMS = ['situation', 'state', 'category', 'type', 'person', 'phase', 'due_month', 'created_month'] as const satisfies readonly FixedDim[];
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
  if (dimsOf(w).some((d) => !isFieldDim(d) && !(PROJECT_CHART_DIMS as readonly ReportDim[]).includes(d))) issue('Ce rangement n’a pas de sens dans un seul projet.');
});
export type ProjectChart = z.infer<typeof projectChartSchema>;

/** Ce qu'une sorte de lignes permet, dans un seul projet ou sur tous : les choix que proposent les réglages d'un graphique, hors champs de la méthode. */
export function chartChoices(source: ReportSource, inProject: boolean): { measures: readonly FixedMeasure[]; dims: readonly FixedDim[]; kinds: readonly ReportWidgetKind[] } {
  const { measures, dims } = REPORT_SOURCE_DEFS[source];
  if (!inProject) return { measures, dims, kinds: REPORT_WIDGET_KINDS };
  const own = dims.filter((d) => (PROJECT_CHART_DIMS as readonly FixedDim[]).includes(d));
  return source === 'projects' ? { measures: measures.filter((m) => m !== 'count'), dims: [], kinds: ['number'] } : { measures, dims: own, kinds: REPORT_WIDGET_KINDS };
}
