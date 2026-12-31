/** Répétition d'une réunion (D-566) : quand, jusqu'à quand, et ce que cela donne en mots avant de créer quoi que ce soit. */
import { useMemo } from 'react';
import type { MeetingRepeat, RepeatOffDays, RepeatUnit } from '../../../core/contracts/api/meetings';
import { addDays, isIsoDate } from '../../../core/domain/dates';
import { calendarFor } from '../../../core/domain/workcal-resolve';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { isMeetingNumber, numberedTitle, numberInTitle } from '../../../core/meetings/series-title';
import { nonWorkedDates, patternDate, repeatWords, SERIES_MAX, seriesDates, seriesWords } from '../../../core/meetings/recurrence';
import { formatDate } from '../../components/dates';
import { useProjectCalendars } from '../projects/views/use-project-calendars';

/** Rythmes proposés, du plus courant au plus rare. */
const RHYTHMS: { key: string; unit: RepeatUnit; interval: number }[] = [
  { key: 'week-1', unit: 'week', interval: 1 },
  { key: 'week-2', unit: 'week', interval: 2 },
  { key: 'month_weekday-1', unit: 'month_weekday', interval: 1 },
  { key: 'month-1', unit: 'month', interval: 1 },
  { key: 'month_weekday-3', unit: 'month_weekday', interval: 3 },
  { key: 'day-1', unit: 'day', interval: 1 },
];

/** Rythme d'une série existante, s'il est proposé ici ; sinon chaque semaine. */
export const rhythmOf = (s: { unit: RepeatUnit; interval: number } | null | undefined): string => RHYTHMS.find((r) => r.unit === s?.unit && r.interval === s.interval)?.key ?? 'week-1';

export interface RepeatChoice {
  /** Clé du rythme, ou vide : ne se répète pas. */
  rhythm: string;
  end: 'count' | 'until';
  count: string;
  until: string;
  /** Réunion suivante qui tombe un jour non travaillé (D-680). */
  offDays: RepeatOffDays;
  /** Le numéro écrit dans le titre avance d'une réunion à l'autre (D-1407) ; `null` : pas encore choisi, le titre décide (D-1504). */
  numbered: boolean | null;
}
export const NO_REPEAT: RepeatChoice = { rhythm: '', end: 'count', count: '6', until: '', offDays: 'keep', numbered: null };

const isNumbered = (choice: RepeatChoice, title: string): boolean => choice.numbered ?? isMeetingNumber(title);
/** Répétition avec ses titres numérotés à la suite, si le titre porte un numéro et que la personne le garde ainsi. */
export const withNumbers = (repeat: MeetingRepeat, choice: RepeatChoice, title: string): MeetingRepeat => (isNumbered(choice, title) && numberInTitle(title) !== null ? { ...repeat, numbered: true } : repeat);

const OFF_DAYS: { value: RepeatOffDays; label: string }[] = [
  { value: 'keep', label: 'Garder la date' },
  { value: 'next', label: 'Passer au jour de travail suivant' },
  { value: 'skip', label: 'Ne pas créer la réunion' },
];

/** Jours de travail du projet ; `calendar` nul tant qu'ils ne sont pas lus, `failed` si la lecture a échoué. */
export interface Workdays {
  calendar: WorkCalendar | null;
  failed: boolean;
}
export function useWorkdays(projectId: string): Workdays {
  const { calendars, failed } = useProjectCalendars(projectId);
  const calendar = useMemo(() => (calendars ? calendarFor(null, calendars).calendar : null), [calendars]);
  return { calendar, failed };
}

/** « Un jour non travaillé : 10/02/2027. », ou vide. La personne le sait avant de créer ; rien n'est déplacé à sa place. */
export function nonWorkedWords(dates: readonly string[], calendar: WorkCalendar | null): string {
  const off = calendar ? nonWorkedDates(dates, calendar) : [];
  if (off.length === 0) return '';
  if (off.length > 3) return ` ${off.length} jours non travaillés, le premier le ${formatDate(off[0]!)}.`;
  return ` ${off.length === 1 ? 'Un jour non travaillé' : `${off.length} jours non travaillés`} : ${off.map((d) => formatDate(d)).join(', ')}.`;
}

/** Une réunion suivante tombe-t-elle un jour non travaillé ? La première, choisie par la personne, ne compte pas. */
const meetsOffDays = (date: string, repeat: MeetingRepeat, origin: string | null | undefined, calendar: WorkCalendar | null | undefined): boolean =>
  !!calendar && repeat.unit !== 'day' && nonWorkedDates(seriesDates(date, repeat, origin, calendar).slice(1), calendar).length > 0;

/**
 * Répétition à envoyer : `null` sans répétition, `undefined` si la saisie n'est pas complète, ou si « chaque jour de travail » est choisi
 * sans que les jours de travail (`calendar`) soient lus.
 */
export function repeatToSend(c: RepeatChoice, date: string, origin?: string | null, calendar?: WorkCalendar | null): MeetingRepeat | null | undefined {
  // Sans date, rien ne se répète encore : la réunion se planifie seule, ou la date manquante bloque déjà la fenêtre.
  if (!c.rhythm || !isIsoDate(date)) return null;
  const r = RHYTHMS.find((x) => x.key === c.rhythm);
  if (!r) return undefined;
  const base = { unit: r.unit, interval: r.interval };
  const count = Number(c.count);
  const repeat: MeetingRepeat | null =
    c.end === 'count' ? (Number.isInteger(count) && count >= 2 && count <= SERIES_MAX ? { ...base, count } : null) : isIsoDate(c.until) && c.until > date ? { ...base, until: c.until } : null;
  if (!repeat) return undefined;
  const sent = c.offDays !== 'keep' && meetsOffDays(date, repeat, origin, calendar) ? { ...repeat, offDays: c.offDays } : repeat;
  return seriesDates(date, sent, origin, calendar).length > 1 ? sent : undefined;
}

interface RepeatFieldsProps {
  idPrefix: string;
  /** Titre de la première réunion : s'il porte un numéro, la suite peut le faire avancer. */
  title: string;
  date: string;
  /** Première date de la série que l'on prolonge. */
  origin?: string | null;
  choice: RepeatChoice;
  onChange: (c: RepeatChoice) => void;
  optional?: boolean;
  workdays: Workdays;
}
export function RepeatFields({ idPrefix, title, date, origin, choice, onChange, optional = true, workdays }: RepeatFieldsProps) {
  const dated = isIsoDate(date);
  const chosen = dated ? choice.rhythm : '';
  const { calendar, failed } = workdays;
  const repeat = repeatToSend(choice, date, origin, calendar);
  const dates = repeat ? seriesDates(date, repeat, origin, calendar) : [];
  // Le choix ne se pose que s'il change quelque chose ; il reste affiché une fois fait, même s'il ne laisse aucune réunion à créer.
  const plain = repeatToSend({ ...choice, offDays: 'keep' }, date, origin, calendar);
  const asksOffDays = !!plain && meetsOffDays(date, plain, origin, calendar);
  // « Chaque jour de travail » attend la lecture des jours de travail : ce n'est pas une saisie fautive.
  const waiting = !calendar && RHYTHMS.find((r) => r.key === chosen)?.unit === 'day';
  const set = (patch: Partial<RepeatChoice>) => onChange({ ...choice, ...patch });
  return (
    <div className="form-field" data-repeat-fields>
      <div className="repeat-fields">
        <div>
          <label htmlFor={`${idPrefix}-rhythm`}>Répétition</label>
          <select id={`${idPrefix}-rhythm`} value={chosen} disabled={!dated} onChange={(e) => set({ rhythm: e.target.value, ...(choice.until ? {} : { until: dated ? addDays(date, 90) : '' }) })}>
            {optional && <option value="">Ne se répète pas</option>}
            {dated &&
              RHYTHMS.map((r) => {
                const words = repeatWords(patternDate(date, origin, r.unit, calendar), r);
                return (
                  <option key={r.key} value={r.key}>
                    {words.charAt(0).toUpperCase() + words.slice(1)}
                  </option>
                );
              })}
          </select>
        </div>
        {chosen && (
          <>
            <div>
              <label htmlFor={`${idPrefix}-repeat-end`}>Fin de la série</label>
              <select id={`${idPrefix}-repeat-end`} value={choice.end} onChange={(e) => set({ end: e.target.value as RepeatChoice['end'] })}>
                <option value="count">Après un nombre de réunions</option>
                <option value="until">À une date</option>
              </select>
            </div>
            {choice.end === 'count' ? (
              <div>
                <label htmlFor={`${idPrefix}-count`}>Nombre de réunions</label>
                <input id={`${idPrefix}-count`} type="number" min={2} max={SERIES_MAX} value={choice.count} onChange={(e) => set({ count: e.target.value })} aria-invalid={repeat === undefined && !waiting ? true : undefined} />
              </div>
            ) : (
              <div>
                <label htmlFor={`${idPrefix}-until`}>Dernière date possible</label>
                <input id={`${idPrefix}-until`} type="date" min={date} value={choice.until} onChange={(e) => set({ until: e.target.value })} aria-invalid={repeat === undefined && !waiting ? true : undefined} />
              </div>
            )}
            {asksOffDays && (
              <div>
                <label htmlFor={`${idPrefix}-off-days`}>Si le jour n’est pas travaillé</label>
                <select id={`${idPrefix}-off-days`} value={choice.offDays} onChange={(e) => set({ offDays: e.target.value as RepeatOffDays })}>
                  {OFF_DAYS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}
      </div>
      {chosen && numberInTitle(title) !== null && (
        <label className="checkbox">
          <input type="checkbox" checked={isNumbered(choice, title)} onChange={(e) => set({ numbered: e.target.checked })} />
          Numéroter à la suite : « {numberedTitle(title.trim(), 1)} »
        </label>
      )}
      {chosen && (
        <p className={repeat || (waiting && !failed) ? 'small muted repeat-summary' : 'small before-session-problem'} role={repeat || (waiting && !failed) ? undefined : 'alert'} data-repeat-summary>
          {repeat
            ? `${seriesWords(dates)}.${nonWorkedWords(dates, calendar)}`
            : asksOffDays
              ? 'Toutes les réunions suivantes tombent un jour non travaillé : aucune ne serait créée.'
              : !waiting
                ? `Donnez de 2 à ${SERIES_MAX} réunions, ou une date assez éloignée.`
                : failed
                  ? 'Jours de travail non lus : choisissez un autre rythme, ou réessayez plus tard.'
                  : 'Lecture des jours de travail…'}
        </p>
      )}
    </div>
  );
}
