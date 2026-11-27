/**
 * Dossier d'opportunité (BAO-22, étape 3) — responsable : chantier BAO-22. Noyau pur : forme, bornes et schéma strict du
 * contenu, avec un refus dit en français.
 *
 * Quatre sections de texte courtes (contexte et enjeux, options étudiées, risques principaux, recommandation), une matrice de
 * décision du projet citée (facultative, par son identifiant) et les montants du retour sur investissement, **tapés par la
 * personne** : investissement de départ, gains et coûts de chaque année (la durée est le nombre d'années), devise (une seule,
 * jamais convertie), taux d'actualisation facultatif (aucun taux par défaut). **Aucune reprise du budget** (D-274) : aucune
 * rubrique ne vient de `finance.*`. Le dossier **n'est pas** l'ancienne « Expression_Besoin » : aucun besoin détaillé (la Note
 * de cadrage l'absorbe).
 */
import { z } from 'zod';

export const OPPORTUNITY_SECTIONS = ['context', 'options', 'risks', 'recommendation'] as const;
export type OpportunitySection = (typeof OPPORTUNITY_SECTIONS)[number];
export const OPPORTUNITY_SECTION_LABELS: Record<OpportunitySection, string> = {
  context: 'Contexte et enjeux',
  options: 'Options étudiées',
  risks: 'Risques principaux',
  recommendation: 'Recommandation',
};

/** Section de texte : 4 000 signes au plus (vide admise). */
export const OPPORTUNITY_SECTION_MAX = 4_000;
/** Durée : de 1 à 30 ans (une ligne de gains et de coûts par année). */
export const OPPORTUNITY_YEARS_MIN = 1;
export const OPPORTUNITY_YEARS_MAX = 30;
/** Taux d'actualisation, en pour cent : de 0 à 100 (0 admis : valeur actuelle nette = gain net). */
export const OPPORTUNITY_RATE_MIN = 0;
export const OPPORTUNITY_RATE_MAX = 100;
/** Montant : de 0 à un milliard, au centime près (choix réversible ; garde les sommes exactes en centimes). */
export const OPPORTUNITY_AMOUNT_MAX = 1_000_000_000;
/** Devise : un court texte saisi (par exemple « € » ou « EUR »), 10 signes au plus. */
export const OPPORTUNITY_CURRENCY_MAX = 10;
/** Devise proposée à la création (modifiable). */
export const OPPORTUNITY_DEFAULT_CURRENCY = '€';

export interface OpportunityYear {
  gain: number;
  cost: number;
}

export interface OpportunityData {
  context: string;
  options: string;
  risks: string;
  recommendation: string;
  /** Matrice de décision du projet citée (identifiant d'une analyse `decision_matrix`) ; `null` : aucune. */
  matrixId: string | null;
  currency: string;
  investment: number;
  /** Gains et coûts de chaque année, dans l'ordre ; la durée est leur nombre. */
  years: OpportunityYear[];
  /** Taux d'actualisation en pour cent ; `null` : aucune valeur actuelle nette calculée. */
  rate: number | null;
}

const P = 'Dossier d’opportunité';
export const OPPORTUNITY_AMOUNT_PROBLEM = `${P} : un montant est un nombre de 0 à 1 000 000 000, au centime près.`;
export const OPPORTUNITY_YEARS_PROBLEM = `${P} : la durée compte de ${OPPORTUNITY_YEARS_MIN} à ${OPPORTUNITY_YEARS_MAX} ans.`;
export const OPPORTUNITY_RATE_PROBLEM = `${P} : le taux d’actualisation va de 0 à 100 % ; laissez-le vide pour ne pas calculer de valeur actuelle nette.`;
export const OPPORTUNITY_CURRENCY_PROBLEM = `${P} : écrivez la devise des montants (par exemple €).`;

/** Au plus deux décimales (tolérance de la représentation binaire seulement). */
const centPrecise = (n: number, scale: number) => Math.abs(Math.round(n * scale) - n * scale) < 1e-6;

const amount = z
  .number({ error: OPPORTUNITY_AMOUNT_PROBLEM })
  .min(0, OPPORTUNITY_AMOUNT_PROBLEM)
  .max(OPPORTUNITY_AMOUNT_MAX, OPPORTUNITY_AMOUNT_PROBLEM)
  .refine((n) => centPrecise(n, 100), OPPORTUNITY_AMOUNT_PROBLEM);

const section = (key: OpportunitySection) =>
  z
    .string({ error: `${P}, ${OPPORTUNITY_SECTION_LABELS[key].toLocaleLowerCase('fr')} : texte attendu.` })
    .trim()
    .max(OPPORTUNITY_SECTION_MAX, `${P}, ${OPPORTUNITY_SECTION_LABELS[key].toLocaleLowerCase('fr')} : 4 000 signes au plus.`);

export const opportunitySchema = z.strictObject(
  {
    context: section('context'),
    options: section('options'),
    risks: section('risks'),
    recommendation: section('recommendation'),
    matrixId: z.string({ error: `${P} : matrice citée illisible.` }).min(1, `${P} : matrice citée illisible.`).max(64, `${P} : matrice citée illisible.`).nullable(),
    currency: z
      .string({ error: OPPORTUNITY_CURRENCY_PROBLEM })
      .trim()
      .min(1, OPPORTUNITY_CURRENCY_PROBLEM)
      .max(OPPORTUNITY_CURRENCY_MAX, `${P} : la devise compte ${OPPORTUNITY_CURRENCY_MAX} signes au plus.`),
    investment: amount,
    years: z
      .array(z.strictObject({ gain: amount, cost: amount }, { error: `${P} : une année a un gain et un coût.` }), { error: OPPORTUNITY_YEARS_PROBLEM })
      .min(OPPORTUNITY_YEARS_MIN, OPPORTUNITY_YEARS_PROBLEM)
      .max(OPPORTUNITY_YEARS_MAX, OPPORTUNITY_YEARS_PROBLEM),
    rate: z
      .number({ error: OPPORTUNITY_RATE_PROBLEM })
      .min(OPPORTUNITY_RATE_MIN, OPPORTUNITY_RATE_PROBLEM)
      .max(OPPORTUNITY_RATE_MAX, OPPORTUNITY_RATE_PROBLEM)
      .refine((n) => centPrecise(n, 100), OPPORTUNITY_RATE_PROBLEM)
      .nullable(),
  },
  {
    error: (iss) =>
      iss.code === 'unrecognized_keys' ? `${P} : rubrique inconnue (${iss.keys.join(', ')}).` : `Contenu du dossier d’opportunité illisible : des sections, des montants et une durée attendus.`,
  },
);

/** Contenu vide de création : sections vides, aucune matrice, devise proposée, une année à zéro, aucun taux. */
export function emptyOpportunity(): OpportunityData {
  return { context: '', options: '', risks: '', recommendation: '', matrixId: null, currency: OPPORTUNITY_DEFAULT_CURRENCY, investment: 0, years: [{ gain: 0, cost: 0 }], rate: null };
}

/** Phrase du refus d'une matrice citée qui n'est pas une matrice de décision de ce projet. */
export const OPPORTUNITY_MATRIX_PROBLEM = `${P} : la matrice citée n’est pas une matrice de décision de ce projet.`;
