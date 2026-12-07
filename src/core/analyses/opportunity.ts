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
 *
 * Mandat D-288, tranche x-d (EXT-D4, demande explicite du mandat qui précise D-274) : un **rapprochement** facultatif, déclenché à
 * la main par un compte qui lit le budget, puis **figé** dans le dossier avec sa date et son auteur (`reconciliation`) ; il garde
 * une copie des hypothèses et des totaux du budget, à côté des montants tapés, qui ne sont jamais remplacés. Clé absente : dossier
 * d'avant, lu comme avant (aucune migration).
 */
import { z } from 'zod';
import type { BudgetSummary } from '../contracts/api/finance';
import { snapshotBudget } from '../finance/budget';
import { roundAmount } from '../finance/format';
import { computeRoi } from './roi';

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
  /**
   * Mandat D-288, tranche x-d (EXT-D4 ; ajout) : rapprochement **figé** des hypothèses du dossier avec le budget approuvé et le
   * réalisé, posé à la main par une personne qui lit le budget ; absent ou `null` : aucun. Les montants tapés ci-dessus ne sont
   * jamais remplacés : le rapprochement en garde une **copie** au moment où il est figé.
   */
  reconciliation?: OpportunityReconciliation | null;
}

/**
 * Rapprochement figé (EXT-D4) : copie des hypothèses tapées (investissement, coûts sur la durée, devise du dossier) et des totaux
 * du budget lus au même instant (devise du budget, prévu, enveloppe, engagé, réalisé, coût final estimé ; `null` : mesure non
 * suivie par la méthode ou enveloppe vide, jamais 0), avec la date (ISO 8601) et l'auteur. Rien n'est recalculé ensuite.
 */
export interface OpportunityReconciliation {
  frozenAt: string;
  frozenBy: string;
  currency: string;
  investment: number;
  costs: number;
  budgetCurrency: string;
  planned: number | null;
  envelope: number | null;
  committed: number | null;
  actual: number | null;
  forecast: number | null;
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

/** Phrase du refus d'un rapprochement figé illisible (forme inattendue, montant non fini, date ou auteur absents). */
export const OPPORTUNITY_RECONCILIATION_PROBLEM = `${P} : rapprochement figé illisible (date, auteur et montants attendus).`;
const frozenAmount = z.number({ error: OPPORTUNITY_RECONCILIATION_PROBLEM }).finite(OPPORTUNITY_RECONCILIATION_PROBLEM).nullable();
const typedCopy = z.number({ error: OPPORTUNITY_RECONCILIATION_PROBLEM }).finite(OPPORTUNITY_RECONCILIATION_PROBLEM).min(0, OPPORTUNITY_RECONCILIATION_PROBLEM);
const shortCopy = (max: number) => z.string({ error: OPPORTUNITY_RECONCILIATION_PROBLEM }).trim().min(1, OPPORTUNITY_RECONCILIATION_PROBLEM).max(max, OPPORTUNITY_RECONCILIATION_PROBLEM);
const reconciliationSchema = z.strictObject(
  {
    frozenAt: z.iso.datetime({ offset: true, error: OPPORTUNITY_RECONCILIATION_PROBLEM }),
    frozenBy: shortCopy(200),
    currency: shortCopy(OPPORTUNITY_CURRENCY_MAX),
    investment: typedCopy,
    costs: typedCopy,
    budgetCurrency: shortCopy(40),
    planned: frozenAmount,
    envelope: frozenAmount,
    committed: frozenAmount,
    actual: frozenAmount,
    forecast: frozenAmount,
  },
  { error: OPPORTUNITY_RECONCILIATION_PROBLEM },
);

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
    reconciliation: reconciliationSchema.nullable().optional(),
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

/* ------------------------------------------------------------------ Rapprochement (mandat D-288, EXT-D4) ---------- */

/** Totaux du budget lus pour un rapprochement : prise du résumé `finance.budget` (`snapshotBudget`, même règle que les références). */
export interface ReconciliationBudget {
  currency: string;
  planned: number | null;
  committed: number | null;
  actual: number | null;
  envelope: number | null;
  forecast: number | null;
}

/** Totaux d'un résumé du budget lu sous les droits du compte ; `null` si la méthode ne configure pas de budget (rien n'est inventé). */
export function reconciliationBudgetOf(summary: BudgetSummary): ReconciliationBudget | null {
  const snap = snapshotBudget(summary);
  if (!snap) return null;
  return {
    currency: snap.currency,
    planned: snap.planned,
    committed: snap.committed,
    actual: snap.actual,
    envelope: snap.envelope?.value ?? null,
    forecast: summary.outlook ? summary.outlook.totals.forecast : null,
  };
}

/** État de la section « Rapprochement » pour le compte de l'écran (`reconciliationAccess`). */
export type ReconciliationAccess = 'open' | 'team' | 'no_right' | 'unknown';

/**
 * **Une seule règle** (EXT-D4 ; D-267, D-274 : rien d'un budget non lu ne sort ; V1 = un poste seul, D-289) : rapprocher, figer et voir
 * les montants d'un rapprochement figé seulement sur un **poste en mode individuel** (aucun compte : tout le budget est lu) **avec** le
 * droit « Lire le budget » (`yes`). En équipe (`team`) : rien d'offert ni de montré, même à un lecteur du budget, tant que le serveur ne
 * réserve pas le rapprochement aux lecteurs de **tout** le budget (`analysis.get`, `analysis.list`, événements `analysis.*` de
 * `history.list`) — un compte qui ne lit qu'une partie des lignes figerait des totaux partiels, ou lirait des totaux complets. Mode
 * inconnu (`individual` à `null`) : rien d'offert. Choix de la session, à confirmer (prudent, réversible).
 */
export function reconciliationAccess(individual: boolean | null, budget: 'yes' | 'no' | 'partial' | null): ReconciliationAccess {
  if (budget !== 'yes') return 'no_right';
  if (individual === null) return 'unknown';
  return individual ? 'open' : 'team';
}

/**
 * Rapprochement à figer : **copie** des hypothèses tapées (investissement, somme des coûts des années, devise) et des totaux du budget,
 * avec la date et l'auteur. Pur : le dossier reçu n'est pas modifié ; l'appelant pose le résultat dans `reconciliation` seulement.
 */
export function reconciliationOf(data: OpportunityData, budget: ReconciliationBudget, frozenAt: string, frozenBy: string): OpportunityReconciliation {
  return {
    frozenAt,
    frozenBy,
    currency: data.currency.trim(),
    investment: data.investment,
    costs: computeRoi(data).totalCosts,
    budgetCurrency: budget.currency,
    planned: budget.planned,
    envelope: budget.envelope,
    committed: budget.committed,
    actual: budget.actual,
    forecast: budget.forecast,
  };
}

export type ReconciliationMeasure = 'investment' | 'costs' | 'planned' | 'envelope' | 'committed' | 'actual' | 'forecast';

/** Rangée du rapprochement : montant (`null` : non suivi) et écart à l'investissement du dossier (budget − hypothèse). */
export interface ReconciliationRow {
  measure: ReconciliationMeasure;
  /** « Hypothèse du dossier », « Budget approuvé » ou « Réalisé et prévision ». */
  group: string;
  label: string;
  value: number | null;
  currency: string;
  /** Montant du budget − investissement du dossier ; `null` : hypothèse elle-même, montant non suivi ou devises différentes. */
  gap: number | null;
}

export const RECONCILIATION_GROUPS = { typed: 'Hypothèse du dossier', approved: 'Budget approuvé', done: 'Réalisé et prévision' } as const;
export const RECONCILIATION_NOT_TRACKED = 'non suivi';
export const reconciliationCurrencyNote = (typed: string, budget: string) =>
  `Devises différentes (dossier « ${typed} », budget « ${budget} ») : montants montrés côte à côte, aucun écart calculé, rien n’est converti.`;
export const RECONCILIATION_RULE =
  'Écart = montant du budget − investissement de départ tapé dans le dossier (positif : le budget dépasse l’hypothèse). Les montants tapés ne sont jamais remplacés.';

/** Rangées du rapprochement, à l'écran et dans le PDF (une seule règle). */
export function reconciliationRows(r: Omit<OpportunityReconciliation, 'frozenAt' | 'frozenBy'>): ReconciliationRow[] {
  const same = reconciliationSameCurrency(r);
  const gap = (v: number | null) => (v === null || !same ? null : roundAmount(v - r.investment));
  const row = (measure: ReconciliationMeasure, group: string, label: string, value: number | null, currency: string, withGap: boolean): ReconciliationRow => ({
    measure,
    group,
    label,
    value,
    currency,
    gap: withGap ? gap(value) : null,
  });
  return [
    row('investment', RECONCILIATION_GROUPS.typed, 'Investissement de départ', r.investment, r.currency, false),
    row('costs', RECONCILIATION_GROUPS.typed, 'Coûts sur la durée', r.costs, r.currency, false),
    row('planned', RECONCILIATION_GROUPS.approved, 'Prévu au budget', r.planned, r.budgetCurrency, true),
    row('envelope', RECONCILIATION_GROUPS.approved, 'Enveloppe du projet', r.envelope, r.budgetCurrency, true),
    row('committed', RECONCILIATION_GROUPS.done, 'Engagé (commandé)', r.committed, r.budgetCurrency, true),
    row('actual', RECONCILIATION_GROUPS.done, 'Réalisé (payé)', r.actual, r.budgetCurrency, true),
    row('forecast', RECONCILIATION_GROUPS.done, 'Coût final estimé', r.forecast, r.budgetCurrency, true),
  ];
}

/** Devises du dossier et du budget identiques (texte rogné) : les écarts sont calculés. */
export const reconciliationSameCurrency = (r: { currency: string; budgetCurrency: string }) => r.currency.trim() === r.budgetCurrency.trim();
