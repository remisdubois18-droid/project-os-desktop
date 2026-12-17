/**
 * Bascule « Frise | Gantt » d'une vue Planning (BAO-3, UC-16 ; proposition retenue pour avancer, question 1 de la fiche). La frise reste la vue par
 * défaut et est rendue **telle quelle** (`TimelineView`, inchangée). Le choix est gardé pour la session de l'application, par projet et par vue, dans un
 * petit état propre à ce dossier : jamais écrit, jamais envoyé.
 */
import { lazy, Suspense, useState } from 'react';
import type { ViewDef } from '../../../../core/contracts/method';
import { Spinner } from '../../../components/ui';
import type { ProjectContext } from '../../types';
import { TimelineView } from '../views/TimelineView';
import { SWITCH_GANTT, SWITCH_LABEL, SWITCH_TIMELINE } from './gantt-messages';
import { planningMode, rememberPlanningMode, type PlanningMode } from './planning-mode';
import { PlanningSideSlot } from './planning-side-slot';
import './gantt-switch.css';
import './gantt-switch-col.css';

const GanttView = lazy(() => import('./GanttView').then((m) => ({ default: m.GanttView })));

/** La clé (projet et vue) remet l'état à zéro quand la page passe à un autre Planning : le choix relu est celui de ce projet et de cette vue. */
export function PlanningSwitch({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  return <PlanningSwitchFor key={`${ctx.project.id}\u0000${view.key}`} view={view} ctx={ctx} />;
}

function PlanningSwitchFor({ view, ctx }: { view: ViewDef; ctx: ProjectContext }) {
  const [mode, setMode] = useState<PlanningMode>(() => planningMode(ctx.project.id, view.key));
  const choose = (next: PlanningMode) => {
    rememberPlanningMode(ctx.project.id, view.key, next);
    setMode(next);
  };
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <>
      <div className="gantt-switch-col">
        <div className="gantt-switch" role="radiogroup" aria-label={SWITCH_LABEL} data-testid="planning-switch">
          {(['timeline', 'gantt'] as const).map((m) => (
            <label key={m} className={`gantt-switch-option${mode === m ? ' is-checked' : ''}`}>
              <input type="radio" name={`planning-mode-${view.key}`} checked={mode === m} onChange={() => choose(m)} />
              <span>{m === 'timeline' ? SWITCH_TIMELINE : SWITCH_GANTT}</span>
            </label>
          ))}
        </div>
        {mode === 'gantt' && <div ref={setSlot} className="gantt-switch-slot" />}
      </div>
      {mode === 'timeline' ? (
        <TimelineView view={view} ctx={ctx} />
      ) : (
        <PlanningSideSlot.Provider value={slot}>
          <Suspense fallback={<Spinner />}>
            <GanttView view={view} ctx={ctx} />
          </Suspense>
        </PlanningSideSlot.Provider>
      )}
    </>
  );
}
