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
 * Champs permis (décision du propriétaire, 2026-11-18 : « Tous les champs », champ « personne » compris) : tout champ
 * non calculé ; la réponse est convertie selon le type du champ, et une réponse qui ne se convertit pas, ou qui cite une
 * étiquette inconnue, n'est jamais écrite. Espace individuel seulement dans cette version (équipe : refus clair, voir la
 * fiche du chantier).
 *
 * Chantier IA-REF (UC-41 ; D-258 ; réponse du propriétaire du 2026-11-19, question 23 : « Non, l'ouvrir ») :
 * - le remplissage accepte un champ « référence » : la liste des éléments du type visé (référence et titre, au plus 200)
 *   part avec la demande, masquée hors du poste et montrée à l'aperçu ; la réponse doit être une référence de cette
 *   liste, sinon rien n'est écrit. Aucun paramètre de plus : `preview` et `fill` gardent leur forme ;
 * - `formulaRuns` : traces des demandes de formule faites depuis ce poste, **sans contenu** (ni demande, ni réponse, ni
 *   empreinte du corps), de la plus récente à la plus ancienne, bornées.
 */
import { z } from 'zod';
import type { Item } from '../entities';
import type { Expression } from '../method';
import { FORMULA_FIELDS_MAX, FORMULA_INSTRUCTION_MAX } from '../../providers/formula-request';
import { idSchema, type ModuleApi } from './common';

/** Consigne facultative de la personne, jointe à la demande (elle part avec le texte, masquée comme lui). */
export const FILL_INSTRUCTION_MAX = 1000;

const fillInput = {
  configId: idSchema,
  itemId: idSchema,
  fieldKey: z.string().min(1).max(100),
  instruction: z.string().trim().max(FILL_INSTRUCTION_MAX).optional(),
};

/**
 * Étape 5 — formule proposée par l'assistant : l'écran n'envoie que la **structure** du type du brouillon (clé, libellé,
 * type de chaque champ), le champ à calculer et la consigne ; le schéma n'a aucune place pour une valeur ou un élément.
 */
const formulaInput = {
  configId: idSchema,
  typeLabel: z.string().trim().min(1).max(200),
  fields: z.array(z.strictObject({ key: z.string().min(1).max(100), label: z.string().max(200), type: z.string().min(1).max(40) })).min(1).max(FORMULA_FIELDS_MAX),
  targetKey: z.string().min(1).max(100),
  instruction: z.string().trim().min(1).max(FORMULA_INSTRUCTION_MAX),
};

export const assistantFillParams = {
  /** Aperçu de la demande de formule : rien n'est envoyé. */
  'assistantFill.formulaPreview': z.strictObject(formulaInput),
  /** Envoi sur confirmation de l'aperçu ; rend une expression lue par le schéma des expressions, ou un échec. Rien n'est écrit. */
  'assistantFill.formula': z.strictObject({ ...formulaInput, fingerprint: z.string().min(1).max(128) }),
  /** Traces des demandes de formule faites depuis ce poste (sans contenu), de la plus récente à la plus ancienne. */
  'assistantFill.formulaRuns': z.strictObject({ configId: idSchema.optional() }).optional(),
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
  /** Mentions fixes : étiquettes posées, paramètre transmis sur la conservation (effet non vérifié), ce qui sera écrit. */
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
  /** Champ rempli, mais à relire : la réponse a été coupée avant sa fin (D-848). */
  warning?: string;
}

export interface FormulaPreview {
  config: FillPreview['config'];
  request: FillPreview['request'];
  notices: string[];
  size: number;
  fingerprint: string;
}

/** Proposition de formule : à valider et à appliquer au brouillon par l'écran ; jamais publiée par cet appel. */
export interface FormulaProposal {
  expression: Expression | null;
  /** Texte fixe de l'échec ; `null` si une expression lisible a été rendue. */
  error: string | null;
}

/**
 * Trace d'une demande de formule (IA-REF) : jamais de contenu — ni la consigne, ni la structure envoyée, ni la réponse,
 * ni le message du fournisseur, ni l'empreinte du corps.
 */
export interface FormulaRun {
  id: string;
  configId: string;
  /** Libellé de la connexion au moment de l'envoi. */
  configLabel: string;
  model: string;
  destination: string;
  at: string;
  byName: string;
  /** Taille du corps envoyé, en caractères. */
  sentChars: number;
  /** `proposed` : formule lisible rendue ; `unreadable` : réponse illisible ; `failed` : échec de l'envoi. */
  outcome: 'proposed' | 'unreadable' | 'failed';
  /** Genre de l'échec (jamais un message) ; `null` pour une formule proposée. */
  errorKind: string | null;
}

interface AssistantFillResults {
  'assistantFill.formulaPreview': FormulaPreview;
  'assistantFill.formula': FormulaProposal;
  'assistantFill.formulaRuns': FormulaRun[];
  'assistantFill.preview': FillPreview;
  'assistantFill.fill': FillResult;
  'assistantFill.marks': FillMark[];
  'assistantFill.undo': { mark: FillMark; item: Item };
}

export type AssistantFillApi = ModuleApi<typeof assistantFillParams, AssistantFillResults>;
