/**
 * Contrat du module `documents` : créer et modifier un modèle dans Project OS (D-622, D-623). Réexporté par `documents.ts`.
 *
 * Un modèle écrit ici reste un vrai fichier Word, Excel ou PowerPoint. Sa composition (`TemplateDesign`) décrit un classeur ou une
 * présentation créés dans Project OS ; un fichier venu d'ailleurs se modifie cellule par cellule ou texte par texte.
 */
import { z } from 'zod';
import { CHARTER_FONT_RE, CHARTER_LIMITS } from './documents-charter';
import type { Binding } from './documents-sources';
import type { NativeBlock, NativePictures, NativeSheet, NativeSlide } from './documents-native';

/** Formats qui se créent dans Project OS. */
export const CREATED_FORMATS = ['docx', 'xlsx', 'pptx'] as const;
export type CreatedFormat = (typeof CREATED_FORMATS)[number];

/** Origine écrite d'un modèle créé ici (`originRef`), pour le distinguer d'un fichier importé. */
export const CREATED_HERE = 'Créé dans Project OS';

export const TEMPLATE_DESIGN_LIMITS = { sheets: 12, rows: 200, columns: 20, slides: 60, bullets: 10, tableRows: 10, tableColumns: 8, text: 1000, notes: 4000, notesLines: 50, pictures: 20, blocks: 40, rules: 20, charts: 6, fills: 64 } as const;
const L = TEMPLATE_DESIGN_LIMITS;

const plain = (max: number) => z.string().max(max, `Un texte dépasse ${max.toLocaleString('fr-FR')} caractères.`);
const cellText = plain(L.text);

/** Aspect d'une cellule : titre de la feuille, en-tête de tableau, case de tableau, texte en gras, note. Absent : texte ordinaire. */
export const SHEET_LOOKS = ['title', 'header', 'cell', 'strong', 'note'] as const;
export type SheetLook = (typeof SHEET_LOOKS)[number];
export const SHEET_ALIGNS = ['center', 'right'] as const;

/** Écriture d'une valeur : résultat d'un calcul (D-711), nombre, date ou donnée du projet (D-756) ; absente : la sienne, ou celle des cases qu'un calcul compte. */
export const CALC_FORMATS = ['integer', 'decimal', 'euro', 'percent', 'date'] as const;
export type CalcFormat = (typeof CALC_FORMATS)[number];

/** Couleur, six chiffres hexadécimaux en majuscules. */
const accent = z.string().regex(/^[0-9A-F]{6}$/, 'Couleur invalide.');

const sheetCellSchema = z.strictObject({ text: cellText, /** Fond de la case (D-756) ; absent : celui de son aspect. */ fill: accent.optional(), look: z.enum(SHEET_LOOKS).optional(), align: z.enum(SHEET_ALIGNS).optional(), format: z.enum(CALC_FORMATS).optional() });

/** Plage tapée dans un réglage ; une plage illisible se corrige à l'écran, elle n'empêche pas d'enregistrer. */
const zoneText = plain(40);
export const RULE_KINDS = ['above', 'below', 'equal', 'different', 'contains', 'past', 'scaleUp', 'scaleDown', 'bars'] as const;
export type RuleKind = (typeof RULE_KINDS)[number];
export const RULE_TONES = ['red', 'orange', 'green', 'blue', 'gray'] as const;
export type RuleTone = (typeof RULE_TONES)[number];
/** Couleur selon la valeur (D-712). `value` : un nombre, une date, un texte, ou un calcul qui commence par « = ». `row` : toute la ligne prend la couleur. */
const sheetRuleSchema = z.strictObject({ on: zoneText, when: z.enum(RULE_KINDS), value: plain(200).optional(), tone: z.enum(RULE_TONES).optional(), row: z.boolean().optional() });

export const CHART_FORMS = ['column', 'bar', 'line', 'pie'] as const;
export type ChartForm = (typeof CHART_FORMS)[number];
export const SHEET_CHART_SIZES = ['small', 'medium', 'wide'] as const;
export type SheetChartSize = (typeof SHEET_CHART_SIZES)[number];
/** Graphique d'une feuille (D-713), lié à ses cases : une série par colonne de `values`. `at` : sa case en haut à gauche. */
const sheetChartSchema = z.strictObject({
  form: z.enum(CHART_FORMS),
  title: plain(200).refine((t) => !t.includes('{{'), 'Le titre d’un graphique ne reçoit pas de donnée du projet : placez-la dans une case.'),
  names: zoneText,
  values: zoneText,
  at: zoneText,
  size: z.enum(SHEET_CHART_SIZES),
});
const sheetSchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, 'Donnez un nom à chaque feuille.')
    .max(31, 'Le nom d’une feuille compte au plus 31 caractères.')
    .refine((n) => !/[[\]:*?/\\]/.test(n) && !/^'|'$/.test(n), 'Le nom d’une feuille ne contient ni [ ] : * ? / \\, ni apostrophe au début ou à la fin.'),
  /** Largeur de chaque colonne, en caractères. */
  widths: z.array(z.number().int().min(4).max(120)).min(1).max(L.columns, `Une feuille compte au plus ${L.columns} colonnes.`),
  rows: z.array(z.array(sheetCellSchema).max(L.columns)).max(L.rows, `Une feuille compte au plus ${L.rows} lignes.`),
  rules: z.array(sheetRuleSchema).max(L.rules, `Une feuille compte au plus ${L.rules} couleurs selon la valeur.`).optional(),
  /** Impression (D-756) : en hauteur ; absent : en largeur. */
  portrait: z.boolean().optional(),
  /** Logo ou image posé sur la feuille : sa case en haut à gauche, sa hauteur en pixels. */
  logo: z.strictObject({ id: z.string().regex(/^[0-9a-f]{64}$/, 'Image inconnue.'), alt: cellText, at: zoneText, height: z.number().int().min(16).max(400) }).optional(),
  charts: z.array(sheetChartSchema).max(L.charts, `Une feuille compte au plus ${L.charts} graphiques.`).optional(),
});

const title = cellText;
const notes = plain(L.notes)
  .refine((t) => t.split('\n').filter((l) => l.trim()).length <= L.notesLines, `Les notes d’une diapositive comptent au plus ${L.notesLines} lignes.`)
  .optional();
/** Image de la composition (D-676) : l'empreinte de ses octets, qui voyagent à part (`pictures`), et ce qu'elle montre. */
const pictureSchema = z.strictObject({ id: z.string().regex(/^[0-9a-f]{64}$/, 'Image inconnue.'), alt: cellText });

/* ------------------------------------------------------------------ Diapositive libre (D-693) */

/** Grille d'une diapositive libre : 1 600 sur 900, en 16:9, comme la page. */
export const FREE_GRID = { width: 1600, height: 900 } as const;
/** Plus petit côté d'un bloc, assez grand pour être repris à la souris. */
export const FREE_MIN = { w: 60, h: 40 } as const;
export const FREE_SIZES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 60, 72] as const;
export const TABLE_SIZES = [10, 12, 14, 16, 18] as const;
/** Contour d'un bloc de texte (D-756) ; absent : un rectangle. */
export const TEXT_SHAPES = ['round', 'ellipse', 'arrow'] as const;
export type TextShape = (typeof TEXT_SHAPES)[number];
export const LINE_WIDTHS = [1, 2, 4, 8] as const;

const place = {
  x: z.number().int().min(0).max(FREE_GRID.width - FREE_MIN.w),
  y: z.number().int().min(0).max(FREE_GRID.height - FREE_MIN.h),
  w: z.number().int().min(FREE_MIN.w).max(FREE_GRID.width),
  h: z.number().int().min(FREE_MIN.h).max(FREE_GRID.height),
};
/** Une colonne d'une liste du projet, `{{liste.colonne}}` : elle se choisit, elle ne se tape pas. */
const listColumn = z.string().max(200).regex(/^\{\{[^{}.]+\.[^{}.]+\}\}$/, 'Choisissez une donnée dans une liste.');
/** Couleur d'un bloc : la principale, qui suit la charte, ou une autre. */
const tint = z.union([z.literal('accent'), accent]);
const freeBlockSchema = z
  .discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('text'), ...place, /** Une ligne par paragraphe. */ text: cellText, size: z.literal(FREE_SIZES), bold: z.boolean().optional(), italic: z.boolean().optional(), align: z.enum(['center', 'right']).optional(), /** Hauteur du texte dans son bloc ; absente : en haut. */ valign: z.enum(['middle', 'bottom']).optional(), color: tint.optional(), fill: z.union([tint, z.literal('light')]).optional(), bullets: z.boolean().optional(), shape: z.enum(TEXT_SHAPES).optional() }),
    /** Trait droit : le long du plus grand côté de son bloc, au milieu. */
    z.strictObject({ kind: z.literal('line'), ...place, color: tint.optional(), width: z.literal(LINE_WIDTHS), arrow: z.boolean().optional() }),
    z.strictObject({ kind: z.literal('image'), ...place, picture: pictureSchema.optional() }),
    z.strictObject({
      kind: z.literal('table'),
      ...place,
      columns: z.array(cellText).min(1).max(L.tableColumns, `Un tableau de diapositive compte au plus ${L.tableColumns} colonnes.`),
      rows: z.array(z.array(cellText).max(L.tableColumns)).min(1, 'Un tableau compte au moins une ligne.').max(L.tableRows, `Un tableau de diapositive compte au plus ${L.tableRows} lignes.`),
      size: z.literal(TABLE_SIZES).optional(),
      /** Part de chaque colonne, en pour cent ; absente : colonnes égales. */
      widths: z.array(z.number().min(5).max(100)).max(L.tableColumns).optional(),
    }),
    /** Graphique du projet : une part par valeur de `category` ; `sum` absent, on compte les éléments. */
    z.strictObject({ kind: z.literal('chart'), ...place, form: z.enum(CHART_FORMS), title: cellText, category: listColumn, sum: listColumn.optional() }),
    /** Frise : un repère par ligne de la liste. */
    z.strictObject({ kind: z.literal('timeline'), ...place, label: listColumn, date: listColumn, detail: listColumn.optional() }),
  ])
  .refine((b) => b.x + b.w <= FREE_GRID.width && b.y + b.h <= FREE_GRID.height, 'Un bloc dépasse de la diapositive.')
  .refine((b) => b.kind !== 'table' || b.rows.every((r) => r.length === b.columns.length), 'Chaque ligne du tableau a autant de cases que l’en-tête.')
  .refine((b) => b.kind !== 'table' || !b.widths || (b.widths.length === b.columns.length && Math.abs(b.widths.reduce((x, y) => x + y, 0) - 100) < 0.5), 'Les largeurs des colonnes ne remplissent pas le tableau.');

const slideSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('title'), title, subtitle: cellText.optional(), notes }),
  z.strictObject({ kind: z.literal('bullets'), title, items: z.array(cellText).max(L.bullets, `Une diapositive compte au plus ${L.bullets} lignes de texte.`), picture: pictureSchema.optional(), notes }),
  z.strictObject({ kind: z.literal('image'), title, /** Absente : à choisir plus tard. */ picture: pictureSchema.optional(), caption: cellText.optional(), notes }),
  z
    .strictObject({
      kind: z.literal('table'),
      title,
      columns: z.array(cellText).min(1).max(L.tableColumns, `Un tableau de diapositive compte au plus ${L.tableColumns} colonnes.`),
      rows: z.array(z.array(cellText).max(L.tableColumns)).min(1, 'Un tableau compte au moins une ligne.').max(L.tableRows, `Un tableau de diapositive compte au plus ${L.tableRows} lignes.`),
      notes,
    })
    .refine((s) => s.rows.every((r) => r.length === s.columns.length), 'Chaque ligne du tableau a autant de cases que l’en-tête.'),
  z.strictObject({ kind: z.literal('figure'), title, value: cellText, detail: cellText.optional(), notes }),
  z.strictObject({ kind: z.literal('free'), title, /** Fond de la diapositive (D-756) ; absent : blanc. */ back: z.enum(['light', 'accent']).optional(), /** Du fond vers le dessus. */ blocks: z.array(freeBlockSchema).max(L.blocks, `Une diapositive libre compte au plus ${L.blocks} blocs.`), notes }),
]);

const charterFont = z.string().max(CHARTER_LIMITS.font).regex(CHARTER_FONT_RE, 'Ce nom de police contient un signe refusé.');
/** Polices de la charte (D-691) ; absentes, celles de Project OS. */
const fonts = z.strictObject({ title: charterFont, text: charterFont }).optional();

export const workbookDesignSchema = z
  .strictObject({ kind: z.literal('xlsx'), accent, fonts, sheets: z.array(sheetSchema).min(1, 'Un classeur compte au moins une feuille.').max(L.sheets, `Un classeur compte au plus ${L.sheets} feuilles.`) })
  .refine((d) => new Set(d.sheets.map((s) => s.name.toLowerCase())).size === d.sheets.length, 'Deux feuilles portent le même nom.')
  .refine((d) => new Set(d.sheets.flatMap((s) => s.rows.flat().flatMap((c) => c.fill ?? []))).size <= L.fills, `Un classeur compte au plus ${L.fills} couleurs de fond différentes.`);
/** Images d'une composition, logo compris, une fois par place. */
export const picturesIn = (d: { kind: string; logo?: PictureDesign | undefined; sheets?: readonly { logo?: PictureDesign | undefined }[]; slides?: readonly { kind: string; picture?: PictureDesign | undefined; blocks?: readonly { kind: string; picture?: PictureDesign | undefined }[] }[] }): PictureDesign[] => [d.logo, ...(d.sheets ?? []).map((s) => s.logo), ...(d.slides ?? []).flatMap((s) => [s.picture, ...(s.blocks ?? []).map((b) => b.picture)])].filter((x) => x !== undefined);
export const deckDesignSchema = z.strictObject({ kind: z.literal('pptx'), accent, second: accent.optional(), fonts, /** Bas de chaque diapositive. */ footer: cellText.optional(), logo: pictureSchema.optional(), slides: z.array(slideSchema).min(1, 'Une présentation compte au moins une diapositive.').max(L.slides, `Une présentation compte au plus ${L.slides} diapositives.`) }).refine((d) => picturesIn(d).length <= L.pictures, `Une présentation compte au plus ${L.pictures} images.`);
export const templateDesignSchema = z.union([workbookDesignSchema, deckDesignSchema]);

export type PictureDesign = z.infer<typeof pictureSchema>;
export type SheetCellDesign = z.infer<typeof sheetCellSchema>;
export type SheetDesign = z.infer<typeof sheetSchema>;
export type SheetRuleDesign = z.infer<typeof sheetRuleSchema>;
export type SheetChartDesign = z.infer<typeof sheetChartSchema>;
export type FreeBlock = z.infer<typeof freeBlockSchema>;
export type SlideDesign = z.infer<typeof slideSchema>;
export type WorkbookDesign = z.infer<typeof workbookDesignSchema>;
export type DeckDesign = z.infer<typeof deckDesignSchema>;
export type TemplateDesign = WorkbookDesign | DeckDesign;

/* ------------------------------------------------------------------ En-tête et pied de page Word (D-678) */

/** Écrits dans le texte d'un en-tête ou d'un pied : Word y met le numéro de la page et le nombre de pages. */
export const RUNNING_PAGE = '‹Numéro de page›';
export const RUNNING_PAGES = '‹Nombre de pages›';
export const RUNNING_TEXT_MAX = 200;
/** Lignes d'un en-tête ou d'un pied de page (D-754) : chacune a sa gauche, son centre et sa droite. */
export const RUNNING_LINES_MAX = 6;
const runningText = plain(RUNNING_TEXT_MAX * RUNNING_LINES_MAX)
  .refine((t) => !/[\r\t]/.test(t), 'Un en-tête ou un pied de page ne reçoit pas de tabulation.')
  .refine((t) => t.split('\n').length <= RUNNING_LINES_MAX, `Un en-tête ou un pied de page compte au plus ${RUNNING_LINES_MAX} lignes.`)
  .refine((t) => t.split('\n').every((l) => l.length <= RUNNING_TEXT_MAX), `Une ligne d’en-tête ou de pied de page compte au plus ${RUNNING_TEXT_MAX} caractères.`);
const runningZoneSchema = z.strictObject({ left: runningText, center: runningText, right: runningText, /** Logo, avant le texte de gauche : empreinte de ses octets. */ logo: z.string().regex(/^[0-9a-f]{64}$/, 'Image inconnue.').optional() });
/** Une clé absente ne change rien ; `null` retire l'en-tête ou le pied, même venu d'ailleurs. `skipFirst` : ni l'un ni l'autre en première page. */
export const templateRunningSchema = z.strictObject({ header: runningZoneSchema.nullable().optional(), footer: runningZoneSchema.nullable().optional(), skipFirst: z.boolean() });
export type RunningZone = z.infer<typeof runningZoneSchema>;
export type TemplateRunningEdit = z.infer<typeof templateRunningSchema>;
/** En-tête et pied lus dans un modèle Word ; `null` : absent, ou écrit ailleurs (son texte est alors dans `…Elsewhere`). */
export interface TemplateRunning {
  header: RunningZone | null;
  footer: RunningZone | null;
  headerElsewhere?: string;
  footerElsewhere?: string;
  skipFirst: boolean;
  /** Pourquoi ils ne se modifient pas ici ; `null` : ils se modifient. */
  refusal: string | null;
}

/* ------------------------------------------------------------------ Page d'un modèle Word (D-754) */

const pageSide = z.number().min(50, 'Une page mesure au moins 5 cm de côté.').max(1200, 'Une page mesure au plus 1,20 m de côté.');
const pageEdge = z.number().min(0).max(100, 'Une marge mesure au plus 10 cm.');
/** Format, sens et marges de la page, en millimètres. */
export const templatePageSchema = z
  .strictObject({ width: pageSide, height: pageSide, margins: z.strictObject({ top: pageEdge, right: pageEdge, bottom: pageEdge, left: pageEdge }) })
  .refine((p) => p.width - p.margins.left - p.margins.right >= 30 && p.height - p.margins.top - p.margins.bottom >= 30, 'Ces marges ne laissent plus de place au texte.');
export type TemplatePage = z.infer<typeof templatePageSchema>;

/** Couleurs et polices d'un modèle Word (D-755) : celles de ses titres et de son texte. Une couleur `null` : ses titres n'en ont pas (D-1278). */
export const templateAspectSchema = z.strictObject({ accent: accent.nullable(), second: accent.nullable(), titleFont: charterFont, textFont: charterFont });
export type TemplateAspect = z.infer<typeof templateAspectSchema>;

/** Contenu d'une version de modèle, lu pour l'éditeur (`documents.readTemplateContent`). */
export interface TemplateContent {
  templateId: string;
  versionId: string;
  version: number;
  status: 'draft' | 'published';
  name: string;
  format: string;
  /** Empreinte du fichier lu : `documents.saveTemplateContent` refuse d'écrire si elle a changé. */
  sha256: string;
  editable: boolean;
  /** Pourquoi le modèle ne se modifie pas ici ; `null` : il se modifie. */
  refusal: string | null;
  /** Word. */
  blocks: NativeBlock[];
  /** Images d'une page Word ou d'une présentation composée, par repère. */
  pictures?: NativePictures;
  running?: TemplateRunning;
  /** D-754 : page d'un modèle Word ; `null` : plusieurs parties, chacune avec la sienne. */
  page?: TemplatePage | null;
  /** D-755 : polices et couleurs d'un modèle Word ; une couleur `null` : ses titres sont noirs. Se changent si `takesCharter`. */
  aspect?: { titleFont: string; textFont: string; accent: string | null; second: string | null };
  /** Classeur ou présentation composés dans Project OS et inchangés depuis. */
  design?: TemplateDesign;
  /** Présentation ou classeur venus d'ailleurs. */
  slides?: NativeSlide[];
  sheets?: NativeSheet[];
  /** Ce qui ne se modifie pas ici, dit avant toute saisie. */
  losses?: string[];
  /** D-691 : écrit ici et resté lisible ici, il peut prendre la charte de l'espace (`documents.applyCharter`). */
  takesCharter?: boolean;
  bindings: Binding[];
}
