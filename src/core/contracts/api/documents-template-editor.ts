/**
 * Contrat du module `documents` : créer et modifier un modèle dans Project OS (D-622, D-623). Réexporté par `documents.ts`.
 *
 * Un modèle écrit ici reste un vrai fichier Word, Excel ou PowerPoint. Sa composition (`TemplateDesign`) décrit un classeur ou une
 * présentation créés dans Project OS ; un fichier venu d'ailleurs se modifie cellule par cellule ou texte par texte.
 */
import { z } from 'zod';
import type { Binding } from './documents-sources';
import type { NativeBlock, NativePictures, NativeSheet, NativeSlide } from './documents-native';

/** Formats qui se créent dans Project OS. */
export const CREATED_FORMATS = ['docx', 'xlsx', 'pptx'] as const;
export type CreatedFormat = (typeof CREATED_FORMATS)[number];

/** Origine écrite d'un modèle créé ici (`originRef`), pour le distinguer d'un fichier importé. */
export const CREATED_HERE = 'Créé dans Project OS';

export const TEMPLATE_DESIGN_LIMITS = { sheets: 12, rows: 200, columns: 20, slides: 60, bullets: 10, tableRows: 10, tableColumns: 8, text: 1000, notes: 4000, notesLines: 50 } as const;
const L = TEMPLATE_DESIGN_LIMITS;

const plain = (max: number) => z.string().max(max, `Un texte dépasse ${max.toLocaleString('fr-FR')} caractères.`);
const cellText = plain(L.text);

/** Aspect d'une cellule : titre de la feuille, en-tête de tableau, case de tableau, texte en gras, note. Absent : texte ordinaire. */
export const SHEET_LOOKS = ['title', 'header', 'cell', 'strong', 'note'] as const;
export type SheetLook = (typeof SHEET_LOOKS)[number];
export const SHEET_ALIGNS = ['center', 'right'] as const;

const sheetCellSchema = z.strictObject({ text: cellText, look: z.enum(SHEET_LOOKS).optional(), align: z.enum(SHEET_ALIGNS).optional() });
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
});

const title = cellText;
const notes = plain(L.notes)
  .refine((t) => t.split('\n').filter((l) => l.trim()).length <= L.notesLines, `Les notes d’une diapositive comptent au plus ${L.notesLines} lignes.`)
  .optional();
const slideSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('title'), title, subtitle: cellText.optional(), notes }),
  z.strictObject({ kind: z.literal('bullets'), title, items: z.array(cellText).max(L.bullets, `Une diapositive compte au plus ${L.bullets} lignes de texte.`), notes }),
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
]);

/** Couleur principale, six chiffres hexadécimaux en majuscules. */
const accent = z.string().regex(/^[0-9A-F]{6}$/, 'Couleur invalide.');

export const workbookDesignSchema = z
  .strictObject({ kind: z.literal('xlsx'), accent, sheets: z.array(sheetSchema).min(1, 'Un classeur compte au moins une feuille.').max(L.sheets, `Un classeur compte au plus ${L.sheets} feuilles.`) })
  .refine((d) => new Set(d.sheets.map((s) => s.name.toLowerCase())).size === d.sheets.length, 'Deux feuilles portent le même nom.');
export const deckDesignSchema = z.strictObject({ kind: z.literal('pptx'), accent, slides: z.array(slideSchema).min(1, 'Une présentation compte au moins une diapositive.').max(L.slides, `Une présentation compte au plus ${L.slides} diapositives.`) });
export const templateDesignSchema = z.union([workbookDesignSchema, deckDesignSchema]);

export type SheetCellDesign = z.infer<typeof sheetCellSchema>;
export type SheetDesign = z.infer<typeof sheetSchema>;
export type SlideDesign = z.infer<typeof slideSchema>;
export type WorkbookDesign = z.infer<typeof workbookDesignSchema>;
export type DeckDesign = z.infer<typeof deckDesignSchema>;
export type TemplateDesign = WorkbookDesign | DeckDesign;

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
  pictures?: NativePictures;
  /** Classeur ou présentation composés dans Project OS et inchangés depuis. */
  design?: TemplateDesign;
  /** Présentation ou classeur venus d'ailleurs. */
  slides?: NativeSlide[];
  sheets?: NativeSheet[];
  /** Ce qui ne se modifie pas ici, dit avant toute saisie. */
  losses?: string[];
  bindings: Binding[];
}
