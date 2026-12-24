/**
 * Réglage d'une cadence (UC-16, D-564) : « tous les N jours, semaines, mois, années », les jours de la semaine choisis, ou un rang dans le mois
 * (« le 2e mardi »). Commun aux cartes (`DueRepeatSection`) et aux actions (`StatusRepeatSection`). La date suivante se lit avant d'enregistrer.
 */
import { useEffect, useState } from 'react';
import type { DueRepeatRecord } from '../../../core/contracts/api/automations';
import {
  advanceDates, dayOfMonth, nthCode, nthOf, nthOfDate, repeatModeOf, REPEAT_EVERY_MAX, REPEAT_UNITS, validateRule, weekdayMask, weekdayOf, weekdaysOf, type NthWeekday, type RepeatRule, type RepeatUnit,
} from '../../../core/domain/automation-dates';
import { toIsoDate } from '../../../core/domain/dates';
import { formatDayOf } from '../../components/dates';
import { DUE_EVERY, DUE_UNIT_LABEL, NTH_WORDS, WEEKDAY_WORDS } from './views/automation-due-messages';

export interface Cadence {
  unit: RepeatUnit;
  /** Saisie brute : la phrase des nombres est dite, jamais « 1 » enregistré à la place. */
  every: string;
  everyValid: boolean;
  /** Jours choisis (0 lundi … 6 dimanche). */
  days: number;
  nth: NthWeekday;
  /** Règle à enregistrer, ou la phrase qui dit ce qui manque. */
  rule: { ok: true; value: RepeatRule } | { ok: false; message: string };
  /** Différente de la répétition enregistrée. */
  changed: boolean;
  set: (next: Partial<Pick<Cadence, 'unit' | 'every' | 'days' | 'nth'>>) => void;
}

/** Cadence en cours de réglage ; elle suit la répétition enregistrée quand celle-ci change. */
export function useCadence(repeat: DueRepeatRecord | null, due: string | null): Cadence {
  const [typed, setTyped] = useState<Partial<Pick<Cadence, 'unit' | 'every' | 'days' | 'nth'>>>({});
  useEffect(() => setTyped({}), [repeat?.series, repeat?.unit, repeat?.every, repeat?.anchorDay]);
  const unit = typed.unit ?? repeat?.unit ?? 'month';
  const every = typed.every ?? String(repeat?.every ?? 1);
  // Sans choix encore fait : le jour de l'échéance.
  const days = typed.days ?? (repeat?.unit === 'weekdays' ? repeat.anchorDay : due ? weekdayMask([weekdayOf(due)]) : 1);
  const nth = typed.nth ?? (repeat?.unit === 'monthday' ? nthOf(repeat.anchorDay) : null) ?? (due ? nthOfDate(due) : { nth: 1, weekday: 0 });
  const everyNumber = every.trim() === '' ? NaN : Number(every);
  const everyValid = Number.isInteger(everyNumber) && everyNumber >= 1 && everyNumber <= REPEAT_EVERY_MAX;
  const rule = validateRule({ unit, every: everyNumber, anchorDay: unit === 'weekdays' ? days : unit === 'monthday' ? nthCode(nth) : (dayOfMonth(due) ?? 1) });
  const ownAnchor = unit === 'weekdays' || unit === 'monthday';
  const changed = repeat === null || unit !== repeat.unit || everyNumber !== repeat.every || (ownAnchor && rule.ok && rule.value.anchorDay !== repeat.anchorDay);
  return { unit, every, everyValid, days, nth, rule, changed, set: (next) => setTyped((t) => ({ ...t, ...next })) };
}

/**
 * Échéance suivante à montrer. Répétition enregistrée et non modifiée : le jour du mois gardé (le 31) compte, pas celui d'un mois plus court.
 * En retard, la suite saute au présent. `null` en jours de travail : elle dépend du calendrier de la personne.
 */
export const dueAfter = (rule: RepeatRule, saved: DueRepeatRecord | null, due: string | null, today: string): string | null =>
  advanceDates(saved ? { ...rule, anchorDay: saved.anchorDay } : rule, due, null, today)?.due ?? null;

export function CadenceFields({ cadence: c, repeat, due, testPrefix }: { cadence: Cadence; repeat: DueRepeatRecord | null; due: string | null; testPrefix: string }) {
  // Une répétition réglée garde sa façon de compter : l'autre se choisit par « Changer la façon de compter… ».
  const units = repeat ? REPEAT_UNITS.filter((u) => repeatModeOf(u) === repeatModeOf(repeat.unit)) : [...REPEAT_UNITS];
  const next = c.rule.ok ? dueAfter(c.rule.value, c.changed ? null : repeat, due, toIsoDate(new Date())) : null;
  return (
    <>
      <label>
        <span>{DUE_EVERY}</span>
        <input type="number" min={1} max={REPEAT_EVERY_MAX} value={c.every} onChange={(e) => c.set({ every: e.target.value })} aria-invalid={!c.everyValid} data-testid={`${testPrefix}-every`} />
      </label>
      <label>
        <span className="sr-only">Période</span>
        <select value={c.unit} onChange={(e) => c.set({ unit: e.target.value as RepeatUnit })} data-testid={`${testPrefix}-unit`}>
          {units.map((u) => (
            <option key={u} value={u}>
              {DUE_UNIT_LABEL[u]}
            </option>
          ))}
        </select>
      </label>
      {c.unit === 'weekdays' && (
        <fieldset className="cadence-days" data-testid={`${testPrefix}-days`}>
          <legend className="sr-only">Jours de la semaine</legend>
          {WEEKDAY_WORDS.map((word, d) => (
            <label key={word} title={word}>
              <input type="checkbox" aria-label={word} checked={(c.days & (1 << d)) !== 0} onChange={(e) => c.set({ days: weekdayMask(e.target.checked ? [...weekdaysOf(c.days), d] : weekdaysOf(c.days).filter((x) => x !== d)) })} />
              <span aria-hidden="true">{word.slice(0, 3)}</span>
            </label>
          ))}
        </fieldset>
      )}
      {c.unit === 'monthday' && (
        <>
          <label>
            <span>le</span>
            <select aria-label="Rang dans le mois" value={c.nth.nth} onChange={(e) => c.set({ nth: { ...c.nth, nth: Number(e.target.value) } })} data-testid={`${testPrefix}-nth`}>
              {NTH_WORDS.map((word, i) => (
                <option key={word} value={i + 1}>
                  {word}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Jour de la semaine</span>
            <select value={c.nth.weekday} onChange={(e) => c.set({ nth: { ...c.nth, weekday: Number(e.target.value) } })} data-testid={`${testPrefix}-weekday`}>
              {WEEKDAY_WORDS.map((word, d) => (
                <option key={word} value={d}>
                  {word}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {!c.rule.ok && c.everyValid ? (
        <p className="small error automation-steps-line" role="alert">
          {c.rule.message}
        </p>
      ) : next !== null ? (
        <p className="small muted automation-steps-line" data-testid={`${testPrefix}-next`}>
          Échéance suivante : {formatDayOf(next)}.
        </p>
      ) : null}
    </>
  );
}
