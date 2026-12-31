/** Temps libre du jour (D-1100) : réunions, ce qui reste de la journée, et la durée de cette journée, au choix de la personne. */
import { useRef, useState } from 'react';
import { workHours } from '../../../core/domain/day-hours';
import type { DayLoad } from '../../../core/domain/day-load';
import { clockText, minutesText, readMinutes } from '../../../core/domain/quick-add';
import { dayDocument, DAY_SCOPE, type DayPrefs } from '../../../core/ui/layout';
import { toApiError } from '../../api/client';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { requestReminderSettings } from '../../shell/menu/reminders-request';
import { usePrefs, type Preferences } from '../../shell/menu/usePreferences';

/** « 2 h de réunion · 1 h 30 libres ». */
export function loadText(l: DayLoad): string {
  return [
    l.meetings > 0 ? `${minutesText(l.meetings)} de réunion` : null,
    l.untimed > 0 ? `${plural(l.untimed, 'réunion', 'réunions')} sans heure` : null,
    l.free < 0 ? `${minutesText(-l.free)} de trop` : l.free === 0 ? 'plus de temps libre' : `encore ${minutesText(l.free)} de libre`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Garde la journée choisie ; revenue au départ, elle ne laisse rien d'écrit. */
export async function saveDay(prefs: Preferences, day: DayPrefs): Promise<void> {
  const doc = dayDocument(day);
  await (doc ? prefs.save(DAY_SCOPE, doc) : prefs.reset(DAY_SCOPE));
}

export function DayLoadLine({ load, length, onLength }: { load: DayLoad; length: number; onLength: () => void }) {
  return (
    <p className="small muted day-load" data-testid="day-load">
      <span className={load.free < 0 ? 'day-load-over' : undefined}>{loadText(load)}</span> sur une{' '}
      <button type="button" className="link-button" title="Changer la durée de votre journée" onClick={onLength}>
        journée de {minutesText(length)}
      </button>
    </p>
  );
}

/** Heure de fin écrite dans un champ : minuit se dit 23:59. */
const fieldTime = (minute: number): string => clockText(Math.min(minute, 24 * 60 - 1));

export function DayLengthDialog({ day, onClose }: { day: DayPrefs; onClose: () => void }) {
  const prefs = usePrefs();
  const [text, setText] = useState(minutesText(day.minutes));
  const known = workHours(day.hours, day.minutes);
  const [hours, setHours] = useState({ from: fieldTime(known.from), to: fieldTime(known.to) });
  // Heures jamais écrites : elles suivent la durée, et rien n'est gardé à leur place.
  const [chosen, setChosen] = useState(!!day.hours);
  const [error, setError] = useState<ReturnType<typeof toApiError> | null>(null);
  const [busy, setBusy] = useState(false);
  const minutes = readMinutes(text);
  const sized = minutes !== null && minutes >= 30;
  const shown = chosen || !sized ? hours : { from: fieldTime(workHours(undefined, minutes).from), to: fieldTime(workHours(undefined, minutes).to) };
  const ordered = shown.from !== '' && shown.to !== '' && shown.from < shown.to;
  const valid = sized && ordered;
  const change = (next: Partial<typeof hours>) => {
    setChosen(true);
    setHours({ ...shown, ...next });
  };
  const typed = useRef(false);
  const save = async (then?: () => void) => {
    if (!valid || !prefs?.canSave || busy) return;
    setBusy(true);
    try {
      await saveDay(prefs, { ...prefs.day, minutes, hours: chosen ? hours : undefined });
      onClose();
      then?.();
    } catch (e) {
      setError(toApiError(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Votre journée"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!valid || !prefs?.canSave || busy} onClick={() => void save()}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form
        onChange={() => (typed.current = true)}
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <ErrorBanner error={error} />
        <p>Le temps libre est ce qui reste de cette durée, une fois retirés ce que vous avez prévu et vos réunions du jour.</p>
        <FormField label="Temps de travail d’une journée" htmlFor="day-length" required hint="Par exemple 7 h ou 7 h 30." error={sized ? undefined : 'Écrivez une durée de 30 minutes à 24 heures.'}>
          <input id="day-length" type="text" data-autofocus autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
        </FormField>
        <div className="day-dialog-hours">
          <FormField label="Début de votre journée" htmlFor="day-from">
            <input id="day-from" type="time" value={shown.from} onChange={(e) => change({ from: e.target.value })} />
          </FormField>
          <FormField label="Fin de votre journée" htmlFor="day-to" error={ordered ? undefined : 'La fin vient après le début.'}>
            <input id="day-to" type="time" value={shown.to} onChange={(e) => change({ to: e.target.value })} />
          </FormField>
        </div>
        <p className="muted small">
          Le début et la fin servent à l’affichage « Heures ». Pour être prévenu à l’heure d’une tâche :{' '}
          <button
            type="button"
            className="link-button"
            onClick={() => {
              // Ce qui vient d'être changé ici est enregistré d'abord, jamais perdu en silence.
              if (typed.current && prefs?.canSave) return void save(requestReminderSettings);
              onClose();
              requestReminderSettings();
            }}
          >
            Régler les rappels
          </button>
        </p>
        {prefs?.cannotSaveReason && <p role="status">{prefs.cannotSaveReason}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
