/**
 * Modèles de page, de rapport, de sondage et de tâche (D-714 ; UC-16, UC-26, UC-37), et abaques (D-1345) : ce qu'ils contiennent, et ce qui les rend lisibles. Noyau pur,
 * sans base ni horloge.
 *
 * Un modèle se garde depuis ce qui existe déjà et se réutilise là où l'on crée la même chose. Il ne cite ni projet, ni élément, ni date : une page
 * n'a plus ses valeurs reliées, un rapport n'a plus ses filtres de projet, un sondage n'a que ses questions, une tâche a des jours relatifs et des
 * rôles (mêmes règles que les modèles de projet, D-695). Le contenu est validé à l'écriture et à la lecture : il peut venir d'un autre poste.
 */
import { z } from 'zod';
import { NATIVE_LIMITS, nativeEditBlockSchema, nativePicturesSchema, type NativeEditBlock } from '../contracts/api/documents-native';
import type { LiveSource } from '../contracts/api/documents-live';
import { dimLabel, placeLabel, measureLabel, REPORT_SOURCE_DEFS, reportDefinitionSchema, type ReportDim, type ReportField, type ReportFilter, type ReportWidget, type ReportWidgetKind } from '../contracts/api/portfolio-reports';
import { budgetYearLabel } from '../portfolio/budget-years';
import { PosError } from '../contracts/errors';
import { inspectWhiteboardImage, whiteboardImageBytes } from '../diagrams/whiteboard-image';
import { addedBoardId } from '../domain/project-boards';
import { safeRichLink } from '../domain/rich-text-links';
import { REPORT_CATEGORY_LABELS, REPORT_SITUATION_LABELS, widgetTitle } from '../portfolio/reporting';
import { checkProjectTemplate, projectTemplateOutline, projectTemplateSchema, type ProjectTemplateContent } from '../project-templates';
import { abacusIssue, abacusOutline, abacusSchema } from './abacus';
import { conditionText, QUESTION_KIND_LABELS, QuestionnaireSchema, kindOf, questionnaireIssueText, validateQuestionnaire } from '../surveys';

export const WORK_TEMPLATE_KINDS = ['page', 'report', 'survey', 'task', 'abacus'] as const;
export type WorkTemplateKind = (typeof WORK_TEMPLATE_KINDS)[number];
export const WORK_TEMPLATE_LABELS: Record<WorkTemplateKind, string> = { page: 'Modèle de page', report: 'Modèle de rapport', survey: 'Modèle de sondage', task: 'Modèle de tâche', abacus: 'Abaque' };

export const WORK_TEMPLATE_TITLE_MAX = 200;
/** Un modèle voyage d'un seul tenant dans l'équipe, comme un modèle de projet. */
export const WORK_TEMPLATE_MAX_BYTES = 2 * 1024 * 1024;
/** Une page porte ses images (D-737). */
export const PAGE_TEMPLATE_MAX_BYTES = 8 * 1024 * 1024;
const maxBytesOf = (kind: WorkTemplateKind): number => (kind === 'page' ? PAGE_TEMPLATE_MAX_BYTES : WORK_TEMPLATE_MAX_BYTES);

/** Rangements qui citent un projet, un programme, un service ou une personne : un modèle de rapport n'en filtre aucun. */
export const OWN_DIMS: readonly ReportDim[] = ['project', 'program', 'direction', 'person'];

/** Blocs qu'un modèle de page garde ; une sorte de bloc ajoutée plus tard est refusée tant qu'elle n'est pas ici. */
export const PAGE_TEMPLATE_BLOCKS = ['heading', 'field', 'text', 'divider', 'table', 'live', 'image'] as const;
export type PageTemplateBlock = Exclude<NativeEditBlock, { kind: 'keep' }>;
/** Un modèle ne reprend rien d'un fichier : aucun rang d'un bloc de départ. */
const isLoose = (b: NativeEditBlock): boolean =>
  (PAGE_TEMPLATE_BLOCKS as readonly string[]).includes(b.kind) && !('from' in b && b.from !== undefined) && !('like' in b && b.like !== undefined) && !(b.kind === 'table' && (b.columnsFrom !== undefined || b.rows.some((r) => r.from !== undefined)));

export const workTemplateSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('page'), blocks: z.array(nativeEditBlockSchema).min(1, 'Un modèle de page a au moins un paragraphe.').max(NATIVE_LIMITS.blocks), pictures: nativePicturesSchema.optional() }),
  z.strictObject({ kind: z.literal('report'), definition: reportDefinitionSchema }),
  z.strictObject({ kind: z.literal('survey'), questionnaire: QuestionnaireSchema }),
  z.strictObject({ kind: z.literal('task'), task: projectTemplateSchema }),
  abacusSchema,
]);
export type WorkTemplateContent = z.infer<typeof workTemplateSchema>;
export type WorkTemplateOf<K extends WorkTemplateKind> = Extract<WorkTemplateContent, { kind: K }>;

const BROKEN = 'Ce modèle est abîmé';

/** Un modèle de tâche : un seul élément au sommet, le reste rangé dessous, et rien du projet d'où il vient. */
function taskIssue(t: ProjectTemplateContent): string | null {
  if (t.items.filter((i) => i.parent === undefined).length !== 1) return 'une tâche et ses sous-tâches ont un seul sommet.';
  const isOwn = t.description !== '' || t.phases.length > 0 || [t.projectFields, t.projectDays, t.projectPeople, t.methodRoles].some((r) => Object.keys(r).length > 0) || t.items.some((i) => i.phase !== null || i.methodElement !== undefined);
  if (t.meetings || t.flows) return 'une tâche n’apporte ni réunion ni automatisme.';
  return isOwn ? 'il cite le projet d’où il vient.' : null;
}

/** Images d'une page : jugées par leurs octets, chacune citée, chaque image citée présente. */
function picturesIssue(c: WorkTemplateOf<'page'>): string | null {
  const cited = new Set(c.blocks.flatMap((b) => (b.kind === 'image' ? [b.picture] : [])));
  const pictures = c.pictures ?? [];
  if (new Set(pictures.map((p) => p.id)).size !== pictures.length || pictures.length !== cited.size || pictures.some((p) => !cited.has(p.id))) return 'une image manque ou ne sert pas.';
  for (const p of pictures) {
    const read = whiteboardImageBytes(p.data);
    if (!read.ok || !inspectWhiteboardImage(read.bytes, 'stored').ok) return 'une image ne se lit pas.';
  }
  return null;
}

function incoherence(c: WorkTemplateContent): string | null {
  if (c.kind === 'page') {
    // Un modèle peut venir d'un fichier reçu : une adresse que Project OS n'écrirait pas n'entre pas dans une page.
    if (c.blocks.some((b) => b.kind === 'text' && b.spans?.some((s) => s.href !== undefined && safeRichLink(s.href) === null))) return 'un lien n’est pas une adresse de page web ou de courriel.';
    const wrong = picturesIssue(c);
    if (wrong) return wrong;
    if (c.blocks.some((b) => b.kind === 'live' && b.source.kind === 'list' && addedBoardId(b.source.view))) return 'une liste cite un tableau d’un projet.';
    return c.blocks.every(isLoose) ? null : 'une partie de la page ne se lit pas ici.';
  }
  if (c.kind === 'report') return [c.definition.filters, ...c.definition.widgets.map((w) => w.filters)].flat().some((f) => OWN_DIMS.includes(f.dim)) ? 'un filtre cite un projet, un programme ou un service.' : null;
  if (c.kind === 'survey') {
    const checked = validateQuestionnaire(c.questionnaire);
    return checked.ok ? null : questionnaireIssueText(checked.issues[0]!);
  }
  if (c.kind === 'abacus') return abacusIssue(c);
  checkProjectTemplate(c.task);
  return taskIssue(c.task);
}

/** Contenu vérifié ; lève `VALIDATION` avec une phrase lisible. */
export function checkWorkTemplate(value: unknown): WorkTemplateContent {
  const parsed = workTemplateSchema.safeParse(value);
  if (!parsed.success) throw new PosError('VALIDATION', `${BROKEN} : son contenu n’a pas la forme attendue.`);
  const wrong = incoherence(parsed.data);
  if (wrong) throw new PosError('VALIDATION', `${BROKEN} : ${wrong}`);
  return parsed.data;
}

/** Lit un contenu enregistré ou reçu d'un collègue. */
export function parseWorkTemplate(text: string): WorkTemplateContent {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new PosError('VALIDATION', `${BROKEN} : son contenu ne se lit pas.`);
  }
  return checkWorkTemplate(value);
}

/** Modèle prêt à ranger. */
export function encodeWorkTemplate(value: unknown): { content: WorkTemplateContent; text: string } {
  const content = checkWorkTemplate(value);
  const text = JSON.stringify(content);
  const max = maxBytesOf(content.kind);
  if (new TextEncoder().encode(text).byteLength > max) throw new PosError('VALIDATION', `Ce modèle est trop lourd (${max / 1024 / 1024} Mio au plus). ${content.kind === 'page' && content.pictures ? 'Retirez une image' : 'Gardez-en une partie plus courte'}, puis recommencez.`);
  return { content, text };
}

const FORMATS: Record<string, string> = { strong: 'gras', em: 'italique', u: 'souligné', s: 'barré' };
const ALIGNS = { center: 'centré', right: 'à droite', justify: 'justifié' } as const;
/** Ce qui ne se voit pas dans le texte brut : liens, mise en forme, place. Deux versions qui ne diffèrent que là ne doivent pas paraître identiques. */
function pageLook(b: NativeEditBlock): string {
  const spans = b.kind === 'text' ? (b.spans ?? []) : [];
  const said = spans.flatMap((s) => {
    const look = [FORMATS[s.kind], ...(s.plus ?? []).map((f) => FORMATS[f]), s.color && `couleur ${s.color}`, s.fill && `fond ${s.fill}`, s.href && `lien vers ${s.href}`].filter(Boolean);
    return look.length > 0 ? [`« ${s.text} » : ${look.join(', ')}`] : [];
  });
  if ('align' in b && b.align) said.push(ALIGNS[b.align]);
  return said.length > 0 ? ` (${said.join(' ; ')})` : '';
}

/** Une liste ou un graphique du projet : ses réglages, pour que deux versions différentes ne paraissent pas identiques. */
function liveLine(s: LiveSource): string {
  if (s.kind === 'chart') return `Graphique du projet : ${widgetLine({ ...s.chart, wide: false })}`;
  const said = [
    `vue ${s.view}`,
    s.columns && `colonnes ${s.columns.join(', ')}`,
    `ordre ${s.sort.key}${s.sort.dir === -1 ? ' décroissant' : ''}`,
    s.open && 'sans les éléments terminés',
    s.query && `filtre « ${s.query} »`,
    `${s.lines} lignes au plus`,
  ];
  return `Liste du projet : ${s.title || s.view} (${said.filter(Boolean).join(' ; ')})`;
}

const pageLine = (b: NativeEditBlock): string => {
  if (b.kind === 'heading') return `${'#'.repeat(b.level ?? 1)} ${b.text}${pageLook(b)}`;
  if (b.kind === 'field') return `${b.label} : ${b.text}`;
  if (b.kind === 'table') return [b.columns, ...b.rows.map((r) => r.cells)].map((r) => r.join(' | ')).join('\n');
  if (b.kind === 'divider') return b.page ? '— saut de page —' : '———';
  if (b.kind === 'live') return liveLine(b.source);
  if (b.kind === 'image') return `Image : ${b.alt || 'sans description'} (${Math.round(b.width)} × ${Math.round(b.height)} mm)${pageLook(b)}`;
  if (b.kind !== 'text') return '';
  const mark = { bullet: '• ', number: '1. ', todo: '☐ ', done: '☑ ', quote: '« ', callout: 'Encadré : ', code: 'Code : ' } as const;
  return `${'  '.repeat(b.depth ?? 0)}${b.role ? mark[b.role] : ''}${b.text}${pageLook(b)}`;
};

const lower = (s: string) => s.charAt(0).toLocaleLowerCase('fr') + s.slice(1);
const WIDGET_KINDS: Record<ReportWidgetKind, string> = { number: 'un nombre', bar: 'des barres', line: 'une courbe', table: 'un tableau' };
const VALUES: Partial<Record<ReportDim, Record<string, string>>> = { category: REPORT_CATEGORY_LABELS, situation: REPORT_SITUATION_LABELS };
const YES_NO: Record<string, string> = { true: 'oui', false: 'non' };
const filterText = (f: ReportFilter, fields: readonly ReportField[] | undefined): string => `${lower(dimLabel(f.dim, fields))} = ${f.keys.map((k) => (f.dim.startsWith('field:boolean:') ? YES_NO[k] : VALUES[f.dim]?.[k]) ?? (f.dim === 'budget_year' ? budgetYearLabel(k).toLocaleLowerCase('fr') : k || 'non renseigné')).join(' ou ')}`;
function widgetLine(w: ReportWidget): string {
  const size = w.size ? `largeur ${w.size.w}${w.size.h ? `, hauteur ${w.size.h}` : ''}` : w.wide ? 'toute la largeur' : '';
  return [
    `${widgetTitle(w)} : ${WIDGET_KINDS[w.kind]}`,
    `${lower(REPORT_SOURCE_DEFS[w.source].label)}, ${w.measures.map((m) => lower(measureLabel(m, w.fields))).join(' et ')}`,
    w.group && `par ${lower(placeLabel(w.group, w))}`,
    w.split && `détail par ${lower(placeLabel(w.split, w))}`,
    w.filters.length > 0 && `filtre ${w.filters.map((f) => filterText(f, w.fields)).join(' et ')}`,
    size,
  ]
    .filter(Boolean)
    .join(' ; ');
}

/** Ce que contient un modèle, en texte : l'aperçu du Studio, et ce que montre une saisie à vérifier dans l'équipe. */
export function workTemplateOutline(c: WorkTemplateContent): string {
  if (c.kind === 'page') return c.blocks.map(pageLine).join('\n');
  if (c.kind === 'report') return [...c.definition.widgets.map(widgetLine), `Montants en ${c.definition.currency}${c.definition.includeClosed ? ', projets clôturés compris' : ''}`].join('\n');
  if (c.kind === 'survey') {
    const q = c.questionnaire;
    const lines = q.questions.map(({ field, ...rest }, n) => {
      const options = field.options ? ` : ${field.options.map((o) => o.label).join(', ')}` : '';
      return `${n + 1}. ${field.label} (${QUESTION_KIND_LABELS[kindOf({ field, ...rest })].toLowerCase()}${field.min !== undefined || field.max !== undefined ? `, de ${field.min ?? '…'} à ${field.max ?? '…'}` : ''}${field.required ? ', obligatoire' : ''}${rest.askIf ? `, posée ${conditionText(q.questions, { field, ...rest })}` : ''})${options}${field.description ? ` — ${field.description}` : ''}`;
    });
    return [q.title, q.intro, q.info, ...lines, ...(q.layout ? [`Présentation : ${q.layout.sections.map((s) => `${s.label} (${s.fields.map((k) => q.questions.find(({ field }) => field.key === k)?.field.label ?? k).join(', ')})`).join(' ; ')}`] : [])].filter(Boolean).join('\n');
  }
  if (c.kind === 'abacus') return abacusOutline(c);
  return projectTemplateOutline(c.task);
}
