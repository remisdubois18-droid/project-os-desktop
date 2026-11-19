/**
 * Noyau des analyses d'un projet (BAO-22, D-259) — responsable : chantier BAO-22. Noyau pur : sortes, bornes et schémas
 * stricts du contenu (`data`) **par sorte**, avec un refus dit en français. Aucun calcul de score ici (le score pondéré de la
 * matrice de décision est l'aide unique de BAO-17, `src/core/domain/weighted-score.ts`, importée à l'étape 1b).
 *
 * Une analyse est un **instantané** saisi par une personne : rien n'y est recalculé seul, rien n'y est décidé. Aucune règle
 * propre à une organisation, aucun seuil imposé.
 */
import { z } from 'zod';
import { jsonByteLength } from '../contracts/api/common';

/** Sortes connues de la table (`CHECK` de la migration `analyses.0001_init`). `decision_matrix` : jamais `decision` (registre des décisions). */
export const ANALYSIS_KINDS = ['swot', 'decision_matrix', 'pareto', 'ishikawa', 'opportunity'] as const;
export type AnalysisKind = (typeof ANALYSIS_KINDS)[number];

/**
 * Sortes **livrées** (schéma et écran) : les autres sont connues de la table mais refusées par le service avec une phrase.
 * Étape 1a : SWOT. La matrice de décision (1b) attend l'aide de score de BAO-17 ; le dossier d'opportunité (3), la demande D1.
 */
export const DELIVERED_KINDS: readonly AnalysisKind[] = ['swot'];

export const ANALYSIS_KIND_LABELS: Record<AnalysisKind, string> = {
  swot: 'SWOT',
  decision_matrix: 'Matrice de décision',
  pareto: 'Pareto',
  ishikawa: 'Ishikawa',
  opportunity: 'Dossier d’opportunité',
};

/* ------------------------------------------------------------------ Bornes (refus expliqué) ---------- */

/** Titre d'une analyse : obligatoire, 200 signes au plus. */
export const ANALYSIS_TITLE_MAX = 200;
/** Texte d'une ligne (case SWOT, cause, catégorie…) : 500 signes au plus. */
export const ANALYSIS_TEXT_MAX = 500;
/** Lignes d'une case SWOT : 50 au plus. */
export const SWOT_LINES_MAX = 50;
/** Taille du contenu d'une analyse, en octets de JSON : 64 Kio au plus. */
export const ANALYSIS_DATA_MAX_BYTES = 64 * 1024;
/** Analyses d'un projet, archivées comprises : 200 au plus. */
export const ANALYSES_PER_PROJECT_MAX = 200;

export function isAnalysisKind(value: unknown): value is AnalysisKind {
  return typeof value === 'string' && (ANALYSIS_KINDS as readonly string[]).includes(value);
}

export function isDeliveredKind(kind: AnalysisKind): boolean {
  return DELIVERED_KINDS.includes(kind);
}

/* ------------------------------------------------------------------ SWOT ---------- */

export const SWOT_BOXES = ['strengths', 'weaknesses', 'opportunities', 'threats'] as const;
export type SwotBox = (typeof SWOT_BOXES)[number];
export const SWOT_BOX_LABELS: Record<SwotBox, string> = {
  strengths: 'Forces',
  weaknesses: 'Faiblesses',
  opportunities: 'Opportunités',
  threats: 'Menaces',
};

export interface SwotData {
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  threats: string[];
}

const line = (what: string) =>
  z
    .string({ error: `${what} : texte attendu.` })
    .trim()
    .min(1, `${what} : une ligne vide n’est pas gardée ; écrivez un texte ou retirez la ligne.`)
    .max(ANALYSIS_TEXT_MAX, `${what} : une ligne compte ${ANALYSIS_TEXT_MAX} signes au plus.`);

const swotLines = (box: SwotBox) =>
  z
    .array(line(SWOT_BOX_LABELS[box]), { error: `${SWOT_BOX_LABELS[box]} : liste de lignes attendue.` })
    .max(SWOT_LINES_MAX, `${SWOT_BOX_LABELS[box]} : ${SWOT_LINES_MAX} lignes au plus.`);

const SWOT_UNREADABLE = 'Contenu de la SWOT illisible : quatre cases (forces, faiblesses, opportunités, menaces) attendues.';

export const swotSchema = z.strictObject(
  {
    strengths: swotLines('strengths'),
    weaknesses: swotLines('weaknesses'),
    opportunities: swotLines('opportunities'),
    threats: swotLines('threats'),
  },
  { error: (iss) => (iss.code === 'unrecognized_keys' ? `SWOT : case inconnue (${iss.keys.join(', ')}) ; quatre cases seulement (forces, faiblesses, opportunités, menaces).` : SWOT_UNREADABLE) },
);

/* ------------------------------------------------------------------ Contenu par sorte ---------- */

export type AnalysisData = SwotData;

/** Schéma strict du contenu d'une sorte livrée ; `null` pour une sorte connue mais pas encore livrée. */
function schemaOf(kind: AnalysisKind): z.ZodType<AnalysisData> | null {
  switch (kind) {
    case 'swot':
      return swotSchema;
    default:
      return null;
  }
}

/** Contenu vide d'une sorte livrée (création sans contenu). */
export function emptyAnalysisData(kind: AnalysisKind): AnalysisData {
  switch (kind) {
    case 'swot':
      return { strengths: [], weaknesses: [], opportunities: [], threats: [] };
    default:
      throw new Error(`Sorte d’analyse non livrée : ${kind}`);
  }
}

export type DataVerdict = { ok: true; data: AnalysisData } | { ok: false; message: string; path?: string };

/** Phrase du refus d'une sorte connue mais pas encore livrée. */
export function undeliveredKindMessage(kind: AnalysisKind): string {
  return `L’analyse « ${ANALYSIS_KIND_LABELS[kind]} » n’est pas encore disponible dans cette version.`;
}

/**
 * Contrôle du contenu d'une analyse : sorte livrée, taille bornée, schéma strict de la sorte (textes rognés). Rend le contenu
 * normalisé ou la première phrase de refus (en français), avec le chemin fautif.
 */
export function parseAnalysisData(kind: AnalysisKind, data: unknown): DataVerdict {
  const schema = schemaOf(kind);
  if (!schema) return { ok: false, message: undeliveredKindMessage(kind) };
  const bytes = jsonByteLength(data);
  if (bytes === null || bytes > ANALYSIS_DATA_MAX_BYTES) {
    return { ok: false, message: `Contenu trop volumineux : ${ANALYSIS_DATA_MAX_BYTES / 1024} Kio au plus par analyse.` };
  }
  const parsed = schema.safeParse(data);
  if (parsed.success) return { ok: true, data: parsed.data };
  const issue = parsed.error.issues[0]!;
  return { ok: false, message: issue.message, path: issue.path.map(String).join('.') };
}

export type TitleVerdict = { ok: true; title: string } | { ok: false; message: string };

/** Titre rogné, obligatoire, borné. */
export function normalizeAnalysisTitle(raw: string): TitleVerdict {
  const title = raw.trim();
  if (title === '') return { ok: false, message: 'Le titre de l’analyse est obligatoire.' };
  if (title.length > ANALYSIS_TITLE_MAX) return { ok: false, message: `Le titre de l’analyse compte ${ANALYSIS_TITLE_MAX} signes au plus.` };
  return { ok: true, title };
}
