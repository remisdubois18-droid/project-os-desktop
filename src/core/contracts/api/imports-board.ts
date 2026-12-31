/**
 * CONTRAT DU MODULE « imports », reprise d'un tableau entier (D-1530 ; FN-07) : un export JSON de Trello ou un classeur de Planner devient un
 * tableau du projet, avec ses colonnes, étiquettes, cases, personnes, dates et commentaires. Même principe que l'import ordinaire : rien
 * n'est écrit avant l'accord, et l'exécution est refusée si son empreinte n'est plus celle de l'aperçu confirmé.
 */
import { z } from 'zod';
import { idSchema } from './common';

/** Projet cible ; un nouveau projet sans nom prend celui du tableau lu. */
const boardTargetSchema = z.union([
  z.strictObject({ projectId: idSchema }),
  z.strictObject({ newProject: z.strictObject({ name: z.string().trim().max(200), methodKey: z.string().min(1).max(120), methodVersion: z.string().min(1).max(32).optional() }) }),
]);
export type BoardImportTarget = z.infer<typeof boardTargetSchema>;

const bounded = (values: number, max: number) => z.record(z.string().max(500), z.string().max(values)).refine((m) => Object.keys(m).length <= max, 'Trop de choix.');

export const boardImportSettingsSchema = z.strictObject({
  /** Colonne (Trello) ou avancement (Planner) : statut choisi ; `''` : celui d'un élément neuf. Absent : la proposition. */
  states: bounded(80, 500).optional(),
  /** Trello, cartes cochées terminées : elles prennent le statut terminé (par défaut), ou gardent celui de leur colonne. */
  keepColumnOfDone: z.boolean().optional(),
  /** Trello : reprendre aussi les cartes archivées, rangées dans les archives du tableau. */
  archived: z.boolean().optional(),
  /** Planner : ordre des dates écrites en texte. */
  dateOrder: z.enum(['dmy', 'mdy']).optional(),
  /** Personne du fichier : fiche choisie, son propre nom pour en créer une, `''` pour ne pas la reprendre. */
  people: bounded(500, 2000).optional(),
});
export type BoardImportSettings = z.infer<typeof boardImportSettingsSchema>;

const boardPreviewParams = z.strictObject({
  target: boardTargetSchema,
  sourcePath: z.string().min(1).max(4096),
  typeKey: z.string().min(1).max(80).optional(),
  settings: boardImportSettingsSchema.optional(),
});

export const importsBoardParams = {
  /** Lit le tableau et dit ce que la reprise écrirait, sans rien écrire. */
  'imports.previewBoard': boardPreviewParams,
  /** Reprend le tableau de l'aperçu confirmé, tout ou rien. */
  'imports.executeBoard': boardPreviewParams.extend({ fingerprint: z.string().min(1).max(128) }),
} as const;

export type BoardImportRowStatus = 'create' | 'known' | 'error';
export interface BoardImportRow {
  line: number;
  title: string;
  column: string;
  status: BoardImportRowStatus;
  /** Élément déjà repris (`known`). */
  ref: string | null;
  messages: string[];
}

/** `known` : fiche existante ; `near` : écriture voisine d'une fiche ; `new` : fiche créée ; `left` : écartée par la personne. */
export type BoardImportPersonStatus = 'known' | 'near' | 'new' | 'left';
export interface BoardImportPerson {
  raw: string;
  /** Cartes et cases où elle figure. */
  uses: number;
  status: BoardImportPersonStatus;
  /** Nom qui sera enregistré ; vide pour une personne écartée. */
  name: string;
  /** Fiches dont l'écriture est voisine. */
  near: string[];
}

export interface BoardImportPreview {
  tool: 'trello' | 'planner';
  toolLabel: string;
  source: { fileName: string; size: number; sha256: string };
  project: { id: string | null; name: string; isNew: boolean };
  /** Tableau du projet qui recevra les cartes ; `reused` : celui d'une reprise d'avant. */
  board: { name: string; reused: boolean; label: string | null };
  type: { key: string; label: string; plural: string };
  types: { key: string; label: string }[];
  /** Colonnes créées ou retrouvées, dans l'ordre. */
  columns: { name: string; cards: number }[];
  /** Ce qui donne un statut (colonne ou avancement) et le statut retenu ; vide si les éléments n'ont pas de statut. */
  progress: { key: string; name: string; cards: number; state: string; suggested: string }[];
  states: { key: string; label: string }[];
  /** Statut des cartes cochées terminées ; `null` : question sans objet. */
  doneCards: { count: number; stateLabel: string } | null;
  counts: { create: number; known: number; error: number; archived: number; labels: number; lists: number; entries: number; comments: number };
  people: BoardImportPerson[];
  /** Noms des fiches, pour choisir. */
  fiches: string[];
  dateOrder: { order: 'dmy' | 'mdy'; certain: boolean; example: string } | null;
  warnings: string[];
  /** Ce que le fichier de cet outil ne contient pas, ou que la reprise ne garde pas. */
  notTaken: string[];
  rows: BoardImportRow[];
  problems: string[];
  fingerprint: string;
}

/** Ce qu'une reprise a créé, gardé dans les réglages de son lot : l'annulation le retire, une reprise suivante le retrouve. */
export interface ImportedBoard {
  tool: 'trello' | 'planner';
  /** Tableau d'origine : identifiant de l'outil, à défaut son nom. */
  sourceKey: string;
  name: string;
  /** Tableau du projet (`board_extra`), et s'il est né de ce lot. */
  boardId: string;
  created: boolean;
  /** Étiquettes nées de ce lot. */
  labelIds: string[];
}
