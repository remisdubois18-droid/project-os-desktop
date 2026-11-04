/**
 * CONTRAT DE MODULE « workcal » — chantier CAL-JOURS-DE-TRAVAIL, lot CAL-b (D-132, D-136, D-142). Les méthodes de ce module sont préfixées
 * par `workcal.`. Seul le responsable du module (ce chantier) modifie ce fichier ; les lots CAL-c à CAL-j **consomment** ce type sans le
 * changer (un seul responsable à la fois).
 *
 * Principes :
 * - **un seul calendrier de départ** : sans réglage, lundi à vendredi et fériés de métropole (Q3, Q7) ; `team.source` le dit (`default`) ;
 * - jours de l'équipe : l'administrateur seul les écrit (`workcal.setTeam`, Q8), tout le monde les lit (`workcal.get`) ; chaque changement
 *   est inscrit au Journal **avec les dates** (rien de personnel) ;
 * - jours des personnes : la table existe, **vide jusqu'à CAL-c** (aucune méthode d'écriture ici) ; de portée **espace** comme les jours de
 *   l'équipe (D-136 Q2 : dates copiées sur tous les postes, exception à D-60 (14) et D-114 accordée par le propriétaire) ; jamais de motif ;
 * - calendrier porté par un projet prêté : `project` reste `null` jusqu'à CAL-i ;
 * - retirer une date la marque retirée, elle reste gardée et restaurable (D-64) : ressaisir la même date la rétablit ;
 * - la résolution (personne → projet porté → équipe → départ) est `calendarFor` (`core/domain/workcal-resolve.ts`), jamais refaite ailleurs ;
 * - le serveur résout lui-même le calendrier d'une carte ; il ne fait jamais confiance à un calendrier envoyé par l'écran ;
 * - tous les schémas sont stricts ; les bornes de date (2000 à 2999) et la forme du rythme sont jugées par le noyau avec leur phrase.
 */
import { z } from 'zod';
import type { Timestamp } from '../entities';
import { noParams, type ModuleApi } from './common';

/** Partie de journée : journée entière, matin, après-midi. */
export type WorkcalPart = 'day' | 'am' | 'pm';
/** D'où vient un jour : la personne, le calendrier porté par un projet, l'équipe, ou le départ (rien de réglé). */
export type WorkcalOrigin = 'person' | 'project' | 'team' | 'default';

export interface WorkcalRhythmDay {
  /** 1 = lundi … 7 = dimanche. */
  day: number;
  part: WorkcalPart;
}
/** Rythme d'une ou de deux semaines ; deux semaines : `anchor` est le lundi de la première (jamais la parité ISO). */
export interface WorkcalRhythm {
  weeks: WorkcalRhythmDay[][];
  anchor: string | null;
}
/** Intervalle de dates (bornes comprises) et la partie de journée concernée. */
export interface WorkcalSpan {
  from: string;
  to: string;
  part: WorkcalPart;
}
/** Férié retiré pour une année (clé stable : `lundi-de-pentecote`…). */
export interface WorkcalHolidayOff {
  year: number;
  key: string;
}

export interface WorkcalTeam {
  /** `default` tant que personne n'a rien réglé (lundi à vendredi, fériés de métropole). */
  source: Extract<WorkcalOrigin, 'team' | 'default'>;
  /** `null` : lundi à vendredi. */
  rhythm: WorkcalRhythm | null;
  /** Fermetures de l'équipe (valent pour tous sauf jour noté travaillé). */
  closed: WorkcalSpan[];
  /** Jours « travaillés quand même ». */
  worked: WorkcalSpan[];
  /** Case « Alsace-Moselle » [H] : ajoute le Vendredi saint et le 26 décembre. */
  alsaceMoselle: boolean;
  /** Fériés retirés pour une année. */
  holidaysOff: WorkcalHolidayOff[];
  updatedAt: Timestamp | null;
  updatedBy: string | null;
}

/** Jours d'une personne désignée par son nom (le nom libre du champ « Responsable », espaces de bord retirés). Vide jusqu'à CAL-c. */
export interface WorkcalPerson {
  name: string;
  /** `null` : le rythme de l'équipe. */
  rhythm: WorkcalRhythm | null;
  /** « Ne travaille pas », sans motif. */
  off: WorkcalSpan[];
  /** « Travaille quand même » un jour fermé par l'équipe ou hors de son rythme. */
  worked: WorkcalSpan[];
}

/** Calendrier porté par un projet prêté : jours de l'équipe du prêteur et jours des personnes nommées (CAL-i ; `null` d'ici là). */
export interface WorkcalProjectCalendar {
  team: WorkcalTeam;
  people: WorkcalPerson[];
}

/** Une date retirée, gardée et restaurable (D-64). */
export interface WorkcalWithdrawn {
  scope: 'team' | 'person';
  /** Nom de la personne (portée `person`), sinon `null`. */
  person: string | null;
  kind: 'closed' | 'worked' | 'holiday' | 'off';
  from: string;
  to: string;
  part: WorkcalPart;
  /** Clé du férié retiré pour une année (genre `holiday`). */
  key: string;
  removedAt: Timestamp;
  removedBy: string;
}

export interface WorkcalState {
  team: WorkcalTeam;
  /** Liste des personnes ; éventuellement vide (toujours vide jusqu'à CAL-c). */
  people: WorkcalPerson[];
  /** `null` jusqu'à CAL-i. */
  project: WorkcalProjectCalendar | null;
  /** Dates retirées, restaurables. */
  withdrawn: WorkcalWithdrawn[];
  /** Les fériés proposés sont-ils confirmés par le propriétaire ? Faux tant que la liste reste une hypothèse [H]. */
  holidaysConfirmed: boolean;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date attendue au format AAAA-MM-JJ.');
const part = z.enum(['day', 'am', 'pm']);
const rhythmDay = z.strictObject({ day: z.number().int().min(1).max(7), part });
const rhythm = z.strictObject({ weeks: z.array(z.array(rhythmDay).max(14)).min(1).max(2), anchor: isoDate.nullable() });
const span = z.strictObject({ from: isoDate, to: isoDate, part });
const holidayOff = z.strictObject({ year: z.number().int().min(2000).max(2999), key: z.string().min(1).max(64) });

/** Nombre d'entrées au plus par liste (fermetures, jours travaillés, fériés retirés) : borne de transport. */
export const WORKCAL_LIST_MAX = 500;

export const workcalParams = {
  'workcal.get': noParams,
  /**
   * Jours de l'équipe, **valeurs absolues** : l'état complet voulu. Une date absente de la liste est marquée retirée (gardée, D-64), une
   * date ressaisie est rétablie. Administrateur seul (D-136 Q8). Rythme vide, date hors 2000 à 2999, intervalle à l'envers ou férié inconnu :
   * refusé en entier, rien n'est écrit.
   */
  'workcal.setTeam': z.strictObject({
    rhythm: rhythm.nullable(),
    closed: z.array(span).max(WORKCAL_LIST_MAX),
    worked: z.array(span).max(WORKCAL_LIST_MAX),
    alsaceMoselle: z.boolean(),
    holidaysOff: z.array(holidayOff).max(WORKCAL_LIST_MAX),
  }),
};

export interface WorkcalResults {
  'workcal.get': WorkcalState;
  'workcal.setTeam': WorkcalState;
}

export type WorkcalApi = ModuleApi<typeof workcalParams, WorkcalResults>;
