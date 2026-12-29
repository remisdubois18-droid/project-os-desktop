/** Temps libre du jour (D-1100) : réunions, ce qui reste de la journée, et la durée de cette journée, au choix de la personne. */
import { useState } from 'react';
import { DAY_MINUTES, type DayLoad } from '../../../core/domain/day-load';
import { minutesText, readMinutes } from '../../../core/domain/quick-add';
import { DAY_SCOPE } from '../../../core/ui/layout';
import { toApiError } from '../../api/client';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { usePrefs } from '../../shell/menu/usePreferences';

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

export function DayLoadLine({ load, length }: { load: DayLoad; length: number }) {
  const [asking, setAsking] = useState(false);
  return (
    <p className="small muted day-load" data-testid="day-load">
      <span className={load.free < 0 ? 'day-load-over' : undefined}>{loadText(load)}</span> sur une{' '}
      <button type="button" className="link-button" title="Changer la durée de votre journée" onClick={() => setAsking(true)}>
        journée de {minutesText(length)}
      </button>
      {asking && <DayLengthDialog length={length} onClose={() => setAsking(false)} />}
    </p>
  );
}

function DayLengthDialog({ length, onClose }: { length: number; onClose: () => void }) {
  const prefs = usePrefs();
  const [text, setText] = useState(minutesText(length));
  const [error, setError] = useState<ReturnType<typeof toApiError> | null>(null);
  const [busy, setBusy] = useState(false);
  const minutes = readMinutes(text);
  const valid = minutes !== null && minutes >= 30;
  const save = async () => {
    if (!valid || !prefs?.canSave || busy) return;
    setBusy(true);
    try {
      if (minutes === DAY_MINUTES) await prefs.reset(DAY_SCOPE);
      else await prefs.save(DAY_SCOPE, { format: 'project-os/ui-day', version: 1, minutes });
      onClose();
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
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <ErrorBanner error={error} />
        <p>Le temps libre est ce qui reste de cette durée, une fois retirés ce que vous avez prévu et vos réunions du jour.</p>
        <FormField label="Temps de travail d’une journée" htmlFor="day-length" required hint="Par exemple 7 h ou 7 h 30." error={valid ? undefined : 'Écrivez une durée de 30 minutes à 24 heures.'}>
          <input id="day-length" type="text" data-autofocus autoComplete="off" value={text} onChange={(e) => setText(e.target.value)} />
        </FormField>
        {prefs?.cannotSaveReason && <p role="status">{prefs.cannotSaveReason}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
