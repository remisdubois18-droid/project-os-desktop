/**
 * Réunions — réunions récurrentes (chantier R1 de l'audit du 18/12/2026, D-478 ; suite R2, D-480).
 *
 * Une série garde ses réglages communs (`meeting_series`) ; chaque séance est une réunion ordinaire, créée d'avance par
 * `createMeeting` et marquée par `meeting_details.series_id` et `series_date`. Une séance se modifie, se déplace, s'annule ou se
 * supprime une à une par les gestes habituels. La série se modifie d'un geste (`updateSeries`) : un réglage passe aux séances
 * ouvertes à venir qui avaient encore la valeur de la série ; une séance modifiée une à une garde la sienne. Elle s'arrête d'un geste
 * (`stopSeries`) : les séances ouvertes à venir vont à la corbeille, d'où on peut les reprendre. Aucun serveur : tout est calculé et
 * écrit sur le poste, dans une transaction.
 *
 * R2 (D-480) : une série peut être **sans fin** : ses séances sont créées par tranches, jusqu'à `SERIES_HORIZON_DAYS` jours devant la
 * date du jour, à la planification puis à l'ouverture de l'espace des réunions (`extendSeries`), jamais en nombre illimité. Son
 * **rythme** se change en cours de route (`changeSeriesRhythm`, après `planSeriesRhythm` montré à l'écran) : les séances passées et
 * celles modifiées à la main restent, les séances à venir non modifiées sont recalculées depuis une nouvelle date d'ancrage. Une
 * invitation récurrente donne des séances retirées ou déplacées (`skip`, `moves`). La reprise des participants et de l'ordre du jour
 * d'une séance à la suivante est dans la couche suivante (`service-series-carry.ts`), par le crochet `seedSession`.
 */
import { type MeetingDetail, type MeetingHours, type MeetingModality, type MeetingSeries, type MeetingSeriesOutcome, type MeetingSeriesRef, type MeetingSeriesRhythmPlan, type MeetingSeriesSession, type MeetingSummary, meetingHoursOfRow } from '../../../core/contracts/api/meetings';
import { PosError } from '../../../core/contracts/errors';
import { addDays, toIsoDate } from '../../../core/domain/dates';
import { stateCategory } from '../../../core/domain/method-model';
import { meetingDate } from '../../../core/meetings/preparation';
import { endlessProblem, endlessUntil, longDate, type MeetingRhythm, projectPlannedEnd, rhythmLabel, SERIES_MAX_SESSIONS, SERIES_READ_LIMIT, seriesDates, seriesProblem, trancheOf, untilFromCount, untilProblem } from '../../../core/meetings/recurrence';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import { findType } from '../../../core/domain/method-model';
import { meetingTypeOf } from '../../../core/meetings/config';
import { checksumOf } from '../../util/hash';
import { judgedAccessLink, judgedHours } from './service-support';
import { MeetingContent, type ScheduleParams } from './service-content';

export interface SeriesRow {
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
  /** R2 (`meetings.0013`). */
  endless: number;
  carry_over: number;
  anchor_date: string | null;
}

export interface ScheduleSeriesParams extends ScheduleParams {
  repeat: {
    rhythm: MeetingRhythm;
    until?: string | undefined;
    count?: number | undefined;
    endless?: true | undefined;
    carryOver?: boolean | undefined;
    skip?: string[] | undefined;
    moves?: { date: string; to: string }[] | undefined;
    hours?: { date: string; hours: MeetingHours | null }[] | undefined;
  };
}

export interface UpdateSeriesParams {
  seriesId: string;
  from: string;
  title?: string | undefined;
  hours?: MeetingHours | null | undefined;
  modality?: MeetingModality | null | undefined;
  accessLink?: string | null | undefined;
  until?: string | undefined;
  endless?: true | undefined;
  carryOver?: boolean | undefined;
}

export interface RhythmParams {
  seriesId: string;
  from: string;
  rhythm: MeetingRhythm;
  start: string;
}

/** Réglages communs donnés à une séance créée par la série. */
interface Settings {
  title: string;
  hours: MeetingHours | null;
  modality: MeetingModality | null;
  link: string | null;
}

const sameHours = (a: MeetingHours | null, b: MeetingHours | null) => (a?.start ?? null) === (b?.start ?? null) && (a?.end ?? null) === (b?.end ?? null) && (a?.timeZone ?? null) === (b?.timeZone ?? null);
const isOpen = (s: MeetingSeriesSession) => s.category !== 'done' && s.category !== 'cancelled';
const NONE: MeetingSeriesOutcome = { updated: 0, added: 0, removed: 0 };
/** Première séance du rythme en cours. */
export const anchorOf = (row: SeriesRow): string => row.anchor_date ?? row.first_date;
const settingsOf = (row: SeriesRow): Settings => ({ title: row.title, hours: meetingHoursOfRow(row), modality: row.modality, link: row.access_link });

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
      rhythmLabel: rhythmLabel(row.rhythm, anchorOf(row)),
      firstDate: row.first_date,
      untilDate: row.until_date,
      hours: meetingHoursOfRow(row),
      modality: row.modality,
      accessLink: row.access_link,
      stoppedAt: row.stopped_at,
      sessions: this.sessions(row),
      endless: Number(row.endless) === 1 && row.stopped_at === null,
      carryOver: Number(row.carry_over) === 1,
      anchorDate: anchorOf(row),
      ...this.projectState(row.project_id),
    };
  }

  /** R3 (D-481) : date de fin prévue du projet et projet fermé (clôturé, archivé ou supprimé). */
  protected projectState(projectId: string): { projectEnd: string | null; projectClosed: boolean } {
    const project = this.s.projects.get(projectId);
    return { projectEnd: projectPlannedEnd(project), projectClosed: projectWriteRefusal(project) !== null };
  }

  /**
   * Planifie une réunion qui se répète : les séances de la première date à la dernière (série sans fin : jusqu'à l'horizon), dans une
   * transaction. Refus dit en clair (moins de deux séances, plus de `SERIES_MAX_SESSIONS`, fin avant le début, séance retirée ou
   * déplacée qui n'est pas prévue) : rien n'est créé. Rend la première séance créée.
   */
  scheduleSeries(p: ScheduleSeriesParams): MeetingDetail {
    const { repeat, ...one } = p;
    if (!one.date) throw new PosError('VALIDATION', 'Une réunion qui se répète a besoin de la date de sa première séance.', { field: 'date' });
    const first = one.date;
    const skip = new Set(repeat.skip ?? []);
    const moves = new Map((repeat.moves ?? []).map((m) => [m.date, m.to]));
    const ownHours = new Map((repeat.hours ?? []).map((h) => [h.date, h.hours]));
    const exceptions = [...skip, ...moves.keys(), ...ownHours.keys()].sort();
    // Série sans fin (R3, D-481 : jusqu'à la fermeture du projet) : au moins jusqu'à la date de fin prévue du projet et trois mois
    // devant, par tranche d'au plus `SERIES_MAX_SESSIONS` séances ; et au moins jusqu'à la dernière exception d'une invitation.
    const tooOld = repeat.endless ? endlessProblem(first, repeat.rhythm, this.today()) : null;
    if (tooOld) throw new PosError('VALIDATION', tooOld, { field: 'repeat' });
    const horizon = repeat.endless ? this.endlessTranche(first, repeat.rhythm, one.projectId) : null;
    const until = horizon ? (exceptions.length && exceptions.at(-1)! > horizon ? exceptions.at(-1)! : horizon) : (repeat.until ?? untilFromCount(first, repeat.rhythm, repeat.count ?? 0));
    const problem = seriesProblem(first, repeat.rhythm, until);
    if (problem) throw new PosError('VALIDATION', problem, { field: 'repeat' });
    const planned = seriesDates(first, repeat.rhythm, until);
    const stray = exceptions.find((d) => !planned.includes(d));
    if (stray) throw new PosError('VALIDATION', `Le ${longDate(stray)} n’est pas une séance prévue de la série : rien n’est créé.`, { field: 'repeat' });
    const strayHours = [...ownHours.keys()].find((d) => !planned.includes(d) || skip.has(d));
    if (strayHours) throw new PosError('VALIDATION', `Le ${longDate(strayHours)} n’est pas une séance prévue de la série : rien n’est créé.`, { field: 'repeat' });
    const both = [...skip].find((d) => moves.has(d));
    if (both) throw new PosError('VALIDATION', `La séance du ${longDate(both)} ne peut pas être à la fois retirée et déplacée.`, { field: 'repeat' });
    if (planned.every((d) => skip.has(d))) throw new PosError('VALIDATION', 'Toutes les séances de la série seraient retirées : rien n’est créé.', { field: 'repeat' });
    // Lien et heures jugés avant toute écriture (règle unique) : refusés, aucune séance n'est créée.
    const accessLink = judgedAccessLink(one.accessLink ?? null);
    const hours = judgedHours(one.hours ?? null);
    for (const h of ownHours.values()) judgedHours(h);
    const firstId = this.s.tx(() => {
      const dates = planned.filter((d) => !skip.has(d));
      // R3 (D-481) : une séance aux heures propres (invitation) est créée avec elles ; les autres, avec celles de la série.
      const hoursOf = (date: string): MeetingHours | undefined => (ownHours.has(date) ? (ownHours.get(date) ?? undefined) : one.hours);
      const ids = dates.map((date) => this.createMeeting({ ...one, hours: hoursOf(date), date: moves.get(date) ?? date }));
      const firstDetails = this.details(ids[0]!)!;
      const firstItem = this.s.items.get(ids[0]!);
      const seriesId = this.s.newEntityId();
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO meeting_series (id, project_id, type_key, meeting_type, title, rhythm, first_date, until_date, start_time, end_time, time_zone, modality, access_link, stopped_at, created_at, created_by, updated_at, updated_by, endless, carry_over, anchor_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, NULL)`,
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
        repeat.endless ? 1 : 0,
        repeat.carryOver ? 1 : 0,
      );
      const row = this.seriesRow(seriesId);
      ids.forEach((id, i) => {
        this.s.db.run('UPDATE meeting_details SET series_id = ?, series_date = ? WHERE meeting_id = ?', seriesId, dates[i]!, id);
        this.seedSession(row, id);
      });
      const extra = [
        skip.size ? `${skip.size} retirée${skip.size > 1 ? 's' : ''}` : '',
        moves.size ? `${moves.size} déplacée${moves.size > 1 ? 's' : ''}` : '',
        ownHours.size ? `${ownHours.size} à d’autres heures` : '',
      ]
        .filter(Boolean)
        .join(', ');
      this.recordSeries(
        firstItem.projectId,
        seriesId,
        'meetings.series_created',
        `Réunion qui se répète : « ${firstItem.title} », ${rhythmLabel(repeat.rhythm, first)}, ${repeat.endless ? `jusqu’à la fermeture du projet (${ids.length} premières séances)` : `${ids.length} séances`}${extra ? ` (${extra})` : ''}`,
        { rhythm: repeat.rhythm, firstDate: first, untilDate: until, sessions: ids.length, endless: !!repeat.endless, carryOver: !!repeat.carryOver, skipped: skip.size, moved: moves.size, ownHours: ownHours.size },
      );
      return ids[0]!;
    });
    return this.get(firstId);
  }

  /** Modifie la série d'un geste (voir le contrat `meetings.updateSeries`). */
  updateSeries(p: UpdateSeriesParams): MeetingSeries & { outcome: MeetingSeriesOutcome } {
    if (p.until !== undefined && p.endless !== undefined) throw new PosError('VALIDATION', 'Choisissez une dernière date, ou « sans fin ».', { field: 'until' });
    const wantedLink = p.accessLink === undefined ? undefined : judgedAccessLink(p.accessLink);
    const wantedHours = p.hours === undefined ? undefined : judgedHours(p.hours);
    const from = this.fromOf(p.from);
    const outcome = this.s.tx(() => {
      const row = this.seriesRow(p.seriesId);
      this.s.projects.assertWritable(this.s.projects.get(row.project_id));
      if (row.stopped_at) throw new PosError('VALIDATION', 'Cette série est arrêtée : modifiez ses séances une à une, ou planifiez une nouvelle série.');
      const anchor = anchorOf(row);
      const before = settingsOf(row);
      const after: Settings = {
        title: p.title?.trim() || before.title,
        hours: wantedHours === undefined ? before.hours : wantedHours,
        modality: p.modality === undefined ? before.modality : p.modality,
        link: wantedLink === undefined ? before.link : wantedLink,
      };
      const wasEndless = Number(row.endless) === 1;
      const endless = p.endless ? true : p.until !== undefined ? false : wasEndless;
      // Devenir sans fin : la série va au moins jusqu'à l'horizon (R3 : date de fin prévue du projet, trois mois au moins), par
      // tranche ; aucune séance déjà créée n'est retirée.
      const horizon = endless ? this.endlessTarget(row, anchor, row.rhythm, from) : null;
      const until = horizon ? (horizon > row.until_date ? horizon : row.until_date) : (p.until ?? row.until_date);
      if (!endless && until !== row.until_date) {
        const problem = untilProblem(anchor, row.rhythm, until, row.anchor_date ? 1 : 2, row.until_date);
        if (problem) throw new PosError('VALIDATION', problem, { field: 'until' });
      }
      const carryOver = p.carryOver === undefined ? Number(row.carry_over) === 1 : p.carryOver;
      const titleChanged = after.title !== before.title;
      const hoursChanged = !sameHours(after.hours, before.hours);
      const modalityChanged = after.modality !== before.modality;
      const linkChanged = after.link !== before.link;
      const endChanged = until !== row.until_date || endless !== wasEndless;
      const carryChanged = carryOver !== (Number(row.carry_over) === 1);
      if (!titleChanged && !hoursChanged && !modalityChanged && !linkChanged && !endChanged && !carryChanged) return NONE;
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
      this.writeSeries(row.id, { ...after, until, endless, carryOver });
      const fresh = this.seriesRow(row.id);
      if (until > row.until_date) {
        // Fin repoussée : les séances à venir d'après l'ancienne fin sont créées avec les réglages de la série ; une séance de la
        // série déjà à la corbeille pour cette date (fin rapprochée puis repoussée) est reprise au lieu d'être recréée (pas de doublon).
        result.added = this.addSessions(fresh, this.datesAfter(fresh, row.until_date, until, from), 'restore').added;
      } else if (until < row.until_date) {
        result.removed = this.trashOpenSessions(row, (s, plannedDate) => (s.date ?? plannedDate) > until && (s.date ?? plannedDate) >= from);
      }
      const parts = [
        titleChanged ? `titre « ${after.title} »` : null,
        hoursChanged || modalityChanged || linkChanged ? 'horaire, salle ou lien' : null,
        endless && !wasEndless ? 'jusqu’à la fermeture du projet' : until !== row.until_date && !endless ? `dernière séance le ${until}` : null,
        carryChanged ? (carryOver ? 'participants et ordre du jour repris d’une séance à la suivante' : 'participants et ordre du jour non repris') : null,
      ].filter(Boolean);
      this.recordSeries(row.project_id, row.id, 'meetings.series_changed', `Série « ${after.title} » modifiée : ${parts.join(', ')}`, { ...result, untilBefore: row.until_date, untilAfter: until, endless, carryOver });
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

  /**
   * R2 (D-480) : complète les séries sans fin du projet jusqu'à l'horizon (voir le contrat `meetings.extendSeries`). Les dates déjà
   * passées ne sont pas créées (une séance qu'on n'a pas tenue ne s'invente pas après coup). Projet en lecture seule : rien.
   */
  extendSeries(p: { projectId?: string | undefined; from: string }): { added: number } {
    const today = this.today();
    const asked = this.fromOf(p.from);
    const from = asked > addDays(today, 1) ? addDays(today, 1) : asked;
    // R3 (D-481) : sans projet (ouverture de l'application), tous les projets de l'espace qui ont une série sans fin en cours.
    const projectIds = p.projectId
      ? [this.s.projects.get(p.projectId).id]
      : this.s.db.all<{ project_id: string }>('SELECT DISTINCT project_id FROM meeting_series WHERE endless = 1 AND stopped_at IS NULL ORDER BY project_id').map((r) => r.project_id);
    let added = 0;
    for (const projectId of projectIds) {
      let project;
      try {
        project = this.s.projects.get(projectId);
        // Projet fermé (clôturé, archivé, supprimé) ou en lecture seule : la série s'arrête, plus aucune séance n'est créée.
        this.s.projects.assertWritable(project);
      } catch (e) {
        if (e instanceof PosError) continue;
        throw e;
      }
      const rows = this.s.db.all<SeriesRow>('SELECT * FROM meeting_series WHERE project_id = ? AND endless = 1 AND stopped_at IS NULL ORDER BY first_date, id', project.id);
      for (const row of rows) {
        const target = this.endlessTarget(row, anchorOf(row), row.rhythm, from);
        if (target <= row.until_date) continue;
        try {
          this.extendOne(row, target, from, (n) => (added += n));
        } catch (e) {
          // Une série qui ne peut plus créer de séance (type de réunion retiré de la méthode…) n'empêche pas les autres.
          if (!(e instanceof PosError)) throw e;
        }
      }
    }
    return { added };
  }

  /** R3 (D-481) : une tranche d'une série sans fin, dans une transaction. */
  private extendOne(row: SeriesRow, target: string, from: string, count: (n: number) => void): void {
    this.s.tx(() => {
      const tranche = trancheOf(this.datesAfter(row, row.until_date, target, from), target);
      const n = this.addSessions(row, tranche.dates, 'restore').added;
      this.s.db.run('UPDATE meeting_series SET until_date = ?, updated_at = ?, updated_by = ? WHERE id = ?', tranche.until, this.s.now(), this.s.actor.name, row.id);
      if (n) {
        this.recordSeries(
          row.project_id,
          row.id,
          'meetings.series_extended',
          `Série « ${row.title} » (jusqu’à la fermeture du projet) : ${n} séance${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''} jusqu’au ${longDate(tranche.until)}`,
          { added: n, untilAfter: tranche.until },
        );
      }
      count(n);
    });
  }

  /**
   * R3 (D-481) : jusqu'où une série sans fin doit aller, vue du jour `from` : dernière séance au plus tard à la date de fin prévue du
   * projet, ou trois mois devant (le plus loin des deux), puis coupée à une tranche d'au plus `SERIES_MAX_SESSIONS` séances après
   * la dernière déjà créée ; la tranche suivante viendra à la prochaine ouverture.
   */
  private endlessTarget(row: SeriesRow, anchor: string, rhythm: MeetingRhythm, from: string): string {
    const target = endlessUntil(anchor, rhythm, from, projectPlannedEnd(this.s.projects.get(row.project_id)));
    if (target <= row.until_date) return target;
    return trancheOf(this.datesAfter(row, row.until_date, target, from, SERIES_READ_LIMIT), target).until;
  }

  /** R3 (D-481) : dernière date de la première tranche d'une série sans fin planifiée depuis `first`. */
  private endlessTranche(first: string, rhythm: MeetingRhythm, projectId: string): string {
    const today = this.today();
    const target = endlessUntil(first, rhythm, today, projectPlannedEnd(this.s.projects.get(projectId)));
    return trancheOf(seriesDates(first, rhythm, target, SERIES_READ_LIMIT), target).until;
  }

  /** R2 (D-480) : ce que changerait un nouveau rythme (voir le contrat `meetings.planSeriesRhythm`). N'écrit rien. */
  planSeriesRhythm(p: RhythmParams): MeetingSeriesRhythmPlan {
    const row = this.seriesRow(p.seriesId);
    return this.rhythmPlan(row, p).plan;
  }

  /** R2 (D-480) : change le rythme de la série (voir le contrat `meetings.changeSeriesRhythm`). */
  changeSeriesRhythm(p: RhythmParams): MeetingSeries & { outcome: MeetingSeriesOutcome } {
    const outcome = this.s.tx(() => {
      const row = this.seriesRow(p.seriesId);
      this.s.projects.assertWritable(this.s.projects.get(row.project_id));
      const { plan, removed, realign } = this.rhythmPlan(row, p);
      // R3 (D-481) : séances déplacées à leur nouvelle date, avec tout ce qui y a été saisi (participants, ordre du jour, notes,
      // pièces, état) : seule la date change, et la date prévue suit (nouveau rythme).
      for (const k of plan.kept) this.s.db.run('UPDATE meeting_details SET series_date = ? WHERE meeting_id = ?', k.date, k.meetingId);
      for (const m of plan.moved) {
        const item = this.s.items.get(m.session.meetingId);
        const dateKey = findType(this.s.projects.methodOf(this.s.projects.get(item.projectId)), item.typeKey)?.roles?.date;
        if (!dateKey) throw new PosError('VALIDATION', `La séance ${item.ref} n’a pas de champ date : le rythme ne peut pas être changé.`);
        this.s.items.update({ id: item.id, rev: item.rev, fields: { [dateKey]: m.to } });
        this.s.db.run('UPDATE meeting_details SET series_date = ? WHERE meeting_id = ?', m.to, item.id);
      }
      // Séances qui ne bougent pas (datées avant le changement mais prévues après, tenues, annulées, préparées sans date possible) :
      // leur date prévue suit leur date réelle (ou s'efface), pour qu'aucune autre séance ne partage leur date prévue (aucun doublon
      // dans l'agenda exporté comme une règle ; une séance hors du nouveau rythme y reste un rendez-vous à part).
      for (const r of realign) this.s.db.run('UPDATE meeting_details SET series_date = ? WHERE meeting_id = ?', r.date, r.meetingId);
      // Séances encore telles que créées sans date possible : à la corbeille (on peut les reprendre), détachées de leur date prévue
      // pour qu'aucune reprise de date ne les ramène, ni qu'elles empêchent la création d'une séance au nouveau rythme.
      for (const s of removed) {
        this.s.db.run('UPDATE meeting_details SET series_date = NULL WHERE meeting_id = ?', s.meetingId);
        const item = this.s.items.get(s.meetingId);
        this.s.items.delete({ id: item.id, rev: item.rev });
      }
      const now = this.s.now();
      this.s.db.run(
        'UPDATE meeting_series SET rhythm = ?, anchor_date = ?, until_date = ?, updated_at = ?, updated_by = ? WHERE id = ?',
        p.rhythm,
        plan.start === row.first_date ? null : plan.start,
        plan.untilDate,
        now,
        this.s.actor.name,
        row.id,
      );
      const added = this.addSessions(this.seriesRow(row.id), plan.added, 'none').added;
      this.recordSeries(
        row.project_id,
        row.id,
        'meetings.series_rhythm_changed',
        `Série « ${row.title} » : nouveau rythme, ${plan.rhythmLabel}, à partir du ${longDate(plan.start)} (${plan.moved.length} séance${plan.moved.length > 1 ? 's' : ''} déplacée${plan.moved.length > 1 ? 's' : ''}, ${added} ajoutée${added > 1 ? 's' : ''}, ${removed.length} mise${removed.length > 1 ? 's' : ''} à la corbeille)`,
        {
          rhythmBefore: row.rhythm,
          rhythmAfter: p.rhythm,
          start: plan.start,
          added,
          removed: removed.length,
          kept: plan.kept.length,
          moved: plan.moved.map((m) => ({ meetingId: m.session.meetingId, from: m.from, to: m.to })),
          noDate: plan.noDate.length,
          sameDay: plan.sameDay.length,
        },
      );
      return { updated: 0, added, removed: removed.length, moved: plan.moved.length };
    });
    return { ...this.series(p.seriesId), outcome };
  }

  /* ------------------------------------------------------------ Aides */

  /**
   * Calcul d'un nouveau rythme (R3, D-481 : on recalcule les dates, on ne touche à rien d'autre). Séances datées avant `start` :
   * inchangées. À partir de `start`, dans l'ordre des dates : chaque séance **ouverte** prend la date suivante du nouveau rythme
   * (déplacée, ou déjà à sa date), avec tout ce qui y a été saisi. Une séance tenue, annulée ou sans date ne bouge pas, et son jour
   * n'accueille aucune autre séance. Les dates du nouveau rythme où une séance de la série retirée seule attend à la corbeille ne sont
   * pas reprises (l'exception est respectée). Plus de séances que de dates (série finie) : une séance encore telle que créée va à la
   * corbeille ; une séance préparée ou changée à la main garde sa date, et c'est dit. Plus de dates que de séances : elles sont
   * créées. Deux séances le même jour après le changement : dit dans l'aperçu.
   */
  private rhythmPlan(row: SeriesRow, p: RhythmParams): { plan: MeetingSeriesRhythmPlan; removed: MeetingSeriesSession[]; realign: { meetingId: string; date: string | null }[] } {
    if (row.stopped_at) throw new PosError('VALIDATION', 'Cette série est arrêtée : son rythme ne se change plus.');
    const from = this.fromOf(p.from);
    if (p.start < from) throw new PosError('VALIDATION', 'La première séance au nouveau rythme ne peut pas être avant aujourd’hui.', { field: 'start' });
    if (p.start < row.first_date) throw new PosError('VALIDATION', 'La première séance au nouveau rythme ne peut pas être avant la première séance de la série.', { field: 'start' });
    if (p.rhythm === row.rhythm && p.start === anchorOf(row)) throw new PosError('VALIDATION', 'C’est déjà le rythme de la série : rien ne change.', { field: 'rhythm' });
    const endless = Number(row.endless) === 1;
    if (!endless && p.start > row.until_date) throw new PosError('VALIDATION', `La première séance au nouveau rythme doit être au plus tard le ${longDate(row.until_date)}, dernière séance de la série.`, { field: 'start' });
    let until = endless ? endlessUntil(p.start, p.rhythm, from, projectPlannedEnd(this.s.projects.get(row.project_id))) : row.until_date;
    // Série finie : bornée comme avant. Série jusqu'à la fermeture du projet : coupée en tranche plus bas (jamais refusée pour sa
    // longueur, la personne n'a pas de fin à choisir).
    const problem = endless ? null : untilProblem(p.start, p.rhythm, until, 1);
    if (problem) throw new PosError('VALIDATION', problem, { field: 'rhythm' });
    const sessions = this.sessions(row);
    const movable: MeetingSeriesSession[] = [];
    const staying: MeetingSeriesSession[] = [];
    const realign: { meetingId: string; date: string | null }[] = [];
    const taken = new Set<string>();
    for (const s of sessions) {
      const planned = this.details(s.meetingId)?.series_date ?? null;
      if ((s.date ?? planned ?? '') < p.start) {
        // Datée avant le changement mais prévue après (avancée à la main) : elle ne bouge pas, sa date prévue devient la sienne.
        if (planned !== null && planned >= p.start && s.date !== null) realign.push({ meetingId: s.meetingId, date: s.date });
        continue;
      }
      if (s.date !== null && isOpen(s)) movable.push(s);
      else {
        staying.push(s);
        // Tenue ou annulée : son jour n'accueille aucune autre séance ; sans date : sa date prévue non plus.
        const day = s.date ?? planned;
        if (day !== null) taken.add(day);
        if (s.date !== null && planned !== s.date) realign.push({ meetingId: s.meetingId, date: s.date });
      }
    }
    const trashed = new Set(
      this.s.db
        .all<{ series_date: string }>(`SELECT d.series_date FROM meeting_details d JOIN items i ON i.id = d.meeting_id WHERE d.series_id = ? AND d.series_date IS NOT NULL AND i.deleted_at IS NOT NULL`, row.id)
        .map((r) => r.series_date),
    );
    // Les dates prévues des séances vivantes qui ne bougent pas restent à elles (`taken`) ; celles des séances avancées avant le
    // changement deviennent leur date réelle, avant le changement (`realign`).
    let free = seriesDates(p.start, p.rhythm, until, SERIES_READ_LIMIT).filter((d) => !taken.has(d) && !trashed.has(d));
    if (endless) {
      // Série jusqu'à la fermeture du projet : chaque séance à venir garde une date (la série s'allonge s'il le faut), et jamais plus
      // d'une tranche de séances créées d'un coup ; la suite viendra à l'ouverture suivante.
      const n = Math.min(Math.max(free.length, movable.length), movable.length + SERIES_MAX_SESSIONS);
      if (n !== free.length) {
        free = seriesDates(p.start, p.rhythm, '9999-12-31', SERIES_READ_LIMIT)
          .filter((d) => !taken.has(d) && !trashed.has(d))
          .slice(0, n);
        until = free.at(-1) ?? until;
      }
    }
    const wanted = seriesDates(p.start, p.rhythm, until, SERIES_READ_LIMIT);
    const kept: MeetingSeriesSession[] = [];
    const moved: MeetingSeriesRhythmPlan['moved'] = [];
    const noDate: MeetingSeriesSession[] = [];
    const removed: MeetingSeriesSession[] = [];
    movable.forEach((s, i) => {
      const to = free[i];
      if (to === undefined) {
        if (this.untouched(row, s)) removed.push(s);
        else {
          noDate.push(s);
          // Hors du nouveau rythme : plus de date prévue (rendez-vous à part dans l'agenda, jamais un doublon).
          realign.push({ meetingId: s.meetingId, date: null });
        }
      } else if (to === s.date) kept.push(s);
      else moved.push({ session: s, from: s.date!, to });
    });
    const added = free.slice(movable.length);
    // Jours où deux séances ou plus tomberaient (séance gardée à sa date faute de place, séance déplacée à la main, etc.).
    const byDay = new Map<string, string[]>();
    const put = (date: string | null, ref: string) => {
      if (date === null) return;
      byDay.set(date, [...(byDay.get(date) ?? []), ref]);
    };
    for (const s of sessions) if (!movable.includes(s)) put(s.date, s.ref);
    for (const s of [...kept, ...noDate]) put(s.date, s.ref);
    for (const m of moved) put(m.to, m.session.ref);
    for (const d of added) put(d, 'nouvelle séance');
    const sameDay = [...byDay].filter(([date, refs]) => refs.length > 1 && date >= p.start).map(([date, refs]) => ({ date, refs })).sort((a, b) => a.date.localeCompare(b.date));
    const plan: MeetingSeriesRhythmPlan = {
      rhythm: p.rhythm,
      rhythmLabel: rhythmLabel(p.rhythm, p.start),
      start: p.start,
      untilDate: until,
      kept,
      moved,
      staying,
      noDate,
      removed,
      added,
      skipped: wanted.filter((d) => d <= until && trashed.has(d) && !taken.has(d)),
      sameDay,
    };
    const total = sessions.length - removed.length + added.length;
    if (!endless && total > SERIES_MAX_SESSIONS) throw new PosError('VALIDATION', `Une série compte au plus ${SERIES_MAX_SESSIONS} séances : choisissez un rythme moins serré.`, { field: 'rhythm' });
    return { plan, removed, realign };
  }

  /**
   * Séance « non modifiée » (changement de rythme) : ouverte, à sa date prévue, avec le titre, les heures, la salle et le lien de la
   * série, et sans rien de propre (participants et ordre du jour tels que reçus, sans notes, pièce, proposition ni compte rendu).
   */
  protected untouched(row: SeriesRow, s: MeetingSeriesSession): boolean {
    if (!isOpen(s)) return false;
    const d = this.details(s.meetingId);
    if (!d || !d.series_date || s.date !== d.series_date) return false;
    if (s.title !== row.title || !sameHours(meetingHoursOfRow(d), meetingHoursOfRow(row)) || (d.modality ?? null) !== row.modality || (d.access_link ?? null) !== row.access_link) return false;
    return this.blank(s.meetingId) && this.contentSig(s.meetingId) === (d.carry_sig ?? this.initialSig(s.meetingId));
  }

  /**
   * Séance sans rien de propre : notes générales, pièces, propositions, compte rendu, notes d'un point (ou notes privées de
   * l'animateur), point marqué incertain, présence notée, enregistrement, journal ou repères de séance.
   */
  protected blank(meetingId: string): boolean {
    if ((this.details(meetingId)?.general_notes ?? '') !== '') return false;
    const own = (sql: string) => !!this.s.db.get(sql, meetingId);
    return !(
      own('SELECT 1 FROM meeting_attachments WHERE meeting_id = ?') ||
      own('SELECT 1 FROM meeting_proposals WHERE meeting_id = ?') ||
      own('SELECT 1 FROM meeting_minutes_drafts WHERE meeting_id = ?') ||
      own('SELECT 1 FROM meeting_minutes WHERE meeting_id = ?') ||
      own("SELECT 1 FROM meeting_agenda WHERE meeting_id = ? AND notes <> ''") ||
      own("SELECT 1 FROM meeting_participants WHERE meeting_id = ? AND attendance <> 'unknown'") ||
      own('SELECT 1 FROM meeting_agenda WHERE meeting_id = ? AND uncertain <> 0') ||
      own("SELECT 1 FROM meeting_private_notes WHERE meeting_id = ? AND text <> ''") ||
      own('SELECT 1 FROM meeting_spoken_marks WHERE meeting_id = ?') ||
      own('SELECT 1 FROM meeting_session_log WHERE meeting_id = ?') ||
      own('SELECT 1 FROM recordings WHERE meeting_id = ?')
    );
  }

  /** Empreinte des participants (nom, rôle, adresse, compte) et de l'ordre du jour (intitulé, élément) d'une séance, dans l'ordre. */
  protected contentSig(meetingId: string): string {
    const people = this.s.db.all<{ name: string; role: string | null; email: string | null; account_id: string | null }>('SELECT name, role, email, account_id FROM meeting_participants WHERE meeting_id = ? ORDER BY position, id', meetingId);
    const agenda = this.s.db.all<{ title: string; item_id: string | null }>('SELECT title, item_id FROM meeting_agenda WHERE meeting_id = ? ORDER BY position, id', meetingId);
    return checksumOf({ p: people.map((x) => [x.name, x.role, x.email, x.account_id]), a: agenda.map((x) => [x.title, x.item_id]) });
  }

  /** Empreinte d'une séance telle que créée (séance de R1, sans empreinte gardée) : ordre du jour de départ du type, sans participants. */
  protected initialSig(meetingId: string): string {
    const c = this.context(meetingId);
    const type = meetingTypeOf(c.config.config, this.details(meetingId)?.meeting_type);
    return checksumOf({ p: [], a: (type.agenda ?? []).map((t) => [t, null]) });
  }

  /**
   * Crochet appelé pour chaque séance créée par la série (planification, fin repoussée, série sans fin complétée, changement de
   * rythme) : garde l'empreinte de ce qu'elle a reçu. La couche de reprise (`service-series-carry.ts`) y recopie d'abord les
   * participants et l'ordre du jour de la séance précédente quand la série le demande.
   */
  protected seedSession(_row: SeriesRow, meetingId: string): void {
    this.s.db.run('UPDATE meeting_details SET carry_sig = ? WHERE meeting_id = ?', this.contentSig(meetingId), meetingId);
  }

  /** Dates du rythme en cours après `after` jusqu'à `until` comprises, à partir de `from`, au plus `limit` (une tranche). */
  private datesAfter(row: SeriesRow, after: string, until: string, from: string, limit = SERIES_MAX_SESSIONS): string[] {
    return seriesDates(anchorOf(row), row.rhythm, until, SERIES_READ_LIMIT)
      .filter((x) => x > after && x >= from)
      .slice(0, limit);
  }

  /**
   * Crée les séances des dates données avec les réglages de la série. `restore` : une séance de la série à la corbeille pour la même
   * date est reprise (jamais en double) ; `none` : elle n'est ni reprise ni recréée (exception d'une séance respectée).
   */
  private addSessions(row: SeriesRow, dates: readonly string[], trashed: 'restore' | 'none'): { added: number } {
    const set = settingsOf(row);
    let added = 0;
    for (const date of dates) {
      // Une séance de la série déjà là pour cette date prévue (annulée, déplacée…) : jamais une seconde.
      const live = this.s.db.get(`SELECT 1 FROM meeting_details d JOIN items i ON i.id = d.meeting_id WHERE d.series_id = ? AND d.series_date = ? AND i.deleted_at IS NULL`, row.id, date);
      if (live) continue;
      const old = this.s.db.get<{ id: string; rev: number }>(
        `SELECT i.id, i.rev FROM meeting_details d JOIN items i ON i.id = d.meeting_id
         WHERE d.series_id = ? AND d.series_date = ? AND i.deleted_at IS NOT NULL ORDER BY i.created_at DESC LIMIT 1`,
        row.id,
        date,
      );
      if (old) {
        if (trashed === 'none') continue;
        this.s.items.restore({ id: old.id, rev: Number(old.rev) });
        added++;
        continue;
      }
      const id = this.createMeeting({
        projectId: row.project_id,
        typeKey: row.type_key,
        title: set.title,
        date,
        meetingType: row.meeting_type,
        ...(set.modality ? { modality: set.modality } : {}),
        ...(set.link ? { accessLink: set.link } : {}),
        ...(set.hours ? { hours: set.hours } : {}),
      });
      this.s.db.run('UPDATE meeting_details SET series_id = ?, series_date = ? WHERE meeting_id = ?', row.id, date, id);
      this.seedSession(row, id);
      added++;
    }
    return { added };
  }

  private writeSeries(id: string, v: Settings & { until: string; endless: boolean; carryOver: boolean }): void {
    const now = this.s.now();
    this.s.db.run(
      'UPDATE meeting_series SET title = ?, start_time = ?, end_time = ?, time_zone = ?, modality = ?, access_link = ?, until_date = ?, endless = ?, carry_over = ?, updated_at = ?, updated_by = ? WHERE id = ?',
      v.title,
      v.hours?.start ?? null,
      v.hours?.end ?? null,
      v.hours?.timeZone ?? null,
      v.modality,
      v.link,
      v.until,
      v.endless ? 1 : 0,
      v.carryOver ? 1 : 0,
      now,
      this.s.actor.name,
      id,
    );
  }

  protected seriesRow(seriesId: string): SeriesRow {
    const row = this.s.db.get<SeriesRow>('SELECT * FROM meeting_series WHERE id = ?', seriesId);
    if (!row) throw new PosError('NOT_FOUND', 'Série de réunions introuvable.', { seriesId });
    // Projet relu : un projet inconnu de l'espace est refusé (une seule personne utilise l'outil, D-312 : aucun droit par compte).
    this.s.projects.get(row.project_id);
    return row;
  }

  /** Date du jour de la partie locale (horloge du service). */
  protected today(): string {
    return toIsoDate(new Date(this.s.now()));
  }

  /**
   * « Aujourd'hui » envoyé par l'écran (date du poste) : jamais plus d'un jour avant la date de la partie locale (écart de fuseau
   * toléré), pour qu'aucune séance passée ne soit touchée par une date ancienne.
   */
  protected fromOf(from: string): string {
    const floor = addDays(this.today(), -1);
    return from < floor ? floor : from;
  }

  /** Identifiants des séances non supprimées, dans l'ordre des dates (date de la réunion, sinon date prévue). */
  protected sessionIds(seriesId: string): string[] {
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

  protected seriesSessionOf(meetingId: string): MeetingSeriesSession {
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

  protected sessions(row: SeriesRow): MeetingSeriesSession[] {
    return this.sessionIds(row.id).map((id) => this.seriesSessionOf(id));
  }

  private refOf(row: SeriesRow, meetingId: string | null): MeetingSeriesRef {
    const ids = this.sessionIds(row.id);
    const at = meetingId === null ? -1 : ids.indexOf(meetingId);
    return {
      id: row.id,
      rhythm: row.rhythm,
      rhythmLabel: rhythmLabel(row.rhythm, anchorOf(row)),
      firstDate: row.first_date,
      untilDate: row.until_date,
      position: at === -1 ? null : at + 1,
      count: ids.length,
      stopped: row.stopped_at !== null,
      endless: Number(row.endless) === 1 && row.stopped_at === null,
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

  protected recordSeries(projectId: string, seriesId: string, action: string, summary: string, data: Record<string, unknown>): void {
    this.s.record({ projectId, entityKind: 'meeting_series', entityId: seriesId, action, data: { summary, ...data } });
  }
}
