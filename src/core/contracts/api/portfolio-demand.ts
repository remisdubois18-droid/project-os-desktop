/**
 * CONTRAT DE MODULE « portfolio », partie « demandes, programmes et arbitrages » (audit du 2026-12-11 : FUN-02 / US-030,
 * FUN-03 / US-031, FUN-08 / US-033) — responsable : coordination (module du portefeuille). Assemblé dans `portfolio.ts`.
 *
 * - **Demande** : besoin reçu avant tout projet (demandeur, service, besoin, résultat attendu, contraintes, urgence),
 *   qualifiée (notes sur les critères de priorité de l'espace, estimation), puis décidée par la personne (accepter,
 *   traiter sans projet, refuser, reporter ; justification obligatoire). Une demande acceptée devient un projet
 *   (`portfolio.convertRequest`, appelé dans le même lot que `projects.create`) : le lien est gardé dans les deux sens.
 *   Chaque décision est gardée telle quelle (`decisions`), même après une reprise.
 * - **Programme** : regroupement de projets de l'espace ; chaque projet a au plus un programme et une direction
 *   (service), qui servent à filtrer et totaliser le portefeuille.
 * - **Arbitrage** : décision de portefeuille enregistrée une fois pour toutes, avec les projets touchés et ses données
 *   d'entrée figées à l'enregistrement (priorités, et simulation de charge si elle est jointe). Jamais modifié ni supprimé.
 *
 * Le logiciel ne décide rien : le score d'une demande est une aide, chaque décision est saisie par la personne.
 */
import { z } from 'zod';
import type { Id, Timestamp } from '../entities';
import type { SelectionOutcome } from '../../portfolio/selection';
import { idSchema, noParams, type ModuleApi } from './common';
import { workloadScenarioSchema, type PortfolioCriterion, type WorkloadScenarioResult } from './portfolio';

/* ------------------------------------------------------------------ Demandes */

export type RequestUrgency = 'low' | 'normal' | 'high';
/** `new` reçue ; `qualifying` en qualification ; décisions ; `converted` devenue projet (définitif). */
export type RequestStatus = 'new' | 'qualifying' | 'accepted' | 'simple' | 'rejected' | 'postponed' | 'converted';
export type RequestOutcome = 'accepted' | 'simple' | 'rejected' | 'postponed';

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  new: 'Reçue',
  qualifying: 'En qualification',
  accepted: 'Acceptée',
  simple: 'Traitée sans projet',
  rejected: 'Refusée',
  postponed: 'Reportée',
  converted: 'Devenue projet',
};
export const REQUEST_OUTCOME_LABELS: Record<RequestOutcome, string> = {
  accepted: 'Accepter (devient un projet)',
  simple: 'Traiter sans projet',
  rejected: 'Refuser',
  postponed: 'Reporter',
};
export const REQUEST_URGENCY_LABELS: Record<RequestUrgency, string> = { low: 'Faible', normal: 'Normale', high: 'Forte' };

export interface RequestDecision {
  id: Id;
  outcome: RequestOutcome;
  note: string;
  decidedAt: Timestamp;
  decidedBy: string;
}

export interface PortfolioRequest {
  id: Id;
  /** Référence lisible (`DEM-001`), jamais réutilisée. */
  ref: string;
  title: string;
  requester: string;
  direction: string;
  sponsor: string;
  need: string;
  expectedResult: string;
  constraints: string;
  desiredDate: string | null;
  urgency: RequestUrgency;
  estimate: string;
  /** Coût prévu, dans `currency` ; null : non chiffré (D-575). */
  cost: number | null;
  currency: string;
  /** Charge prévue, en jours ; null : non estimée. */
  loadDays: number | null;
  /** Personne chargée de qualifier la demande et d'y répondre ; vide : personne. */
  owner: string;
  /** Date promise pour la réponse ; dépassée tant que la demande n'est pas décidée, elle est montrée en retard. */
  answerBy: string | null;
  programId: Id | null;
  status: RequestStatus;
  /** Projet créé à partir de la demande (`converted`). */
  projectId: Id | null;
  /** Ce projet est sur cet ordinateur ; faux aussi sans projet. Une demande reçue d'un autre administrateur peut en citer un absent (D-543). */
  projectHere: boolean;
  convertedAt: Timestamp | null;
  /** Notes par critère de priorité (actifs et mis de côté). */
  scores: Record<Id, number>;
  /** Score pondéré en pour cent, sur les critères actifs ; null si une note manque ou sans critère actif. */
  score: number | null;
  rated: number;
  total: number;
  /** Décisions successives, de la plus ancienne à la plus récente. */
  decisions: RequestDecision[];
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
}

export interface PortfolioRequests {
  requests: PortfolioRequest[];
  /** Critères de priorité de l'espace (ceux du portefeuille), actifs puis mis de côté. */
  criteria: PortfolioCriterion[];
  rules: string[];
}

/**
 * Partage des demandes, programmes, essais et arbitrages dans une équipe (D-543) :
 * - `admins` : partagés avec les administrateurs, dont la personne de cet ordinateur ;
 * - `stopped` : elle ne l'est plus, et garde ici ce qu'elle avait ;
 * - `none` : rien à dire. Un membre qui n'a jamais été administrateur n'apprend pas que d'autres en ont.
 */
export type PortfolioSharing = 'none' | 'admins' | 'stopped';

/* ------------------------------------------------------------------ Programmes */

export interface PortfolioProgram {
  id: Id;
  name: string;
  /** But du programme. */
  description: string;
  /** Commanditaire et personne qui pilote (D-578). */
  sponsor: string;
  owner: string;
  startsOn: string | null;
  endsOn: string | null;
  /** Enveloppe accordée ; null : non saisie. */
  envelope: number | null;
  currency: string;
  rev: number;
  archivedAt: Timestamp | null;
  /** Projets rattachés (tous statuts). */
  projectIds: Id[];
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
}

export interface ProjectClassification {
  projectId: Id;
  programId: Id | null;
  direction: string | null;
}

export interface PortfolioPrograms {
  programs: PortfolioProgram[];
  /** Classement de chaque projet classé (programme et direction). */
  classifications: ProjectClassification[];
  /** Directions déjà employées (projets et demandes), sans doublon, dans l'ordre alphabétique. */
  directions: string[];
}

/* ------------------------------------------------------------------ Arbitrages */

/** Ligne des priorités figée à l'enregistrement d'un arbitrage. */
export interface ArbitrationPriorityRow {
  projectId: Id;
  code: string | null;
  name: string;
  program: string | null;
  direction: string | null;
  score: number | null;
  rank: number | null;
  scores: Record<Id, number>;
}

export interface ArbitrationInputs {
  /** Moment du relevé. */
  at: Timestamp;
  criteria: { id: Id; name: string; weight: number; direction: PortfolioCriterion['direction'] }[];
  priorities: ArbitrationPriorityRow[];
  /** Simulation de charge jointe, telle que calculée à l'enregistrement. */
  workload: { period: 'week' | 'month'; result: WorkloadScenarioResult } | null;
  /** Essai de choix selon le budget retenu par la décision (D-576) ; absent des arbitrages d'avant. */
  selection?: ArbitrationSelection | null;
}

/** Essai figé avec l'arbitrage : ses limites, et chaque projet ou demande avec ses chiffres et sa raison. */
export interface ArbitrationSelection {
  name: string;
  budget: number | null;
  currency: string;
  loadDays: number | null;
  note: string;
  outcome: SelectionOutcome;
}

/** Nom d'un projet cité, que rien ne nomme ici. */
export const ABSENT_PROJECT = 'Projet absent de cet ordinateur';

export interface PortfolioArbitration {
  id: Id;
  /** Référence lisible (`ARB-001`). */
  ref: string;
  title: string;
  decidedOn: string;
  decision: string;
  rationale: string;
  /** `here` : le projet est sur cet ordinateur ; sinon son nom est celui du jour de l'arbitrage, ou `ABSENT_PROJECT`. */
  projects: { projectId: Id; name: string; note: string; here: boolean }[];
  inputs: ArbitrationInputs;
  createdAt: Timestamp;
  createdBy: string;
}

/* ------------------------------------------------------------------ Paramètres */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const line = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} : ${max} signes au plus.`)
    .refine((v) => !/[\r\n]/.test(v), `${label} : sur une seule ligne.`);
const text = (label: string, max: number) => z.string().trim().max(max, `${label} : ${max} signes au plus.`);

const requestFields = {
  title: line('Intitulé', 200).pipe(z.string().min(1, 'Intitulé de la demande obligatoire.')),
  requester: line('Demandeur', 200),
  direction: line('Direction', 120),
  sponsor: line('Sponsor', 200),
  need: text('Besoin', 10_000),
  expectedResult: text('Résultat attendu', 10_000),
  constraints: text('Contraintes', 10_000),
  desiredDate: isoDate.nullable(),
  urgency: z.enum(['low', 'normal', 'high']),
  estimate: text('Estimation', 2_000),
  cost: z.number().min(0, 'Coût prévu : montant positif attendu.').max(1e12, 'Coût prévu : montant trop grand.').nullable(),
  currency: line('Devise', 16).pipe(z.string().min(1, 'La devise du coût est obligatoire.')),
  loadDays: z.number().min(0, 'Charge prévue : nombre de jours positif attendu.').max(1_000_000, 'Charge prévue : nombre trop grand.').nullable(),
  owner: line('Personne chargée de la réponse', 200),
  answerBy: isoDate.nullable(),
  programId: idSchema.nullable(),
};

export const portfolioDemandParams = {
  /** Demandes de l'espace (toutes), avec leurs notes, leur score et leurs décisions. */
  'portfolio.requests': noParams,
  /** Avec qui les demandes et les arbitrages de cet ordinateur sont partagés (D-543). */
  'portfolio.sharing': noParams,
  /** Crée une demande (statut « Reçue »). */
  'portfolio.createRequest': z.strictObject({
    ...requestFields,
    requester: requestFields.requester.optional(),
    direction: requestFields.direction.optional(),
    sponsor: requestFields.sponsor.optional(),
    need: requestFields.need.optional(),
    expectedResult: requestFields.expectedResult.optional(),
    constraints: requestFields.constraints.optional(),
    desiredDate: requestFields.desiredDate.optional(),
    urgency: requestFields.urgency.optional(),
    estimate: requestFields.estimate.optional(),
    cost: requestFields.cost.optional(),
    currency: requestFields.currency.optional(),
    loadDays: requestFields.loadDays.optional(),
    owner: requestFields.owner.optional(),
    answerBy: requestFields.answerBy.optional(),
    programId: requestFields.programId.optional(),
  }),
  /** Modifie une demande non décidée (reçue, en qualification ou reportée). */
  'portfolio.updateRequest': z.strictObject({
    id: idSchema,
    rev: z.number().int().min(1),
    title: requestFields.title.optional(),
    requester: requestFields.requester.optional(),
    direction: requestFields.direction.optional(),
    sponsor: requestFields.sponsor.optional(),
    need: requestFields.need.optional(),
    expectedResult: requestFields.expectedResult.optional(),
    constraints: requestFields.constraints.optional(),
    desiredDate: requestFields.desiredDate.optional(),
    urgency: requestFields.urgency.optional(),
    estimate: requestFields.estimate.optional(),
    cost: requestFields.cost.optional(),
    currency: requestFields.currency.optional(),
    loadDays: requestFields.loadDays.optional(),
    owner: requestFields.owner.optional(),
    answerBy: requestFields.answerBy.optional(),
    programId: requestFields.programId.optional(),
  }),
  /** Note (1 à 5) d'une demande sur un critère actif, ou `null` pour la retirer. Passe une demande reçue en qualification. */
  'portfolio.setRequestScore': z.strictObject({
    id: idSchema,
    criterionId: idSchema,
    score: z.number().int('Note entière attendue.').min(1, 'Note de 1 à 5.').max(5, 'Note de 1 à 5.').nullable(),
  }),
  /** Décision de la personne sur la demande ; justification obligatoire. */
  'portfolio.decideRequest': z.strictObject({
    id: idSchema,
    rev: z.number().int().min(1),
    outcome: z.enum(['accepted', 'simple', 'rejected', 'postponed']),
    note: text('Justification', 4_000).pipe(z.string().min(1, 'Justification de la décision obligatoire.')),
  }),
  /** Commence la qualification d'une demande reçue, sans attendre la première note (D-575). */
  'portfolio.startQualification': z.strictObject({ id: idSchema, rev: z.number().int().min(1) }),
  /** Remet en qualification une demande décidée (sauf devenue projet) ; les décisions passées restent. */
  'portfolio.reopenRequest': z.strictObject({ id: idSchema, rev: z.number().int().min(1) }),
  /**
   * Rattache à une demande acceptée le projet créé pour elle (dans le même lot que `projects.create`) : la demande passe
   * « Devenue projet » ; le projet reçoit le programme et la direction de la demande s'il n'en a pas.
   */
  'portfolio.convertRequest': z.strictObject({ id: idSchema, rev: z.number().int().min(1), projectId: idSchema }),

  /** Programmes, classement des projets et directions employées. */
  'portfolio.programs': noParams,
  /** Crée (sans `id`) ou modifie un programme ; un champ absent ne change pas. Nom unique parmi les programmes actifs. */
  'portfolio.saveProgram': z.strictObject({
    id: idSchema.optional(),
    name: line('Nom du programme', 120).pipe(z.string().min(1, 'Nom du programme obligatoire.')),
    description: text('But du programme', 4_000).optional(),
    sponsor: line('Commanditaire', 200).optional(),
    owner: line('Responsable', 200).optional(),
    startsOn: isoDate.nullable().optional(),
    endsOn: isoDate.nullable().optional(),
    envelope: z.number().min(0, 'Enveloppe : montant positif attendu.').max(1e12, 'Enveloppe : montant trop grand.').nullable().optional(),
    currency: line('Devise', 16).pipe(z.string().min(1, 'La devise de l’enveloppe est obligatoire.')).optional(),
    /** Version lue ; refus si le programme a changé depuis. */
    rev: z.number().int().min(1).optional(),
  }),
  /** Met de côté (`archived: true`) ou remet un programme ; ses projets gardent leur rattachement. */
  'portfolio.archiveProgram': z.strictObject({ id: idSchema, archived: z.boolean() }),
  /** Programme et direction d'un projet (`null` : aucun). */
  'portfolio.classifyProject': z.strictObject({ projectId: idSchema, programId: idSchema.nullable(), direction: line('Direction', 120).nullable() }),

  /** Arbitrages enregistrés, du plus récent au plus ancien. */
  'portfolio.arbitrations': z.strictObject({ projectId: idSchema.optional() }).optional(),
  /**
   * Enregistre un arbitrage (définitif) : les priorités du moment sont figées avec lui ; une simulation de charge peut
   * être jointe (calculée et figée à l'enregistrement).
   */
  'portfolio.recordArbitration': z.strictObject({
    title: line('Intitulé', 200).pipe(z.string().min(1, 'Intitulé de l’arbitrage obligatoire.')),
    decidedOn: isoDate,
    decision: text('Décision', 10_000).pipe(z.string().min(1, 'Texte de la décision obligatoire.')),
    rationale: text('Motifs', 10_000).optional(),
    projects: z
      .array(z.strictObject({ projectId: idSchema, note: line('Effet sur le projet', 300).optional() }))
      .max(200, 'Au plus 200 projets.')
      .refine((ps) => new Set(ps.map((p) => p.projectId)).size === ps.length, 'Un projet est cité deux fois.'),
    workload: z.strictObject({ period: z.enum(['week', 'month']), includeClosed: z.boolean().optional(), scenario: workloadScenarioSchema }).optional(),
    /** Essai à figer avec l'arbitrage, recalculé à l'enregistrement. */
    selection: z.strictObject({ id: idSchema, today: isoDate }).optional(),
  }),
} as const;

export interface PortfolioDemandResults {
  'portfolio.requests': PortfolioRequests;
  'portfolio.sharing': PortfolioSharing;
  'portfolio.createRequest': PortfolioRequest;
  'portfolio.updateRequest': PortfolioRequest;
  'portfolio.setRequestScore': PortfolioRequest;
  'portfolio.decideRequest': PortfolioRequest;
  'portfolio.startQualification': PortfolioRequest;
  'portfolio.reopenRequest': PortfolioRequest;
  'portfolio.convertRequest': PortfolioRequest;
  'portfolio.programs': PortfolioPrograms;
  'portfolio.saveProgram': PortfolioProgram;
  'portfolio.archiveProgram': PortfolioProgram;
  'portfolio.classifyProject': ProjectClassification;
  'portfolio.arbitrations': PortfolioArbitration[];
  'portfolio.recordArbitration': PortfolioArbitration;
}

export type PortfolioDemandApi = ModuleApi<typeof portfolioDemandParams, PortfolioDemandResults>;
