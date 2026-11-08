/**
 * CONTRAT DE MODULE « planning » — chantier CAL-JOURS-DE-TRAVAIL, lot CAL-h (D-132 (2), D-136 Q1 et Q2 (1), D-158, D-170, D-175). Une seule méthode, de **lecture** :
 * `planning.workdays`, les jours non travaillés de la personne responsable de chaque élément d'un Planning, pendant la période de l'élément.
 *
 * Principes :
 * - le **serveur** calcule (`workcal/read.ts` pour les calendriers, `core/domain/workday-spans.ts` pour le calcul) ; un calendrier envoyé par l'écran est refusé
 *   par le contrat strict (aucun champ de calendrier) ; aucune table, aucune migration, aucune écriture, aucun événement ;
 * - une entrée par **calendrier distinct**, jamais une par ligne ; sa **clé est discriminée** (`{ kind: 'team' }` ou `{ kind: 'person', name }`) : une personne peut
 *   s'appeler « Équipe » (les noms sont libres), donc jamais une chaîne qui mêle l'équipe et les noms, ni un rang, ni une empreinte ;
 * - les plages d'un calendrier sont limitées à la réunion des périodes de ses lignes (un jour hors de toute période d'un élément lu n'est jamais rendu) ;
 * - ni rythme, ni motif, ni date retirée, ni compte, ni « qui », ni « quand » ;
 * - droits : cible `{ projectId }` seule ; un compte qui ne lit pas tout l'espace ne reçoit que les lignes des éléments qu'il lit (filtre d'`access/service.ts`).
 */
import { z } from 'zod';
import { isIsoDate } from '../../domain/dates';
import { idSchema, type ModuleApi } from './common';
import type { WorkcalOrigin, WorkcalPart } from './workcal';

/** Clé d'un calendrier : l'équipe (base : équipe, projet porté ou jours de départ), ou une personne par le nom tel qu'il est noté dans ses jours. */
export type PlanningCalendarKey = { kind: 'team' } | { kind: 'person'; name: string };

/** Plage non travaillée (bornes comprises) et la partie de journée concernée. */
export interface PlanningOff {
  from: string;
  to: string;
  part: WorkcalPart;
}

export interface PlanningCalendar {
  key: PlanningCalendarKey;
  /** D'où viennent les jours : la personne, le projet porté, l'équipe, ou le départ (rien de réglé). */
  origin: WorkcalOrigin;
  off: PlanningOff[];
}

/** Un élément vivant et daté qui touche la fenêtre : sa période est coupée à la fenêtre. */
export interface PlanningRow {
  itemId: string;
  calendar: PlanningCalendarKey;
  /** Nom écrit comme responsable (espaces de bord retirés), `null` si aucun. */
  assignee: string | null;
  from: string;
  to: string;
}

export interface PlanningDays {
  projectId: string;
  /** La fenêtre demandée, redite pour le filtre. */
  from: string;
  to: string;
  calendars: PlanningCalendar[];
  rows: PlanningRow[];
}

/** Fenêtre au plus de 1 200 jours : l'échelle « par jour » dessine au plus 1 153 jours (30 000 px ÷ 26 px). */
export const PLANNING_WINDOW_MAX_DAYS = 1200;

const DATE_FORM = /^\d{4}-\d{2}-\d{2}$/;
/**
 * Date AAAA-MM-JJ qui existe, jugée par le même contrôle que le noyau (`isIsoDate` de `domain/dates.ts`, celui de `planningDays` et de `workdays.ts`) : un 30 février
 * ou une année 0000 à 0099 est refusé ici (VALIDATION, phrase simple), jamais laissé au noyau qui lèverait une `RangeError` rendue en erreur interne. Une date
 * existante hors de 2000 à 2999 reste lue, sans jour grisé (`nonWorkingSpans`), comme avant.
 */
const isoDate = z
  .string()
  .regex(DATE_FORM, 'Date attendue au format AAAA-MM-JJ.')
  .refine((s) => !DATE_FORM.test(s) || isIsoDate(s), 'Cette date n’existe pas au calendrier, ou elle précède l’an 100.');
const dayNumber = (iso: string): number => Math.floor(Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86_400_000);

export const planningParams = {
  /**
   * Jours non travaillés des responsables des éléments de la vue Planning `viewKey`, pendant la période de chaque élément, dans la fenêtre `from`–`to` (jours
   * locaux de l'écran, comme les dates de CAL-k ; 1 200 jours au plus). Lecture seule. Contrat strict : un calendrier, un rythme ou tout autre champ est refusé.
   */
  'planning.workdays': z
    .strictObject({ projectId: idSchema, viewKey: z.string().min(1).max(200), from: isoDate, to: isoDate })
    .superRefine((p, ctx) => {
      if (!isIsoDate(p.from) || !isIsoDate(p.to)) return; // déjà refusée par le champ
      const days = dayNumber(p.to) - dayNumber(p.from) + 1;
      if (!(days >= 1)) ctx.addIssue({ code: 'custom', path: ['to'], message: 'La fin de la fenêtre précède son début.' });
      else if (days > PLANNING_WINDOW_MAX_DAYS) ctx.addIssue({ code: 'custom', path: ['to'], message: `La fenêtre dépasse ${PLANNING_WINDOW_MAX_DAYS} jours.` });
    }),
};

export interface PlanningResults {
  'planning.workdays': PlanningDays;
}

export type PlanningApi = ModuleApi<typeof planningParams, PlanningResults>;
