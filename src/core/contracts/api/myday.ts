/**
 * CONTRAT DE MODULE « myday » (D-562, D-563, UC-16, UC-18) : le plan du jour d'une personne, ses tâches personnelles sans projet et le
 * minuteur en cours. **Propre au poste** : ni dans le fichier d'un projet, ni au Journal, ni partagé. Le minuteur ne garde que l'élément
 * et l'heure de départ ; le temps lui-même s'enregistre par `timesheets.set`.
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import { isIsoDate } from '../../domain/dates';
import { REPEAT_UNITS, validateRule, type RepeatRule } from '../../domain/automation-dates';
import { isCleanText } from '../../domain/project-file';
import { MINUTES_MAX, TOO_LONG } from '../../domain/quick-add';
import { idSchema, noParams, type ModuleApi } from './common';
import { MEETING_TIME_PATTERN } from './meetings';

export const OWN_TASK_TITLE_MAX = 500;
/** Une journée planifiée : très au-delà de l'usage, borne contre une entrée fabriquée. */
export const DAY_ENTRIES_MAX = 200;
/** Fiches suivies, au plus. */
export const FOLLOWS_MAX = 100;

export type DayKind = 'item' | 'own';

/** Tâche personnelle : sans projet, visible sur ce poste seulement. */
export interface OwnTask {
  id: string;
  title: string;
  dueOn: string | null;
  high: boolean;
  minutes: number | null;
  /** Heure choisie dans la journée (D-1391), « 14:00 », à l'horloge du poste ; `null` : sans heure. */
  start: string | null;
  /** Répétition (D-1107) : terminer la tâche crée la suivante. Toujours avec une échéance. */
  repeat: RepeatRule | null;
  doneAt: Timestamp | null;
}

/** Élément de projet placé dans un jour. */
export interface PlannedItem {
  projectId: string;
  projectName: string;
  projectCode: string | null;
  ref: string;
  title: string;
  typeKey: string;
  dueOn: string | null;
  /** Terminé ou annulé dans le projet ; une carte sans étapes, marquée « Terminé » sur son tableau. */
  closed: boolean;
}

/** Une ligne du plan : un élément ou une tâche personnelle, prévu un seul jour à la fois. */
export interface DayEntry {
  kind: DayKind;
  id: string;
  day: string;
  minutes: number | null;
  /** Heure choisie (D-1391). Elle suit la ligne quand celle-ci change de jour. */
  start: string | null;
  item?: PlannedItem;
}

/** Ce que le plan sait d'une ligne : jour, heure et durée prévue. */
export interface DayPlace {
  day: string | null;
  start: string | null;
  minutes: number | null;
}

/** Pourquoi le temps d'un minuteur ne s'enregistre plus : son élément est à la corbeille, son projet aussi, ou clôturé ou archivé. */
export type TimerBlock = 'item-trashed' | 'project-trashed' | 'project-closed';

/** Il ne disparaît jamais seul (D-562) : tant que l'élément existe, corbeille comprise, il se voit et se garde. */
export interface RunningTimer {
  itemId: string;
  projectId: string;
  projectName: string;
  ref: string;
  title: string;
  startedAt: Timestamp;
  blocked: TimerBlock | null;
}

/** Fiche suivie (D-1105) : l'élément, et ce que d'autres y ont fait depuis la dernière ouverture ; `null` : rien de neuf. */
export interface FollowedItem extends PlannedItem {
  id: string;
  news: { count: number; at: Timestamp; by: string | null } | null;
}

export interface MyDay {
  /** Plan de tous les jours, dans l'ordre choisi. Un élément supprimé ou d'un projet qui n'est plus actif n'y paraît pas. */
  entries: DayEntry[];
  /** Tâches personnelles ouvertes, puis les 50 dernières terminées. */
  tasks: OwnTask[];
  timer: RunningTimer | null;
  /** Du plus récemment changé par d'autres au plus ancien, puis dans l'ordre où l'on a commencé à suivre. */
  follows: FollowedItem[];
}

const day = z.string().refine(isIsoDate, 'Date attendue au format AAAA-MM-JJ.');
const kind = z.enum(['item', 'own']);
const minutes = z.number().int().min(1, 'La durée est d’au moins une minute.').max(MINUTES_MAX, TOO_LONG);
const start = z.string().regex(MEETING_TIME_PATTERN, 'Heure attendue au format HH:MM.');
const title = z.string().trim().min(1, 'Écrivez ce qu’il y a à faire.').max(OWN_TASK_TITLE_MAX, `Un titre a ${OWN_TASK_TITLE_MAX} signes au plus.`);
/** Une répétition personnelle compte en jours du calendrier : les jours de travail sont ceux d'un projet. */
const repeat = z
  .strictObject({ unit: z.enum(REPEAT_UNITS), every: z.number().int(), anchorDay: z.number().int() })
  .superRefine((r, ctx) => {
    const read = validateRule(r);
    if (!read.ok || r.unit === 'workday') ctx.addIssue({ code: 'custom', message: read.ok ? 'Une tâche personnelle ne se répète pas en jours de travail.' : read.message });
  });
const target = z.strictObject({ kind, id: idSchema });

/** Page « Ma journée à emporter » (D-1130) : ce que l'écran montre, en textes bornés. Le HTML est écrit, et échappé, par la partie locale. */
const words = (max: number) => z.string().max(max).refine(isCleanText, 'Texte illisible.');
const pageTask = z.strictObject({ title: words(OWN_TASK_TITLE_MAX), ref: words(100).nullable(), notes: words(1000), late: z.boolean() });
const pageMeeting = z.strictObject({
  title: words(OWN_TASK_TITLE_MAX),
  ref: words(100).nullable(),
  hours: words(100),
  place: words(500),
  project: words(500),
  /** Adresse de la réunion à distance ; `https` seulement. */
  link: z.string().max(2000).refine((u) => URL.canParse(u) && new URL(u).protocol === 'https:', 'Adresse https attendue.').nullable(),
  agenda: z.array(words(500)).max(50),
});
export const dayPageSchema = z.strictObject({
  today: day,
  days: z.array(z.strictObject({ date: day, off: z.boolean(), meetings: z.array(pageMeeting).max(DAY_ENTRIES_MAX), tasks: z.array(pageTask).max(DAY_ENTRIES_MAX) })).min(1).max(8),
  late: z.array(pageTask).max(DAY_ENTRIES_MAX),
  /** Ce que la page ne montre pas, faute de place. */
  left: z.number().int().min(0),
});
export type DayPage = z.infer<typeof dayPageSchema>;
export type DayPageTask = z.infer<typeof pageTask>;
export type DayPageMeeting = z.infer<typeof pageMeeting>;

export const mydayParams = {
  'myday.get': noParams,
  /** `day` : jour où la tâche est aussi placée dans le plan. */
  'myday.addTask': z.strictObject({ title, dueOn: day.nullable(), high: z.boolean(), minutes: minutes.nullable(), day: day.nullable(), start: start.nullable().optional(), repeat: repeat.nullable().optional() }),
  'myday.updateTask': z.strictObject({ id: idSchema, title: title.optional(), dueOn: day.nullable().optional(), high: z.boolean().optional(), repeat: repeat.nullable().optional() }),
  'myday.setTaskDone': z.strictObject({ id: idSchema, done: z.boolean() }),
  'myday.removeTask': z.strictObject({ id: idSchema }),
  /** Place des lignes à la fin d'un jour ; une ligne déjà prévue ailleurs change de jour. */
  'myday.plan': z.strictObject({ day, targets: z.array(target).min(1).max(DAY_ENTRIES_MAX) }),
  'myday.unplan': target,
  /** Ordre voulu des lignes données ; les autres lignes ne bougent pas. */
  'myday.order': z.strictObject({ targets: z.array(target).min(1).max(DAY_ENTRIES_MAX) }),
  'myday.setMinutes': z.strictObject({ kind, id: idSchema, minutes: minutes.nullable() }),
  /**
   * Pose une ligne à son heure (D-1391), ou la lui retire (`start` vide). `minutes` absent : la durée connue reste. `from` : place que l'écran
   * montrait ; si elle a changé depuis, rien n'est écrit. Rend la place d'avant, à renvoyer telle quelle pour annuler.
   */
  'myday.setTime': z.strictObject({ kind, id: idSchema, day: day.nullable(), start: start.nullable(), minutes: minutes.nullable().optional(), from: z.strictObject({ day: day.nullable(), start: start.nullable(), minutes: minutes.nullable() }).optional() }),
  'myday.startTimer': z.strictObject({ itemId: idSchema }),
  /** Arrête le minuteur de cet élément sans rien enregistrer d'autre. */
  'myday.clearTimer': z.strictObject({ itemId: idSchema }),
  'myday.follow': z.strictObject({ itemId: idSchema, on: z.boolean() }),
  /** La fiche vient d'être ouverte : ce que d'autres y ont fait est vu. Sans effet si elle n'est pas suivie. */
  'myday.seen': z.strictObject({ itemId: idSchema }),
  'myday.exportPage': z.strictObject({ page: dayPageSchema, targetPath: z.string().min(1).max(4096), overwrite: z.boolean().optional() }),
};

export interface MyDayResults {
  'myday.get': MyDay;
  'myday.addTask': OwnTask;
  'myday.updateTask': OwnTask;
  'myday.setTaskDone': OwnTask;
  'myday.removeTask': OwnTask;
  'myday.plan': { planned: number };
  'myday.unplan': { removed: boolean };
  'myday.order': { moved: number };
  /** `was` : durée d'avant ; elle peut rester sans jour prévu, et ne se voit alors nulle part. */
  'myday.setMinutes': { minutes: number | null; was: number | null };
  'myday.setTime': { now: DayPlace; was: DayPlace };
  'myday.startTimer': RunningTimer;
  'myday.clearTimer': { cleared: boolean };
  /** `was` : suivie jusqu'ici, même à la corbeille ou dans un projet clôturé, où `follows` ne la montre pas. */
  'myday.follow': { following: boolean; was: boolean };
  'myday.seen': { seen: boolean };
  'myday.exportPage': { path: string; replaced: boolean };
}

export type MyDayApi = ModuleApi<typeof mydayParams, MyDayResults>;
