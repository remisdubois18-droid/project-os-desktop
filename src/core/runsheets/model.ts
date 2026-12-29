/**
 * Déroulé heure par heure d'une opération (D-789, D-790 ; UC-16, UC-18) : bascule, évènement, coupure. Noyau pur.
 *
 * - Un déroulé a une heure de début (un instant) ; chaque étape est placée en minutes depuis ce début. Changer le début déplace tout.
 * - Deux suites : les étapes de l'opération (`main`) et celles du retour en arrière (`back`), comptées depuis la décision de revenir.
 * - Un point de décision (`gate`) se tranche par « on continue » ou « on revient en arrière ». Seule une personne le tranche.
 * - Les états ne sont pas écrits : ils se lisent des heures réelles. Deux ordinateurs ne peuvent donc pas se contredire.
 */
import type { Timestamp } from '../contracts/entities';
import type { Issue } from '../contracts/errors';
import type { MethodDefinition } from '../contracts/method';
import { findType } from '../domain/method-model';
import { waveTypeOf } from '../rollout/config';
import { setModuleBlock } from '../studio/module-blocks';

export const RUNSHEETS_MODULE_ID = 'runsheets';

export const RUNSHEET_TRACKS = ['main', 'back'] as const;
export type RunsheetTrack = (typeof RUNSHEET_TRACKS)[number];
export const RUNSHEET_STEP_KINDS = ['step', 'gate'] as const;
export type RunsheetStepKind = (typeof RUNSHEET_STEP_KINDS)[number];
export const RUNSHEET_DECISIONS = ['continue', 'back'] as const;
export type RunsheetDecision = (typeof RUNSHEET_DECISIONS)[number];

export const RUNSHEET_TITLE_MAX = 200;
export const RUNSHEET_TEXT_MAX = 4000;
/** Une étape commence au plus 30 jours après le début, et dure au plus 7 jours. */
export const RUNSHEET_OFFSET_MAX = 30 * 24 * 60;
export const RUNSHEET_DURATION_MAX = 7 * 24 * 60;
export const RUNSHEET_STEPS_MAX = 300;
export const RUNSHEETS_PER_PROJECT_MAX = 200;

export const RUNSHEET_KIND_LABELS: Record<RunsheetStepKind, string> = { step: 'Étape', gate: 'Point de décision' };
export const RUNSHEET_TRACK_LABELS: Record<RunsheetTrack, string> = { main: 'Déroulé', back: 'Retour en arrière' };
export const RUNSHEET_DECISION_LABELS: Record<RunsheetDecision, string> = { continue: 'On continue', back: 'On revient en arrière' };

export interface RunsheetStep {
  id: string;
  track: RunsheetTrack;
  kind: RunsheetStepKind;
  title: string;
  details: string;
  assignee: string | null;
  /** Minutes depuis le début du déroulé, ou depuis la décision de revenir en arrière. */
  offsetMin: number;
  durationMin: number;
  startedAt: Timestamp | null;
  /** Fin réelle ; pour un point de décision, l'heure de la décision ; pour une étape passée, l'heure de ce choix. */
  endedAt: Timestamp | null;
  skipped: boolean;
  decision: RunsheetDecision | null;
  decidedBy: string | null;
  /** Ce qui s'est passé, écrit pendant ou après. */
  note: string;
  createdAt: Timestamp;
  rev: number;
}

export interface Runsheet {
  id: string;
  projectId: string;
  /** Élément du projet que ce déroulé prépare (mise en production, évènement, vague…). */
  itemId: string | null;
  /** « MEP-3 — Bascule de la messagerie » ; `null` sans élément, ou s'il est à la corbeille. */
  itemLabel: string | null;
  /** L'élément lié ne se fera pas (D-862) : tant que le déroulé n'est pas lancé, ses étapes ne réclament rien. */
  itemStopped: 'deleted' | 'cancelled' | null;
  title: string;
  notes: string;
  /** Début prévu (instant). */
  startAt: Timestamp;
  startedAt: Timestamp | null;
  /** Heure de la décision de revenir en arrière. */
  backAt: Timestamp | null;
  endedAt: Timestamp | null;
  steps: RunsheetStep[];
  createdAt: Timestamp;
  createdBy: string;
  updatedAt: Timestamp;
  updatedBy: string;
  rev: number;
}

/** Étape préparée avant la création, tirée d'une liste du projet (D-819). */
export type PreparedStep = Pick<RunsheetStep, 'title' | 'assignee' | 'offsetMin' | 'durationMin'>;

export type RunsheetState = 'preparation' | 'running' | 'back' | 'done' | 'rolled_back';
export const RUNSHEET_STATE_LABELS: Record<RunsheetState, string> = {
  preparation: 'En préparation',
  running: 'En cours',
  back: 'Retour en arrière en cours',
  done: 'Terminé',
  rolled_back: 'Terminé, retour en arrière',
};

export function runsheetState(r: Pick<Runsheet, 'startedAt' | 'backAt' | 'endedAt'>): RunsheetState {
  if (r.endedAt !== null) return r.backAt !== null ? 'rolled_back' : 'done';
  if (r.backAt !== null) return 'back';
  return r.startedAt !== null ? 'running' : 'preparation';
}

/** Ordre du déroulé : l'heure prévue, puis l'ordre d'ajout. */
export const compareSteps = (a: Pick<RunsheetStep, 'offsetMin' | 'createdAt' | 'id'>, b: Pick<RunsheetStep, 'offsetMin' | 'createdAt' | 'id'>): number =>
  a.offsetMin - b.offsetMin || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);

export const stepsOf = (steps: readonly RunsheetStep[], track: RunsheetTrack): RunsheetStep[] => steps.filter((s) => s.track === track).sort(compareSteps);

/** Place proposée pour l'étape suivante : la fin prévue de la dernière. */
export const nextOffset = (steps: readonly RunsheetStep[], track: RunsheetTrack): number =>
  Math.min(RUNSHEET_OFFSET_MAX, steps.reduce((end, s) => (s.track === track ? Math.max(end, s.offsetMin + s.durationMin) : end), 0));

/* ------------------------------------------------------------------------------------------------ Méthode */

/** Bloc `modules.runsheets` (case du Studio) : `{}` seulement. */
export function validateRunsheetsBlock(block: unknown): Issue[] {
  if (typeof block !== 'object' || block === null || Array.isArray(block)) return [{ path: 'modules.runsheets', message: 'Le bloc « modules.runsheets » doit être un objet vide ({}).' }];
  return Object.keys(block).map((k) => ({ path: `modules.runsheets.${k}`, message: `Le bloc « modules.runsheets » ne porte aucun réglage : la clé « ${k} » n’est pas permise.` }));
}

export const withRunsheets = (def: MethodDefinition, on: boolean): MethodDefinition => setModuleBlock(def, RUNSHEETS_MODULE_ID, on ? {} : undefined);

/** L'espace « Déroulés » est là si la méthode le demande, ou si le projet a déjà un déroulé. */
export const runsheetsAvailable = (modules: Record<string, unknown> | undefined, hasData: boolean): boolean => modules?.[RUNSHEETS_MODULE_ID] !== undefined || hasData;

/** Éléments dont la fiche propose un déroulé : ceux qui tiennent lieu de jalon (mise en production, évènement…), et les vagues d'un déploiement (D-819). */
export function offersRunsheet(def: MethodDefinition, typeKey: string): boolean {
  return findType(def, typeKey)?.traits.includes('milestone') === true || (typeKey !== '' && typeKey === waveTypeOf(def));
}
