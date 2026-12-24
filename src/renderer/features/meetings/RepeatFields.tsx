/** Répétition d'une réunion (D-566) : quand, jusqu'à quand, et ce que cela donne en mots avant de créer quoi que ce soit. */
import type { MeetingRepeat, RepeatUnit } from '../../../core/contracts/api/meetings';
import { addDays, isIsoDate } from '../../../core/domain/dates';
import { patternDate, repeatWords, SERIES_MAX, seriesDates, seriesWords } from '../../../core/meetings/recurrence';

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
}
export const NO_REPEAT: RepeatChoice = { rhythm: '', end: 'count', count: '6', until: '' };

/** Répétition à envoyer : `null` sans répétition, `undefined` si la saisie n'est pas complète. */
export function repeatToSend(c: RepeatChoice, date: string, origin?: string | null): MeetingRepeat | null | undefined {
  // Sans date, rien ne se répète encore : la réunion se planifie seule, ou la date manquante bloque déjà la fenêtre.
  if (!c.rhythm || !isIsoDate(date)) return null;
  const r = RHYTHMS.find((x) => x.key === c.rhythm);
  if (!r) return undefined;
  const base = { unit: r.unit, interval: r.interval };
  const count = Number(c.count);
  const repeat: MeetingRepeat | null =
    c.end === 'count' ? (Number.isInteger(count) && count >= 2 && count <= SERIES_MAX ? { ...base, count } : null) : isIsoDate(c.until) && c.until > date ? { ...base, until: c.until } : null;
  return repeat && seriesDates(date, repeat, origin).length > 1 ? repeat : undefined;
}

export function RepeatFields({ idPrefix, date, origin, choice, onChange, optional = true }: { idPrefix: string; date: string; /** Première date de la série que l'on prolonge. */ origin?: string | null; choice: RepeatChoice; onChange: (c: RepeatChoice) => void; optional?: boolean }) {
  const dated = isIsoDate(date);
  const chosen = dated ? choice.rhythm : '';
  const repeat = repeatToSend(choice, date, origin);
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
                const words = repeatWords(patternDate(date, origin, r.unit), r);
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
              <label htmlFor={`${idPrefix}-end`}>Fin de la série</label>
              <select id={`${idPrefix}-end`} value={choice.end} onChange={(e) => set({ end: e.target.value as RepeatChoice['end'] })}>
                <option value="count">Après un nombre de réunions</option>
                <option value="until">À une date</option>
              </select>
            </div>
            {choice.end === 'count' ? (
              <div>
                <label htmlFor={`${idPrefix}-count`}>Nombre de réunions</label>
                <input id={`${idPrefix}-count`} type="number" min={2} max={SERIES_MAX} value={choice.count} onChange={(e) => set({ count: e.target.value })} aria-invalid={repeat === undefined ? true : undefined} />
              </div>
            ) : (
              <div>
                <label htmlFor={`${idPrefix}-until`}>Dernière date possible</label>
                <input id={`${idPrefix}-until`} type="date" min={date} value={choice.until} onChange={(e) => set({ until: e.target.value })} aria-invalid={repeat === undefined ? true : undefined} />
              </div>
            )}
          </>
        )}
      </div>
      {chosen && (
        <p className={repeat ? 'small muted repeat-summary' : 'small before-session-problem'} role={repeat ? undefined : 'alert'} data-repeat-summary>
          {repeat ? `${seriesWords(seriesDates(date, repeat, origin))}.` : `Donnez de 2 à ${SERIES_MAX} réunions, ou une date assez éloignée.`}
        </p>
      )}
    </div>
  );
}
