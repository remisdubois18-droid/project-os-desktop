/**
 * Génération par lots depuis une liste (publipostage, audit du 2026-12-11, US-052 / FUN-12, D-345) : un document par ligne
 * d'une feuille de classeur (.xlsx, .ods) ou d'un fichier CSV, depuis la dernière version publiée d'un modèle.
 *
 * - `documents.readMergeList` lit la liste (lecture seule, jamais captée) : colonnes, lignes, colonnes reliées aux
 *   emplacements du modèle par le nom (`core/documents/merge-list.ts`, `planMerge`) ;
 * - `documents.generateMerged` génère le document d'une ligne : comme `documents.generate` (nouveau document), avec les
 *   valeurs de la ligne pour les emplacements simples nommés. L'écran génère toutes les lignes dans **un seul lot**
 *   (`batch.begin` … `batch.commit`, D-314) : toutes les lignes ou aucune.
 * Branché dans `index.ts` comme `portfolio-demand.ts` (module `documents`, fichier propre : `documents.ts` ne grossit plus).
 */
import { z } from 'zod';
import { fieldValuesSchema, idSchema, type ModuleApi } from './common';
import type { DocumentDetail, DocumentVersion, GenerationReport } from './documents';
/** Lignes au plus par génération en lot (un document par ligne). */
export const MERGE_MAX_ROWS = 500;
/** Signes au plus par valeur d'une ligne. */
export const MERGE_VALUE_MAX = 10_000;
/** Emplacements au plus remplis par une ligne. */
export const MERGE_MAX_SLOTS = 200;

/** Colonne de la liste reliée à un emplacement simple du modèle. */
export interface MergeMatch {
  column: string;
  /** Position de la colonne dans les en-têtes de la liste (0 = première). */
  index: number;
  slot: string;
  /** Libellé de la donnée du projet que la colonne remplace (emplacement déjà relié), `null` sinon. */
  replaces: string | null;
}

export interface MergePlan {
  matches: MergeMatch[];
  /** Colonnes sans emplacement du même nom : non utilisées. */
  ignoredColumns: string[];
  /** Emplacements simples qu'aucune colonne ne remplit : donnée reliée (`bound`) ou valeur absente (`bound` nul). */
  slotsLeft: { slot: string; bound: string | null }[];
}

/** Extensions des listes lues. */
export const MERGE_LIST_EXTENSIONS = ['.xlsx', '.ods', '.csv', '.txt'] as const;

/** Même grammaire que les noms d'emplacement de `documents.ts` (lettre, puis lettres, chiffres ou « _ », forme NFC). */
const slotName = z
  .string()
  .regex(/^\p{L}[\p{L}\p{M}\p{Nd}_]*$/u, 'Nom d’emplacement invalide.')
  .refine((s) => s === s.normalize('NFC'), 'Nom d’emplacement : utilisez la forme composée (NFC) des lettres accentuées.');

export const documentsMergeParams = {
  /** Lecture de la liste et rapprochement avec le modèle, sans aucune écriture. */
  'documents.readMergeList': z.strictObject({
    projectId: idSchema,
    templateId: idSchema,
    sourcePath: z.string().min(1).max(4096),
    /** Feuille choisie d'un classeur ; la première par défaut. */
    sheet: z.string().min(1).max(200).optional(),
  }),
  /** Document d'une ligne de la liste (nouveau document, dernière version publiée du modèle). */
  'documents.generateMerged': z.strictObject({
    projectId: idSchema,
    templateId: idSchema,
    title: z.string().trim().min(1).max(500),
    fields: fieldValuesSchema.optional(),
    merge: z.strictObject({
      /** Nom du fichier de la liste (jamais un chemin), dit dans le compte rendu. */
      list: z.string().trim().min(1).max(255).refine((s) => !/[\\/]/.test(s), 'Nom de fichier attendu, pas un chemin.'),
      /** Numéro de la ligne dans le tableur. */
      line: z.number().int().min(1).max(10_000_000),
      values: z
        .record(slotName, z.string().max(MERGE_VALUE_MAX))
        .refine((v) => Object.keys(v).length >= 1 && Object.keys(v).length <= MERGE_MAX_SLOTS, `Une ligne remplit de 1 à ${MERGE_MAX_SLOTS} emplacements.`),
    }),
  }),
};

/** Liste lue, prête à générer. */
export interface MergeList {
  /** Nom du fichier lu. */
  fileName: string;
  /** Feuilles du classeur (vide pour un CSV) et feuille lue. */
  sheets: string[];
  sheet: string | null;
  headers: string[];
  /** Lignes de données non vides (au plus `MERGE_MAX_ROWS`), numérotées comme dans le tableur. */
  rows: { line: number; cells: string[] }[];
  /** Colonnes reliées aux emplacements simples du modèle, colonnes ignorées, emplacements restants. */
  plan: MergePlan;
  /** Modèle lu : nom et version publiée utilisée. */
  template: { name: string; version: number };
  /** Remarques de lecture (encodage douteux, lignes irrégulières…), en mots simples. */
  problems: string[];
}

export interface DocumentsMergeResults {
  'documents.readMergeList': MergeList;
  'documents.generateMerged': { document: DocumentDetail; version: DocumentVersion; report: GenerationReport };
}

export type DocumentsMergeApi = ModuleApi<typeof documentsMergeParams, DocumentsMergeResults>;
