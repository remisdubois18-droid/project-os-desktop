/** Le minuteur en cours, en tête de tout écran (D-562) : ce qu'on chronomètre, depuis quand, et l'arrêter. Rien quand il ne tourne pas. */
import { useEffect, useState } from 'react';
import { minutesText } from '../../../../core/domain/quick-add';
import { elapsedMinutes } from '../../../../core/timesheets/convert';
import { toApiError } from '../../../api/client';
import { localDay } from '../../../../core/domain/day-plan';
import { Sign } from '../../../components/icons';
import { useToast } from '../../../components/toast';
import { Button } from '../../../components/ui';
import { useNavigation } from '../../../shell/navigation';
import { TimeDialog } from './TimeDialog';
import { useMyDay, writeMyDay } from './my-day-store';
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

export function TimerBanner() {
  const { data } = useMyDay();
  const { navigate } = useNavigation();
  const toast = useToast();
  const timer = data?.timer ?? null;
  const minutes = useElapsed(timer?.startedAt ?? null);
  // Durée figée à l'ouverture : elle ne change pas sous les yeux de la personne.
  const [stopping, setStopping] = useState<number | null>(null);
  if (!timer) return null;
  const clear = () =>
    writeMyDay('myday.clearTimer', { itemId: timer.itemId })
      .then(() => setStopping(null))
      .catch((e: unknown) => toast.error('Le minuteur n’a pas pu s’arrêter', [toApiError(e).message]));
  return (
    <>
      <div className="timer-banner" data-testid="timer-banner">
        <Sign kind="timer" />
        <strong role="timer" aria-label={`Temps écoulé : ${minutesText(minutes)}`}>
          {minutesText(minutes)}
        </strong>
        <button type="button" className="link-button" onClick={() => navigate({ kind: 'project', projectId: timer.projectId, itemId: timer.itemId })}>
          <span className="ref">{timer.ref}</span> {timer.title}
        </button>
        <Button size="sm" onClick={() => setStopping(elapsedMinutes(timer.startedAt, Date.now()))}>
          Arrêter
        </Button>
      </div>
      {stopping !== null && <TimeDialog target={timer} minutes={stopping} day={localDay(timer.startedAt)} timer onSaved={() => setStopping(null)} onDrop={() => void clear()} onClose={() => setStopping(null)} />}
    </>
  );
}
