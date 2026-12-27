/**
 * Liste ou graphique du projet placé dans une page et tenu à jour (D-717, D-718). `LiveSource` : ce que la personne a choisi ;
 * `LiveData` : ce qui est écrit dans le fichier Word, lisible sans Project OS. Réexporté par `documents-native.ts`.
 */
import { z } from 'zod';
import type { ChartTone } from '../../documents/chart-svg';
import { projectChartSchema, reportLine, type ReportUnit } from '../report-widget';
import { idSchema } from './common';

export const LIVE_LIMITS = { blocks: 30, lines: 200, defaultLines: 50, columns: 30, cell: 500 } as const;

const columnKey = z.string().min(1).max(200);
export const liveListSchema = z.strictObject({
  kind: z.literal('list'),
  /** Vue de la méthode du projet dont viennent les lignes. */
  view: z.string().min(1).max(100),
  /** Vide : le nom de la vue. */
  title: reportLine('Titre', 120),
  /** Éléments terminés ou annulés laissés de côté. */
  open: z.boolean(),
  /** Mots cherchés dans le titre et la référence. */
  query: reportLine('Mots cherchés', 200),
  sort: z.strictObject({ key: columnKey, dir: z.union([z.literal(1), z.literal(-1)]) }),
  /** Absent : les colonnes de la vue. */
  columns: z.array(columnKey).min(1).max(LIVE_LIMITS.columns).optional(),
  lines: z.number().int().min(1).max(LIVE_LIMITS.lines, `Une liste montre au plus ${LIVE_LIMITS.lines} lignes.`),
});
export type LiveList = z.infer<typeof liveListSchema>;
export const liveSourceSchema = z.union([liveListSchema, z.strictObject({ kind: z.literal('chart'), chart: projectChartSchema })]);
export type LiveSource = z.infer<typeof liveSourceSchema>;

export interface LiveChart {
  form: 'bar' | 'line';
  /** Barres couchées. */
  across: boolean;
  /** Séries bout à bout. */
  stacked: boolean;
  /** Ce que sont les noms (« Statut », « Personne »…). */
  header: string;
  names: string[];
  series: { label: string; tone: ChartTone; values: (number | null)[] }[];
  /** Une couleur par barre, pour une seule série. */
  tones?: ChartTone[];
  unit: ReportUnit;
  currency: string;
}

export type LiveBody =
  | { kind: 'table'; columns: string[]; rows: string[][] }
  | { kind: 'chart'; chart: LiveChart }
  | { kind: 'number'; text: string }
  /** Rien à montrer, ou pourquoi les données n'ont pas pu être lues. */
  | { kind: 'empty'; text: string };

export interface LiveData {
  title: string;
  body: LiveBody;
  /** Phrases sous les données (lignes laissées de côté, remarques du graphique). */
  notes: string[];
  /** Heure locale de la lecture (`AAAA-MM-JJTHH:MM`) ; `null` : la date a été retirée du fichier. */
  asOf: string | null;
}

/** Données d'aujourd'hui, ou pourquoi elles ne se lisent pas (vue retirée de la méthode, projet lu en partie…). */
export type LiveResult = { data: LiveData } | { problem: string };

export const liveDataParams = z.strictObject({ projectId: idSchema, sources: z.array(liveSourceSchema).max(LIVE_LIMITS.blocks, `Une page tient à jour au plus ${LIVE_LIMITS.blocks} listes et graphiques.`) });
