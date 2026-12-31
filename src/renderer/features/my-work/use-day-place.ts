/**
 * Poser une ligne du plan à son heure (D-1391, UC-16) : l'écriture, ce qui se montre en attendant, et « Annuler ». La souris, les flèches et la
 * fenêtre « Choisir l'heure » passent toutes par ici. Une suite de flèches rapides ne fait qu'une écriture, donc qu'une annulation.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DayPlace, MyDay } from '../../../core/contracts/api/myday';
import { spanText } from '../../../core/domain/day-hours';
import type { DayLine } from '../../../core/domain/day-plan';
import { toApiError } from '../../api/client';
import { useToast } from '../../components/toast';
import { afterRefusal, lastGestures, useUndoOwner, type UndoOutcome } from '../../components/undo/last-gestures';
import { writeMyDay } from '../projects/time/my-day-store';

export interface HourAndLength {
  start: string | null;
  minutes: number | null;
}
/** Les flèches se suivent plus vite que cela ; au-delà, la place est gardée. */
const PAUSE_MS = 500;

export interface DayPlacing {
  /** Heure et durée à montrer : la place voulue tant qu'elle n'est pas relue. */
  shown: (l: DayLine) => HourAndLength;
  /** `soon` : une flèche ; l'écriture attend la fin de la suite. */
  place: (l: DayLine, to: HourAndLength, soon?: boolean) => void;
}

export function useDayPlace(day: MyDay, today: string): DayPlacing {
  const toast = useToast();
  const owner = useUndoOwner();
  const [waiting, setWaiting] = useState<ReadonlyMap<string, HourAndLength>>(new Map());
  const soon = useRef(new Map<string, { run: () => void; timer: number }>());
  /** Écritures en cours, l'une après l'autre ; place connue d'une ligne depuis sa dernière écriture. */
  const busy = useRef(new Map<string, number>());
  const known = useRef(new Map<string, DayPlace>());
  const turn = useRef<Promise<void>>(Promise.resolve());
  /** La dernière écriture a laissé de quoi l'annuler. */
  const kept = useRef(false);

  const release = useCallback((left: (id: string) => boolean) => {
    setWaiting((w) => ([...w.keys()].every(left) ? w : new Map([...w].filter(([id]) => left(id)))));
  }, []);
  const held = (id: string) => soon.current.has(id) || busy.current.has(id);
  // Relu : ce qui est écrit se lit désormais dans le plan même.
  useEffect(() => {
    for (const id of known.current.keys()) if (!held(id)) known.current.delete(id);
    release(held);
  }, [day, release]);
  useEffect(() => {
    const left = soon.current;
    return () => {
      for (const { run, timer } of left.values()) {
        window.clearTimeout(timer);
        run();
      }
      left.clear();
    };
  }, []);
  // Ctrl + Z juste après une flèche : elle s'écrit d'abord, et c'est elle qui se défait.
  useEffect(
    () =>
      lastGestures.writesLate(() => {
        for (const { run, timer } of [...soon.current.values()]) {
          window.clearTimeout(timer);
          run();
        }
        return busy.current.size === 0 ? null : turn.current.then(() => kept.current);
      }),
    [],
  );

  const undo = async (l: DayLine, was: DayPlace, now: DayPlace, byKey: boolean): Promise<UndoOutcome> => {
    try {
      await turn.current;
      known.current.set(l.id, (await writeMyDay('myday.setTime', { kind: l.kind, id: l.id, ...was, from: now })).now);
      if (byKey) toast.success(`C’est annulé : « ${l.title} » ${was.start === null ? 'n’a plus d’heure' : `revient à ${spanText(was.start, was.minutes)}`}.`);
      return undefined;
    } catch (e) {
      const err = toApiError(e);
      toast.error('Rien n’a été annulé', [err.message]);
      return afterRefusal(err);
    }
  };
  const write = async (l: DayLine, to: HourAndLength): Promise<void> => {
    kept.current = false;
    const from: DayPlace = known.current.get(l.id) ?? { day: l.day, start: l.start, minutes: l.minutes };
    // Revenue où elle était : rien à écrire, rien à relire.
    if (from.start === to.start && from.minutes === to.minutes) return void (soon.current.has(l.id) || release((id) => id !== l.id));
    // Une ligne restée d'un jour passé, posée à une heure, est maintenant prévue aujourd'hui. Une tâche arrivée à son échéance n'a pas besoin de jour.
    const at = to.start !== null && from.day !== null && from.day < today ? today : from.day;
    const done = await writeMyDay('myday.setTime', { kind: l.kind, id: l.id, day: at, ...to, from });
    known.current.set(l.id, done.now);
    toast.success(to.start === null ? `« ${l.title} » n’a plus d’heure.` : `« ${l.title} » : ${spanText(to.start, to.minutes)}.`, {
      group: 'day-hours',
      owner,
      actions: [{ label: 'Annuler', run: (byKey) => undo(l, done.was, done.now, byKey === true) }],
    });
    kept.current = true;
  };
  const queue = (l: DayLine, to: HourAndLength) => {
    busy.current.set(l.id, (busy.current.get(l.id) ?? 0) + 1);
    turn.current = turn.current
      .then(() => write(l, to))
      .catch((e: unknown) => {
        toast.error('L’heure n’a pas changé', [toApiError(e).message]);
        known.current.delete(l.id);
        if (!soon.current.has(l.id)) release((id) => id !== l.id);
      })
      .finally(() => {
        const left = (busy.current.get(l.id) ?? 1) - 1;
        if (left > 0) busy.current.set(l.id, left);
        else busy.current.delete(l.id);
      });
  };
  const latest = useRef(queue);
  latest.current = queue;

  return {
    shown: (l) => waiting.get(l.id) ?? { start: l.start, minutes: l.minutes },
    place: (l, to, wait = false) => {
      window.clearTimeout(soon.current.get(l.id)?.timer);
      soon.current.delete(l.id);
      setWaiting((w) => new Map(w).set(l.id, to));
      const run = () => {
        soon.current.delete(l.id);
        latest.current(l, to);
      };
      if (wait) soon.current.set(l.id, { run, timer: window.setTimeout(run, PAUSE_MS) });
      else run();
    },
  };
}
