/** Étapes de déroulé du jour dans « Mon travail » (D-819) : l'heure, l'étape, l'opération. Rien sans étape. */
import { useState } from 'react';
import type { UpcomingStep } from '../../../core/runsheets/upcoming';
import { stepHour, stepMeta } from '../../components/runsheet-steps';
import { Button } from '../../components/ui';

/** Étapes montrées avant « Voir les N étapes » : la journée reste sous les yeux. */
const SHOWN = 8;

export function TodaySteps({ steps, today, everyone, onOpen }: { steps: readonly UpcomingStep[]; today: string; everyone: boolean; onOpen: (s: UpcomingStep) => void }) {
  const [whole, setWhole] = useState(false);
  if (steps.length === 0) return null;
  const limit = whole ? steps.length : SHOWN;
  return (
    <section className="my-work-today my-work-steps" aria-labelledby="my-work-steps-title" data-testid="my-work-steps">
      <h2 id="my-work-steps-title">
        {everyone ? 'Étapes de déroulé du jour' : 'Vos étapes de déroulé du jour'}
        <span className="cockpit-count">{steps.length}</span>
      </h2>
      <ul className="cockpit-list">
        {steps.slice(0, limit).map((s) => (
          <li key={s.stepId} className="cockpit-entry" data-step={s.stepId}>
            <button type="button" className="link-button" onClick={() => onOpen(s)}>
              <strong className="my-work-hour">{stepHour(s, today)}</strong> {s.title}
            </button>
            <span className="small muted my-work-meta">{stepMeta(s, everyone)}</span>
          </li>
        ))}
        {steps.length > limit && (
          <li className="cockpit-entry">
            <Button variant="ghost" size="sm" onClick={() => setWhole(true)}>
              Voir les {steps.length} étapes
            </Button>
          </li>
        )}
      </ul>
    </section>
  );
}
