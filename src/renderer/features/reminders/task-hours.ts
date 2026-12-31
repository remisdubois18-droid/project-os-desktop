/**
 * Prévenir à l'heure d'une tâche du plan du jour (D-1566), si la personne l'a demandé dans « Réglages des rappels » : un message à l'écran, un nombre sur
 * le poste. Monté avec le bouton « Rappels », seulement réglage allumé : éteint, rien n'est lu.
 */
import { useEffect, useRef, useState } from 'react';
import { REMINDER_COUNT_MAX } from '../../../core/contracts/api/shell';
import { addDays } from '../../../core/domain/dates';
import { hourText, minuteOf } from '../../../core/domain/day-hours';
import { hourNotices, hoursReached, nextHour, type HourNotice } from '../../../core/domain/day-notices';
import { isWorkday } from '../../../core/domain/workdays';
import { calendarOfPersons } from '../../../core/reminders/compute';
import { localDay } from '../../../core/reminders/personal';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { currentPerson } from '../../api/me';
import { loadCalendarsByProject } from '../../api/workcal';
import { usePeopleChanged } from '../../components/people-context';
import { useToast } from '../../components/toast';
import type { Route } from '../../shell/navigation';
import { useMyDay } from '../projects/time/my-day-store';

const TICK_MS = 15_000;
/** Dernier tour fait, gardé d'un verrouillage à l'autre : une heure passée pendant ce temps se dit à la réouverture, une seule fois. */
let checked = 0;
/** La personne vient d'allumer le réglage : ce qui est déjà passé ne sonne pas. */
export const startTaskHours = (): void => void (checked = Date.now());

export const tasksReachedText = (reached: readonly HourNotice[]): string => {
  const { title, start } = reached[0]!.line;
  return reached.length === 1 ? `C’est l’heure : « ${title} », prévue à ${hourText(minuteOf(start!)).replaceAll(' ', '\u00a0')}.` : `${reached.length} tâches prévues maintenant, dont « ${title} ».`;
};
const routeOf = (reached: readonly HourNotice[]): Route => {
  const { id, item } = reached[0]!.line;
  return reached.length === 1 && item ? { kind: 'project', projectId: item.projectId, itemId: id } : { kind: 'my-work' };
};

export function TaskHourNotices({ meetings, onOpen }: { meetings: (day: string) => ReadonlySet<string>; onOpen: (route: Route) => void }): null {
  const toast = useToast();
  const { data } = useMyDay();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  const today = localDay(new Date(now));
  const tomorrow = addDays(today, 1);
  const off = useQuery(
    async () => {
      const [{ common }, me] = await Promise.all([loadCalendarsByProject(), currentPerson()]);
      const cal = calendarOfPersons(common, today)(me?.name || null);
      return { day: today, today: !isWorkday(cal, today), tomorrow: !isWorkday(cal, tomorrow) };
    },
    [today],
    (n) => n.some((x) => x.action.startsWith('workcal.')),
  );
  usePeopleChanged(off.reload);
  const open = useRef(onOpen);
  open.current = onOpen;
  // Jours de travail illisibles : mieux vaut prévenir un jour de repos que manquer une heure demandée.
  const days = off.data?.day === today ? off.data : off.failed ? { today: false, tomorrow: false } : null;
  const ready = data && days ? { data, days } : null;
  useEffect(() => {
    if (!ready) return;
    const reached = hoursReached(hourNotices(ready.data, today, ready.days.today, meetings(today)), checked, now);
    checked = Math.max(checked, now);
    if (reached.length === 0) return;
    toast.info(tasksReachedText(reached), { actions: [{ label: reached.length === 1 ? 'Ouvrir' : 'Voir', run: () => open.current(routeOf(reached)) }] });
    // Poste sans notification, ou interrupteur coupé : le message à l'écran suffit.
    call('shell.notifyTasks', { count: Math.min(REMINDER_COUNT_MAX, reached.length) }).catch(() => undefined);
  });
  // Espace de travail verrouillé, l'écran ne peut plus prévenir : le poste garde l'heure de la prochaine tâche, rien d'autre.
  const next = ready && nextHour([...hourNotices(ready.data, today, ready.days.today, meetings(today)), ...hourNotices(ready.data, tomorrow, ready.days.tomorrow, meetings(tomorrow))], now);
  const known = ready !== null;
  useEffect(() => {
    if (known) call('shell.expectTask', { at: next }).catch(() => undefined);
  }, [known, next]);
  return null;
}
