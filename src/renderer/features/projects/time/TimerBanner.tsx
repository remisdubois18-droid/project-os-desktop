/** Le minuteur en cours, en tête de tout écran (D-562) : ce qu'on chronomètre, depuis quand, et l'arrêter. Rien quand il ne tourne pas. */
import { useEffect, useState } from 'react';
import { minutesText } from '../../../../core/domain/quick-add';
import { elapsedMinutes } from '../../../../core/timesheets/convert';
import { Sign } from '../../../components/icons';
import { Button } from '../../../components/ui';
import { useNavigation } from '../../../shell/navigation';
import type { RunningTimer } from '../../../../core/contracts/api/myday';
import { StopTimerDialog } from './StopTimer';
import { useMyDay } from './my-day-store';
import { blockedWhere } from './timer-words';
import './time.css';

/** Le temps écoulé, relu toutes les vingt secondes. */
function useElapsed(startedAt: string | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, [startedAt]);
  return startedAt ? elapsedMinutes(startedAt, now) : 0;
}

/** Où se trouve l'élément : dans son projet, ou à la corbeille qui permet de le rendre. */
const placeOf = (t: RunningTimer) =>
  t.blocked === 'project-trashed' ? { kind: 'projects' as const } : t.blocked === 'item-trashed' ? { kind: 'project' as const, projectId: t.projectId, tab: 'tab:trash' } : { kind: 'project' as const, projectId: t.projectId, itemId: t.itemId };

export function TimerBanner() {
  const { data } = useMyDay();
  const { navigate } = useNavigation();
  const timer = data?.timer ?? null;
  const minutes = useElapsed(timer?.startedAt ?? null);
  const [stopping, setStopping] = useState(false);
  if (!timer) return null;
  const where = blockedWhere(timer);
  return (
    <>
      <div className="timer-banner" data-testid="timer-banner">
        <Sign kind="timer" />
        <strong role="timer" aria-label={`Temps écoulé : ${minutesText(minutes)}`}>
          {minutesText(minutes)}
        </strong>
        <button type="button" className="link-button" onClick={() => navigate(placeOf(timer))}>
          <span className="ref">{timer.ref}</span> {timer.title}
          {where && ` (${where})`}
        </button>
        <Button size="sm" onClick={() => setStopping(true)}>
          Arrêter
        </Button>
      </div>
      {stopping && <StopTimerDialog timer={timer} onClose={() => setStopping(false)} />}
    </>
  );
}
