/**
 * Poser une ligne du plan à son heure (D-1391, UC-16) : l'écriture, ce qui se montre en attendant, et « Annuler ». La souris, les flèches et la
 * fenêtre « Choisir l'heure » passent toutes par ici. Une suite de flèches rapides ne fait qu'une écriture, donc qu'une annulation.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DayPlace, MyDay } from '../../../core/contracts/api/myday';
import { spanText } from '../../../core/domain/day-hours';
import type { DayLine } from '../../../core/domain/day-plan';
import { toApiError, withBatch } from '../../api/client';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { afterRefusal, lastGestures, useUndoOwner, type UndoOutcome } from '../../components/undo/last-gestures';
import { tellMyDay, writeMyDay } from '../projects/time/my-day-store';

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
  /** Donne leur heure à plusieurs lignes en un seul geste (D-1565), tout ou rien ; `left` : ce que l'annonce ajoute. */
  placeAll: (moves: readonly { line: DayLine; start: string }[], left: string) => void;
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
  const placeOf = (l: DayLine): DayPlace => known.current.get(l.id) ?? { day: l.day, start: l.start, minutes: l.minutes };
  /** Une ligne restée d'un jour passé, posée à une heure, est maintenant prévue aujourd'hui. Une tâche arrivée à son échéance n'a pas besoin de jour. */
  const dayAt = (from: DayPlace, start: string | null): string | null => (start !== null && from.day !== null && from.day < today ? today : from.day);
  /** Plusieurs lignes en un lot : aucune ne bouge si l'une a changé entre-temps. */
  const writeAll = async (moves: readonly { line: DayLine; to: DayPlace; from: DayPlace }[]) => {
    const done = await withBatch(async (inBatch) => {
      const out: { line: DayLine; now: DayPlace; was: DayPlace }[] = [];
      for (const { line, to, from } of moves) out.push({ line, ...(await inBatch('myday.setTime', { kind: line.kind, id: line.id, ...to, from })) });
      return out;
    });
    for (const { line, now } of done) known.current.set(line.id, now);
    tellMyDay();
    return done;
  };
  const write = async (l: DayLine, to: HourAndLength): Promise<void> => {
    kept.current = false;
    const from = placeOf(l);
    // Revenue où elle était : rien à écrire, rien à relire.
    if (from.start === to.start && from.minutes === to.minutes) return void (soon.current.has(l.id) || release((id) => id !== l.id));
    const done = await writeMyDay('myday.setTime', { kind: l.kind, id: l.id, day: dayAt(from, to.start), ...to, from });
    known.current.set(l.id, done.now);
    toast.success(to.start === null ? `« ${l.title} » n’a plus d’heure.` : `« ${l.title} » : ${spanText(to.start, to.minutes)}.`, {
      group: 'day-hours',
      owner,
      actions: [{ label: 'Annuler', run: (byKey) => undo(l, done.was, done.now, byKey === true) }],
    });
    kept.current = true;
  };
  /** Une écriture à la fois ; refusée, ses lignes reviennent où le plan les a. */
  const enqueue = (ids: readonly string[], job: () => Promise<void>, failed: string) => {
    for (const id of ids) busy.current.set(id, (busy.current.get(id) ?? 0) + 1);
    turn.current = turn.current
      .then(job)
      .catch((e: unknown) => {
        toast.error(failed, [toApiError(e).message]);
        for (const id of ids) known.current.delete(id);
        release((id) => !ids.includes(id) || soon.current.has(id));
      })
      .finally(() => {
        for (const id of ids) {
          const left = (busy.current.get(id) ?? 1) - 1;
          if (left > 0) busy.current.set(id, left);
          else busy.current.delete(id);
        }
      });
  };
  const queue = (l: DayLine, to: HourAndLength) => enqueue([l.id], () => write(l, to), 'L’heure n’a pas changé');
  const latest = useRef(queue);
  latest.current = queue;

  const undoAll = async (done: readonly { line: DayLine; now: DayPlace; was: DayPlace }[], byKey: boolean): Promise<UndoOutcome> => {
    try {
      await turn.current;
      await writeAll(done.map(({ line, now, was }) => ({ line, to: was, from: now })));
      if (byKey) toast.success(`C’est annulé : ${plural(done.length, 'tâche n’a plus d’heure', 'tâches n’ont plus d’heure')}.`);
      return undefined;
    } catch (e) {
      const err = toApiError(e);
      toast.error('Rien n’a été annulé', [err.message]);
      return afterRefusal(err);
    }
  };
  const placeAll: DayPlacing['placeAll'] = (moves, left) => {
    const wanted = moves.map(({ line, start }) => ({ line, to: { start, minutes: waiting.get(line.id)?.minutes ?? line.minutes } }));
    setWaiting((w) => new Map([...w, ...wanted.map(({ line, to }) => [line.id, to] as const)]));
    const job = async () => {
      kept.current = false;
      const done = await writeAll(wanted.map(({ line, to }) => {
        const from = placeOf(line);
        return { line, from, to: { day: dayAt(from, to.start), start: to.start, minutes: from.minutes } };
      }));
      const said = done.length === 1 ? `« ${done[0]!.line.title} » : ${spanText(done[0]!.now.start!, done[0]!.now.minutes)}.` : `${done.length} tâches placées dans votre journée.`;
      toast.success([said, left].filter(Boolean).join(' '), { group: 'day-hours', owner, actions: [{ label: 'Annuler', run: (byKey) => undoAll(done, byKey === true) }] });
      kept.current = true;
    };
    enqueue(wanted.map(({ line }) => line.id), job, 'Vos tâches n’ont pas été placées');
  };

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
    placeAll,
  };
}
