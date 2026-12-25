/**
 * Ordre des réunions, le même sur tous les écrans : date, heure de début, puis référence. Une réunion sans heure occupe la
 * journée : elle passe avant celles du même jour qui en ont une. Une réunion sans date passe à la fin.
 */
import type { MeetingHours, MeetingSummary } from '../contracts/api/meetings';

export interface MeetingMoment {
  date?: string | null | undefined;
  hours?: Pick<MeetingHours, 'start'> | null | undefined;
  ref: string;
}

const text = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Date puis heure de début, sans départager deux réunions du même moment (0) : à l'appelant de choisir la suite. */
export function compareMeetingStart(a: Omit<MeetingMoment, 'ref'>, b: Omit<MeetingMoment, 'ref'>): number {
  if (!a.date || !b.date) return a.date ? -1 : b.date ? 1 : 0;
  return text(a.date, b.date) || text(a.hours?.start ?? '', b.hours?.start ?? '');
}

export function compareMeetings(a: MeetingMoment, b: MeetingMoment): number {
  return compareMeetingStart(a, b) || a.ref.localeCompare(b.ref, 'fr', { numeric: true });
}

/** Même ordre, pour deux réunions telles que `meetings.list` les rend. */
export function compareSummaries(a: Pick<MeetingSummary, 'date' | 'hours' | 'item'>, b: Pick<MeetingSummary, 'date' | 'hours' | 'item'>): number {
  return compareMeetings({ date: a.date, hours: a.hours, ref: a.item.ref }, { date: b.date, hours: b.hours, ref: b.item.ref });
}

/** Fuseau du poste, celui qu'un écran ou un document ne nomme pas. */
export const stationZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Jour et heure (`AAAA-MM-JJ`, `HH:MM`) d'un instant dans un fuseau ; celui du poste si `timeZone` est absent ou inconnu. */
export function clockIn(now: Date, timeZone?: string): { date: string; time: string } {
  const read = (zone?: string) => {
    const parts = new Intl.DateTimeFormat('en-CA', { ...(zone ? { timeZone: zone } : {}), hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(now);
    const at = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return { date: `${at('year')}-${at('month')}-${at('day')}`, time: `${at('hour')}:${at('minute')}` };
  };
  try {
    return read(timeZone);
  } catch {
    return read();
  }
}

/** Vrai si l'heure de fin est passée. Sans heure, une réunion dure jusqu'à la fin de son jour. */
export function meetingIsOver(date: string, hours: MeetingHours | null | undefined, now: Date): boolean {
  const clock = clockIn(now, hours?.timeZone);
  return date < clock.date || (date === clock.date && !!hours && hours.end <= clock.time);
}
