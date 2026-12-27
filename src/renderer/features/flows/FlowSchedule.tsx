/** Rythme d'un automatisme à heure fixe (D-705) : les jours de la semaine ou le jour du mois, puis l'heure. */
import type { FlowRhythm, FlowTrigger } from '../../../core/contracts/api/flows';
import { monthDayText, WEEKDAYS } from '../../../core/domain/flow-times';
import { Pick } from './Pick';

type Schedule = Extract<FlowTrigger, { kind: 'schedule' }>;

const UNITS = [{ key: 'week', label: 'chaque semaine' }, { key: 'month', label: 'chaque mois' }];
const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => ({ key: String(i + 1), label: monthDayText(i + 1) }));
const START: Record<FlowRhythm['unit'], FlowRhythm> = { week: { unit: 'week', days: [0] }, month: { unit: 'month', day: 1 } };
const SCOPES = [{ key: 'once', label: 'une seule fois, pour tout le projet' }, { key: 'each', label: 'pour chaque élément encore ouvert' }];

export function FlowSchedule({ when, onChange }: { when: Schedule; onChange(when: Schedule): void }) {
  const { every } = when;
  return (
    <>
      <Pick label="Rythme" value={every.unit} options={UNITS} onChange={(u) => onChange({ ...when, every: START[u as FlowRhythm['unit']] })} />
      {every.unit === 'week' ? (
        <fieldset className="flow-weekdays">
          <legend className="sr-only">Jours de la semaine</legend>
          {WEEKDAYS.map((word, d) => (
            <label key={word} className="checkbox">
              <input type="checkbox" checked={every.days.includes(d)} onChange={(e) => onChange({ ...when, every: { unit: 'week', days: e.target.checked ? [...every.days, d].sort((a, b) => a - b) : every.days.filter((x) => x !== d) } })} />
              {word}
            </label>
          ))}
        </fieldset>
      ) : (
        <Pick label="Jour du mois" value={String(every.day)} options={MONTH_DAYS} onChange={(day) => onChange({ ...when, every: { unit: 'month', day: Number(day) } })} />
      )}
      <span className="flow-inline">
        <span>à</span>
        <input type="time" aria-label="Heure" value={when.at} onChange={(e) => onChange({ ...when, at: e.target.value })} />
      </span>
      <Pick label="Une fois, ou pour chaque élément" value={when.each ? 'each' : 'once'} options={SCOPES} onChange={(k) => onChange({ ...when, each: k === 'each' })} />
    </>
  );
}
