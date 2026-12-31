/** Fenêtres de « Ma journée » (D-563) : choisir un jour, modifier une tâche personnelle. */
import { useState } from 'react';
import { DAY_END, minuteOf } from '../../../core/domain/day-hours';
import type { OwnTask } from '../../../core/contracts/api/myday';
import { addDays, isIsoDate } from '../../../core/domain/dates';
import { minutesText, readMinutes } from '../../../core/domain/quick-add';
import { repeatChoices, repeatText } from '../../../core/domain/quick-repeat';
import { toApiError } from '../../api/client';
import { dayInWords } from '../../components/dates';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { writeMyDay } from '../projects/time/my-day-store';
import type { HourAndLength } from './use-day-place';

/** Lundi de la semaine suivante. */
export const nextMonday = (today: string): string => addDays(today, ((8 - new Date(`${today}T00:00:00Z`).getUTCDay()) % 7) || 7);

/** Premier jour de travail après `today` ; demain quand les jours de travail ne sont pas lus. */
export function nextWorkday(today: string, off: readonly string[] = []): string {
  let day = addDays(today, 1);
  while (off.includes(day)) day = addDays(day, 1);
  return day;
}

/** « Demain », ou « Prochain jour de travail » quand demain est chômé ; lundi et la semaine suivante, sans deux fois le même jour (D-1513). */
export function dayChoices(today: string, off: readonly string[] = []): { label: string; day: string }[] {
  const next = nextWorkday(today, off);
  const all = [
    { label: next === addDays(today, 1) ? 'Demain' : 'Prochain jour de travail', day: next },
    { label: 'Lundi prochain', day: nextMonday(today) },
    { label: 'Dans une semaine', day: addDays(today, 7) },
  ];
  return all.filter((c, i) => all.findIndex((o) => o.day === c.day) === i);
}

/** « vendredi 1 janvier 2027, jour non travaillé ». */
export const dayHint = (day: string, off: readonly string[] = []): string => `${dayInWords(day)}${off.includes(day) ? ', jour non travaillé' : ''}`;

export function DayDialog({ title, subject, from, off, confirm, onPick, onClose }: { title: string; subject: string; /** Premier jour permis. */ from: string; /** Jours non travaillés à venir (`MyWork.offAhead`). */ off?: readonly string[] | undefined; confirm: string; onPick: (day: string) => void; onClose: () => void }) {
  const [day, setDay] = useState(() => nextWorkday(from, off));
  const valid = isIsoDate(day) && day >= from;
  const pick = () => {
    if (!valid) return;
    onPick(day);
    onClose();
  };
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!valid} onClick={pick}>
            {confirm}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          pick();
        }}
      >
        <p>{subject}</p>
        <div className="day-dialog-choices">
          {dayChoices(from, off).map(({ label, day: d }) => (
            <Button key={label} size="sm" aria-pressed={day === d} onClick={() => setDay(d)}>
              {label}
            </Button>
          ))}
        </div>
        <FormField label="Jour" htmlFor="day-dialog-day" required hint={valid ? dayHint(day, off) : undefined} error={valid ? undefined : 'Choisissez un jour à partir d’aujourd’hui.'}>
          <input id="day-dialog-day" type="date" data-autofocus min={from} value={day} onChange={(e) => setDay(e.target.value)} />
        </FormField>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

/** « Choisir l'heure » (D-1391) : le même geste que glisser une ligne sur les heures, au clavier et depuis la liste. */
export function HourDialog({ subject, at, onPick, onClose }: { subject: string; at: HourAndLength; onPick: (to: HourAndLength) => void; onClose: () => void }) {
  const [start, setStart] = useState(at.start ?? '');
  const [length, setLength] = useState(at.minutes === null ? '' : minutesText(at.minutes));
  const minutes = length.trim() === '' ? null : readMinutes(length);
  const readable = length.trim() === '' || minutes !== null;
  const tooLong = start !== '' && minutes !== null && minuteOf(start) + minutes > DAY_END;
  const valid = start !== '' && readable && !tooLong;
  const pick = (to: HourAndLength) => {
    onPick(to);
    onClose();
  };
  const save = () => {
    if (valid) pick({ start, minutes });
  };
  return (
    <Modal
      title="Quelle heure ?"
      onClose={onClose}
      footer={
        <>
          {at.start !== null && <Button onClick={() => pick({ start: null, minutes: at.minutes })}>Retirer l’heure</Button>}
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!valid} onClick={save}>
            Placer à cette heure
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <p>{subject}</p>
        <FormField label="Heure" htmlFor="hour-dialog-start" required>
          <input id="hour-dialog-start" type="time" data-autofocus value={start} onChange={(e) => setStart(e.target.value)} />
        </FormField>
        <FormField label="Durée prévue" htmlFor="hour-dialog-length" hint="Par exemple 45 min ou 1 h 30. Vide : durée inconnue." error={!readable ? 'Écrivez par exemple 45 min ou 1 h 30.' : tooLong ? 'La tâche finirait après minuit.' : undefined}>
          <input id="hour-dialog-length" type="text" autoComplete="off" value={length} onChange={(e) => setLength(e.target.value)} />
        </FormField>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

export function OwnTaskDialog({ task, onClose }: { task: OwnTask; onClose: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [dueOn, setDueOn] = useState(task.dueOn ?? '');
  const [high, setHigh] = useState(task.high);
  const [repeat, setRepeat] = useState(task.repeat ? repeatText(task.repeat) : '');
  // Sans échéance, rien ne se répète.
  const dated = isIsoDate(dueOn);
  const choices = dated ? repeatChoices(dueOn, task.repeat) : [];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ReturnType<typeof toApiError> | null>(null);
  const save = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      await writeMyDay('myday.updateTask', { id: task.id, title: title.trim(), dueOn: dueOn || null, high, repeat: choices.find((c) => c.key === repeat)?.rule ?? null });
      onClose();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Tâche personnelle"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !title.trim()} onClick={() => void save()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <ErrorBanner error={error} />
        <FormField label="Titre" htmlFor="own-task-title" required>
          <input id="own-task-title" type="text" maxLength={500} data-autofocus value={title} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        <FormField label="Échéance" htmlFor="own-task-due">
          <input id="own-task-due" type="date" value={dueOn} onChange={(e) => setDueOn(e.target.value)} />
        </FormField>
        <FormField label="Répétition" htmlFor="own-task-repeat" hint={dated ? 'Une fois terminée, la tâche revient à la date suivante.' : 'Choisissez d’abord une échéance.'}>
          <select id="own-task-repeat" disabled={!dated} value={choices.some((c) => c.key === repeat) ? repeat : ''} onChange={(e) => setRepeat(e.target.value)}>
            <option value="">Ne se répète pas</option>
            {choices.map((c) => (
              <option key={c.key} value={c.key}>
                {c.key.charAt(0).toUpperCase() + c.key.slice(1)}
              </option>
            ))}
          </select>
        </FormField>
        <label className="checkbox">
          <input type="checkbox" checked={high} onChange={(e) => setHigh(e.target.checked)} /> Priorité haute
        </label>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
