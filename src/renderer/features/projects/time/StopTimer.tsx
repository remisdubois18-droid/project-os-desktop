/**
 * Arrêter le minuteur en cours (D-562) : la même fenêtre depuis le bandeau et depuis toute question qui supprime son élément ou arrête son
 * projet. Son temps s'enregistre, ou la personne y renonce ; il ne s'efface jamais sans elle.
 */
import { useRef, useState } from 'react';
import type { RunningTimer } from '../../../../core/contracts/api/myday';
import { localDay } from '../../../../core/domain/day-plan';
import { elapsedMinutes } from '../../../../core/timesheets/convert';
import { call, toApiError } from '../../../api/client';
import { ConfirmDialog } from '../../../components/confirm-dialog';
import { useFocusBack } from '../../../components/focus-back';
import { useToast } from '../../../components/toast';
import { Button } from '../../../components/ui';
import { TimeDialog } from './TimeDialog';
import { useMyDay, writeMyDay } from './my-day-store';
import { blockedStopText, timerBefore, type TimerScope } from './timer-words';

export function StopTimerDialog({ timer, onClose }: { timer: RunningTimer; onClose: () => void }) {
  const toast = useToast();
  // Durée figée à l'ouverture : elle ne change pas sous les yeux de la personne.
  const [now] = useState(() => Date.now());
  const drop = () =>
    void writeMyDay('myday.clearTimer', { itemId: timer.itemId })
      .then(onClose)
      .catch((e: unknown) => toast.error('Le minuteur n’a pas pu s’arrêter', [toApiError(e).message]));
  return timer.blocked ? (
    <ConfirmDialog request={{ title: 'Arrêter le minuteur ?', message: blockedStopText(timer, timer.blocked, now), confirmLabel: 'Arrêter sans enregistrer', cancelLabel: 'Laisser tourner' }} onConfirm={drop} onCancel={onClose} />
  ) : (
    <TimeDialog target={timer} minutes={elapsedMinutes(timer.startedAt, now)} day={localDay(timer.startedAt)} timer onSaved={onClose} onDrop={drop} onClose={onClose} />
  );
}

/** À poser dans la fenêtre d'une question (hors de tout formulaire) : le minuteur que le geste atteint, et l'enregistrer d'abord. */
export function TimerNotice({ scope, once }: { scope: TimerScope; once?: string }) {
  const timer = useMyDay().data?.timer ?? null;
  const [now] = useState(() => Date.now());
  const text = timerBefore(timer, scope, now, once);
  return timer && text ? <Notice timer={timer} text={text} /> : null;
}

function Notice({ timer, text }: { timer: RunningTimer; text: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [stopping, setStopping] = useState(false);
  useFocusBack(box);
  return (
    <div className="banner banner-warning small" role="note" ref={box} data-testid="timer-notice">
      <p>{text}</p>
      {!timer.blocked && (
        <Button size="sm" onClick={() => setStopping(true)}>
          Enregistrer le temps d’abord…
        </Button>
      )}
      {stopping && <StopTimerDialog timer={timer} onClose={() => setStopping(false)} />}
    </div>
  );
}

/** La même phrase pour une question posée hors de l'écran (`askConfirm`), à ajouter à son message ; vide : rien à dire. */
export async function timerWarning(scope: TimerScope, once?: string): Promise<string> {
  const timer = await call('myday.get', undefined).then((d) => d.timer, () => null);
  const text = timerBefore(timer, scope, Date.now(), once);
  if (!text) return '';
  return `\n\n${text}${once === undefined ? '' : ' Pour le garder, arrêtez d’abord le minuteur, en haut de l’écran.'}`;
}
