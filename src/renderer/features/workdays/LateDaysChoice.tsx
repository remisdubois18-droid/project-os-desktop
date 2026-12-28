/** « Compter un retard » (D-620) : en jours de travail ou en jours du calendrier, au choix de la personne. Enregistré dès qu'on choisit. */
import { useState } from 'react';
import type { LateUnit } from '../../../core/domain/late-days';
import { LATE_SCOPE } from '../../../core/ui/layout';
import { toApiError, type ApiError } from '../../api/client';
import { ErrorBanner } from '../../components/ui';
import { requestReminderSettings } from '../../shell/menu/reminders-request';
import { usePrefs } from '../../shell/menu/usePreferences';

export const LATE_TITLE = 'Compter un retard';
const CHOICES: readonly { unit: LateUnit; label: string; hint: string }[] = [
  { unit: 'work', label: 'En jours de travail', hint: 'Les week-ends, les jours fériés et les absences ne comptent pas. Exemple : prévu vendredi, 1 jour de travail de retard lundi.' },
  { unit: 'calendar', label: 'En jours du calendrier', hint: 'Tous les jours comptent. Exemple : prévu vendredi, 3 jours de retard lundi.' },
];

export function LateDaysChoice() {
  const prefs = usePrefs();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  if (!prefs) return null;
  const choose = async (unit: LateUnit) => {
    setBusy(true);
    setError(null);
    try {
      await prefs.save(LATE_SCOPE, { format: 'project-os/ui-late', version: 1, unit });
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="workdays-page workdays-team" aria-labelledby="workdays-late-h" data-testid="workdays-late">
      <h2 id="workdays-late-h">{LATE_TITLE}</h2>
      <p className="muted">Ce choix vaut pour vos écrans, vos rappels, vos messages et vos exports. Un élément est en retard dès le lendemain de son échéance, dans les deux cas.</p>
      <fieldset className="workdays-block workdays-late">
        <legend className="sr-only">{LATE_TITLE}</legend>
        {CHOICES.map((c) => (
          <label key={c.unit}>
            {/* `aria-disabled` : le bouton choisi garde le focus pendant l'enregistrement. */}
            <input
              type="radio"
              name="late-unit"
              checked={prefs.lateUnit === c.unit}
              disabled={!prefs.canSave}
              aria-disabled={busy || undefined}
              aria-describedby={`late-${c.unit}`}
              onChange={() => {
                if (!busy) void choose(c.unit);
              }}
            />{' '}
            <span>{c.label}</span>
            <small id={`late-${c.unit}`} className="muted">
              {c.hint}
            </small>
          </label>
        ))}
      </fieldset>
      {/* D-812 : on cherche dans Paramètres quand être prévenu ; le réglage reste dans le panneau « Rappels ». */}
      <p className="muted">
        Pour choisir quand Project OS vous prévient :{' '}
        <button type="button" className="link-button" onClick={() => requestReminderSettings()}>
          Régler les rappels
        </button>
      </p>
      {prefs.cannotSaveReason && <p role="status">{prefs.cannotSaveReason}</p>}
      <ErrorBanner error={error} />
    </section>
  );
}
