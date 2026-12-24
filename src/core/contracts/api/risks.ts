/**
 * CONTRAT DE MODULE « risks » — responsable : Chantier E — Risques (UC-17).
 * Les méthodes de ce module sont préfixées par `risks.`. Seul le responsable du module modifie ce fichier.
 *
 * Principes :
 * - un risque EST un objet (`Item`) d'un type portant le trait `risk` ; le module ne stocke rien d'autre ;
 * - la cotation (probabilité, impact, criticité), le traitement et le statut sont configurés dans la méthode :
 *   champs à options, champ calculé (formule du noyau), champs de traitement, workflow du type ;
 * - le bloc `modules.risks` dit quels champs jouent quel rôle et fixe les niveaux (seuils de criticité) ;
 *   sans bloc, le module se déclare non configuré pour la méthode ;
 * - registre et matrice sont calculés en une seule fois sur la même sélection : mêmes risques, mêmes identifiants.
 */
import { z } from 'zod';
import type { Issue } from '../errors';
import type { StateCategory } from '../method';
import { idSchema, jsonDocumentSchema, METHOD_DEFINITION_MAX_BYTES, type ModuleApi } from './common';

/* ------------------------------------------------------------------ Configuration (bloc `modules.risks`) */

/** Niveau de criticité : un risque prend le niveau le plus élevé dont le seuil `min` est atteint. */
export interface RiskLevelConfig {
  key: string;
  label: string;
  /** Seuil minimal de criticité (inclus). */
  min: number;
  /** Couleur d'affichage (facultative) ; le libellé est toujours affiché avec. */
  color?: string | undefined;
}

/** Rôle des champs d'un type de risque. */
export interface RiskTypeConfig {
  /** Type d'objet (trait `risk`). */
  typeKey: string;
  /** Champ `enum` de probabilité : l'ordre des options va de la plus faible à la plus forte. */
  probabilityField: string;
  /** Champ `enum` d'impact : l'ordre des options va du plus faible au plus fort. */
  impactField: string;
  /**
   * Champ `number` de criticité, en général calculé par une formule du noyau. Absent : la criticité est le
   * produit des rangs des options (1 = première option).
   */
  scoreField?: string | undefined;
  /** Champs décrivant le traitement (stratégie, plan, échéance…), affichés dans le registre. */
  treatmentFields?: string[] | undefined;
  /** Champ `person` du propriétaire ; par défaut le champ de rôle `assignee` du type. */
  ownerField?: string | undefined;
  /** D-570 : champ `enum` qui distingue une menace d'une opportunité ; `opportunityOption` est l'option « opportunité ». */
  natureField?: string | undefined;
  opportunityOption?: string | undefined;
  /** D-570 : champ `enum` de la famille du risque (technique, planning, fournisseur…). */
  categoryField?: string | undefined;
  /** D-570 : chance chiffrée de chaque option de probabilité, en pour cent (0 à 100) ; sert au seul calcul du coût probable. */
  probabilityPercents?: Record<string, number> | undefined;
  /** D-570 : champs `number`, coût (ou gain) et délai en jours si le risque arrive. */
  costField?: string | undefined;
  delayField?: string | undefined;
  /** D-570 : champ `number`, coût qui resterait si le risque arrivait après traitement ; vide : `costField`. */
  residualCostField?: string | undefined;
  /** D-570 : champ `number`, ce que coûte le traitement. */
  treatmentCostField?: string | undefined;
  /** D-570 : champ `date`, moment où le risque peut arriver. */
  proximityField?: string | undefined;
}

export interface RisksConfig {
  types: RiskTypeConfig[];
  /** Niveaux par seuil croissant. */
  levels: RiskLevelConfig[];
}

export interface RisksConfigState {
  /** `null` : module non configuré pour la méthode (bloc absent ou invalide, voir `issues`). */
  config: RisksConfig | null;
  source: 'none' | 'method';
  issues: Issue[];
}

/* ------------------------------------------------------------------ Registre et matrice */

export type RiskScope = 'open' | 'all';

export interface RiskOptionRef {
  key: string;
  label: string;
  /** Rang dans l'échelle, à partir de 1. */
  rank: number;
}

export interface RiskLevelRef {
  key: string;
  label: string;
  color: string | null;
}

export interface RiskRow {
  id: string;
  ref: string;
  title: string;
  typeKey: string;
  state: string | null;
  stateLabel: string | null;
  category: StateCategory | null;
  probability: RiskOptionRef | null;
  impact: RiskOptionRef | null;
  /** Vrai si probabilité et impact sont renseignés (le risque a une case dans la matrice). */
  rated: boolean;
  score: number | null;
  level: RiskLevelRef | null;
  owner: string | null;
  treatment: { key: string; label: string; value: string }[];
  /** D-570 : opportunité ; sans niveau de criticité (`level` null) et hors de la matrice, qui porte sur les menaces. */
  opportunity: boolean;
  categoryLabel: string | null;
  /** Coût ou gain et délai si le risque arrive ; `null` sans valeur ou sans champ réglé. */
  cost: number | null;
  delay: number | null;
  proximity: string | null;
}

export interface RiskMatrixCell {
  probability: string;
  impact: string;
  /** Criticité de la case (calculée avec la formule configurée) ; null si non déterminable. */
  score: number | null;
  level: RiskLevelRef | null;
  /** Identifiants des risques de la case, dans l'ordre du registre. */
  itemIds: string[];
}

export interface RiskMatrix {
  /** Échelles croissantes. */
  probabilities: RiskOptionRef[];
  impacts: RiskOptionRef[];
  probabilityLabel: string;
  impactLabel: string;
  cells: RiskMatrixCell[];
  /** Risques sélectionnés sans cotation complète (hors matrice, listés à part). */
  unratedIds: string[];
}

export interface RiskRegister {
  configured: boolean;
  /**
   * Non configuré : problèmes du bloc. Configuré : anomalies non bloquantes du calcul (formule de criticité qui ne
   * couvre pas toute l'échelle, risques cotés sans criticité), affichées au-dessus de la matrice.
   */
  issues: Issue[];
  /** Types de risque configurés (sélecteur). */
  types: { typeKey: string; label: string }[];
  /** Type sélectionné ; null si non configuré. */
  typeKey: string | null;
  scope: RiskScope;
  rows: RiskRow[];
  matrix: RiskMatrix | null;
  /** Niveaux et seuils, pour la légende. */
  legend: { key: string; label: string; color: string | null; min: number }[];
  /** Explication en français de la cotation, du niveau et de la sélection. */
  explanations: string[];
  /** Colonnes de traitement (libellés), dans l'ordre configuré. */
  treatmentColumns: { key: string; label: string }[];
  ownerLabel: string | null;
  scoreLabel: string;
}

/* ------------------------------------------------------------------ Évolution (D-570) */

/** État des risques à une date passée, retrouvé dans l'historique du projet. */
export interface RiskTrendPoint {
  /** Fin de mois, ou aujourd'hui pour le dernier point (AAAA-MM-JJ). */
  date: string;
  /** Menaces ouvertes par niveau (clés des niveaux de la méthode) ; `unrated` : sans niveau. */
  byLevel: Record<string, number>;
  unrated: number;
  open: number;
  opportunities: number;
  /** Coût probable après traitement ; `null` si la méthode ne chiffre pas les risques. */
  expected: number | null;
}

/* ------------------------------------------------------------------ Méthodes */

export const risksParams = {
  /** Configuration effective du module pour la méthode du projet. */
  'risks.config': z.strictObject({ projectId: idSchema }),
  /**
   * Valide un bloc `modules.risks` ; avec une définition de méthode, vérifie aussi les types et champs désignés.
   * SEC-D-7 : bloc et définition sont des documents JSON bornés — un bloc n'est jamais plus grand que la
   * définition qui le porte ; la forme est jugée par la validation du module.
   */
  'risks.validateConfig': z.strictObject({ block: jsonDocumentSchema(METHOD_DEFINITION_MAX_BYTES), definition: jsonDocumentSchema(METHOD_DEFINITION_MAX_BYTES).optional() }),
  /** Registre et matrice d'un projet, calculés sur la même sélection. */
  'risks.register': z.strictObject({
    projectId: idSchema,
    typeKey: z.string().max(64).optional(),
    scope: z.enum(['open', 'all']).default('open'),
  }),
  /** Évolution des risques : une valeur par fin de mois, puis `today` (date civile du poste). Lecture seule. */
  'risks.trend': z.strictObject({ projectId: idSchema, today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.'), months: z.number().int().min(1).max(36).default(12) }),
} as const;

export interface RisksResults {
  'risks.config': RisksConfigState;
  'risks.validateConfig': { issues: Issue[] };
  'risks.register': RiskRegister;
  /** Vide si la méthode ne règle pas les risques ou si le projet n'en a jamais eu. */
  'risks.trend': RiskTrendPoint[];
}

export type RisksApi = ModuleApi<typeof risksParams, RisksResults>;
