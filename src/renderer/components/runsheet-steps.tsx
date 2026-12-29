/**
 * Étapes de déroulé de la personne (D-819 ; UC-15, UC-16) : une seule lecture et une seule ligne pour « Mon travail » et les rappels. Une étape
 * est à la personne quand elle en est responsable ; sans responsable, elle n'est rappelée à personne et ne se montre qu'avec tous les projets.
 */
import { useEffect, useMemo, useState } from 'react';
import { addDays, toIsoDate } from '../../core/domain/dates';
import { clockIn } from '../../core/meetings/order';
import { localInstant } from '../../core/reminders/personal';
import type { UpcomingStep } from '../../core/runsheets/upcoming';
import { call } from '../api/client';
import { useQuery } from '../api/hooks';
import { currentPerson, isMe } from '../api/me';
import type { Route } from '../shell/navigation';
import { usePeopleChanged } from './people-context';

const KINDS = new Set(['runsheet', 'project', 'workspace']);
/** Un élément annulé, supprimé ou repris change ce que ses déroulés réclament (D-862). */
const ITEM_ACTIONS = new Set(['transitioned', 'deleted', 'restored']);
const MINUTE = 60_000;

export interface RunsheetSteps {
  mine: UpcomingStep[];
  all: UpcomingStep[];
  today: string;
  failed: boolean;
  /** Lues au moins une fois. */
  known: boolean;
}

/** `days` : 1, le jour même ; 2, demain aussi. Relu chaque minute tant qu'une étape est là : l'heure attendue avance avec un retard. */
export function useRunsheetSteps(days: number): RunsheetSteps {
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / MINUTE));
  useEffect(() => {
    const t = setInterval(() => setMinute(Math.floor(Date.now() / MINUTE)), 10_000);
    return () => clearInterval(t);
  }, []);
  const today = toIsoDate(new Date(minute * MINUTE));
  const [some, setSome] = useState(false);
  const q = useQuery(
    async () => {
      const [me, steps] = await Promise.all([currentPerson(), call('runsheet.upcoming', { from: localInstant(today, '00:00')!, until: localInstant(addDays(today, days), '00:00')! })]);
      return { me, steps };
    },
    [today, days, some ? minute : 0],
    (n) => n.some((x) => KINDS.has(x.entityKind) || (x.entityKind === 'item' && ITEM_ACTIONS.has(x.action))),
  );
  usePeopleChanged(q.reload);
  const { data } = q;
  const any = (data?.steps.length ?? 0) > 0;
  useEffect(() => setSome(any), [any]);
  return useMemo(() => ({ mine: data ? data.steps.filter((s) => isMe(data.me, s.assignee)) : [], all: data?.steps ?? [], today, failed: q.failed, known: data !== undefined }), [data, today, q.failed]);
}

export const stepRoute = (s: UpcomingStep): Route => ({ kind: 'project', projectId: s.projectId, tab: 'tab:runsheets', anchor: s.sheetId });

/** « 22:30 », « demain 08:00 » ; une étape commencée un autre jour dit ce jour. */
export function stepHour(s: Pick<UpcomingStep, 'at'>, today: string): string {
  const { date, time } = clockIn(new Date(s.at));
  return date === today ? time : date === addDays(today, 1) ? `demain ${time}` : `${date.slice(8)}/${date.slice(5, 7)} ${time}`;
}

/** « En cours · Bascule de la messagerie · Camille Roy ». */
export const stepMeta = (s: UpcomingStep, withWho: boolean): string =>
  [s.running ? 'En cours' : s.kind === 'gate' ? 'À décider' : '', s.sheetTitle, s.projectName, withWho ? (s.assignee ?? 'sans responsable') : ''].filter(Boolean).join(' · ');
