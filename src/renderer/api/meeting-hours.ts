/**
 * Heures des réunions d'un projet, pour les écrans qui n'ont que les éléments (tableau de bord, calendrier, communications) : une
 * lecture par projet, relue après chaque écriture du projet. En échec : aucune heure, l'écran reste et l'encart commun de la page le dit.
 */
import { useEffect, useMemo, useReducer } from 'react';
import type { MeetingHours } from '../../core/contracts/api/meetings';
import type { CockpitMeetings } from '../../core/domain/cockpit';
import { call } from './client';
import { useQuery } from './hooks';

export type MeetingHoursById = ReadonlyMap<string, MeetingHours>;

/** `wanted` faux (aucune réunion à montrer) : rien n'est lu. */
export function useMeetingHours(projectId: string, wanted: boolean): { hours: MeetingHoursById; loading: boolean } {
  const read = useQuery(
    async (): Promise<Record<string, MeetingHours>> => (wanted ? call('meetings.hours', { projectId }) : {}),
    [projectId, wanted],
    (n) => n.some((x) => x.projectId === projectId),
  );
  const hours = useMemo(() => new Map(Object.entries(read.data ?? {})), [read.data]);
  return { hours, loading: wanted && read.loading && read.data === undefined };
}

const MINUTE = 60_000;

/** Les heures et l'instant présent, repris chaque minute : une réunion qui finit laisse la place à la suivante sans quitter l'écran. */
export function useCockpitMeetings(projectId: string, wanted: boolean): { meetings: CockpitMeetings; loading: boolean } {
  const { hours, loading } = useMeetingHours(projectId, wanted);
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const timed = hours.size > 0;
  useEffect(() => {
    if (!timed) return;
    const t = setInterval(tick, MINUTE);
    return () => clearInterval(t);
  }, [timed]);
  const minute = Math.floor(Date.now() / MINUTE);
  const meetings = useMemo(() => ({ hours, now: new Date(minute * MINUTE) }), [hours, minute]);
  return { meetings, loading };
}
