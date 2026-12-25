/**
 * Heures des réunions d'un projet, par identifiant (table du module des réunions, `meeting_details`) : une seule lecture pour tout le
 * projet, reprise par les modules qui en ont besoin (réunions, tableau de bord, rapports, agenda). Une journée entière n'y est pas.
 */
import { meetingHoursOfRow, type MeetingHours, type MeetingHoursColumns } from '../../core/contracts/api/meetings';
import type { Db } from '../db/sqlite';

export function meetingHoursOf(db: Db, projectId: string): Map<string, MeetingHours> {
  const out = new Map<string, MeetingHours>();
  for (const row of db.all<MeetingHoursColumns & { id: string }>(
    'SELECT meeting_id AS id, start_time, end_time, time_zone FROM meeting_details WHERE project_id = ? AND start_time IS NOT NULL',
    projectId,
  )) {
    const hours = meetingHoursOfRow(row);
    if (hours) out.set(row.id, hours);
  }
  return out;
}
