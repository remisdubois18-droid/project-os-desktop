/**
 * Noyau des analyses d'un projet (BAO-22, D-259) — responsable : chantier BAO-22. Noyau pur : sortes, bornes et schémas
 * stricts du contenu (`data`) **par sorte**, avec un refus dit en français. Aucun calcul de score ici (le score pondéré de la
 * matrice de décision est l'aide unique de BAO-17, `src/core/domain/weighted-score.ts`, importée par `decision-matrix.ts`).
 *
 * Une analyse est un **instantané** saisi par une personne : rien n'y est recalculé seul, rien n'y est décidé. Aucune règle
 * propre à une organisation, aucun seuil imposé.
 */
import { z } from 'zod';
import { jsonByteLength } from '../contracts/api/common';
import { emptyOpportunity, opportunitySchema, type OpportunityData } from './opportunity';

/** Sortes connues de la table (`CHECK` de la migration `analyses.0001_init`). `decision_matrix` : jamais `decision` (registre des décisions). */
export const ANALYSIS_KINDS = ['swot', 'decision_matrix', 'pareto', 'ishikawa', 'opportunity'] as const;
export type AnalysisKind = (typeof ANALYSIS_KINDS)[number];

/**
 * Sortes **livrées** (schéma et écran) : les autres sont connues de la table mais refusées par le service avec une phrase.
 * Étape 1a : SWOT ; étape 2 : Pareto et Ishikawa ; étape 1b : matrice de décision (score par l'aide de BAO-17) ; étape 3 :
 * dossier d'opportunité (schéma dans `opportunity.ts`, calcul dans `roi.ts`).
 */
export const DELIVERED_KINDS: readonly AnalysisKind[] = ['swot', 'pareto', 'ishikawa', 'decision_matrix', 'opportunity'];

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
/** Catégories d'une Pareto : 50 au plus. */
export const PARETO_CATEGORIES_MAX = 50;
/** Nombre d'une catégorie de Pareto : entier de 0 à un milliard. */
export const PARETO_COUNT_MAX = 1_000_000_000;
/** Familles de causes d'une Ishikawa : 12 au plus ; causes par famille : 50 au plus. */
export const ISHIKAWA_FAMILIES_MAX = 12;
export const ISHIKAWA_CAUSES_MAX = 50;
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

/** Libellés deux à deux distincts (sans tenir compte de la casse ni des espaces autour) : rend le premier doublon, sinon `null`. */
function firstDuplicate(labels: readonly string[]): string | null {
  const seen = new Set<string>();
  for (const l of labels) {
    const k = l.trim().toLocaleLowerCase('fr');
    if (seen.has(k)) return l.trim();
    seen.add(k);
  }
  return null;
}

/* ------------------------------------------------------------------ Pareto ---------- */

/** Origine d'une Pareto comptée depuis les éléments du projet : instantané daté (rien ne se met à jour seul). */
export interface ParetoSource {
  typeKey: string;
  typeLabel: string;
  fieldKey: string;
  fieldLabel: string;
  /** Heure du comptage (ISO). */
  countedAt: string;
  /**
   * Comptage fait par un compte qui ne lisait pas tous les éléments du projet (ou dans une copie) : l'instantané est partiel,
   * et l'écran le dit. Absent : lecture entière.
   */
  partial?: true;
}

export interface ParetoData {
  /** `null` : catégories saisies à la main. */
  source: ParetoSource | null;
  categories: { label: string; count: number }[];
}

/** Libellé de la catégorie des éléments dont le champ est vide. */
export const PARETO_WITHOUT_VALUE = 'Sans valeur';
/** Libellé de cette catégorie quand une valeur écrite porte déjà le libellé « Sans valeur » (jamais fondues). */
export const PARETO_EMPTY_FIELD = 'Sans valeur (champ vide)';

const COUNT_PROBLEM = 'Pareto : un nombre est un entier de 0 à 1 000 000 000.';
const sourceText = (max: number) => z.string({ error: 'Pareto : origine du comptage illisible.' }).min(1, 'Pareto : origine du comptage illisible.').max(max, 'Pareto : origine du comptage illisible.');

export const paretoSchema = z
  .strictObject(
    {
      source: z
        .strictObject(
          {
            typeKey: sourceText(100),
            typeLabel: sourceText(ANALYSIS_TEXT_MAX),
            fieldKey: sourceText(100),
            fieldLabel: sourceText(ANALYSIS_TEXT_MAX),
            countedAt: sourceText(40),
            partial: z.literal(true, { error: 'Pareto : origine du comptage illisible.' }).optional(),
          },
          { error: 'Pareto : origine du comptage illisible.' },
        )
        .nullable(),
      categories: z
        .array(
          z.strictObject(
            {
              label: line('Pareto, catégorie'),
              count: z.number({ error: COUNT_PROBLEM }).int(COUNT_PROBLEM).min(0, COUNT_PROBLEM).max(PARETO_COUNT_MAX, COUNT_PROBLEM),
            },
            { error: 'Pareto : une catégorie a un libellé et un nombre.' },
          ),
          { error: 'Pareto : liste de catégories attendue.' },
        )
        .max(PARETO_CATEGORIES_MAX, `Pareto : ${PARETO_CATEGORIES_MAX} catégories au plus.`),
    },
    { error: 'Contenu de la Pareto illisible : une origine et des catégories attendues.' },
  )
  .superRefine((d, ctx) => {
    const dup = firstDuplicate(d.categories.map((c) => c.label));
    if (dup !== null) ctx.addIssue({ code: 'custom', path: ['categories'], message: `Pareto : la catégorie « ${dup} » est écrite deux fois ; regroupez-la en une seule ligne.` });
  });

/* ------------------------------------------------------------------ Ishikawa ---------- */

export interface IshikawaData {
  /** Effet étudié (problème) ; vide à la création. */
  effect: string;
  families: { label: string; causes: string[] }[];
}

/** Six familles proposées d'office (les « 6 M »), modifiables : un usage courant, pas une règle. */
export const DEFAULT_ISHIKAWA_FAMILIES: readonly string[] = ['Main-d’œuvre', 'Méthodes', 'Matériel', 'Matières', 'Milieu', 'Mesure'];

export const ishikawaSchema = z
  .strictObject(
    {
      effect: z.string({ error: 'Ishikawa : l’effet est un texte.' }).trim().max(ANALYSIS_TEXT_MAX, `Ishikawa : l’effet compte ${ANALYSIS_TEXT_MAX} signes au plus.`),
      families: z
        .array(
          z.strictObject(
            {
              label: line('Ishikawa, famille'),
              causes: z.array(line('Ishikawa, cause'), { error: 'Ishikawa : liste de causes attendue.' }).max(ISHIKAWA_CAUSES_MAX, `Ishikawa : ${ISHIKAWA_CAUSES_MAX} causes au plus par famille.`),
            },
            { error: 'Ishikawa : une famille a un nom et des causes.' },
          ),
          { error: 'Ishikawa : liste de familles attendue.' },
        )
        .max(ISHIKAWA_FAMILIES_MAX, `Ishikawa : ${ISHIKAWA_FAMILIES_MAX} familles au plus.`),
    },
    { error: 'Contenu de l’Ishikawa illisible : un effet et des familles de causes attendus.' },
  )
  .superRefine((d, ctx) => {
    const dup = firstDuplicate(d.families.map((f) => f.label));
    if (dup !== null) ctx.addIssue({ code: 'custom', path: ['families'], message: `Ishikawa : la famille « ${dup} » est écrite deux fois.` });
  });

/* ------------------------------------------------------------------ Matrice de décision (étape 1b) ---------- */

/**
 * Bornes des notes et des poids : **alignées sur BAO-17** (priorités du portefeuille, `PRIORITY_BOUNDS` de
 * `backend/modules/portfolio/priorities.ts`, que le noyau ne peut pas importer ; l'égalité est gardée par
 * `tests/unit/bao22-score.test.ts`). Passées en paramètres à l'aide de score.
 */
export const MATRIX_SCORE_BOUNDS = { min: 1, max: 5 } as const;
export const MATRIX_WEIGHT_BOUNDS = { min: 1, max: 10 } as const;
/** Critères d'une matrice : 20 au plus (comme les critères actifs de BAO-17) ; options : 20 au plus. */
export const MATRIX_CRITERIA_MAX = 20;
export const MATRIX_OPTIONS_MAX = 20;

export type MatrixDirection = 'higher_better' | 'higher_worse';
export const MATRIX_DIRECTIONS: readonly MatrixDirection[] = ['higher_better', 'higher_worse'];
export const MATRIX_DIRECTION_LABELS: Record<MatrixDirection, string> = { higher_better: 'plus haut = mieux', higher_worse: 'plus haut = moins bien' };

export interface DecisionMatrixCriterion {
  /** Identifiant stable dans la matrice (les notes s'y rattachent ; un critère renommé garde ses notes). */
  id: string;
  label: string;
  weight: number;
  direction: MatrixDirection;
}

export interface DecisionMatrixOption {
  id: string;
  label: string;
  /** Note par identifiant de critère ; absente : non notée (jamais comptée comme 0). */
  scores: Record<string, number>;
}

/** Contenu d'une matrice : des critères et des options notées. Aucun score stocké, aucune option « retenue ». */
export interface DecisionMatrixData {
  criteria: DecisionMatrixCriterion[];
  options: DecisionMatrixOption[];
}

const MATRIX_UNREADABLE = 'Contenu de la matrice illisible : des critères et des options attendus.';
const MATRIX_NOTE = `Matrice : une note est un entier de ${MATRIX_SCORE_BOUNDS.min} à ${MATRIX_SCORE_BOUNDS.max} ; laissez la case vide si l’option n’est pas notée.`;
const MATRIX_WEIGHT = `Matrice : le poids d’un critère est un entier de ${MATRIX_WEIGHT_BOUNDS.min} à ${MATRIX_WEIGHT_BOUNDS.max}.`;
const MATRIX_DIRECTION = `Matrice : le sens d’un critère est « ${MATRIX_DIRECTION_LABELS.higher_better} » ou « ${MATRIX_DIRECTION_LABELS.higher_worse} ».`;
const MATRIX_ID = 'Matrice : contenu illisible (identifiant).';
const matrixId = z.string({ error: MATRIX_ID }).regex(/^[A-Za-z0-9_-]{1,40}$/, MATRIX_ID);

export const decisionMatrixSchema = z
  .strictObject(
    {
      criteria: z
        .array(
          z.strictObject(
            {
              id: matrixId,
              label: line('Matrice, critère'),
              weight: z.number({ error: MATRIX_WEIGHT }).int(MATRIX_WEIGHT).min(MATRIX_WEIGHT_BOUNDS.min, MATRIX_WEIGHT).max(MATRIX_WEIGHT_BOUNDS.max, MATRIX_WEIGHT),
              direction: z.enum(MATRIX_DIRECTIONS as [MatrixDirection, ...MatrixDirection[]], { error: MATRIX_DIRECTION }),
            },
            { error: 'Matrice : un critère a un nom, un poids et un sens.' },
          ),
          { error: 'Matrice : liste de critères attendue.' },
        )
        .max(MATRIX_CRITERIA_MAX, `Matrice : ${MATRIX_CRITERIA_MAX} critères au plus.`),
      options: z
        .array(
          z.strictObject(
            {
              id: matrixId,
              label: line('Matrice, option'),
              scores: z.record(matrixId, z.number({ error: MATRIX_NOTE }).int(MATRIX_NOTE).min(MATRIX_SCORE_BOUNDS.min, MATRIX_NOTE).max(MATRIX_SCORE_BOUNDS.max, MATRIX_NOTE), {
                error: MATRIX_NOTE,
              }),
            },
            { error: 'Matrice : une option a un nom et des notes.' },
          ),
          { error: 'Matrice : liste d’options attendue.' },
        )
        .max(MATRIX_OPTIONS_MAX, `Matrice : ${MATRIX_OPTIONS_MAX} options au plus.`),
    },
    { error: MATRIX_UNREADABLE },
  )
  .superRefine((d, ctx) => {
    const ids = [...d.criteria.map((c) => c.id), ...d.options.map((o) => o.id)];
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: [], message: 'Matrice : contenu illisible (identifiant en double).' });
      return;
    }
    const dupC = firstDuplicate(d.criteria.map((c) => c.label));
    if (dupC !== null) ctx.addIssue({ code: 'custom', path: ['criteria'], message: `Matrice : le critère « ${dupC} » est écrit deux fois.` });
    const dupO = firstDuplicate(d.options.map((o) => o.label));
    if (dupO !== null) ctx.addIssue({ code: 'custom', path: ['options'], message: `Matrice : l’option « ${dupO} » est écrite deux fois.` });
    const known = new Set(d.criteria.map((c) => c.id));
    for (const [i, o] of d.options.entries()) {
      if (Object.keys(o.scores).some((k) => !known.has(k))) {
        ctx.addIssue({ code: 'custom', path: ['options', i, 'scores'], message: `Matrice : l’option « ${o.label} » porte une note sur un critère absent ; retirez cette note.` });
      }
    }
  });

/* ------------------------------------------------------------------ Contenu par sorte ---------- */

export type AnalysisData = SwotData | ParetoData | IshikawaData | DecisionMatrixData | OpportunityData;

/** Schéma strict du contenu d'une sorte livrée ; `null` pour une sorte connue mais pas encore livrée. */
function schemaOf(kind: AnalysisKind): z.ZodType<AnalysisData> | null {
  switch (kind) {
    case 'swot':
      return swotSchema;
    case 'pareto':
      return paretoSchema;
    case 'ishikawa':
      return ishikawaSchema;
    case 'decision_matrix':
      return decisionMatrixSchema;
    case 'opportunity':
      return opportunitySchema;
    default:
      return null;
  }
}

/** Contenu vide d'une sorte livrée (création sans contenu). */
export function emptyAnalysisData(kind: AnalysisKind): AnalysisData {
  switch (kind) {
    case 'swot':
      return { strengths: [], weaknesses: [], opportunities: [], threats: [] };
    case 'pareto':
      return { source: null, categories: [] };
    case 'ishikawa':
      return { effect: '', families: DEFAULT_ISHIKAWA_FAMILIES.map((label) => ({ label, causes: [] })) };
    case 'decision_matrix':
      return { criteria: [], options: [] };
    case 'opportunity':
      return emptyOpportunity();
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
