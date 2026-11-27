/**
 * CONTRAT DE MODULE « analyses » — responsable : chantier BAO-22 (D-259 ; rattaché à UC-17, UC-18, UC-19, aucun UC clos).
 * Les méthodes de ce module sont préfixées par `analysis.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - une analyse (SWOT, puis Pareto, Ishikawa, matrice de décision, dossier d'opportunité) est rangée dans un projet : table
 *   `analyses`, de portée projet, répliquée ; elle voyage avec le fichier du projet ;
 * - son contenu (`data`) est contrôlé par le schéma strict de sa sorte, dans le noyau (`src/core/analyses/`) ; ici une borne de
 *   transport seulement, le refus dit en français vient du noyau ;
 * - une analyse est un instantané saisi par une personne : rien n'est recalculé seul, rien n'est décidé, rien n'est écrit dans
 *   le registre des décisions ;
 * - jamais de suppression (D-64) : archiver et restaurer ;
 * - `analysis.update` exige la révision lue (`rev`) : une modification plus récente n'est jamais écrasée.
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import { ANALYSIS_DATA_MAX_BYTES, ANALYSIS_KINDS, ANALYSIS_TITLE_MAX, type AnalysisData, type AnalysisKind } from '../../analyses/model';
import { idSchema, jsonByteLength, revSchema, type ModuleApi } from './common';

export interface AnalysisRecord {
  id: string;
  projectId: string;
  kind: AnalysisKind;
  title: string;
  data: AnalysisData;
  archived: boolean;
  archivedAt: Timestamp | null;
  archivedBy: string | null;
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
}

/** Le titre est jugé par le service (phrase en français) ; ici une borne contre une entrée démesurée. */
const title = z.string().max(ANALYSIS_TITLE_MAX * 4);
/** Contenu jugé par le schéma de sa sorte (noyau) ; ici une borne de transport (le double de la borne du noyau). */
const data = z.unknown().refine((v) => (jsonByteLength(v) ?? Infinity) <= ANALYSIS_DATA_MAX_BYTES * 2, 'Contenu trop volumineux.');

export const analysisParams = {
  /** Analyses du projet (les archivées seulement sur demande), dans l'ordre de création. */
  'analysis.list': z.strictObject({ projectId: idSchema, includeArchived: z.boolean().optional() }),
  'analysis.get': z.strictObject({ projectId: idSchema, id: idSchema }),
  /** Crée une analyse ; sans `data`, le contenu vide de sa sorte. Sorte connue mais pas encore livrée : refus expliqué. */
  'analysis.create': z.strictObject({ projectId: idSchema, kind: z.enum(ANALYSIS_KINDS), title, data: data.optional() }),
  /** Remplace le titre et le contenu ; `rev` (révision lue) obligatoire. Une analyse archivée ne se modifie pas. */
  'analysis.update': z.strictObject({ projectId: idSchema, id: idSchema, rev: revSchema, title, data }),
  'analysis.archive': z.strictObject({ projectId: idSchema, id: idSchema, rev: revSchema.optional() }),
  'analysis.restore': z.strictObject({ projectId: idSchema, id: idSchema, rev: revSchema.optional() }),
  /**
   * Étape 3 : un dossier d'opportunité en PDF (A4 portrait) à l'emplacement choisi (jamais dans l'espace ; remplacement
   * seulement avec `overwrite`). Lecture : aucun événement, rien d'écrit dans l'espace. Autre sorte : refus expliqué.
   */
  'analysis.exportPdf': z.strictObject({ projectId: idSchema, id: idSchema, targetPath: z.string().min(1).max(4096), overwrite: z.boolean().optional() }),
} as const;

/** Résultat d'un export PDF : fichier écrit, nombre de tables imprimées, empreinte, remplacement fait. */
export interface AnalysisExportResult {
  path: string;
  tables: number;
  sha256: string;
  replaced: boolean;
}

export interface AnalysesResults {
  'analysis.list': AnalysisRecord[];
  'analysis.get': AnalysisRecord;
  'analysis.create': AnalysisRecord;
  'analysis.update': AnalysisRecord;
  'analysis.archive': AnalysisRecord;
  'analysis.restore': AnalysisRecord;
  'analysis.exportPdf': AnalysisExportResult;
}

export type AnalysesApi = ModuleApi<typeof analysisParams, AnalysesResults>;
