/**
 * CONTRAT DE MODULE « portfolio », partie « objectifs » (D-578). Un objectif est un résultat attendu que l'on mesure : un nombre à
 * atteindre (« 80 % des dossiers en ligne ») ou un fait à constater. Il sert un programme, ou aucun, et cite les projets qui y
 * contribuent. Les mesures se saisissent à une date ; l'état (atteint, en retard, à surveiller) se calcule à la lecture
 * (`core/portfolio/goals.ts`), il n'est jamais enregistré ni décidé.
 */
import { z } from 'zod';
import type { Id, Timestamp } from '../entities';
import { idSchema, noParams, type ModuleApi } from './common';

export interface GoalMeasure {
  on: string;
  value: number;
  note: string;
}

export interface PortfolioGoal {
  id: Id;
  programId: Id | null;
  title: string;
  /** Personne qui suit l'objectif. */
  owner: string;
  /** `number` : une valeur à atteindre ; `fact` : un fait, constaté ou non (mesure 0 ou 1). */
  kind: 'number' | 'fact';
  unit: string;
  start: number;
  target: number;
  startsOn: string | null;
  dueOn: string | null;
  projectIds: Id[];
  /** De la plus ancienne à la plus récente ; une seule par jour. */
  measures: GoalMeasure[];
  archivedAt: Timestamp | null;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
}

export const GOALS_MAX = 500;
export const GOAL_MEASURES_MAX = 400;

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const line = (label: string, max: number) => z.string().trim().max(max, `${label} : ${max} signes au plus.`).regex(/^[^\r\n]*$/, `${label} : sur une seule ligne.`);
const amount = (label: string) => z.number().finite(`${label} : nombre attendu.`).min(-1e12, `${label} : nombre trop petit.`).max(1e12, `${label} : nombre trop grand.`);

const goalFields = z.strictObject({
  programId: idSchema.nullable(),
  title: line('Objectif', 200).pipe(z.string().min(1, 'Écrivez l’objectif.')),
  owner: line('Responsable', 200),
  kind: z.enum(['number', 'fact']),
  unit: line('Unité', 40),
  start: amount('Valeur de départ'),
  target: amount('Valeur à atteindre'),
  startsOn: isoDate.nullable(),
  dueOn: isoDate.nullable(),
  projectIds: z.array(idSchema).max(200, 'Au plus 200 projets.').refine((ids) => new Set(ids).size === ids.length, 'Un projet est cité deux fois.'),
});
export type GoalFields = z.infer<typeof goalFields>;

export const portfolioGoalParams = {
  'portfolio.goals': noParams,
  /** Crée (sans `id`) ou modifie un objectif ; `rev` : version lue, obligatoire pour modifier. */
  'portfolio.saveGoal': goalFields
    .extend({ id: idSchema.optional(), rev: z.number().int().min(1).optional() })
    .refine((g) => g.kind === 'fact' || g.start !== g.target, { message: 'La valeur à atteindre doit différer de la valeur de départ.', path: ['target'] })
    .refine((g) => !g.startsOn || !g.dueOn || g.startsOn <= g.dueOn, { message: 'L’échéance vient avant le début.', path: ['dueOn'] }),
  /** Saisit la mesure d'un jour ; une valeur `null` la retire. */
  'portfolio.measureGoal': z.strictObject({ id: idSchema, on: isoDate, value: amount('Mesure').nullable(), note: line('Remarque', 300).optional() }),
  'portfolio.archiveGoal': z.strictObject({ id: idSchema, archived: z.boolean() }),
} as const;

export interface PortfolioGoalResults {
  'portfolio.goals': PortfolioGoal[];
  'portfolio.saveGoal': PortfolioGoal;
  'portfolio.measureGoal': PortfolioGoal;
  'portfolio.archiveGoal': PortfolioGoal;
}
export type PortfolioGoalApi = ModuleApi<typeof portfolioGoalParams, PortfolioGoalResults>;
