/**
 * Réunions — réunions récurrentes (chantier R1 de l'audit du 18/12/2026, D-478).
 *
 * Une série garde ses réglages communs (`meeting_series`) ; chaque séance est une réunion ordinaire, créée d'avance par
 * `createMeeting` et marquée par `meeting_details.series_id` et `series_date`. Une séance se modifie, se déplace, s'annule ou se
 * supprime une à une par les gestes habituels. La série se modifie d'un geste (`updateSeries`) : un réglage passe aux séances
 * ouvertes à venir qui avaient encore la valeur de la série ; une séance modifiée une à une garde la sienne. Elle s'arrête d'un geste
 * (`stopSeries`) : les séances ouvertes à venir vont à la corbeille, d'où on peut les reprendre. Aucun serveur : tout est calculé et
 * écrit sur le poste, dans une transaction.
 */
import { type MeetingDetail, type MeetingHours, type MeetingModality, type MeetingSeries, type MeetingSeriesOutcome, type MeetingSeriesRef, type MeetingSeriesSession, type MeetingSummary, meetingHoursOfRow } from '../../../core/contracts/api/meetings';
import { PosError } from '../../../core/contracts/errors';
import { addDays, toIsoDate } from '../../../core/domain/dates';
import { stateCategory } from '../../../core/domain/method-model';
import { meetingDate } from '../../../core/meetings/preparation';
import { type MeetingRhythm, rhythmLabel, seriesDates, seriesProblem, untilFromCount } from '../../../core/meetings/recurrence';
import { judgedAccessLink, judgedHours } from './service-support';
import { MeetingContent, type ScheduleParams } from './service-content';

interface SeriesRow {
  id: string;
  project_id: string;
  type_key: string;
  meeting_type: string;
  title: string;
  rhythm: MeetingRhythm;
  first_date: string;
  until_date: string;
  start_time: string | null;
  end_time: string | null;
  time_zone: string | null;
  modality: MeetingModality | null;
  access_link: string | null;
  stopped_at: string | null;
}

export interface ScheduleSeriesParams extends ScheduleParams {
  repeat: { rhythm: MeetingRhythm; until?: string | undefined; count?: number | undefined };
}

export interface UpdateSeriesParams {
  seriesId: string;
  from: string;
  title?: string | undefined;
  hours?: MeetingHours | null | undefined;
  modality?: MeetingModality | null | undefined;
  accessLink?: string | null | undefined;
  until?: string | undefined;
}

const sameHours = (a: MeetingHours | null, b: MeetingHours | null) => (a?.start ?? null) === (b?.start ?? null) && (a?.end ?? null) === (b?.end ?? null) && (a?.timeZone ?? null) === (b?.timeZone ?? null);
const isOpen = (s: MeetingSeriesSession) => s.category !== 'done' && s.category !== 'cancelled';
const NONE: MeetingSeriesOutcome = { updated: 0, added: 0, removed: 0 };

/** Couche des réunions récurrentes du service des réunions (voir `service.ts`). */
export abstract class MeetingSeriesLayer extends MeetingContent {
  override get(meetingId: string): MeetingDetail {
    const d = super.get(meetingId);
    return { ...d, series: this.seriesRefOf(meetingId) };
  }

  override list(projectId: string): MeetingSummary[] {
    const known = new Map<string, { ref: MeetingSeriesRef; ids: string[] } | null>();
    return super.list(projectId).map((m) => {
      const seriesId = this.details(m.item.id)?.series_id;
      if (!seriesId) return m;
      if (!known.has(seriesId)) {
        const row = this.s.db.get<SeriesRow>('SELECT * FROM meeting_series WHERE id = ?', seriesId);
        known.set(seriesId, row ? { ref: this.refOf(row, null), ids: this.sessionIds(seriesId) } : null);
      }
      const k = known.get(seriesId);
      if (!k) return m;
      const at = k.ids.indexOf(m.item.id);
      return { ...m, series: { ...k.ref, position: at === -1 ? null : at + 1 } };
    });
  }

  /** Une série et ses séances non supprimées, dans l'ordre des dates. */
  series(seriesId: string): MeetingSeries {
    const row = this.seriesRow(seriesId);
    return {
      id: row.id,
      projectId: row.project_id,
      title: row.title,
      rhythm: row.rhythm,
      rhythmLabel: rhythmLabel(row.rhythm, row.first_date),
      firstDate: row.first_date,
      untilDate: row.until_date,
      hours: meetingHoursOfRow(row),
      modality: row.modality,
      accessLink: row.access_link,
      stoppedAt: row.stopped_at,
      sessions: this.sessions(row),
    };
  }

  /**
   * Planifie une réunion qui se répète : toutes les séances, de la première date à la dernière, dans une transaction. Refus dit en
   * clair (moins de deux séances, plus de `SERIES_MAX_SESSIONS`, fin avant le début) : rien n'est créé. Rend la première séance.
   */
  scheduleSeries(p: ScheduleSeriesParams): MeetingDetail {
    const { repeat, ...one } = p;
    if (!one.date) throw new PosError('VALIDATION', 'Une réunion qui se répète a besoin de la date de sa première séance.', { field: 'date' });
    const first = one.date;
    const until = repeat.until ?? untilFromCount(first, repeat.rhythm, repeat.count ?? 0);
    const problem = seriesProblem(first, repeat.rhythm, until);
    if (problem) throw new PosError('VALIDATION', problem, { field: 'repeat' });
    // Lien et heures jugés avant toute écriture (règle unique) : refusés, aucune séance n'est créée.
    const accessLink = judgedAccessLink(one.accessLink ?? null);
    const hours = judgedHours(one.hours ?? null);
    const firstId = this.s.tx(() => {
      const dates = seriesDates(first, repeat.rhythm, until);
      const ids = dates.map((date) => this.createMeeting({ ...one, date }));
      const firstDetails = this.details(ids[0]!)!;
      const firstItem = this.s.items.get(ids[0]!);
      const seriesId = this.s.newEntityId();
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO meeting_series (id, project_id, type_key, meeting_type, title, rhythm, first_date, until_date, start_time, end_time, time_zone, modality, access_link, stopped_at, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
        seriesId,
        firstItem.projectId,
        firstItem.typeKey,
        firstDetails.meeting_type,
        firstItem.title,
        repeat.rhythm,
        first,
        until,
        hours?.start ?? null,
        hours?.end ?? null,
        hours?.timeZone ?? null,
        one.modality ?? null,
        accessLink,
        now,
        this.s.actor.name,
        now,
        this.s.actor.name,
      );
      ids.forEach((id, i) => this.s.db.run('UPDATE meeting_details SET series_id = ?, series_date = ? WHERE meeting_id = ?', seriesId, dates[i]!, id));
      this.recordSeries(firstItem.projectId, seriesId, 'meetings.series_created', `Réunion qui se répète : « ${firstItem.title} », ${rhythmLabel(repeat.rhythm, first)}, ${ids.length} séances`, { rhythm: repeat.rhythm, firstDate: first, untilDate: until, sessions: ids.length });
      return ids[0]!;
    });
    return this.get(firstId);
  }

  /** Modifie la série d'un geste (voir le contrat `meetings.updateSeries`). */
  updateSeries(p: UpdateSeriesParams): MeetingSeries & { outcome: MeetingSeriesOutcome } {
    const wantedLink = p.accessLink === undefined ? undefined : judgedAccessLink(p.accessLink);
    const wantedHours = p.hours === undefined ? undefined : judgedHours(p.hours);
    const from = this.fromOf(p.from);
    const outcome = this.s.tx(() => {
      const row = this.seriesRow(p.seriesId);
      this.s.projects.assertWritable(this.s.projects.get(row.project_id));
      if (row.stopped_at) throw new PosError('VALIDATION', 'Cette série est arrêtée : modifiez ses séances une à une, ou planifiez une nouvelle série.');
      const before = { title: row.title, hours: meetingHoursOfRow(row), modality: row.modality, link: row.access_link };
      const after = {
        title: p.title?.trim() || before.title,
        hours: wantedHours === undefined ? before.hours : wantedHours,
        modality: p.modality === undefined ? before.modality : p.modality,
        link: wantedLink === undefined ? before.link : wantedLink,
      };
      const until = p.until ?? row.until_date;
      if (until !== row.until_date) {
        const problem = seriesProblem(row.first_date, row.rhythm, until);
        if (problem) throw new PosError('VALIDATION', problem, { field: 'until' });
      }
      const titleChanged = after.title !== before.title;
      const hoursChanged = !sameHours(after.hours, before.hours);
      const modalityChanged = after.modality !== before.modality;
      const linkChanged = after.link !== before.link;
      if (!titleChanged && !hoursChanged && !modalityChanged && !linkChanged && until === row.until_date) return NONE;
      const result = { ...NONE };
      // Séances ouvertes à venir : chacune reçoit ce qui change, si elle avait encore la valeur de la série.
      for (const session of this.sessions(row).filter((x) => isOpen(x) && (x.date ?? '') >= from)) {
        let touched = false;
        const item = this.s.items.get(session.meetingId);
        if (titleChanged && item.title === before.title) {
          this.s.items.update({ id: item.id, rev: item.rev, title: after.title });
          touched = true;
        }
        const d = this.details(session.meetingId);
        const access: { meetingId: string; hours?: MeetingHours | null; modality?: MeetingModality | null; accessLink?: string | null } = { meetingId: session.meetingId };
        if (hoursChanged && sameHours(meetingHoursOfRow(d), before.hours)) access.hours = after.hours;
        if (modalityChanged && (d?.modality ?? null) === before.modality) access.modality = after.modality;
        if (linkChanged && (d?.access_link ?? null) === before.link) access.accessLink = after.link;
        if (Object.keys(access).length > 1) {
          this.setAccess(access);
          touched = true;
        }
        if (touched) result.updated++;
      }
      const now = this.s.now();
      this.s.db.run(
        'UPDATE meeting_series SET title = ?, start_time = ?, end_time = ?, time_zone = ?, modality = ?, access_link = ?, until_date = ?, updated_at = ?, updated_by = ? WHERE id = ?',
        after.title,
        after.hours?.start ?? null,
        after.hours?.end ?? null,
        after.hours?.timeZone ?? null,
        after.modality,
        after.link,
        until,
        now,
        this.s.actor.name,
        row.id,
      );
      if (until > row.until_date) {
        // Fin repoussée : les séances à venir d'après l'ancienne fin sont créées avec les réglages de la série ; une séance de la
        // série déjà à la corbeille pour cette date (fin rapprochée puis repoussée) est reprise au lieu d'être recréée (pas de doublon).
        for (const date of seriesDates(row.first_date, row.rhythm, until).filter((x) => x > row.until_date && x >= from)) {
          const trashed = this.s.db.get<{ id: string; rev: number }>(
            `SELECT i.id, i.rev FROM meeting_details d JOIN items i ON i.id = d.meeting_id
             WHERE d.series_id = ? AND d.series_date = ? AND i.deleted_at IS NOT NULL ORDER BY i.created_at DESC LIMIT 1`,
            row.id,
            date,
          );
          if (trashed) {
            this.s.items.restore({ id: trashed.id, rev: Number(trashed.rev) });
            result.added++;
            continue;
          }
          const id = this.createMeeting({
            projectId: row.project_id,
            typeKey: row.type_key,
            title: after.title,
            date,
            meetingType: row.meeting_type,
            ...(after.modality ? { modality: after.modality } : {}),
            ...(after.link ? { accessLink: after.link } : {}),
            ...(after.hours ? { hours: after.hours } : {}),
          });
          this.s.db.run('UPDATE meeting_details SET series_id = ?, series_date = ? WHERE meeting_id = ?', row.id, date, id);
          result.added++;
        }
      } else if (until < row.until_date) {
        result.removed = this.trashOpenSessions(row, (s, plannedDate) => (s.date ?? plannedDate) > until && (s.date ?? plannedDate) >= from);
      }
      const parts = [
        titleChanged ? `titre « ${after.title} »` : null,
        hoursChanged || modalityChanged || linkChanged ? 'horaire, salle ou lien' : null,
        until !== row.until_date ? `dernière séance le ${until}` : null,
      ].filter(Boolean);
      this.recordSeries(row.project_id, row.id, 'meetings.series_changed', `Série « ${after.title} » modifiée : ${parts.join(', ')}`, { ...result, untilBefore: row.until_date, untilAfter: until });
      return result;
    });
    return { ...this.series(p.seriesId), outcome };
  }

  /** Arrête la série (voir le contrat `meetings.stopSeries`). Déjà arrêtée : rien ne change. */
  stopSeries(p: { seriesId: string; from: string }): MeetingSeries & { outcome: MeetingSeriesOutcome } {
    const from = this.fromOf(p.from);
    const outcome = this.s.tx(() => {
      const row = this.seriesRow(p.seriesId);
      this.s.projects.assertWritable(this.s.projects.get(row.project_id));
      if (row.stopped_at) return NONE;
      const removed = this.trashOpenSessions(row, (s, plannedDate) => (s.date ?? plannedDate) > from);
      const until = from < row.first_date ? row.first_date : from < row.until_date ? from : row.until_date;
      const now = this.s.now();
      this.s.db.run('UPDATE meeting_series SET stopped_at = ?, until_date = ?, updated_at = ?, updated_by = ? WHERE id = ?', now, until, now, this.s.actor.name, row.id);
      this.recordSeries(row.project_id, row.id, 'meetings.series_stopped', `Série « ${row.title} » arrêtée${removed ? ` : ${removed} séance${removed > 1 ? 's' : ''} à venir mise${removed > 1 ? 's' : ''} à la corbeille` : ''}`, { removed });
      return { ...NONE, removed };
    });
    return { ...this.series(p.seriesId), outcome };
  }

  /* ------------------------------------------------------------ Aides */

  private seriesRow(seriesId: string): SeriesRow {
    const row = this.s.db.get<SeriesRow>('SELECT * FROM meeting_series WHERE id = ?', seriesId);
    if (!row) throw new PosError('NOT_FOUND', 'Série de réunions introuvable.', { seriesId });
    // Projet relu : un projet inconnu de l'espace est refusé (une seule personne utilise l'outil, D-312 : aucun droit par compte).
    this.s.projects.get(row.project_id);
    return row;
  }

  /**
   * « Aujourd'hui » envoyé par l'écran (date du poste) : jamais plus d'un jour avant la date de la partie locale (écart de fuseau
   * toléré), pour qu'aucune séance passée ne soit touchée par une date ancienne.
   */
  private fromOf(from: string): string {
    const floor = addDays(toIsoDate(new Date(this.s.now())), -1);
    return from < floor ? floor : from;
  }

  /** Identifiants des séances non supprimées, dans l'ordre des dates (date de la réunion, sinon date prévue). */
  private sessionIds(seriesId: string): string[] {
    return this.s.db
      .all<{ meeting_id: string }>(
        `SELECT d.meeting_id FROM meeting_details d JOIN items i ON i.id = d.meeting_id
         WHERE d.series_id = ? AND i.deleted_at IS NULL ORDER BY d.series_date, i.created_at`,
        seriesId,
      )
      .map((r) => r.meeting_id)
      .map((id) => ({ id, date: this.seriesSessionOf(id).date ?? this.details(id)?.series_date ?? '' }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((x) => x.id);
  }

  private seriesSessionOf(meetingId: string): MeetingSeriesSession {
    const item = this.s.items.get(meetingId);
    const def = this.s.projects.methodOf(this.s.projects.get(item.projectId));
    return {
      meetingId,
      ref: item.ref,
      title: item.title,
      date: meetingDate(def, item),
      category: stateCategory(def, item.typeKey, item.state),
      hours: meetingHoursOfRow(this.details(meetingId)),
    };
  }

  private sessions(row: SeriesRow): MeetingSeriesSession[] {
    return this.sessionIds(row.id).map((id) => this.seriesSessionOf(id));
  }

  private refOf(row: SeriesRow, meetingId: string | null): MeetingSeriesRef {
    const ids = this.sessionIds(row.id);
    const at = meetingId === null ? -1 : ids.indexOf(meetingId);
    return {
      id: row.id,
      rhythm: row.rhythm,
      rhythmLabel: rhythmLabel(row.rhythm, row.first_date),
      firstDate: row.first_date,
      untilDate: row.until_date,
      position: at === -1 ? null : at + 1,
      count: ids.length,
      stopped: row.stopped_at !== null,
    };
  }

  private seriesRefOf(meetingId: string): MeetingSeriesRef | null {
    const seriesId = this.details(meetingId)?.series_id;
    if (!seriesId) return null;
    const row = this.s.db.get<SeriesRow>('SELECT * FROM meeting_series WHERE id = ?', seriesId);
    return row ? this.refOf(row, meetingId) : null;
  }

  /** Met à la corbeille les séances ouvertes retenues par `take` (réversible : « Restaurer » de la corbeille). */
  private trashOpenSessions(row: SeriesRow, take: (s: MeetingSeriesSession, plannedDate: string) => boolean): number {
    let removed = 0;
    for (const s of this.sessions(row)) {
      const planned = this.details(s.meetingId)?.series_date ?? s.date ?? '';
      if (!isOpen(s) || !take(s, planned)) continue;
      const item = this.s.items.get(s.meetingId);
      this.s.items.delete({ id: item.id, rev: item.rev });
      removed++;
    }
    return removed;
  }

  private recordSeries(projectId: string, seriesId: string, action: string, summary: string, data: Record<string, unknown>): void {
    this.s.record({ projectId, entityKind: 'meeting_series', entityId: seriesId, action, data: { summary, ...data } });
  }
}
