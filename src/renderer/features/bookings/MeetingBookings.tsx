/** Salle et matériel d'une réunion, réservés à ses heures (D-808), et à celles des réunions suivantes de sa série (D-820). */
import { meetingDate } from '../../../core/meetings/preparation';
import { projectWritable } from '../../../core/domain/project-writable';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import type { MeetingPanelContext } from '../types';
import { ItemBookings } from './ItemBookings';
import { offersBookings } from './offer';

export function MeetingBookings({ ctx: { project: ctx, meetingId, editable } }: { ctx: MeetingPanelContext }) {
  const item = ctx.items.find((i) => i.id === meetingId);
  const hours = useQuery(() => call('meetings.hours', { projectId: ctx.project.id }), [ctx.project.id]);
  const series = useQuery(async () => (await call('meetings.get', { meetingId })).series?.meetings ?? [], [meetingId]);
  if (!item || (!hours.data && !hours.failed)) return null;
  const date = meetingDate(ctx.method.definition, item);
  const own = hours.data?.[meetingId] ?? null;
  const at = (series.data ?? []).findIndex((m) => m.id === meetingId);
  const next = date === null ? [] : (series.data ?? []).slice(at + 1).flatMap((m) => (m.date !== null && m.date > date && m.category !== 'done' && m.category !== 'cancelled' ? [{ id: m.id, date: m.date, hours: hours.data?.[m.id] ?? null }] : []));
  return <ItemBookings projectId={ctx.project.id} item={item} from={date} to={date} hours={own} meeting={{ here: date === null ? null : { date, hours: own }, next }} writable={editable && projectWritable(ctx.project)} offered={offersBookings(ctx.method.definition)} />;
}
