/**
 * Libellés et logique pure de la partie « Jours de travail de l'équipe » (CAL-d, D-136 Q1, Q3, Q7 et Q8, D-158) : jours de la semaine, fermetures, fériés
 * gardés ou retirés. L'Administrateur écrit (Q8), tout le monde lit ; chaque changement est inscrit au Journal avec les dates (jours de l'équipe, rien de
 * personnel). Aucune lecture de l'horloge ici : l'année affichée est passée par l'écran.
 */
import type { WorkcalHolidayOff, WorkcalPart, WorkcalRhythm, WorkcalRhythmPeriod, WorkcalSpan, WorkcalTeam } from '../../../core/contracts/api/workcal';
import { dayNumber, isIsoDate } from '../../../core/domain/dates';
import { frenchHolidays } from '../../../core/domain/public-holidays';
import { canonicalSpans } from '../../../core/domain/workcal-resolve';
import { MAX_DATE, MIN_DATE } from '../../../core/domain/workdays';
import { WEEKDAY_LABELS, type SpanDraft } from './people-workdays-messages';
import { pendingRhythm, rhythmEdited } from './team-rhythm-messages';

// Audit du 18/12/2026 (C3, PAR-T04, MOT-10) : un seul utilisateur (D-312, D-313) — ces jours sont ceux « par défaut », plus ceux d'une équipe.
export const TEAM_TITLE = 'Jours de travail par défaut';
export const TEAM_SECTION_ID = 'workdays-team';
/**
 * Phrase exigée par D-158 : ce que ces jours changent aujourd'hui. CAL-j (Demande J2) : l'échéance des prêts s'y ajoute ; CAL-l (D-183 (1), D-184 QL-3) : les répétitions
 * « tous les N jours de travail » comptent ces jours ; restent en jours du calendrier les répétitions « tous les N jours, semaines ou mois », dont celles réglées avant
 * la mise à jour tant qu'on ne change pas leur façon de compter. La transition est close.
 */
export const TEAM_PHRASE =
  'Les règles d’échéance du tableau, les rappels, les messages, les boutons d’échéance, les répétitions « tous les N jours de travail », la charge, le planning, les écarts des références et l’échéance des prêts comptent ces jours ; les répétitions « tous les N jours », « toutes les N semaines » ou « tous les N mois », dont toutes celles réglées avant cette mise à jour tant qu’on ne change pas leur façon de compter, restent comptées en jours du calendrier.';
export const TEAM_READ_ONLY = 'Vous voyez ces jours, mais vous ne pouvez pas les modifier.';
export const TEAM_DEFAULT_NOTE = 'Personne n’a encore réglé ces jours : l’application compte du lundi au vendredi, avec les jours fériés de métropole.';
export const TEAM_COPY_NOTE = 'Chaque changement est inscrit au Journal avec ses dates. Les jours d’une personne (rythme, absences) priment pour elle ; une fermeture vaut pour tous, sauf jour noté travaillé.';
export const TEAM_COMPLEX_NOTE = 'Le rythme par défaut est particulier (demi-journées ou deux semaines) : il est gardé tel quel, les cases ci-dessous ne le changent pas.';
export const TEAM_WEEK_TITLE = 'Jours de la semaine';
export const TEAM_WEEK_HINT = 'Cochez les jours travaillés, toute la journée.';
export const TEAM_CLOSED_TITLE = 'Fermetures';
export const TEAM_CLOSED_HINT = 'Une période non travaillée (pont, fermeture annuelle). Elle vaut pour tous, sauf pour qui note ce jour travaillé.';
export const TEAM_HOLIDAYS_TITLE = 'Jours fériés';
export const TEAM_HOLIDAYS_HINT = 'Les fériés légaux de métropole sont proposés d’office et comptés comme non travaillés. Décochez un férié pour le travailler cette année-là. Les jours fériés d’outre-mer et les jours propres à votre structure se notent comme des fermetures.';
export const TEAM_ALSACE_LABEL = 'Alsace-Moselle (ajoute le Vendredi saint et le 26 décembre)';
export const TEAM_YEAR_LABEL = 'Année des jours fériés';
export const TEAM_SAVE_LABEL = 'Enregistrer les jours par défaut';
export const TEAM_SAVED = 'Jours par défaut enregistrés.';
/** Audit du 18/12/2026 (PAR-T13) : chaque partie de la page dit qu'elle a des changements à enregistrer, près de son propre bouton. */
export const UNSAVED_NOTE = 'Changements pas encore enregistrés dans cette partie.';
export const TEAM_NONE = 'Aucune.';
export const TEAM_ADD_CLOSED = 'Ajouter une fermeture';
export const TEAM_BAD_WEEK = 'Cochez au moins un jour travaillé dans la semaine.';
export const TEAM_UNKNOWN_CLOSED = 'Une fermeture a une date manquante ou impossible, ou finit avant de commencer.';
export const TEAM_OUT_OF_RANGE = 'Les dates vont du 1er janvier 2000 au 31 décembre 2999.';

/** Fériés propres à l'Alsace-Moselle : retirer l'un d'eux n'a de sens que si la case est cochée (le serveur refuse sinon). */
const ALSACE_KEYS: readonly string[] = frenchHolidays(2000, { alsaceMoselle: true }).filter((h) => h.zone === 'alsace-moselle').map((h) => h.key);

const DEFAULT_WEEK: readonly boolean[] = [true, true, true, true, true, false, false];

export interface TeamDraft {
  /** Cases de la semaine (lundi = 0) ; `null` : rythme particulier gardé tel quel. */
  weekdays: boolean[] | null;
  /** Rythme lu (CAL-k : le dernier en vigueur, celui de la dernière date ; sans date, le rythme de base), rendu tel quel si `weekdays` est `null`. */
  rhythm: WorkcalRhythm | null;
  /** Cases telles que chargées : sert à dire si le rythme a été changé (CAL-k). */
  loaded: boolean[] | null;
  /**
   * « À partir du » (CAL-k) : jour local du poste, choisi par l'écran et envoyé tel quel. Vide : brouillon sans date, l'ancien sens (les cases règlent
   * le rythme de base, aucune liste envoyée).
   */
  from: string;
  /** Rythme de base : celui d'avant la première date (CAL-k). */
  base: WorkcalRhythm | null;
  /** Rythmes datés de l'équipe (CAL-k), rangés par date ; un rythme retiré n'y est plus. */
  rhythms: WorkcalRhythmPeriod[];
  /** Rythmes datés tels que chargés (D-174) : la liste n'est envoyée que si le brouillon l'a changée. Absent : toujours envoyée (ancien sens). */
  loadedRhythms?: WorkcalRhythmPeriod[];
  closed: SpanDraft[];
  /** Jours « travaillés quand même » de l'équipe : gardés tels quels (cet écran ne les édite pas). */
  worked: WorkcalSpan[];
  alsaceMoselle: boolean;
  holidaysOff: WorkcalHolidayOff[];
}

/** Rythme d'une semaine, journées entières seulement : les sept cases. Autre forme (demi-journées, deux semaines) : `null`. */
export function weekdaysOf(rhythm: WorkcalRhythm | null): boolean[] | null {
  if (rhythm === null) return [...DEFAULT_WEEK];
  if (rhythm.weeks.length !== 1 || rhythm.anchor !== null) return null;
  const days = rhythm.weeks[0]!;
  if (days.some((d) => d.part !== 'day')) return null;
  return WEEKDAY_LABELS.map((_, i) => days.some((d) => d.day === i + 1));
}

/** Rythme de l'équipe en vigueur le jour `day` (D-174) : la dernière période commencée au plus tard ce jour, sinon le rythme de base. */
export function rhythmInForce(base: WorkcalRhythm | null, periods: readonly WorkcalRhythmPeriod[], day: string): WorkcalRhythm | null {
  let out = base;
  for (const p of [...periods].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))) if (p.from <= day) out = p.rhythm;
  return out;
}

/** `from` : jour local du poste (CAL-k) ; vide, l'ancien sens sans date. Les cases montrent le rythme en vigueur à cette date (D-174), jamais un rythme à venir. */
export function draftOfTeam(team: WorkcalTeam, from = ''): TeamDraft {
  const periods = [...(team.rhythms ?? [])].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  const shown = from !== '' ? rhythmInForce(team.rhythm, periods, from) : team.rhythm;
  const weekdays = weekdaysOf(shown);
  return {
    weekdays,
    rhythm: shown,
    loaded: weekdays === null ? null : [...weekdays],
    from,
    base: team.rhythm,
    rhythms: periods.map((p) => ({ from: p.from, rhythm: p.rhythm })),
    loadedRhythms: periods.map((p) => ({ from: p.from, rhythm: p.rhythm })),
    closed: team.closed.map((s) => ({ from: s.from, to: s.to, part: s.part })),
    worked: team.worked,
    alsaceMoselle: team.alsaceMoselle,
    holidaysOff: team.holidaysOff,
  };
}

const spanOfDraft = (s: SpanDraft): WorkcalSpan => ({ from: s.from, to: s.to, part: s.part as WorkcalPart });

/**
 * Paramètres de `workcal.setTeam` : valeurs absolues (une date absente est retirée côté serveur, gardée et restaurable). CAL-k : avec une date
 * (`from`), `rhythm` reste le rythme de base et `rhythms` la liste complète des rythmes datés (le changement des cases y ajoute le rythme choisi à la
 * date choisie, ou remplace celui de cette date) ; sans date, l'ancien sens : les cases règlent le rythme de base, aucune liste n'est envoyée.
 */
export function paramsOfTeamDraft(d: TeamDraft): {
  rhythm: WorkcalRhythm | null;
  rhythms?: WorkcalRhythmPeriod[];
  closed: WorkcalSpan[];
  worked: WorkcalSpan[];
  alsaceMoselle: boolean;
  holidaysOff: WorkcalHolidayOff[];
} {
  const sameAsDefault = d.weekdays !== null && d.weekdays.every((on, i) => on === DEFAULT_WEEK[i]);
  const rest = {
    closed: canonicalSpans(d.closed.map(spanOfDraft)),
    worked: d.worked,
    alsaceMoselle: d.alsaceMoselle,
    holidaysOff: d.holidaysOff.filter((h) => d.alsaceMoselle || !ALSACE_KEYS.includes(h.key)).sort((a, b) => a.year - b.year || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)),
  };
  if (d.from === '' && rhythmEdited(d)) {
    // Ancien sens (brouillon sans date, essais de CAL-d) : les cases règlent le rythme de base. L'écran ne l'atteint pas : une case changée sans date
    // est refusée par `rhythmProblem`.
    const rhythm: WorkcalRhythm | null =
      d.weekdays === null ? d.rhythm : sameAsDefault && d.rhythm === null ? null : { weeks: [d.weekdays.flatMap((on, i) => (on ? [{ day: i + 1, part: 'day' as const }] : []))], anchor: null };
    return { rhythm, ...rest };
  }
  // Cases inchangées (date vidée comprise) : le rythme de base reste le sien (D-174, Q3) ; la liste n'est envoyée que si le brouillon l'a changée, pour
  // qu'un poste qui n'a pas encore reçu un rythme daté ne le retire pas chez tous.
  const rhythms = rhythmEdited(d) ? [...d.rhythms.filter((p) => p.from !== d.from), { from: d.from, rhythm: pendingRhythm(d) }].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0)) : d.rhythms;
  const listChanged = d.loadedRhythms === undefined || JSON.stringify(rhythms) !== JSON.stringify(d.loadedRhythms);
  return { rhythm: d.base, ...(listChanged ? { rhythms } : {}), ...rest };
}

export const teamDirty = (draft: TeamDraft, team: WorkcalTeam): boolean => JSON.stringify(paramsOfTeamDraft(draft)) !== JSON.stringify(paramsOfTeamDraft(draftOfTeam(team, draft.from)));

/** Phrase du problème qui empêche d'enregistrer, sinon `null`. Le serveur juge aussi, et refuse en entier. */
export function teamProblem(d: TeamDraft): string | null {
  if (d.weekdays !== null && !d.weekdays.some(Boolean)) return TEAM_BAD_WEEK;
  for (const s of d.closed) {
    if (!isIsoDate(s.from) || !isIsoDate(s.to)) return TEAM_UNKNOWN_CLOSED;
    if (s.from < MIN_DATE || s.to > MAX_DATE) return TEAM_OUT_OF_RANGE;
    if (dayNumber(s.to) < dayNumber(s.from)) return TEAM_UNKNOWN_CLOSED;
  }
  return null;
}

/** Un férié gardé (pas retiré) pour l'année ? */
export const holidayKept = (d: TeamDraft, year: number, key: string): boolean => !d.holidaysOff.some((h) => h.year === year && h.key === key);

export function toggleHoliday(d: TeamDraft, year: number, key: string, kept: boolean): TeamDraft {
  const others = d.holidaysOff.filter((h) => !(h.year === year && h.key === key));
  return { ...d, holidaysOff: kept ? others : [...others, { year, key }] };
}

export const emptyClosed = (): SpanDraft => ({ from: '', to: '', part: 'day' });
