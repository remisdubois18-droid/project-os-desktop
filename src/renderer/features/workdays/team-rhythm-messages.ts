/**
 * Phrases et logique pure du rythme daté de l'équipe (CAL-k, D-172, D-136 Q3 et Q8) : le rythme change « à partir du » une date choisie par l'écran
 * (jour local du poste, envoyée telle quelle au serveur) ; le passé garde l'ancien. Le rythme de base est dit « avant le ‹première date› ». Aucune
 * lecture de l'horloge ici : le jour d'aujourd'hui est passé par l'écran.
 */
import type { WorkcalRhythm, WorkcalRhythmPeriod, WorkcalTeam, WorkcalWithdrawn } from '../../../core/contracts/api/workcal';
import { isIsoDate } from '../../../core/domain/dates';
import { mergeHolidays, mergePeriods, mergeSpans, mergeValue } from '../../../core/domain/workcal-merge';
import { MAX_DATE, MIN_DATE } from '../../../core/domain/workdays';
import { formatDate } from '../../components/dates';
import { WEEKDAY_LABELS } from './people-workdays-messages';
import { draftOfTeam, rhythmInForce, weekdaysOf, type TeamDraft } from './workdays-messages';

export const RHYTHM_SECTION_ID = 'workdays-team-dated';
export const RHYTHM_PAST_ID = 'workdays-team-past';
export const RHYTHM_FROM_LABEL = 'Le rythme choisi vaut à partir du';
export const RHYTHM_TITLE = 'Rythme dans le temps';
export const RHYTHM_HINT = 'Un nouveau rythme vaut à partir de la date choisie : les jours d’avant gardent l’ancien rythme. Les personnes sans rythme propre suivent celui de l’équipe, jour par jour.';
export const RHYTHM_FROM_TEXT = 'À partir du';
export const RHYTHM_NONE = 'Le rythme de l’équipe est le même pour tous les jours : cochez d’autres jours puis choisissez la date à partir de laquelle ils valent.';
export const RHYTHM_NEEDS_DATE = 'Indiquez la date à partir de laquelle le nouveau rythme vaut.';
export const RHYTHM_OUT_OF_RANGE = 'Les dates vont du 1er janvier 2000 au 31 décembre 2999.';
export const PAST_NOTE_PREFIX = 'Cette date est déjà passée';
export const PAST_NOTE = `${PAST_NOTE_PREFIX} : les jours écoulés depuis cette date seront comptés avec le nouveau rythme.`;
export const RHYTHM_PENDING = ' (pas encore enregistré)';
export const RHYTHM_REMOVED = ' — retiré';
export const RHYTHM_REMOVED_NOTE = 'Un rythme retiré est gardé, marqué « retiré » ; il se rétablit d’un geste.';
export const RHYTHM_REMOVE = 'Retirer';
export const RHYTHM_RESTORE = 'Rétablir';

const DAY_WORDS = WEEKDAY_LABELS.map((d) => d.toLowerCase());
const PART_SUFFIX = { day: '', am: ' (matin)', pm: ' (après-midi)' } as const;

/** Jours d'un rythme, en toutes lettres ; `null` : lundi à vendredi. */
export function rhythmText(rhythm: WorkcalRhythm | null): string {
  if (rhythm === null) return 'lundi au vendredi';
  const week = (w: WorkcalRhythm['weeks'][number]): string => (w.length === 0 ? 'aucun jour' : [...w].sort((a, b) => a.day - b.day).map((d) => `${DAY_WORDS[d.day - 1]!}${PART_SUFFIX[d.part]}`).join(', '));
  return rhythm.weeks.length === 2 && rhythm.anchor !== null ? `semaine du ${formatDate(rhythm.anchor)} : ${week(rhythm.weeks[0]!)} ; semaine suivante : ${week(rhythm.weeks[1]!)}` : week(rhythm.weeks[0]!);
}

/** Les cases ont-elles été changées depuis le chargement (un rythme particulier, non modifiable, n'est jamais « changé ») ? */
export const rhythmEdited = (d: TeamDraft): boolean => d.weekdays !== null && JSON.stringify(d.weekdays) !== JSON.stringify(d.loaded);

export interface RhythmLine {
  text: string;
  /** `base` : avant la première date ; `dated` : une date enregistrée ; `pending` : le changement choisi, pas encore enregistré. */
  kind: 'base' | 'dated' | 'pending';
  /** Début de la période (genres `dated` et `pending`). */
  from: string | null;
}

/** Lignes du rythme dans le temps : la base « avant le … », puis chaque date ; rien tant que le rythme est le même pour tous les jours. */
export function rhythmLines(team: Pick<WorkcalTeam, 'rhythm'>, draft: TeamDraft): RhythmLine[] {
  const pending = rhythmEdited(draft) && isIsoDate(draft.from) ? draft.from : null;
  const dated = draft.rhythms.filter((p) => p.from !== pending);
  const starts = [...dated.map((p) => ({ p, pending: false })), ...(pending === null ? [] : [{ p: { from: pending, rhythm: pendingRhythm(draft) }, pending: true }])].sort((a, b) => (a.p.from < b.p.from ? -1 : a.p.from > b.p.from ? 1 : 0));
  if (starts.length === 0) return [];
  return [
    { text: `Avant le ${formatDate(starts[0]!.p.from)} : ${rhythmText(team.rhythm)}`, kind: 'base', from: null },
    ...starts.map((s) => ({ text: `${RHYTHM_FROM_TEXT} ${formatDate(s.p.from)} : ${rhythmText(s.p.rhythm)}${s.pending ? RHYTHM_PENDING : ''}`, kind: s.pending ? ('pending' as const) : ('dated' as const), from: s.p.from })),
  ];
}

/** Rythme choisi par les cases (journées entières) ; lundi à vendredi s'écrit `null`. */
export function pendingRhythm(d: TeamDraft): WorkcalRhythm | null {
  const weekdays = d.weekdays ?? [];
  if (weekdays.length === 7 && [true, true, true, true, true, false, false].every((on, i) => weekdays[i] === on)) return null;
  return { weeks: [weekdays.flatMap((on, i) => (on ? [{ day: i + 1, part: 'day' as const }] : []))], anchor: null };
}

/** Phrase du problème qui empêche d'enregistrer le changement de rythme (date manquante ou hors bornes), sinon `null`. */
export function rhythmProblem(d: TeamDraft): string | null {
  if (!rhythmEdited(d)) return null;
  if (!isIsoDate(d.from)) return RHYTHM_NEEDS_DATE;
  if (d.from < MIN_DATE || d.from > MAX_DATE) return RHYTHM_OUT_OF_RANGE;
  return null;
}

/** Phrase de prévenance quand la date choisie est déjà passée (Q3 : un changement ne vaut que pour la suite ; ici le passé est recompté). */
export const pastNote = (from: string, today: string): string | null => (isIsoDate(from) && isIsoDate(today) && from < today ? PAST_NOTE : null);

const byFrom = (a: WorkcalRhythmPeriod, b: WorkcalRhythmPeriod): number => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0);

/**
 * Cases inchangées : elles suivent le rythme en vigueur à la date du brouillon, d'après la liste du brouillon (D-174) ; des cases déjà changées ne
 * bougent jamais.
 */
function reframe(d: TeamDraft): TeamDraft {
  if (rhythmEdited(d) || d.from === '') return d;
  const shown = rhythmInForce(d.base, d.rhythms, d.from);
  const weekdays = weekdaysOf(shown);
  return { ...d, rhythm: shown, weekdays, loaded: weekdays === null ? null : [...weekdays] };
}

/** Les jours de l'équipe viennent d'être changés ailleurs pendant une saisie : l'état reçu, et ce que la personne en a changé (D-1480). */
export function rebaseTeamDraft(d: TeamDraft, was: WorkcalTeam, now: WorkcalTeam): TeamDraft {
  const [base, next] = [draftOfTeam(was, d.from), draftOfTeam(now, d.from)];
  const merged: TeamDraft = {
    ...next,
    rhythms: mergePeriods(base.rhythms, d.rhythms, next.rhythms).sort(byFrom),
    closed: mergeSpans(base.closed, d.closed, next.closed),
    worked: mergeSpans(base.worked, d.worked, next.worked),
    alsaceMoselle: mergeValue(base.alsaceMoselle, d.alsaceMoselle, next.alsaceMoselle),
    holidaysOff: mergeHolidays(base.holidaysOff, d.holidaysOff, next.holidaysOff),
  };
  // Des cases changées restent telles que la personne les a cochées ; les autres suivent le rythme en vigueur.
  return rhythmEdited(d) ? { ...merged, weekdays: d.weekdays } : reframe(merged);
}

/** Changer la date « à partir du » (D-174) : sans case changée, les cases montrent le rythme en vigueur à la nouvelle date. */
export const withFrom = (d: TeamDraft, from: string): TeamDraft => reframe({ ...d, from });
export const removeRhythm = (d: TeamDraft, from: string): TeamDraft => reframe({ ...d, rhythms: d.rhythms.filter((p) => p.from !== from) });
export const restoreRhythm = (d: TeamDraft, period: WorkcalRhythmPeriod): TeamDraft => reframe({ ...d, rhythms: [...d.rhythms.filter((p) => p.from !== period.from), { from: period.from, rhythm: period.rhythm }].sort(byFrom) });

export const REMOVED_STARTED_NOTE = 'Un rythme déjà commencé est retiré : les jours écoulés depuis sa date seront comptés avec le rythme d’avant.';
/** Phrase quand le brouillon retire un rythme déjà commencé (Q3 : le passé est alors recompté), sinon `null`. */
export function removedStartedNote(d: TeamDraft, today: string): string | null {
  const kept = new Set(d.rhythms.map((p) => p.from));
  return (d.loadedRhythms ?? []).some((p) => !kept.has(p.from) && isIsoDate(today) && p.from < today) ? REMOVED_STARTED_NOTE : null;
}

/** Rythmes retirés qui se rétablissent : ceux de l'équipe retirés dans ce brouillon, et ceux que le serveur garde « retirés ». */
export function removedRhythms(team: Pick<WorkcalTeam, 'rhythms'>, withdrawn: readonly WorkcalWithdrawn[], draft: TeamDraft): WorkcalRhythmPeriod[] {
  const kept = new Set(draft.rhythms.map((p) => p.from));
  const out = new Map<string, WorkcalRhythmPeriod>();
  for (const p of team.rhythms ?? []) if (!kept.has(p.from)) out.set(p.from, { from: p.from, rhythm: p.rhythm });
  for (const w of withdrawn) if (w.scope === 'team' && w.kind === 'rhythm' && !kept.has(w.from) && !out.has(w.from)) out.set(w.from, { from: w.from, rhythm: w.rhythm ?? null });
  return [...out.values()].sort(byFrom);
}
