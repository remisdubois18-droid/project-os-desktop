/**
 * Réunions — d'une réunion à l'autre (D-566) : réunions qui se répètent, points repris de la réunion précédente, suites de toutes les
 * réunions du projet. Chaque réunion d'une série reste une réunion ordinaire : la série n'est qu'un lien entre elles.
 */
import type { AgendaPoint, MeetingDetail, MeetingFollowUp, MeetingRepeat, MeetingSummary } from '../../../core/contracts/api/meetings';
import type { FieldValues } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { decisionFollowUps } from '../../../core/decisions/follow-up';
import { addDays, isIsoDate } from '../../../core/domain/dates';
import { displayValue } from '../../../core/domain/fields';
import { shiftWorkdays } from '../../../core/domain/link-timing';
import { findState, findType, findWorkflow, roleDate, roleField, roleValue, stateCategory } from '../../../core/domain/method-model';
import { foldText, plural } from '../../../core/domain/text';
import { dueOr } from '../../../core/domain/work-due';
import type { WorkCalendar } from '../../../core/domain/workdays';
import { pushTo } from '../../../core/domain/grouping';
import { compareSummaries } from '../../../core/meetings/order';
import { patternDate, repeatWords, SERIES_MAX, seriesDates } from '../../../core/meetings/recurrence';
import { numberedTitle, numberInTitle, titleWithNumber } from '../../../core/meetings/series-title';
import { DECIDED_IN, resolveRaidConfig } from '../../../core/raid';
import { readCalendarOf } from '../workcal/read';
import { MeetingContent } from './service-content';
import type { AgendaRow, DetailsRow, MeetingContext } from './service-support';
import { hasTable } from './spoken';

type ScheduleParams = Parameters<MeetingContent['schedule']>[0] & { repeat?: MeetingRepeat | undefined };
type FollowingChoice = { [K in 'title' | 'numbered' | 'hours' | 'access' | 'participants' | 'agenda']?: true | undefined } & { meetingId: string; shiftDays?: number | undefined };

/** Couche des séries et des reprises du service des réunions (voir `service.ts`). */
export abstract class MeetingAcrossSessions extends MeetingContent {
  override schedule(params: ScheduleParams): MeetingDetail {
    const { repeat, ...one } = params;
    if (!repeat) return super.schedule(one);
    // Toute la série naît, ou aucune réunion : même transaction que la première.
    const id = this.s.tx(() => {
      const first = super.schedule(one).meeting.id;
      this.createFollowing(first, repeat, one.fields);
      return first;
    });
    return this.get(id);
  }

  repeat(meetingId: string, repeat: MeetingRepeat): { created: number; detail: MeetingDetail } {
    const created = this.s.tx(() => this.createFollowing(meetingId, repeat));
    return { created, detail: this.get(meetingId) };
  }

  /** Jours de travail du projet, lus par le service : ils portent « chaque jour de travail » et le choix des jours non travaillés (D-680). */
  private workdays(c: MeetingContext): WorkCalendar {
    return readCalendarOf(this.s.db, null, { projectId: c.project.id }).calendar;
  }

  /** Crée les réunions suivantes à partir de `meetingId`, à la suite de sa série s'il en a une. */
  private createFollowing(meetingId: string, repeat: MeetingRepeat, extra: FieldValues = {}): number {
    const c = this.context(meetingId);
    this.assertContentWritable(c);
    const dateKey = c.type.roles?.date;
    const first = dateKey ? c.meeting.fields[dateKey] : null;
    if (!dateKey || !isIsoDate(first)) throw new PosError('VALIDATION', 'Donnez une date à la réunion avant de la répéter.');
    const details = this.ensureDetails(c);
    if (details.series_id && this.following(c, details).length > 0) {
      throw new PosError('CONFLICT', 'Cette réunion a déjà des réunions suivantes dans sa série. Répétez la dernière réunion pour prolonger la série.');
    }
    const calendar = this.workdays(c);
    const dates = seriesDates(first, repeat, details.series_origin, calendar).slice(1);
    if (dates.length === 0) throw new PosError('VALIDATION', 'Cette répétition ne donne aucune autre réunion : changez la dernière date ou le nombre de réunions.');
    const total = this.seriesRows(c, details).length + dates.length;
    if (total > SERIES_MAX) throw new PosError('VALIDATION', `Une série compte au plus ${SERIES_MAX} réunions.`);

    const seriesId = details.series_id ?? this.s.newEntityId();
    const origin = patternDate(first, details.series_origin, repeat.unit, calendar);
    const mark = (id: string) =>
      this.s.db.run('UPDATE meeting_details SET series_id = ?, series_unit = ?, series_interval = ?, series_origin = ? WHERE meeting_id = ?', seriesId, repeat.unit, repeat.interval, origin, id);
    mark(meetingId);
    if (details.series_id) this.s.db.run('UPDATE meeting_details SET series_unit = ?, series_interval = ?, series_origin = ? WHERE series_id = ? AND project_id = ?', repeat.unit, repeat.interval, origin, seriesId, c.project.id);

    // Champs repris : ceux que la méthode exige, plus la description et le responsable. Un résultat saisi en séance n'est pas recopié.
    const roles = c.type.roles ?? {};
    const kept: FieldValues = {};
    for (const f of c.type.fields) {
      if (f.key === dateKey || f.formula !== undefined) continue;
      if ((f.required || f.key === roles.description || f.key === roles.assignee) && c.meeting.fields[f.key] !== undefined) kept[f.key] = c.meeting.fields[f.key]!;
    }
    const points = this.agenda(meetingId).filter((p) => !p.itemId);
    const people = this.participants(meetingId);
    for (const [i, date] of dates.entries()) {
      const made = super.schedule({
        projectId: c.project.id,
        typeKey: c.meeting.typeKey,
        title: repeat.numbered ? numberedTitle(c.meeting.title, i + 1) : c.meeting.title,
        date,
        meetingType: details.meeting_type,
        fields: { ...kept, ...extra },
        phase: c.meeting.phase,
        agenda: [],
        ...(details.modality ? { modality: details.modality } : {}),
        ...(details.access_link ? { accessLink: details.access_link } : {}),
        ...(details.start_time && details.end_time && details.time_zone ? { hours: { start: details.start_time, end: details.end_time, timeZone: details.time_zone } } : {}),
      });
      const id = made.meeting.id;
      mark(id);
      // L'ordre du jour de cette réunion, tel qu'il a été préparé : un point type retiré ne revient pas.
      this.copyPoints(points, id);
      this.copyPeople(people, id);
    }
    this.record(this.context(meetingId), 'series_created', `Réunion répétée ${repeatWords(origin, repeat)} : ${plural(dates.length, 'réunion créée', 'réunions créées')}`, { seriesId, dates });
    return dates.length;
  }

  /** Copie des points libres absents de la cible (même intitulé), avec durée, intervenant et but ; jamais les notes. */
  private copyPoints(points: readonly AgendaPoint[], targetId: string): number {
    // Chaque point de la cible n'est apparié qu'une fois : deux points « Divers » gardent chacun leur durée.
    const known = new Map<string, AgendaPoint[]>();
    for (const p of this.agenda(targetId)) if (!p.itemId) pushTo(known, foldText(p.title), p);
    let n = 0;
    for (const p of points) {
      const same = known.get(foldText(p.title))?.shift();
      const plan = { durationMin: p.durationMin ?? null, presenter: p.presenter ?? null, purpose: p.purpose ?? null };
      const before = same && { durationMin: same.durationMin ?? null, presenter: same.presenter ?? null, purpose: same.purpose ?? null };
      if (before && Object.keys(plan).every((k) => plan[k as keyof typeof plan] === null || plan[k as keyof typeof plan] === before[k as keyof typeof plan])) continue;
      if (same) this.updateAgendaPoint({ id: same.id, ...(plan.durationMin ? { durationMin: plan.durationMin } : {}), ...(plan.presenter ? { presenter: plan.presenter } : {}), ...(plan.purpose ? { purpose: plan.purpose } : {}) });
      else this.addAgendaPoint({ meetingId: targetId, title: p.title, ...plan });
      n += 1;
    }
    return n;
  }

  /** Copie des participants absents de la cible ; la présence se constate à chaque réunion. */
  private copyPeople(people: ReturnType<MeetingAcrossSessions['participants']>, targetId: string): number {
    const known = new Set(this.participants(targetId).map((p) => p.name.toLocaleLowerCase('fr')));
    const missing = people.filter((p) => !known.has(p.name.toLocaleLowerCase('fr')));
    for (const p of missing) {
      this.addParticipant({ meetingId: targetId, name: p.name, attendance: 'unknown', ...(p.role ? { role: p.role } : {}), ...(p.email ? { email: p.email } : {}) });
    }
    return missing.length;
  }

  /** Réunions de la série placées après celle-ci et encore à tenir. */
  private following(c: MeetingContext, details: DetailsRow): { id: string; date: string | null }[] {
    const all = this.seriesRows(c, details);
    const at = all.findIndex((m) => m.id === c.meeting.id);
    return all.slice(at + 1).filter((m) => m.category !== 'done' && m.category !== 'cancelled');
  }

  private seriesContext(meetingId: string): { c: MeetingContext; details: DetailsRow; next: { id: string; date: string | null }[] } {
    const c = this.context(meetingId);
    this.assertContentWritable(c);
    const details = this.ensureDetails(c);
    if (!details.series_id) throw new PosError('VALIDATION', 'Cette réunion ne fait partie d’aucune série.');
    const next = this.following(c, details);
    if (next.length === 0) throw new PosError('VALIDATION', 'Aucune réunion suivante à tenir dans cette série.');
    return { c, details, next };
  }

  updateFollowing(p: FollowingChoice): { updated: number } {
    return this.s.tx(() => {
      const { c, details, next } = this.seriesContext(p.meetingId);
      const wanted = [p.title && 'titre', p.hours && 'heures', p.access && 'modalité et lien', p.participants && 'participants', p.agenda && 'ordre du jour', p.shiftDays && 'date'].filter((x): x is string => typeof x === 'string');
      if (wanted.length === 0) throw new PosError('VALIDATION', 'Choisissez ce qui doit être repris dans les réunions suivantes.');
      const points = p.agenda ? this.agenda(c.meeting.id).filter((x) => !x.itemId) : [];
      const people = p.participants ? this.participants(c.meeting.id) : [];
      const dateKey = c.type.roles?.date;
      const here = dateKey ? c.meeting.fields[dateKey] : null;
      // Série « chaque jour de travail » : le décalage saute aussi les jours non travaillés, sinon il en remettrait.
      const calendar = p.shiftDays && details.series_unit === 'day' ? this.workdays(c) : null;
      const shifted = new Map<string, string>();
      if (p.shiftDays && dateKey) {
        for (const m of next) {
          if (!m.date) continue;
          const date = calendar ? shiftWorkdays(calendar, m.date, p.shiftDays) : addDays(m.date, p.shiftDays);
          if (!date) throw new PosError('VALIDATION', 'Ce décalage ne donne aucun jour de travail. Choisissez moins de jours.');
          shifted.set(m.id, date);
        }
      }
      if (isIsoDate(here) && [...shifted.values()].some((date) => date <= here)) {
        throw new PosError('VALIDATION', 'Ce décalage placerait une réunion suivante avant celle-ci, ou le même jour. Choisissez moins de jours.');
      }
      // Une réunion posée un jour non travaillé et la suivante arriveraient le même jour de travail.
      if (new Set(shifted.values()).size < new Set(next.filter((m) => shifted.has(m.id)).map((m) => m.date)).size) {
        throw new PosError('VALIDATION', 'Ce décalage placerait deux réunions le même jour : l’une d’elles tombe un jour non travaillé. Déplacez-la d’abord à la main.');
      }
      // Le jour de la semaine se décale avec les dates : prolongée plus tard, la série garde son nouveau jour (D-680).
      if (details.series_unit === 'week') {
        for (const id of shifted.keys()) {
          const origin = this.s.db.get<{ o: string | null }>('SELECT series_origin AS o FROM meeting_details WHERE meeting_id = ?', id)?.o;
          if (isIsoDate(origin)) this.s.db.run('UPDATE meeting_details SET series_origin = ? WHERE meeting_id = ?', addDays(origin, p.shiftDays!), id);
        }
      }
      const number = numberInTitle(c.meeting.title);
      const titleOf = (current: string, step: number): string => {
        if (p.numbered) return numberedTitle(c.meeting.title, step);
        const own = numberInTitle(current);
        return own === null || own === number ? c.meeting.title : titleWithNumber(c.meeting.title, own);
      };
      for (const [i, m] of next.entries()) {
        const item = this.s.items.get(m.id);
        const fields = dateKey && shifted.has(m.id) ? { [dateKey]: shifted.get(m.id)! } : undefined;
        if (p.title || fields) this.s.items.update({ id: m.id, rev: item.rev, ...(p.title ? { title: titleOf(item.title, i + 1) } : {}), ...(fields ? { fields } : {}) });
        if (p.hours || p.access) {
          const hours = details.start_time && details.end_time && details.time_zone ? { start: details.start_time, end: details.end_time, timeZone: details.time_zone } : null;
          this.setAccess({ meetingId: m.id, ...(p.hours ? { hours } : {}), ...(p.access ? { modality: details.modality ?? null, accessLink: details.access_link ?? null } : {}) });
        }
        if (p.agenda) this.copyPoints(points, m.id);
        if (p.participants) this.copyPeople(people, m.id);
      }
      this.record(c, 'series_updated', `Repris dans ${plural(next.length, 'réunion suivante', 'réunions suivantes')} : ${wanted.join(', ')}`, { seriesId: details.series_id });
      return { updated: next.length };
    });
  }

  removeFollowing(meetingId: string): { removed: number; kept: number } {
    return this.s.tx(() => {
      const { c, details, next } = this.seriesContext(meetingId);
      let removed = 0;
      for (const m of next) {
        // Une réunion où quelqu'un a déjà écrit reste : elle s'efface à la main, en connaissance de cause.
        const written = this.s.db.get(
          `SELECT 1 FROM meeting_details d WHERE d.meeting_id = ? AND (d.general_notes <> '' OR EXISTS (SELECT 1 FROM meeting_agenda a WHERE a.meeting_id = d.meeting_id AND (a.notes <> '' OR a.outcome IS NOT NULL OR a.uncertain <> 0 OR a.item_id IS NOT NULL OR a.carried_from IS NOT NULL))
            OR EXISTS (SELECT 1 FROM meeting_attachments f WHERE f.meeting_id = d.meeting_id) OR EXISTS (SELECT 1 FROM meeting_proposals q WHERE q.meeting_id = d.meeting_id)
            OR EXISTS (SELECT 1 FROM meeting_minutes_drafts b WHERE b.meeting_id = d.meeting_id) OR EXISTS (SELECT 1 FROM meeting_minutes v WHERE v.meeting_id = d.meeting_id)
            OR EXISTS (SELECT 1 FROM links l WHERE l.to_id = d.meeting_id AND l.kind IN ('produced_by', ?))
            OR EXISTS (SELECT 1 FROM meeting_private_notes n WHERE n.meeting_id = d.meeting_id AND (n.agenda_id = '' OR EXISTS (SELECT 1 FROM meeting_agenda a WHERE a.id = n.agenda_id))))`,
          m.id,
          DECIDED_IN,
        );
        const recorded = hasTable(this.s.db, 'recordings') && this.s.db.get('SELECT 1 FROM recordings WHERE meeting_id = ?', m.id);
        if (written || recorded) continue;
        this.s.items.delete({ id: m.id, rev: this.s.items.get(m.id).rev });
        removed += 1;
      }
      if (removed) this.record(c, 'series_cut', `${plural(removed, 'réunion suivante mise', 'réunions suivantes mises')} à la corbeille`, { seriesId: details.series_id });
      return { removed, kept: next.length - removed };
    });
  }

  /* ------------------------------------------------------------ Points repris */

  carryOver(meetingId: string, pointIds: readonly string[]): AgendaPoint[] {
    return this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertAgendaWritable(c);
      const here = this.agenda(meetingId);
      const done = new Set(here.map((p) => p.carriedFrom).filter(Boolean));
      const linked = new Set(here.map((p) => p.itemId).filter(Boolean));
      const used = new Set<string>();
      let taken = 0;
      for (const id of new Set(pointIds)) {
        const row: AgendaRow = this.agendaRow(id);
        const from = this.context(row.meeting_id);
        if (from.project.id !== c.project.id || from.meeting.id === meetingId) throw new PosError('VALIDATION', 'Un point se reprend d’une autre réunion du même projet.');
        if (done.has(id)) continue;
        // Élément déjà à l'ordre du jour, ou mis à la corbeille : le point est repris par son intitulé, sans second lien.
        const item = row.item_id && !linked.has(row.item_id) ? this.safeItem(row.item_id) : null;
        // Point libre déjà présent sous le même intitulé (ordre du jour repris dans toute la série) : il est marqué, pas doublé.
        const twin = row.item_id ? undefined : here.find((p) => !p.itemId && !p.carriedFrom && !used.has(p.id) && foldText(p.title) === foldText(row.title));
        if (row.item_id && linked.has(row.item_id)) {
          this.s.db.run('UPDATE meeting_agenda SET carried_from = ? WHERE meeting_id = ? AND item_id = ?', id, meetingId, row.item_id);
        } else if (twin) {
          this.s.db.run('UPDATE meeting_agenda SET carried_from = ? WHERE id = ?', id, twin.id);
          used.add(twin.id);
        } else {
          const added = this.addAgendaPoint({
            meetingId,
            title: row.title,
            ...(item && !item.deletedAt ? { itemId: item.id } : {}),
            durationMin: row.duration_min ?? null,
            presenter: row.presenter ?? null,
            purpose: row.purpose ?? null,
          });
          this.s.db.run('UPDATE meeting_agenda SET carried_from = ? WHERE id = ?', id, added.id);
          if (added.itemId) linked.add(added.itemId);
        }
        // On voit dans la réunion d'origine que le point continue ailleurs. Tenue, annulée ou avec un compte rendu en cours, elle ne
        // change plus : son brouillon serait périmé, et sa publication refusée, par un geste fait ailleurs.
        const settled = from.category === 'done' || from.category === 'cancelled' || this.s.db.get('SELECT 1 FROM meeting_minutes_drafts WHERE meeting_id = ?', row.meeting_id);
        if (row.outcome !== 'postponed' && !settled) this.updateAgendaPoint({ id, outcome: 'postponed' });
        taken += 1;
      }
      if (taken) this.record(c, 'agenda_carried', `${plural(taken, 'point repris', 'points repris')} d’une réunion précédente`, {});
      return this.agenda(meetingId);
    });
  }

  /* ------------------------------------------------------------ Suites */

  followUps(projectId: string): MeetingFollowUp[] {
    const def = this.s.projects.methodOf(this.s.projects.get(projectId));
    const meetings = new Map(this.list(projectId).map((m) => [m.item.id, m]));
    const origin = new Map<string, MeetingSummary>();
    // Né en réunion, ou décision prise en réunion : même sens (de l'élément vers la réunion), une seule ligne par élément. Relié à
    // plusieurs réunions, il est rattaché à la plus ancienne. Un élément seulement à l'ordre du jour n'a aucun de ces deux liens.
    for (const kind of ['produced_by', DECIDED_IN]) {
      for (const l of this.s.links.list({ projectId, kind })) {
        const m = meetings.get(l.toId);
        if (!m) continue;
        const known = origin.get(l.fromId);
        if (!known || compareSummaries(m, known) < 0) origin.set(l.fromId, m);
      }
    }
    if (origin.size === 0) return [];
    const items = this.s.items.listReadable({ projectId, ids: [...origin.keys()] });
    const decisions = decisionFollowUps(def, resolveRaidConfig(def).config, items, []);
    return items.map((i) => {
      const type = findType(def, i.typeKey);
      const category = stateCategory(def, i.typeKey, i.state);
      // « À décider avant le » ne vaut que tant que la décision est à prendre, comme au registre des décisions.
      // La méthode peut aussi donner à ce champ le rôle d'échéance : une décision prise n'en a plus pour autant.
      const decision = decisions.get(i.id);
      const settled = category === 'done' || category === 'cancelled';
      const assignee = roleValue(type, 'assignee', i.fields);
      const m = origin.get(i.id)!;
      return {
        itemId: i.id,
        ref: i.ref,
        title: i.title,
        typeLabel: type?.label ?? i.typeKey,
        stateLabel: findState(findWorkflow(def, i.typeKey), i.state)?.label ?? i.state,
        category,
        assignee: assignee ? displayValue(roleField(type, 'assignee'), assignee as string) : null,
        due: decision && settled ? null : (dueOr(def, i, roleDate(type, i.fields, 'due')) ?? decision?.due ?? null),
        meeting: { id: m.item.id, ref: m.item.ref, title: m.item.title, date: m.date },
      };
    });
  }

  /** Ordre complet des points, tel que glissé à l'écran. */
  reorderAgenda(meetingId: string, ids: readonly string[]): AgendaPoint[] {
    return this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertAgendaWritable(c);
      const points = this.agenda(meetingId);
      const wanted = new Set(ids);
      if (wanted.size !== ids.length || ids.length !== points.length || points.some((p) => !wanted.has(p.id))) {
        throw new PosError('CONFLICT', 'L’ordre du jour a changé entre-temps : il est relu, refaites le déplacement.');
      }
      if (points.every((p, i) => p.id === ids[i])) return points;
      ids.forEach((id, i) => this.s.db.run('UPDATE meeting_agenda SET position = ? WHERE id = ?', i + 1, id));
      this.touch(meetingId);
      this.record(c, 'agenda_moved', 'Ordre des points modifié', {});
      return this.agenda(meetingId);
    });
  }
}

