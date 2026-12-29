/**
 * CONTRAT DE MODULE « runsheets » (D-789, D-790 ; UC-16, UC-18) : déroulé heure par heure d'une opération, méthodes `runsheet.*`.
 *
 * - Un déroulé appartient à un projet et peut citer un élément (mise en production, évènement, vague). Il ne change jamais cet élément.
 * - Préparer : `create`, `update`, `addStep`, `updateStep`, `removeStep`, `shift`, `duplicate`, `remove`.
 * - Dérouler : `start`, puis `startStep`, `endStep`, `skipStep`, `decide`, `goBack`, `close`. L'heure écrite est celle du geste.
 * - Se reprendre : `reopenStep`, `correctStep` (heures réelles), `reopen`.
 * - Tout geste rend le déroulé entier, étapes comprises.
 */
import { z } from 'zod';
import { RUNSHEET_DECISIONS, RUNSHEET_DURATION_MAX, RUNSHEET_OFFSET_MAX, RUNSHEET_STEP_KINDS, RUNSHEET_STEPS_MAX, RUNSHEET_TEXT_MAX, RUNSHEET_TITLE_MAX, RUNSHEET_TRACKS, type Runsheet } from '../../runsheets/model';
import type { MovedRunsheet } from '../../runsheets/follow';
import type { UpcomingStep } from '../../runsheets/upcoming';
import { idSchema, revSchema, type ModuleApi } from './common';

/** Les textes sont jugés par le service (phrase en français) ; ici une borne contre une entrée démesurée. */
const title = z.string().max(RUNSHEET_TITLE_MAX * 4);
const text = z.string().max(RUNSHEET_TEXT_MAX * 4);
const instant = z.iso.datetime();
const stepFields = {
  title,
  details: text.optional(),
  assignee: z.string().max(800).nullable().optional(),
  offsetMin: z.number().int().min(0).max(RUNSHEET_OFFSET_MAX),
  durationMin: z.number().int().min(0).max(RUNSHEET_DURATION_MAX),
};
const sheet = z.strictObject({ id: idSchema });
const step = z.strictObject({ id: idSchema, stepId: idSchema });

export const runsheetParams = {
  /** Déroulés du projet, ou d'un seul de ses éléments, du plus proche au plus ancien. */
  'runsheet.list': z.strictObject({ projectId: idSchema, itemId: idSchema.optional() }),
  /** Étapes ouvertes des projets actifs jusqu'à `until`, tous responsables réunis (D-819) ; `from` : début du jour de la personne. */
  'runsheet.upcoming': z.strictObject({ from: instant, until: instant }),
  /** Déroulés que ce poste vient de déplacer avec leur vague (D-833) ou l'élément qu'ils préparent (D-862), rendus une seule fois : l'écran les dit. */
  'runsheet.takeMoved': z.strictObject({}),
  /** `steps` : étapes déjà préparées, écrites avec le déroulé ou pas du tout (D-819) ; sans `track` ni `kind`, une étape de l'opération. */
  'runsheet.create': z.strictObject({ projectId: idSchema, title, startAt: instant, itemId: idSchema.nullable().optional(), notes: text.optional(), steps: z.array(z.strictObject({ ...stepFields, track: z.enum(RUNSHEET_TRACKS).optional(), kind: z.enum(RUNSHEET_STEP_KINDS).optional() })).max(RUNSHEET_STEPS_MAX).optional() }),
  /** Une fois le déroulé lancé, son heure de début ne change plus. */
  'runsheet.update': z.strictObject({ id: idSchema, rev: revSchema, title, startAt: instant, itemId: idSchema.nullable(), notes: text }),
  'runsheet.remove': sheet,
  /** Copie les étapes sans aucune heure réelle : une répétition, ou la fois suivante. */
  'runsheet.duplicate': z.strictObject({ id: idSchema, title, startAt: instant }),
  'runsheet.addStep': z.strictObject({ id: idSchema, track: z.enum(RUNSHEET_TRACKS), kind: z.enum(RUNSHEET_STEP_KINDS), ...stepFields }),
  'runsheet.updateStep': z.strictObject({ id: idSchema, stepId: idSchema, rev: revSchema, ...stepFields }),
  'runsheet.removeStep': step,
  /** Avance ou recule cette étape et toutes celles d'après, si elles ne sont pas commencées. */
  'runsheet.shift': z.strictObject({ id: idSchema, stepId: idSchema, minutes: z.number().int().min(-RUNSHEET_OFFSET_MAX).max(RUNSHEET_OFFSET_MAX) }),
  'runsheet.start': sheet,
  'runsheet.startStep': step,
  'runsheet.endStep': step,
  'runsheet.skipStep': z.strictObject({ id: idSchema, stepId: idSchema, note: text }),
  'runsheet.reopenStep': step,
  /** Corrige les heures réelles et la note d'une étape. */
  'runsheet.correctStep': z.strictObject({ id: idSchema, stepId: idSchema, rev: revSchema, startedAt: instant.nullable(), endedAt: instant.nullable(), note: text }),
  'runsheet.decide': z.strictObject({ id: idSchema, stepId: idSchema, decision: z.enum(RUNSHEET_DECISIONS), note: text.optional() }),
  /** Revenir en arrière sans attendre un point de décision. */
  'runsheet.goBack': sheet,
  'runsheet.close': sheet,
  /** Rouvre un déroulé terminé, ou remet en préparation un déroulé lancé dont rien n'est commencé. */
  'runsheet.reopen': sheet,
} as const;

type Changes = Exclude<keyof typeof runsheetParams, 'runsheet.list' | 'runsheet.upcoming' | 'runsheet.takeMoved' | 'runsheet.remove'>;
export type RunsheetsResults = Record<Changes, Runsheet> & { 'runsheet.list': Runsheet[]; 'runsheet.upcoming': UpcomingStep[]; 'runsheet.takeMoved': MovedRunsheet[]; 'runsheet.remove': { removed: true } };
export type RunsheetsApi = ModuleApi<typeof runsheetParams, RunsheetsResults>;
