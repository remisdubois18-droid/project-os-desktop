/**
 * Participants et intervenants des réunions (D-328) : ils suivent le renommage et la fusion d'une personne ; à la fusion, deux lignes de la même
 * réunion n'en font plus qu'une. Un compte rendu validé garde le nom du jour : il ne se réécrit pas.
 */
import { stateCategory } from '../../../core/domain/method-model';
import { sameName } from '../../../core/domain/workcal-resolve';
import type { PersonNameHolder, ProjectFilter } from '../../../core/people/fields';
import type { WorkspaceSession } from '../../workspace/session';
import { MeetingService } from './service';
import type { AgendaRow, ParticipantRow } from './service-support';

interface Citing {
  id: string;
  project_id: string;
  type_key: string;
  state: string;
  ref: string;
  title: string;
  deleted_at: string | null;
}

export class MeetingPersonNames implements PersonNameHolder {
  readonly what = ['réunion à venir', 'réunions à venir'] as const;
  constructor(private readonly s: WorkspaceSession) {}

  /** Réunions qui portent ce nom, avec leurs lignes. */
  private citing(name: string): { meeting: Citing; participants: ParticipantRow[]; points: AgendaRow[] }[] {
    const { db } = this.s;
    const participants = db.all<ParticipantRow>('SELECT * FROM meeting_participants ORDER BY meeting_id, position').filter((r) => sameName(r.name, name));
    const points = db.all<AgendaRow>('SELECT * FROM meeting_agenda WHERE presenter IS NOT NULL ORDER BY meeting_id, position').filter((r) => sameName(r.presenter, name));
    return [...new Set([...participants, ...points].map((r) => r.meeting_id))].flatMap((id) => {
      const meeting = db.get<Citing>('SELECT id, project_id, type_key, state, ref, title, deleted_at FROM items WHERE id = ?', id);
      return meeting ? [{ meeting, participants: participants.filter((r) => r.meeting_id === id), points: points.filter((r) => r.meeting_id === id) }] : [];
    });
  }

  /** Les présents d'une réunion tenue sont un fait : ils n'empêchent pas le retrait. Une réunion annulée ne se modifie plus. */
  usage(name: string): number {
    return this.citing(name).filter(({ meeting }) => {
      if (meeting.deleted_at !== null || this.s.handedBack(meeting.project_id)) return false;
      const category = stateCategory(this.s.projects.methodOf(this.s.projects.get(meeting.project_id)), meeting.type_key, meeting.state);
      return category !== 'done' && category !== 'cancelled';
    }).length;
  }

  replace(from: string, to: string, correlationId: string, within?: ProjectFilter): number {
    let n = 0;
    const same = (a: string, b: string) => a.toLocaleLowerCase('fr') === b.toLocaleLowerCase('fr');
    for (const { meeting, ...found } of this.citing(from)) {
      const participants = found.participants.filter((r) => r.name !== to);
      const points = found.points.filter((r) => r.presenter !== to);
      if (participants.length + points.length === 0 || this.s.handedBack(meeting.project_id) || within?.(meeting.project_id) === false) continue;
      this.s.projects.assertLentConfirmed({ id: meeting.project_id });
      const { db } = this.s;
      const now = this.s.now();
      this.s.service('meetings', (s) => new MeetingService(s)).keepingPublished(meeting, () => {
        for (const row of participants) {
          const twin = db.all<ParticipantRow>('SELECT * FROM meeting_participants WHERE meeting_id = ? AND id <> ? ORDER BY position', meeting.id, row.id).find((r) => same(r.name, to));
          if (!twin) db.run('UPDATE meeting_participants SET name = ? WHERE id = ?', to, row.id);
          else {
            // Une même personne n'y figure qu'une fois : sa ligne garde ce que l'autre était seule à dire.
            db.run(
              'UPDATE meeting_participants SET name = ?, role = ?, email = ?, attendance = ? WHERE id = ?',
              to, twin.role ?? row.role, twin.email ?? row.email ?? null, twin.attendance === 'unknown' ? row.attendance : twin.attendance, twin.id,
            );
            db.run('DELETE FROM meeting_participants WHERE id = ?', row.id);
          }
        }
        for (const row of points) db.run('UPDATE meeting_agenda SET presenter = ?, updated_at = ?, updated_by = ? WHERE id = ?', to, now, this.s.actor.name, row.id);
      });
      db.run('UPDATE meeting_details SET updated_at = ?, updated_by = ? WHERE meeting_id = ?', now, this.s.actor.name, meeting.id);
      this.s.record({
        projectId: meeting.project_id,
        entityKind: 'meeting',
        entityId: meeting.id,
        action: participants.length ? 'meetings.participant_updated' : 'meetings.agenda_updated',
        ...(points.length ? { changes: points.map((r) => ({ field: `agenda.${r.id}.presenter`, before: r.presenter, after: to })) } : {}),
        data: { ref: meeting.ref, title: meeting.title, summary: `Participant ou intervenant : « ${from} » renommée « ${to} »` },
        correlationId,
      });
      n += 1;
    }
    return n;
  }
}
