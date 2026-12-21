/**
 * Réunions — reprise des participants et de l'ordre du jour d'une séance à la suivante (chantier R2 de l'audit du 18/12/2026, D-480).
 *
 * Choisie à la création de la série (ou dans « Gérer la série… »), la reprise suit une règle simple :
 * - une séance **créée** par la série (fin repoussée, série sans fin complétée, changement de rythme) part des participants et de
 *   l'ordre du jour de la séance précédente ;
 * - quand on change les participants (nom, rôle, adresse) ou l'ordre du jour (points, intitulés, ordre) d'une séance, les séances
 *   suivantes **encore telles que reçues** prennent le même changement, de proche en proche ; la reprise s'arrête à la première
 *   séance changée à la main, tenue ou déjà préparée (notes, présence notée, pièce, proposition, compte rendu) : elle garde la sienne,
 *   et les séances d'après la suivent, elle. Une séance annulée est sautée.
 * La présence (présent, excusé, absent) n'est jamais reprise : chaque séance part de « non renseignée ». Rien d'autre n'est recopié.
 */
import type { AgendaPoint, Attendance, Participant } from '../../../core/contracts/api/meetings';
import { AGENDA_LINK_KIND } from './service-support';
import { MeetingSeriesLayer, type SeriesRow } from './service-series';

/** Couche de reprise des réunions récurrentes (voir `service.ts`). */
export abstract class MeetingSeriesCarry extends MeetingSeriesLayer {
  protected override seedSession(row: SeriesRow, meetingId: string): void {
    if (Number(row.carry_over) === 1) {
      const previous = this.previousSession(row.id, meetingId);
      if (previous && this.contentSig(previous) !== this.contentSig(meetingId)) this.copyContent(previous, meetingId);
    }
    super.seedSession(row, meetingId);
  }

  override addAgendaPoint(params: { meetingId: string; title?: string | undefined; itemId?: string | undefined }): AgendaPoint {
    return this.carrying(params.meetingId, () => super.addAgendaPoint(params));
  }

  override updateAgendaPoint(params: { id: string; title?: string | undefined; notes?: string | undefined; uncertain?: boolean | undefined }): AgendaPoint {
    return this.carrying(this.agendaRow(params.id).meeting_id, () => super.updateAgendaPoint(params));
  }

  override moveAgendaPoint(id: string, direction: 'up' | 'down'): AgendaPoint[] {
    return this.carrying(this.agendaRow(id).meeting_id, () => super.moveAgendaPoint(id, direction));
  }

  override removeAgendaPoint(id: string): null {
    return this.carrying(this.agendaRow(id).meeting_id, () => super.removeAgendaPoint(id));
  }

  override addParticipant(params: { meetingId: string; name?: string | undefined; role?: string | undefined; attendance?: Attendance | undefined; accountId?: string | undefined; email?: string | null | undefined }): Participant {
    return this.carrying(params.meetingId, () => super.addParticipant(params));
  }

  override updateParticipant(params: { id: string; name?: string | undefined; role?: string | null | undefined; attendance?: Attendance | undefined; accountId?: string | null | undefined; email?: string | null | undefined }): Participant {
    return this.carrying(this.participantRow(params.id).meeting_id, () => super.updateParticipant(params));
  }

  override removeParticipant(id: string): null {
    return this.carrying(this.participantRow(id).meeting_id, () => super.removeParticipant(id));
  }

  /** Geste sur une séance : si ses participants ou son ordre du jour ont changé et que la série reprend, les suivantes suivent. */
  private carrying<T>(meetingId: string, fn: () => T): T {
    const row = this.carryingSeries(meetingId);
    if (!row) return fn();
    return this.s.tx(() => {
      const before = this.contentSig(meetingId);
      const result = fn();
      if (this.contentSig(meetingId) !== before) this.carryForward(row, meetingId);
      return result;
    });
  }

  private carryingSeries(meetingId: string): SeriesRow | null {
    const seriesId = this.details(meetingId)?.series_id;
    if (!seriesId) return null;
    const row = this.s.db.get<SeriesRow>('SELECT * FROM meeting_series WHERE id = ?', seriesId);
    return row && Number(row.carry_over) === 1 && row.stopped_at === null ? row : null;
  }

  /** Reprise de proche en proche après `sourceId`, jusqu'à la première séance qui a sa propre préparation (voir l'en-tête). */
  private carryForward(row: SeriesRow, sourceId: string): void {
    const ids = this.sessionIds(row.id);
    const at = ids.indexOf(sourceId);
    if (at === -1) return;
    let source = sourceId;
    for (const id of ids.slice(at + 1)) {
      const s = this.seriesSessionOf(id);
      if (s.category === 'cancelled') continue;
      if (s.category === 'done') return;
      const d = this.details(id);
      if (!this.blank(id) || this.contentSig(id) !== (d?.carry_sig ?? this.initialSig(id))) return;
      if (this.contentSig(id) !== this.contentSig(source)) {
        this.copyContent(source, id);
        const c = this.context(id);
        const from = this.s.items.get(source);
        this.record(c, 'series_carried', `Participants et ordre du jour repris de la séance ${from.ref}`, { fromMeetingId: source, seriesId: row.id });
      }
      this.s.db.run('UPDATE meeting_details SET carry_sig = ? WHERE meeting_id = ?', this.contentSig(id), id);
      source = id;
    }
  }

  /** Séance non annulée qui précède `meetingId` dans la série (ordre des dates), s'il y en a une. */
  private previousSession(seriesId: string, meetingId: string): string | null {
    const ids = this.sessionIds(seriesId);
    for (let i = ids.indexOf(meetingId) - 1; i >= 0; i--) {
      if (this.seriesSessionOf(ids[i]!).category !== 'cancelled') return ids[i]!;
    }
    return null;
  }

  /**
   * Remplace les participants et l'ordre du jour de `targetId` par ceux de `sourceId` : présence « non renseignée », notes de point
   * vides ; un point qui cite un élément supprimé n'est pas repris. Appelée seulement sur une séance sans préparation propre.
   */
  private copyContent(sourceId: string, targetId: string): void {
    const now = this.s.now();
    const actor = this.s.actor.name;
    this.s.db.run('DELETE FROM meeting_participants WHERE meeting_id = ?', targetId);
    const people = this.s.db.all<{ name: string; role: string | null; account_id: string | null; email: string | null }>('SELECT name, role, account_id, email FROM meeting_participants WHERE meeting_id = ? ORDER BY position, id', sourceId);
    people.forEach((p, i) => {
      this.s.db.run(
        "INSERT INTO meeting_participants (id, meeting_id, position, name, role, attendance, account_id, email) VALUES (?, ?, ?, ?, ?, 'unknown', ?, ?)",
        this.s.newEntityId(),
        targetId,
        i + 1,
        p.name,
        p.role,
        p.account_id,
        p.email,
      );
    });
    const target = this.s.items.get(targetId);
    const links = this.s.links.list({ projectId: target.projectId, itemId: targetId, kind: AGENDA_LINK_KIND }).filter((l) => l.fromId === targetId);
    for (const link of links) this.s.links.delete(link.id);
    this.s.db.run('DELETE FROM meeting_agenda WHERE meeting_id = ?', targetId);
    const points = this.s.db.all<{ title: string; item_id: string | null }>('SELECT title, item_id FROM meeting_agenda WHERE meeting_id = ? ORDER BY position, id', sourceId);
    let position = 0;
    const linked = new Set<string>();
    for (const p of points) {
      const cited = p.item_id ? this.safeItem(p.item_id) : null;
      if (p.item_id && (!cited || cited.deletedAt || cited.projectId !== target.projectId)) continue;
      position++;
      this.s.db.run(
        `INSERT INTO meeting_agenda (id, meeting_id, position, title, item_id, notes, uncertain, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, '', 0, ?, ?, ?, ?)`,
        this.s.newEntityId(),
        targetId,
        position,
        p.title,
        p.item_id,
        now,
        actor,
        now,
        actor,
      );
      if (p.item_id && !linked.has(p.item_id)) {
        this.s.links.create({ projectId: target.projectId, fromId: targetId, toId: p.item_id, kind: AGENDA_LINK_KIND });
        linked.add(p.item_id);
      }
    }
    this.touch(targetId);
  }
}
