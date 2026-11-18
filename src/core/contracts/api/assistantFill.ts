/**
 * Contrat `assistantFill.*` (chantier IA-ANON, étape 3 ; UC-41 ; D-255, D-256) — remplissage annulable d'un champ par
 * l'assistant. Décision du propriétaire : « Remplit, annulable » — le champ est rempli tout de suite, marqué « rempli
 * par l'assistant », un clic annule ; « ne garde rien en mémoire, elle écrit directement ».
 *
 * - `preview` : rien n'est envoyé ni écrit ; rend le texte exact qui partirait (sous étiquettes pour une connexion hors du
 *   poste) et une empreinte.
 * - `fill` : envoie sur confirmation de l'aperçu, puis écrit le champ par une écriture ordinaire de l'élément
 *   (`items.update` : contrôles d'accès, validation de la méthode, historique). Une marque est posée sur ce poste, **sans
 *   aucune valeur** (les valeurs sont dans l'historique de l'élément). Aucune réponse n'est gardée.
 * - `marks` : marques d'un projet (ou d'un élément), sans valeur.
 * - `undo` : remet la valeur d'avant par une écriture ordinaire, seulement si le champ porte encore la valeur écrite par
 *   l'assistant ; sinon refus (`CONFLICT`), rien n'est écrasé.
 * Champs permis (choix prudent de D-256, question 4 ouverte) : textes courts et longs non calculés ; jamais un champ
 * « personne ». Espace individuel seulement dans cette version (équipe : refus clair, voir la fiche du chantier).
 */
import { z } from 'zod';
import type { Item } from '../entities';
import { idSchema, type ModuleApi } from './common';

/** Consigne facultative de la personne, jointe à la demande (elle part avec le texte, masquée comme lui). */
export const FILL_INSTRUCTION_MAX = 1000;

const fillInput = {
  configId: idSchema,
  itemId: idSchema,
  fieldKey: z.string().min(1).max(100),
  instruction: z.string().trim().max(FILL_INSTRUCTION_MAX).optional(),
};

export const assistantFillParams = {
  'assistantFill.preview': z.strictObject(fillInput),
  'assistantFill.fill': z.strictObject({ ...fillInput, fingerprint: z.string().min(1).max(128) }),
  'assistantFill.marks': z.strictObject({ projectId: idSchema, itemId: idSchema.optional() }),
  /** `itemId` : l'élément de la marque (porte le contrôle d'accès de l'écriture) ; une marque d'un autre élément est refusée. */
  'assistantFill.undo': z.strictObject({ id: idSchema, itemId: idSchema }),
};

export interface FillPreview {
  config: { id: string; label: string; providerLabel: string; model: string; destination: string; sendsOutside: boolean };
  item: { id: string; ref: string; title: string };
  field: { key: string; label: string };
  /** Requête exacte (en-têtes masqués, corps exact). */
  request: { method: string; url: string; headers: Record<string, string>; body: string };
  /** Mentions fixes : étiquettes posées, demande « ne rien conserver », ce qui sera écrit. */
  notices: string[];
  size: number;
  fingerprint: string;
}

/** Marque « rempli par l'assistant » : jamais une valeur (ni d'avant, ni d'après). */
export interface FillMark {
  id: string;
  projectId: string;
  itemId: string;
  fieldKey: string;
  /** Libellé du champ au moment du remplissage. */
  fieldLabel: string;
  at: string;
  byName: string;
  /** Connexion et destination de l'envoi (sans contenu). */
  configLabel: string;
  destination: string;
  undoneAt: string | null;
  /** Vrai si « Annuler » est encore possible : marque non annulée et champ toujours à la valeur écrite par l'assistant. */
  undoable: boolean;
}

export interface FillResult {
  /** Marque posée ; `null` si l'envoi a échoué (rien n'a alors été écrit dans l'élément). */
  mark: FillMark | null;
  item: Item | null;
  /** Texte fixe de l'échec (jamais le message du fournisseur gardé) ; `null` si le champ a été rempli. */
  error: string | null;
}

interface AssistantFillResults {
  'assistantFill.preview': FillPreview;
  'assistantFill.fill': FillResult;
  'assistantFill.marks': FillMark[];
  'assistantFill.undo': { mark: FillMark; item: Item };
}

export type AssistantFillApi = ModuleApi<typeof assistantFillParams, AssistantFillResults>;
