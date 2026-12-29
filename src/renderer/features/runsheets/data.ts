/** Lecture des déroulés et horloge de l'écran (D-790). */
import { useEffect, useState } from 'react';
import { formatDateFr } from '../../../core/domain/dates';
import { clockIn } from '../../../core/meetings/order';
import type { Runsheet, RunsheetState } from '../../../core/runsheets/model';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { shortDay } from '../../components/dates';

export const useRunsheets = (projectId: string, itemId?: string) =>
  useQuery<Runsheet[]>(
    () => call('runsheet.list', { projectId, ...(itemId ? { itemId } : {}) }),
    [projectId, itemId],
    // Un élément renommé ou une personne renommée changent aussi ce qui s'affiche.
    (notices) => notices.some((n) => n.entityKind === 'runsheet' || n.entityKind === 'item' || n.entityKind === 'project' || n.entityKind === 'workspace'),
  );

const TICK_MS = 10_000;
/** L'heure, relue toutes les dix secondes tant que l'écran suit une opération. */
export function useNow(live: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    if (!live) return;
    const t = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(t);
  }, [live]);
  return now;
}

/** « 22:30 », ou « 29 déc. 00:15 » un autre jour que `day`. */
export function hourOf(at: number | string, day?: string): string {
  const { date, time } = clockIn(new Date(at));
  return day === undefined || date === day ? time : `${shortDay(date)} ${time}`;
}
export const dayOf = (at: number | string): string => clockIn(new Date(at)).date;
export const dayText = (at: number | string): string => formatDateFr(dayOf(at));

/** Pourquoi un déroulé pas encore lancé ne réclame plus rien (D-862) ; `null` s'il suit son cours. */
export const stoppedWord = (r: Runsheet): string | null =>
  r.startedAt !== null || r.endedAt !== null || r.itemStopped === null ? null : r.itemStopped === 'deleted' ? 'Élément à la corbeille' : 'Élément annulé';

export const STATE_TONES: Record<RunsheetState, string | undefined> = { preparation: undefined, running: 'info', back: 'warning', done: 'success', rolled_back: 'warning' };
