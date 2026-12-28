/** Salle et matériel d'une réunion, réservés à ses heures (D-808). */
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
  if (!item || (!hours.data && !hours.failed)) return null;
  const date = meetingDate(ctx.method.definition, item);
  return <ItemBookings projectId={ctx.project.id} item={item} from={date} to={date} hours={hours.data?.[meetingId] ?? null} writable={editable && projectWritable(ctx.project)} offered={offersBookings(ctx.method.definition)} />;
}
