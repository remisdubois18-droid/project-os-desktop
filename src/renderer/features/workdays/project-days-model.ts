/** Brouillon de la fenêtre « Jours de travail du projet » (D-1367), sans React : mêmes formes et mêmes contrôles que les jours d'une personne. */
import type { WorkcalProjectDays } from '../../../core/contracts/api/workcal';
import { mergeSpans, mergeValue } from '../../../core/domain/workcal-merge';
import { formatDate } from '../../components/dates';
import { draftOf, draftProblem, emptyRhythm, paramsOfDraft, type PersonDraft, type RhythmDraft, type SpanDraft } from './people-workdays-messages';

export interface ProjectDraft {
  ownWeek: boolean;
  week: RhythmDraft;
  everyone: boolean;
  openOnClosures: boolean;
  openOnHolidays: boolean;
  closed: SpanDraft[];
  worked: SpanDraft[];
}

/** La semaine d'un projet n'a pas de date de début ; celle-ci ne sert qu'aux contrôles communs, elle ne s'enregistre pas. */
const ALWAYS = '2000-01-01';

/** Le même brouillon, à la forme de celui d'une personne. */
const asPerson = (d: ProjectDraft): PersonDraft => ({ rhythms: d.ownWeek ? [d.week] : [], off: d.closed, worked: d.worked });

export function draftOfProject(days: WorkcalProjectDays): ProjectDraft {
  const rhythms = days.rhythm ? [{ from: ALWAYS, rhythm: days.rhythm }] : [];
  const { rhythms: week, off, worked } = draftOf({ name: '', account: null, rhythm: null, rhythms, off: days.closed, worked: days.worked });
  return { ownWeek: days.rhythm !== null, week: week[0] ?? emptyRhythm(ALWAYS), everyone: days.everyone, openOnClosures: days.openOnClosures, openOnHolidays: days.openOnHolidays, closed: off, worked };
}

export function paramsOfProjectDraft(d: ProjectDraft): WorkcalProjectDays {
  const { rhythms, off, worked } = paramsOfDraft(asPerson(d));
  return { rhythm: rhythms[0]?.rhythm ?? null, closed: off, worked, openOnClosures: d.openOnClosures, openOnHolidays: d.openOnHolidays, everyone: d.ownWeek && d.everyone };
}

/** Les jours du projet viennent d'être changés ailleurs pendant une saisie : l'état reçu, et ce que la personne en a changé (D-1480). */
export function rebaseProjectDraft(draft: ProjectDraft, was: WorkcalProjectDays, now: WorkcalProjectDays): ProjectDraft {
  const [base, next] = [draftOfProject(was), draftOfProject(now)];
  return {
    ownWeek: mergeValue(base.ownWeek, draft.ownWeek, next.ownWeek),
    week: mergeValue(base.week, draft.week, next.week),
    everyone: mergeValue(base.everyone, draft.everyone, next.everyone),
    openOnClosures: mergeValue(base.openOnClosures, draft.openOnClosures, next.openOnClosures),
    openOnHolidays: mergeValue(base.openOnHolidays, draft.openOnHolidays, next.openOnHolidays),
    closed: mergeSpans(base.closed, draft.closed, next.closed),
    worked: mergeSpans(base.worked, draft.worked, next.worked),
  };
}

/** Phrase de refus avant l'envoi ; `null` : rien à dire. */
export function projectProblem(d: ProjectDraft): string | null {
  if (d.ownWeek) {
    const weeks = d.week.two ? d.week.weeks : [d.week.weeks[0]];
    if (weeks.some((w) => w.every((k) => k === 'off'))) return 'La semaine du projet ne compte aucun jour de travail.';
  }
  return draftProblem(asPerson(d))?.replace(` du ${formatDate(ALWAYS)}`, '') ?? null;
}
