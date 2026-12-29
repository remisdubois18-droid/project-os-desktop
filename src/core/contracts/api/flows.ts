/**
 * CONTRAT DE MODULE « flows » (D-603, UC-16, UC-37) : automatismes d'un projet, « Quand… si… alors… », sur tous les types d'élément.
 * Une liste fermée de déclencheurs, de conditions et de gestes, jamais un texte qui s'exécute. Le geste de la personne, l'automatisme et sa trace
 * sont écrits dans la même transaction. Les règles des cartes sans statut du Kanban restent au module « rules » (D-112).
 */
import { z } from 'zod';
import type { FieldValue, Timestamp } from '../entities';
import { keySchema } from '../method';
import { idSchema as id, revSchema, type ModuleApi } from './common';

export const FLOW_NAME_MAX = 80;
export const FLOW_TEXT_MAX = 2000;
export const FLOW_TITLE_MAX = 200;
export const FLOW_CONDITIONS_MAX = 3;
export const FLOW_ACTIONS_MAX = 5;
/** Texte d'un message préparé (D-707). */
export const FLOW_MESSAGE_MAX = 4000;
export const FLOW_DAYS_MAX = 365;
export const FLOWS_PER_PROJECT_MAX = 50;

const value = z.union([z.string().max(FLOW_TEXT_MAX), z.number(), z.boolean(), z.array(z.string().max(200)).max(100), z.null()]) satisfies z.ZodType<FieldValue>;
const days = z.number().int().min(-FLOW_DAYS_MAX).max(FLOW_DAYS_MAX);
const text = z.string().trim().min(1).max(FLOW_TEXT_MAX);
const person = z.string().trim().min(1).max(200);

/** Jours de la semaine (0 lundi … 6 dimanche, dans l'ordre), ou jour du mois ; un mois trop court : son dernier jour. */
export const FlowRhythmSchema = z.discriminatedUnion('unit', [
  z.strictObject({ unit: z.literal('week'), days: z.array(z.number().int().min(0).max(6)).min(1).max(7).refine((d) => d.every((n, i) => i === 0 || n > d[i - 1]!), 'Chaque jour se choisit une fois.') }),
  z.strictObject({ unit: z.literal('month'), day: z.number().int().min(1).max(31) }),
]);
export type FlowRhythm = z.infer<typeof FlowRhythmSchema>;

export const FlowTriggerSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('created') }),
  /** Statut atteint ; `null` : n'importe quel changement de statut. */
  z.strictObject({ kind: z.literal('state'), to: keySchema.nullable() }),
  z.strictObject({ kind: z.literal('field'), field: keySchema }),
  /** Jours après l'échéance ; un nombre négatif : avant. */
  z.strictObject({ kind: z.literal('due'), days }),
  /** Le dernier sous-élément encore ouvert vient d'être terminé. */
  z.strictObject({ kind: z.literal('children') }),
  /**
   * À heure fixe (D-705), heure de l'ordinateur. `each` : pour chaque élément du type encore ouvert ; sinon une seule fois pour le projet, et
   * `typeKey` ne sert pas : ni condition, ni geste sur un élément.
   */
  z.strictObject({ kind: z.literal('schedule'), every: FlowRhythmSchema, at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), each: z.boolean() }),
]);
export const FlowConditionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('state'), is: z.boolean(), state: keySchema }),
  z.strictObject({ kind: z.literal('value'), is: z.boolean(), field: keySchema, value }),
  z.strictObject({ kind: z.literal('person'), is: z.boolean(), field: keySchema, name: person }),
  z.strictObject({ kind: z.literal('filled'), is: z.boolean(), field: keySchema }),
  /** Échéance dépassée, élément encore ouvert. */
  z.strictObject({ kind: z.literal('late'), is: z.boolean() }),
]);
export const FlowActionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('state'), to: keySchema }),
  /** `null` : vide le champ. */
  z.strictObject({ kind: z.literal('value'), field: keySchema, value }),
  z.strictObject({ kind: z.literal('person'), field: keySchema, name: person }),
  /** Date du jour plus `days`. */
  z.strictObject({ kind: z.literal('date'), field: keySchema, days }),
  z.strictObject({ kind: z.literal('comment'), text }),
  z.strictObject({ kind: z.literal('remind'), text: text.max(200) }),
  z.strictObject({ kind: z.literal('create'), typeKey: keySchema, title: z.string().trim().min(1).max(FLOW_TITLE_MAX), days: days.nullable(), samePerson: z.boolean(), child: z.boolean() }),
  /** Écrit une communication du projet, à relire (D-707). Rien n'est envoyé : aucun destinataire n'y est réglé. */
  z.strictObject({ kind: z.literal('message'), subject: z.string().trim().min(1).max(FLOW_TITLE_MAX), body: z.string().trim().min(1).max(FLOW_MESSAGE_MAX) }),
]);
export const FlowSpecSchema = z.strictObject({
  typeKey: keySchema,
  when: FlowTriggerSchema,
  only: z.array(FlowConditionSchema).max(FLOW_CONDITIONS_MAX),
  then: z.array(FlowActionSchema).min(1).max(FLOW_ACTIONS_MAX),
  /** « Sinon » (D-706) : ce qui se fait quand une condition n'est pas remplie. Absent : rien. */
  otherwise: z.array(FlowActionSchema).min(1).max(FLOW_ACTIONS_MAX).optional(),
});
export type FlowTrigger = z.infer<typeof FlowTriggerSchema>;
export type FlowCondition = z.infer<typeof FlowConditionSchema>;
export type FlowAction = z.infer<typeof FlowActionSchema>;
export type FlowSpec = z.infer<typeof FlowSpecSchema>;

/** `waiting` : il attend le prochain échange avec l'équipe pour ne rien refaire. `nobody` : aucun ordinateur n'a les droits qu'il faut. */
export type FlowDuty = { by: 'here'; waiting: boolean } | { by: 'nobody' } | { by: 'other'; owner: string; label: string };

export interface FlowRecord {
  id: string;
  name: string;
  /** `null` : contenu illisible. */
  spec: FlowSpec | null;
  enabled: boolean;
  /** Pourquoi il n'agit plus (statut ou champ retiré de la méthode…) ; `null` : il est bon. */
  problem: string | null;
  /** Projet partagé, automatisme d'échéance ou à heure fixe : l'ordinateur qui s'en charge. `null` : sans objet. */
  duty: FlowDuty | null;
  /** À heure fixe : prochain moment, à l'heure du poste. */
  next?: string;
  rev: number;
  updatedAt: Timestamp;
}

export interface FlowRun {
  id: string;
  flowId: string;
  flowName: string;
  /** `null` : pour tout le projet, sans élément (à heure fixe). */
  itemId: string | null;
  itemRef: string;
  itemTitle: string;
  /** `failed` : rien n'a été écrit par l'automatisme, `detail` dit pourquoi. `capped` : limite de l'heure atteinte. */
  status: 'done' | 'failed' | 'capped';
  detail: string;
  at: Timestamp;
}

/** Ce qu'un automatisme changerait, prêt à lire (D-980). `child` : rangé sous l'élément de départ. */
export type FlowTrialChange =
  | { kind: 'field'; label: string; before: string; after: string }
  | { kind: 'comment' | 'remind' | 'message'; text: string }
  | { kind: 'create'; type: string; title: string; person: string; due: string | null; child: boolean };

/** `same` : l'élément est déjà ainsi, rien ne changerait. `refused` : il n'y arriverait pas, `why` dit pourquoi. */
export interface FlowTrialEntry {
  /** `null` : une fois pour tout le projet. */
  item: { id: string; ref: string; title: string } | null;
  /** Jour (AAAA-MM-JJ) où il agirait, pour une échéance ou une heure fixe ; `null` : quand le geste arrivera. */
  on: string | null;
  part: 'then' | 'otherwise';
  status: 'acts' | 'same' | 'refused';
  changes: FlowTrialChange[];
  why: string;
}

export interface FlowTrial {
  /** Éléments examinés : ceux que ce départ peut concerner aujourd'hui. */
  total: number;
  /** Combien suivraient « Alors », « Sinon », ou seraient laissés de côté. */
  then: number;
  otherwise: number;
  aside: number;
  /** Les premiers, essayés un par un. */
  entries: FlowTrialEntry[];
  /** Quelques-uns des éléments laissés de côté. */
  left: { id: string; ref: string; title: string }[];
  /** Champs que le changement de statut demandera à la personne : l'essai ne connaît pas ses réponses. */
  asked: string[];
  /** À heure fixe : prochain moment, à l'heure du poste. */
  next: string | null;
  /** Il agirait plus de fois le même jour que la limite d'une heure : le reste attendrait. */
  overCap: boolean;
}
/** Éléments essayés un par un, et éléments laissés de côté nommés. */
export const FLOW_TRIAL_SHOWN = 20;
export const FLOW_TRIAL_LEFT = 10;

export interface FlowsState {
  projectId: string;
  /** Pause du projet, commune aux boutons et aux règles du Kanban (`automation.setPaused`). */
  paused: boolean;
  usedInHour: number;
  capPerHour: number;
  flows: FlowRecord[];
  /** Les plus récentes d'abord. */
  runs: FlowRun[];
}

export const flowsParams = {
  'flow.list': z.strictObject({ projectId: id }),
  /** Sans `id` : nouvel automatisme. */
  'flow.save': z.strictObject({ projectId: id, id: id.optional(), rev: revSchema.optional(), name: z.string().trim().max(FLOW_NAME_MAX), spec: FlowSpecSchema, enabled: z.boolean().optional() }),
  'flow.setEnabled': z.strictObject({ projectId: id, id, rev: revSchema, enabled: z.boolean() }),
  'flow.remove': z.strictObject({ projectId: id, id, rev: revSchema }),
  /** Annule une suppression récente : tel qu'il était, échéances déjà traitées comprises. */
  'flow.restore': z.strictObject({ projectId: id, id }),
  /** Projet partagé : cet ordinateur se charge désormais des échéances de cet automatisme. */
  'flow.takeOver': z.strictObject({ projectId: id, id, rev: revSchema }),
  /** Essai (D-980) : ce que ferait cet automatisme, enregistré ou non. Rien n'est gardé. `id` : celui qu'on modifie ou qu'on relance. */
  'flow.preview': z.strictObject({ projectId: id, id: id.optional(), spec: FlowSpecSchema }),
  /** Automatismes d'échéance et à heure fixe de tous les projets en cours, à l'heure du poste : une fois par échéance ou par moment. */
  'flow.runDue': z.strictObject({}).default({}),
};

export interface FlowsResults {
  'flow.list': FlowsState;
  'flow.save': FlowsState;
  'flow.setEnabled': FlowsState;
  'flow.remove': FlowsState;
  'flow.restore': FlowsState;
  'flow.takeOver': FlowsState;
  'flow.preview': FlowTrial;
  /** `waiting` : des échéances attendent un échange avec l'équipe. `next` : prochain moment programmé, à l'heure du poste ; absent sans automatisme à heure fixe. */
  'flow.runDue': { done: number; failed: number; waiting: boolean; next?: string };
}

export type FlowsApi = ModuleApi<typeof flowsParams, FlowsResults>;
