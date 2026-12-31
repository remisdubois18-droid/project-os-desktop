/**
 * Réunions — contenu d'une réunion : planification, notes, accès, ordre du jour, participants, pièces jointes et propositions (US-053).
 */
import { existsSync, statSync, unlinkSync } from '../../util/fs';
import { isAbsolute, join, relative } from 'node:path';
import type { FileRef } from '../../../core/contracts/capture';
import { type AgendaOutcome, type AgendaPoint, type AgendaPurpose, type Attachment, type Attendance, type MeetingAccess, type MeetingDetail, type MeetingHours, type MeetingModality, type MeetingPrivateNotes, type MeetingProposal, type MeetingRecoveryCopy, CHANGED_ELSEWHERE, RECOVERY_KEY_PATTERN, type Participant, type Preparation, type ProposalAlert, MEETING_MODALITY_LABELS, meetingHoursLabel, meetingHoursOfRow } from '../../../core/contracts/api/meetings';
import type { FieldValues, Item, Proposal } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { ATTACHMENT_FILE_NAME, REFUSED_SENTENCES } from '../../../core/domain/team-files';
import { awaitedRefusal, isUnproven } from '../../workspace/awaited-contents';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { findType, typesWithTrait } from '../../../core/domain/method-model';
import { DECIDED_IN } from '../../../core/raid';
import { buildPreparation, meetingDate } from '../../../core/meetings/preparation';
import { AGENDA_OUTCOME_LABELS, unhandledPoints } from '../../../core/meetings/agenda-plan';
import { meetingTypeOf, resolveMeetingsConfig } from '../../../core/meetings/config';
import { alreadyListed, participantName } from '../../../core/meetings/participant-names';
import { acceptedAlertsSuffix, proposalAlerts } from '../../../core/meetings/similarity';
import { proposalNatures } from '../../../core/meetings/proposable';
import { NO_PEOPLE_REGISTRY, PEOPLE_REGISTRY_SERVICE, type PeopleRegistry } from '../../../core/people/fields';
import { assertPathId, copyFailureReason, ioCode } from '../../util/managed-file';
import { removeQuietly } from '../../util/files';
import { withoutPlace } from '../../util/photo-place';
import { readRefusal } from '../../util/temp-files';
import { placeNow } from '../../workspace/integrity';
import { dropRefused, withRealFile } from '../../workspace/kept-contents';
import { meetingHoursOf } from '../../workspace/meeting-hours';
import { folderFileName, projectFoldersOf } from '../../workspace/project-folders';
import { keepRemovedFile, removeKeeping } from '../../workspace/removed-files';
import { AGENDA_LINK_KIND, ATTACHMENT_CONTENT_ABSENT_MESSAGE, type AttachmentRow, MAX_ATTACHMENT_BYTES, MEETING_PATH_ID_MESSAGE, MEETING_SOURCE_KIND, type MeetingContext, judgedAccessLink, judgedHours, toAgenda, toParticipant } from './service-support';
import { hasTeamRight } from '../../../core/domain/project-writable';
import { MeetingMinutesInput } from './service-minutes-input';

/** Refuse d'écrire sur un texte changé ailleurs, et rend ce texte : l'écran réunit les deux (D-1071). */
function assertUnchanged(current: string, expected: string | undefined): void {
  if (expected !== undefined && expected !== current) throw new PosError('CONFLICT', 'Ce texte a été changé ailleurs entre-temps. Rien n’a été remplacé.', { reason: CHANGED_ELSEWHERE, current });
}

/** Couche du contenu du service des réunions (voir `service.ts`). */
export abstract class MeetingContent extends MeetingMinutesInput {
  get(meetingId: string): MeetingDetail {
    const c = this.context(meetingId);
    const details = this.details(meetingId);
    const editable = c.project.status === 'active' && !this.s.handedBack(c.project.id) && c.category !== 'cancelled' && hasTeamRight({ teamRights: this.s.teamRightsOf?.(this.s, c.project.id) ?? undefined }, 'reunions');
    return {
      meeting: c.meeting,
      meetingType: meetingTypeOf(c.config.config, details?.meeting_type),
      date: meetingDate(c.def, c.meeting),
      category: c.category,
      generalNotes: details?.general_notes ?? '',
      briefing: details?.briefing ?? '',
      editable: {
        agenda: editable && c.category !== 'done',
        content: editable,
      },
      agenda: this.agenda(meetingId),
      participants: this.participants(meetingId),
      attachments: this.attachments(meetingId),
      proposals: this.meetingProposals(c),
      produced: this.outcomes(c),
      minutesDraft: this.draftWithFreshness(c, meetingId),
      minutesVersions: this.versions(meetingId),
      modality: details?.modality ?? null,
      accessLink: details?.access_link ?? null,
      hours: meetingHoursOfRow(details),
      series: details?.series_id ? { id: details.series_id, unit: details.series_unit ?? 'week', interval: Number(details.series_interval ?? 1), origin: details.series_origin ?? null, meetings: this.seriesRows(c, details) } : null,
    };
  }

  /** Éléments nés en réunion, puis décisions qui y ont été prises sans y être nées (`decided_in`) ; jamais deux fois le même. */
  private outcomes(c: MeetingContext): Item[] {
    const born = this.produced(c);
    return [...born, ...this.decidedHereOf(c, new Map(born.map((i) => [i.id, i])))];
  }

  preparation(meetingId: string): Preparation {
    const c = this.context(meetingId);
    const prep = buildPreparation({
      method: c.def,
      meeting: c.meeting,
      items: this.s.items.listReadable({ projectId: c.project.id }),
      pendingProposals: this.s.proposals.list({ projectId: c.project.id, status: ['pending'] }),
      links: ['produced_by', DECIDED_IN].flatMap((kind) => this.s.links.list({ projectId: c.project.id, kind })),
      agendaItemIds: this.agenda(meetingId)
        .map((p) => p.itemId)
        .filter((x): x is string => !!x),
      today: toIsoDate(new Date(this.s.now())),
      meetingHours: meetingHoursOf(this.s.db, c.project.id),
    });
    return { ...prep, carry: this.pointsToCarry(c, prep) };
  }

  /** D-566 : points à reprendre, de la réunion précédente de la série si elle existe, sinon de la réunion précédente du projet. */
  private pointsToCarry(c: MeetingContext, prep: Preparation): Preparation['carry'] {
    const series = this.seriesRows(c, this.details(c.meeting.id));
    const before = series.slice(0, Math.max(0, series.findIndex((m) => m.id === c.meeting.id))).filter((m) => m.category !== 'cancelled');
    const from = before.at(-1) ?? prep.previousMeeting;
    if (!from) return null;
    const taken = new Set(this.agenda(c.meeting.id).map((p) => p.carriedFrom));
    const points = unhandledPoints(this.agenda(from.id)).filter((p) => !taken.has(p.id));
    return points.length ? { meeting: { id: from.id, ref: from.ref, date: from.date }, points: points.map((p) => ({ id: p.id, title: p.title, outcome: p.outcome ?? null })) } : null;
  }

  /* ------------------------------------------------------------ Planification et compléments */

  /**
   * `phase` (mandat D-288, L1-B) : étape de rattachement passée à `items.create` — même contrôle (`resolvePhase` du noyau :
   * étape connue de la méthode, méthode à étapes) et même défaut (absente : étape courante) ; la réunion naît dans son étape,
   * dans la transaction de la planification : un échec n'en laisse aucune, un nouvel essai n'en crée qu'une.
   */
  schedule(params: {
    projectId: string;
    typeKey?: string | undefined;
    title: string;
    date?: string | undefined;
    meetingType?: string | undefined;
    fields?: FieldValues | undefined;
    phase?: string | null | undefined;
    modality?: MeetingModality | undefined;
    accessLink?: string | undefined;
    hours?: MeetingHours | undefined;
    /** Ordre du jour de départ ; absent : celui du type de réunion (D-566 : une réunion d'une série reçoit celui de la première). */
    agenda?: readonly string[] | undefined;
  }): MeetingDetail {
    // Lien et heures jugés avant toute écriture (règle unique) : refusés, aucune réunion n'est créée.
    const accessLink = judgedAccessLink(params.accessLink ?? null);
    const hours = judgedHours(params.hours ?? null);
    const id = this.s.tx(() => {
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      const def = this.s.projects.methodOf(project);
      const types = typesWithTrait(def, 'meeting');
      if (types.length === 0) throw new PosError('VALIDATION', 'La méthode de ce projet ne comporte aucun type de réunion.');
      const type = params.typeKey ? types.find((t) => t.key === params.typeKey) : types[0];
      if (!type) throw new PosError('VALIDATION', `Le type « ${params.typeKey} » n’est pas un type de réunion de la méthode.`);
      const config = resolveMeetingsConfig(def).config;
      if (params.meetingType && !config.meetingTypes.some((t) => t.key === params.meetingType)) {
        throw new PosError('VALIDATION', `Type de réunion inconnu : ${params.meetingType}.`);
      }
      const meetingType = meetingTypeOf(config, params.meetingType);
      const fields: FieldValues = { ...(params.fields ?? {}) };
      const dateKey = type.roles?.date;
      if (params.date) {
        if (!dateKey) throw new PosError('VALIDATION', `Le type « ${type.label} » n’a pas de champ date.`);
        fields[dateKey] = params.date;
      }
      const item = this.s.items.create({ projectId: project.id, typeKey: type.key, title: params.title, fields, ...(params.phase !== undefined ? { phase: params.phase } : {}) });
      assertPathId(item.id, MEETING_PATH_ID_MESSAGE);
      const now = this.s.now();
      this.s.db.run(
        'INSERT INTO meeting_details (meeting_id, project_id, meeting_type, general_notes, updated_at, updated_by, modality, access_link, start_time, end_time, time_zone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        item.id,
        project.id,
        meetingType.key,
        '',
        now,
        this.s.actor.name,
        params.modality ?? null,
        accessLink,
        hours?.start ?? null,
        hours?.end ?? null,
        hours?.timeZone ?? null,
      );
      (params.agenda ?? meetingType.agenda ?? []).forEach((title, i) => {
        this.s.db.run(
          `INSERT INTO meeting_agenda (id, meeting_id, position, title, item_id, notes, uncertain, created_at, created_by, updated_at, updated_by)
           VALUES (?, ?, ?, ?, NULL, '', 0, ?, ?, ?, ?)`,
          this.s.newEntityId(),
          item.id,
          i + 1,
          title,
          now,
          this.s.actor.name,
          now,
          this.s.actor.name,
        );
      });
      this.s.record({
        projectId: project.id,
        entityKind: 'meeting',
        entityId: item.id,
        action: 'meetings.scheduled',
        // Modalité seulement : le lien d'accès (qui peut porter un code de réunion) n'entre jamais au Journal (r3-avant).
        data: {
          ref: item.ref,
          title: item.title,
          summary: `Réunion planifiée (${meetingType.label}${hours ? `, ${meetingHoursLabel(hours)}` : ''})`,
          meetingType: meetingType.key,
          ...(params.modality ? { modality: params.modality } : {}),
          ...(hours ? { hours } : {}),
        },
      });
      return item.id;
    });
    return this.get(id);
  }

  setMeetingType(meetingId: string, meetingType: string): MeetingDetail {
    this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertContentWritable(c);
      const type = c.config.config.meetingTypes.find((t) => t.key === meetingType);
      if (!type) throw new PosError('VALIDATION', `Type de réunion inconnu : ${meetingType}.`);
      const before = this.ensureDetails(c).meeting_type;
      if (before === meetingType) return;
      this.s.db.run('UPDATE meeting_details SET meeting_type = ?, updated_at = ?, updated_by = ? WHERE meeting_id = ?', meetingType, this.s.now(), this.s.actor.name, meetingId);
      this.record(c, 'type_changed', `Type de réunion : ${type.label}`, { before, after: meetingType });
    });
    return this.get(meetingId);
  }

  updateNotes(meetingId: string, generalNotes: string, expected?: string): MeetingDetail {
    this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertContentWritable(c);
      const before = this.ensureDetails(c).general_notes;
      if (before === generalNotes) return;
      assertUnchanged(before, expected);
      this.s.db.run('UPDATE meeting_details SET general_notes = ?, updated_at = ?, updated_by = ? WHERE meeting_id = ?', generalNotes, this.s.now(), this.s.actor.name, meetingId);
      this.record(c, 'notes_updated', 'Notes générales modifiées', {}, [{ field: 'generalNotes', before, after: generalNotes }]);
    });
    return this.get(meetingId);
  }

  /** D-1072 : texte de la page à lire avant, figé avec l'ordre du jour. */
  updateBriefing(meetingId: string, briefing: string, expected?: string): MeetingDetail {
    this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertAgendaWritable(c);
      const before = this.ensureDetails(c).briefing ?? '';
      if (before === briefing) return;
      assertUnchanged(before, expected);
      this.s.db.run('UPDATE meeting_details SET briefing = ?, updated_at = ?, updated_by = ? WHERE meeting_id = ?', briefing || null, this.s.now(), this.s.actor.name, meetingId);
      this.record(c, 'briefing_updated', 'Page à lire avant la réunion modifiée', {}, [{ field: 'briefing', before, after: briefing }]);
    });
    return this.get(meetingId);
  }

  /**
   * Mandat D-288, r3-avant (RD-1a) : modalité et lien d'accès. Lien jugé par la règle unique (`meetingAccessLink`) avant toute
   * écriture. Au Journal : la modalité, et « lien d'accès posé / changé / retiré » sans son texte. Rien d'écrit si rien ne change.
   */
  setAccess(p: { meetingId: string; modality?: MeetingModality | null | undefined; accessLink?: string | null | undefined; hours?: MeetingHours | null | undefined }): MeetingAccess {
    // Mandat D-288, heures : chaque valeur absente reste inchangée ; `null` la retire ; sinon elle est jugée avant toute écriture.
    const wantedLink = p.accessLink === undefined ? undefined : judgedAccessLink(p.accessLink);
    const wantedHours = p.hours === undefined ? undefined : judgedHours(p.hours);
    this.s.tx(() => {
      const c = this.context(p.meetingId);
      this.assertContentWritable(c);
      const before = this.ensureDetails(c);
      const modalityBefore = before.modality ?? null;
      const linkBefore = before.access_link ?? null;
      const hoursBefore = meetingHoursOfRow(before);
      const modality = p.modality === undefined ? modalityBefore : p.modality;
      const accessLink = wantedLink === undefined ? linkBefore : wantedLink;
      const hours = wantedHours === undefined ? hoursBefore : wantedHours;
      const hoursSame = (hoursBefore?.start ?? null) === (hours?.start ?? null) && (hoursBefore?.end ?? null) === (hours?.end ?? null) && (hoursBefore?.timeZone ?? null) === (hours?.timeZone ?? null);
      if (modalityBefore === modality && linkBefore === accessLink && hoursSame) return;
      this.s.db.run(
        'UPDATE meeting_details SET modality = ?, access_link = ?, start_time = ?, end_time = ?, time_zone = ?, updated_at = ?, updated_by = ? WHERE meeting_id = ?',
        modality,
        accessLink,
        hours?.start ?? null,
        hours?.end ?? null,
        hours?.timeZone ?? null,
        this.s.now(),
        this.s.actor.name,
        p.meetingId,
      );
      const parts: string[] = [];
      // La modalité est dite quand elle est envoyée (comme avant cette tranche) ou quand elle change.
      if (p.modality !== undefined || modalityBefore !== modality) parts.push(`Modalité : ${modality ? MEETING_MODALITY_LABELS[modality] : 'non précisée'}`);
      if (linkBefore !== accessLink) parts.push(accessLink === null ? 'lien d’accès retiré' : linkBefore === null ? 'lien d’accès posé' : 'lien d’accès changé');
      if (!hoursSame) parts.push(`Horaire : ${meetingHoursLabel(hours)}`);
      this.record(c, 'access_changed', parts.join(' ; '), { before: modalityBefore, after: modality, ...(!hoursSame ? { hoursBefore, hoursAfter: hours } : {}) });
      if (hoursBefore?.start !== hours?.start || hoursBefore?.end !== hours?.end) for (const hook of this.s.itemHooks.hours) hook(this.s, { meeting: c.meeting, before: hoursBefore, after: hours });
    });
    // Relance 1 (R1) : la modalité et le lien gardés seulement, jamais le détail complet (l'écran relit la réunion).
    const after = this.details(p.meetingId);
    // Heures rendues seulement si elles existent (absentes : journée entière) : la réponse d'une réunion sans heures est inchangée.
    const hours = meetingHoursOfRow(after);
    return { modality: after?.modality ?? null, accessLink: after?.access_link ?? null, ...(hours ? { hours } : {}) };
  }

  /**
   * Mandat D-288, r3-avant (RD-2g, D-299) : note privée de l'animateur, **propre à ce poste** (`meeting_private_notes`,
   * `stationTables`) : ni Journal, ni `get`, ni brouillon, ni recherche. Refus : projet clôturé, archivé ou supprimé (`FORBIDDEN`),
   * réunion annulée, point d'une autre réunion. Texte vide : la note est retirée.
   */
  savePrivateNotes(p: { meetingId: string; agendaId: string | null; text: string }): MeetingPrivateNotes {
    this.s.tx(() => {
      const c = this.context(p.meetingId);
      const refusal = projectWriteRefusal(c.project);
      if (refusal) throw new PosError('FORBIDDEN', refusal);
      if (c.category === 'cancelled') throw new PosError('IMMUTABLE', 'Cette réunion est annulée : son contenu n’est plus modifiable.');
      if (p.agendaId !== null && !this.agenda(p.meetingId).some((x) => x.id === p.agendaId)) throw new PosError('VALIDATION', 'Ce point n’appartient pas à cette réunion : rien n’a été écrit.');
      const key = p.agendaId ?? '';
      if (p.text.trim() === '') {
        this.s.db.run('DELETE FROM meeting_private_notes WHERE meeting_id = ? AND agenda_id = ?', p.meetingId, key);
        return;
      }
      this.s.db.run(
        `INSERT INTO meeting_private_notes (meeting_id, agenda_id, text, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (meeting_id, agenda_id) DO UPDATE SET text = excluded.text, updated_at = excluded.updated_at`,
        p.meetingId,
        key,
        p.text,
        this.s.now(),
      );
    });
    return this.privateNotes(p.meetingId);
  }

  /** Lecture à part des notes privées de ce poste (D-299). Notes d'un point retiré : non rendues. */
  privateNotes(meetingId: string): MeetingPrivateNotes {
    this.context(meetingId);
    const rows = this.s.db.all<{ agenda_id: string; text: string }>('SELECT agenda_id, text FROM meeting_private_notes WHERE meeting_id = ?', meetingId);
    const byPoint = new Map(rows.map((r) => [r.agenda_id, r.text]));
    return {
      general: byPoint.get('') ?? '',
      points: this.agenda(meetingId)
        .filter((x) => byPoint.has(x.id))
        .map((x) => ({ agendaId: x.id, text: byPoint.get(x.id)! })),
    };
  }

  /**
   * Constat SAP-01 (audit du 21/12/2026) : réunion d'une clé de copie de secours (`general:`, `minutes:` et `private-general:`
   * portent la réunion, `notes:` et `private:` le point de l'ordre du jour). `null` : point inconnu de cet espace.
   */
  private recoveryMeeting(key: string): string | null {
    const m = RECOVERY_KEY_PATTERN.exec(key);
    if (!m) throw new PosError('VALIDATION', 'Clé de copie de secours invalide : rien n’a été écrit.');
    if (m[1] !== 'notes' && m[1] !== 'private') return m[2]!;
    return this.s.db.get<{ meeting_id: string }>('SELECT meeting_id FROM meeting_agenda WHERE id = ?', m[2]!)?.meeting_id ?? null;
  }

  /**
   * Constat SAP-01 : copie de secours d'une saisie pas encore enregistrée (notes générales, notes d'un point, notes privées,
   * corrections du brouillon du compte rendu), gardée dans la base chiffrée de l'espace, **propre au poste** (`meeting_unsaved_copies`,
   * `stationTables`) : ni Journal, ni `get`, ni recherche, ni demande à l'IA. `value` nul : la copie est retirée (toujours permis).
   * Écriture refusée comme une note privée : projet clôturé, archivé ou supprimé (`FORBIDDEN`), réunion annulée (`IMMUTABLE`).
   */
  saveRecovery(p: { key: string; value: string | null; at?: string | undefined }): MeetingRecoveryCopy | null {
    return this.s.tx(() => {
      const meetingId = this.recoveryMeeting(p.key);
      if (p.value === null) {
        this.s.db.run('DELETE FROM meeting_unsaved_copies WHERE copy_key = ?', p.key);
        return null;
      }
      if (meetingId === null) throw new PosError('NOT_FOUND', 'Ce point de l’ordre du jour n’existe pas dans cet Espace de travail : rien n’a été écrit.');
      const c = this.context(meetingId);
      const refusal = projectWriteRefusal(c.project);
      if (refusal) throw new PosError('FORBIDDEN', refusal);
      // Comme `editable.content` : sinon la copie serait gardée sans qu'aucun écran ne la propose.
      if (this.s.handedBack(c.project.id)) throw new PosError('FORBIDDEN', 'Ce projet a été rendu depuis ce poste : son contenu n’y est plus modifiable.');
      if (c.category === 'cancelled') throw new PosError('IMMUTABLE', 'Cette réunion est annulée : son contenu n’est plus modifiable.');
      const now = this.s.now();
      const at = p.at !== undefined && p.at < now ? p.at : now;
      this.s.db.run(
        `INSERT INTO meeting_unsaved_copies (copy_key, meeting_id, value, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT (copy_key) DO UPDATE SET meeting_id = excluded.meeting_id, value = excluded.value, updated_at = excluded.updated_at`,
        p.key,
        meetingId,
        p.value,
        at,
      );
      return { value: p.value, at };
    });
  }

  /** Constat SAP-01 : lecture d'une copie de secours de ce poste ; nulle sans copie, ou pour un point qui n'existe plus (copie effacée). */
  recovery(key: string): MeetingRecoveryCopy | null {
    const meetingId = this.recoveryMeeting(key);
    if (meetingId === null) {
      // Point retiré de l'ordre du jour : sa copie, devenue sans objet, est effacée (relecture indépendante).
      this.s.tx(() => this.s.db.run('DELETE FROM meeting_unsaved_copies WHERE copy_key = ?', key));
      return null;
    }
    this.context(meetingId);
    const row = this.s.db.get<{ value: string; updated_at: string }>('SELECT value, updated_at FROM meeting_unsaved_copies WHERE copy_key = ? AND meeting_id = ?', key, meetingId);
    return row ? { value: row.value, at: row.updated_at } : null;
  }

  /* ------------------------------------------------------------ Ordre du jour */

  addAgendaPoint(params: {
    meetingId: string;
    title?: string | undefined;
    itemId?: string | undefined;
    durationMin?: number | null | undefined;
    presenter?: string | null | undefined;
    purpose?: AgendaPurpose | null | undefined;
  }): AgendaPoint {
    return this.s.tx(() => {
      const c = this.context(params.meetingId);
      this.assertAgendaWritable(c);
      this.ensureDetails(c);
      let title = params.title?.trim() ?? '';
      if (params.itemId) {
        const target = this.s.items.get(params.itemId);
        if (target.projectId !== c.project.id) throw new PosError('VALIDATION', 'Le point doit porter sur un élément du même projet.');
        if (target.deletedAt) throw new PosError('VALIDATION', 'Impossible d’inscrire un élément supprimé à l’ordre du jour.');
        if (target.id === c.meeting.id) throw new PosError('VALIDATION', 'Une réunion ne peut pas figurer à son propre ordre du jour.');
        if (this.s.db.get('SELECT 1 FROM meeting_agenda WHERE meeting_id = ? AND item_id = ?', c.meeting.id, target.id)) {
          throw new PosError('CONFLICT', `${target.ref} figure déjà à l’ordre du jour.`);
        }
        if (!title) title = `${target.ref} — ${target.title}`;
        this.s.links.create({ projectId: c.project.id, fromId: c.meeting.id, toId: target.id, kind: AGENDA_LINK_KIND });
      }
      if (!title) throw new PosError('VALIDATION', 'L’intitulé du point est obligatoire.', [{ path: 'title', message: 'L’intitulé du point est obligatoire.' }]);
      const position = Number(this.s.db.get<{ p: number | null }>('SELECT MAX(position) AS p FROM meeting_agenda WHERE meeting_id = ?', c.meeting.id)?.p ?? 0) + 1;
      const id = this.s.newEntityId();
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO meeting_agenda (id, meeting_id, position, title, item_id, notes, uncertain, duration_min, presenter, purpose, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, '', 0, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        c.meeting.id,
        position,
        title,
        params.itemId ?? null,
        params.durationMin ?? null,
        params.presenter?.trim() || null,
        params.purpose ?? null,
        now,
        this.s.actor.name,
        now,
        this.s.actor.name,
      );
      this.touch(c.meeting.id);
      this.record(c, 'agenda_added', `Point ajouté à l’ordre du jour : ${title}`, { agendaId: id, itemId: params.itemId ?? null });
      return toAgenda(this.agendaRow(id));
    });
  }

  updateAgendaPoint(params: {
    id: string;
    title?: string | undefined;
    notes?: string | undefined;
    notesBefore?: string | undefined;
    uncertain?: boolean | undefined;
    durationMin?: number | null | undefined;
    presenter?: string | null | undefined;
    purpose?: AgendaPurpose | null | undefined;
    outcome?: AgendaOutcome | null | undefined;
  }): AgendaPoint {
    return this.s.tx(() => {
      const row = this.agendaRow(params.id);
      const c = this.context(row.meeting_id);
      // D-565 : le plan du point (durée, intervenant, but) suit l'ordre du jour ; son devenir se pose en séance, comme les notes.
      const plan = {
        durationMin: params.durationMin === undefined ? (row.duration_min ?? null) : params.durationMin,
        presenter: params.presenter === undefined ? (row.presenter ?? null) : params.presenter?.trim() || null,
        purpose: params.purpose === undefined ? (row.purpose ?? null) : params.purpose,
      };
      const planBefore = { durationMin: row.duration_min ?? null, presenter: row.presenter ?? null, purpose: row.purpose ?? null };
      const planKeys = (['durationMin', 'presenter', 'purpose'] as const).filter((k) => plan[k] !== planBefore[k]);
      const outcomeBefore = row.outcome ?? null;
      const outcome = params.outcome === undefined ? outcomeBefore : params.outcome;
      if ((params.title !== undefined && params.title.trim() !== row.title) || planKeys.length > 0) this.assertAgendaWritable(c);
      else this.assertContentWritable(c);
      const next = {
        title: params.title?.trim() || row.title,
        notes: params.notes ?? row.notes,
        uncertain: params.uncertain === undefined ? Number(row.uncertain) === 1 : params.uncertain,
      };
      if (next.notes !== row.notes) assertUnchanged(row.notes, params.notesBefore);
      const changes: string[] = [];
      // Une clé par champ réellement changé, préfixée par le point : `title` seul heurterait le titre de la réunion.
      const keyed: { field: string; before: unknown; after: unknown }[] = [];
      if (next.title !== row.title) {
        changes.push('intitulé');
        keyed.push({ field: `agenda.${row.id}.title`, before: row.title, after: next.title });
      }
      if (next.notes !== row.notes) {
        changes.push('notes');
        keyed.push({ field: `agenda.${row.id}.notes`, before: row.notes, after: next.notes });
      }
      if (next.uncertain !== (Number(row.uncertain) === 1)) {
        changes.push(next.uncertain ? 'marqué incertain' : 'incertitude levée');
        keyed.push({ field: `agenda.${row.id}.uncertain`, before: Number(row.uncertain) === 1, after: next.uncertain });
      }
      for (const k of planKeys) {
        changes.push({ durationMin: 'durée', presenter: 'intervenant', purpose: 'but' }[k]);
        keyed.push({ field: `agenda.${row.id}.${k}`, before: planBefore[k], after: plan[k] });
      }
      if (outcome !== outcomeBefore) {
        changes.push(outcome ? AGENDA_OUTCOME_LABELS[outcome].toLocaleLowerCase('fr') : 'à traiter de nouveau');
        keyed.push({ field: `agenda.${row.id}.outcome`, before: outcomeBefore, after: outcome });
      }
      if (changes.length === 0) return toAgenda(row);
      this.s.db.run(
        'UPDATE meeting_agenda SET title = ?, notes = ?, uncertain = ?, duration_min = ?, presenter = ?, purpose = ?, outcome = ?, updated_at = ?, updated_by = ? WHERE id = ?',
        next.title,
        next.notes,
        next.uncertain ? 1 : 0,
        plan.durationMin,
        plan.presenter,
        plan.purpose,
        outcome,
        this.s.now(),
        this.s.actor.name,
        row.id,
      );
      this.touch(c.meeting.id);
      this.record(c, 'agenda_updated', `Point « ${next.title} » : ${changes.join(', ')}`, { agendaId: row.id }, keyed);
      return toAgenda(this.agendaRow(row.id));
    });
  }

  moveAgendaPoint(id: string, direction: 'up' | 'down'): AgendaPoint[] {
    return this.s.tx(() => {
      const row = this.agendaRow(id);
      const c = this.context(row.meeting_id);
      this.assertAgendaWritable(c);
      const points = this.agenda(c.meeting.id);
      const i = points.findIndex((p) => p.id === id);
      const j = direction === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= points.length) return points;
      const a = points[i]!;
      const b = points[j]!;
      this.s.db.run('UPDATE meeting_agenda SET position = ? WHERE id = ?', b.position, a.id);
      this.s.db.run('UPDATE meeting_agenda SET position = ? WHERE id = ?', a.position, b.id);
      this.touch(c.meeting.id);
      this.record(c, 'agenda_moved', `Point « ${a.title} » déplacé vers le ${direction === 'up' ? 'haut' : 'bas'}`, { agendaId: a.id });
      return this.agenda(c.meeting.id);
    });
  }

  removeAgendaPoint(id: string): null {
    return this.s.tx(() => {
      const row = this.agendaRow(id);
      const c = this.context(row.meeting_id);
      this.assertAgendaWritable(c);
      this.s.db.run('UPDATE meeting_proposals SET agenda_id = NULL WHERE agenda_id = ?', id);
      this.s.db.run('DELETE FROM meeting_agenda WHERE id = ?', id);
      // Sur ce poste, sa note privée et sa saisie pas encore enregistrée partent avec lui : l'écran l'a dit avant.
      this.s.db.run('DELETE FROM meeting_private_notes WHERE meeting_id = ? AND agenda_id = ?', c.meeting.id, id);
      this.s.db.run('DELETE FROM meeting_unsaved_copies WHERE copy_key IN (?, ?)', `notes:${id}`, `private:${id}`);
      if (row.item_id && !this.s.db.get('SELECT 1 FROM meeting_agenda WHERE meeting_id = ? AND item_id = ?', c.meeting.id, row.item_id)) {
        const link = this.s.links.list({ projectId: c.project.id, itemId: c.meeting.id, kind: AGENDA_LINK_KIND }).find((l) => l.fromId === c.meeting.id && l.toId === row.item_id);
        if (link) this.s.links.delete(link.id);
      }
      this.touch(c.meeting.id);
      this.record(c, 'agenda_removed', `Point retiré de l’ordre du jour : ${row.title}`, { agendaId: id, notes: row.notes });
      return null;
    });
  }

  /* ------------------------------------------------------------ Participants */

  protected assertUniqueName(meetingId: string, name: string, selfId?: string): void {
    const clash = this.participants(meetingId).find((p) => p.id !== selfId && p.name.toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'));
    if (clash) throw new PosError('CONFLICT', `« ${name} » figure déjà parmi les participants.`);
  }

  /**
   * Nom d'inscription d'un participant saisi (reuniv-4) : celui de sa fiche dans la liste des personnes, sinon le nom tapé, sans créer de fiche
   * (invité extérieur). Une personne déjà inscrite sous une autre écriture est refusée, comme le même nom.
   */
  private enteredName(meetingId: string, typed: string, selfId?: string): string {
    const list = this.s.service<PeopleRegistry>(PEOPLE_REGISTRY_SERVICE, () => NO_PEOPLE_REGISTRY).directory();
    const name = participantName(list, typed);
    const same = alreadyListed(list, name, this.participants(meetingId).filter((p) => p.id !== selfId));
    if (same) throw new PosError('CONFLICT', `« ${typed.trim()} » figure déjà parmi les participants${same.name === typed.trim() ? '' : `, sous le nom « ${same.name} »`}.`);
    return name;
  }

  /** Participant inscrit depuis l'écran ; la copie d'une réunion à l'autre garde, elle, les noms déjà inscrits (`addParticipant`). */
  enterParticipant(params: Parameters<MeetingContent['addParticipant']>[0]): Participant {
    return this.s.tx(() => this.addParticipant({ ...params, name: this.enteredName(params.meetingId, params.name) }));
  }

  addParticipant(params: {
    meetingId: string;
    name: string;
    role?: string | undefined;
    attendance?: Attendance | undefined;
    email?: string | null | undefined;
  }): Participant {
    return this.s.tx(() => {
      const c = this.context(params.meetingId);
      this.assertContentWritable(c);
      this.ensureDetails(c);
      const name = params.name.trim();
      if (!name) throw new PosError('VALIDATION', 'Indiquez le nom du participant.', [{ path: 'name', message: 'Nom obligatoire.' }]);
      this.assertUniqueName(c.meeting.id, name);
      const position = Number(this.s.db.get<{ p: number | null }>('SELECT MAX(position) AS p FROM meeting_participants WHERE meeting_id = ?', c.meeting.id)?.p ?? 0) + 1;
      const id = this.s.newEntityId();
      const email = params.email === undefined ? this.knownEmail(c.project.id, name) : params.email?.trim() || null;
      this.s.db.run(
        'INSERT INTO meeting_participants (id, meeting_id, position, name, role, attendance, email) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id,
        c.meeting.id,
        position,
        name,
        params.role?.trim() || null,
        params.attendance ?? 'unknown',
        email,
      );
      this.touch(c.meeting.id);
      // Mandat D-288, suites-cr (D-310 Q6) : jamais l'adresse au journal, seulement le fait qu'il y en a une.
      this.record(c, 'participant_added', `Participant ajouté : ${name}`, { participantId: id, ...(email ? { withEmail: true } : {}) });
      return toParticipant(this.participantRow(id));
    });
  }

  /** Dernière adresse écrite pour cette personne dans une réunion du même projet (D-639) : elle n'est plus à retaper. */
  private knownEmail(projectId: string, name: string): string | null {
    return (
      this.s.db.get<{ email: string }>(
        `SELECT p.email AS email FROM meeting_participants p JOIN items i ON i.id = p.meeting_id
         WHERE i.project_id = ? AND i.deleted_at IS NULL AND p.name = ? AND p.email IS NOT NULL
         ORDER BY p.rowid DESC LIMIT 1`,
        projectId,
        name,
      )?.email ?? null
    );
  }

  updateParticipant(params: {
    id: string;
    name?: string | undefined;
    role?: string | null | undefined;
    attendance?: Attendance | undefined;
    email?: string | null | undefined;
  }): Participant {
    return this.s.tx(() => {
      const row = this.participantRow(params.id);
      const c = this.context(row.meeting_id);
      this.assertContentWritable(c);
      const typed = params.name?.trim() || row.name;
      const name = typed === row.name ? typed : this.enteredName(c.meeting.id, typed, row.id);
      if (name !== row.name) this.assertUniqueName(c.meeting.id, name, row.id);
      const role = params.role === undefined ? row.role : params.role?.trim() || null;
      const attendance = params.attendance ?? row.attendance;
      const previousEmail = row.email ?? null;
      const email = params.email === undefined ? previousEmail : params.email?.trim() || null;
      if (name === row.name && role === row.role && attendance === row.attendance && email === previousEmail) return toParticipant(row);
      this.s.db.run('UPDATE meeting_participants SET name = ?, role = ?, attendance = ?, email = ? WHERE id = ?', name, role, attendance, email, row.id);
      this.touch(c.meeting.id);
      // Mandat D-288, suites-cr (D-310 Q6) : l'adresse n'est jamais écrite au journal ; seul son changement est dit.
      const emailNote = email === previousEmail ? '' : email === null ? ' (adresse retirée)' : previousEmail === null ? ' (adresse ajoutée)' : ' (adresse modifiée)';
      this.record(c, 'participant_updated', `Participant modifié : ${name}${emailNote}`, {
        participantId: row.id,
        attendance,
        ...(email !== previousEmail ? { emailChanged: true } : {}),
      });
      return toParticipant(this.participantRow(row.id));
    });
  }

  removeParticipant(id: string): null {
    return this.s.tx(() => {
      const row = this.participantRow(id);
      const c = this.context(row.meeting_id);
      this.assertContentWritable(c);
      this.s.db.run('DELETE FROM meeting_participants WHERE id = ?', id);
      this.touch(c.meeting.id);
      this.record(c, 'participant_removed', `Participant retiré : ${row.name}`, { participantId: id });
      return null;
    });
  }

  /* ------------------------------------------------------------ Pièces jointes (C5, L4.7) */

  /**
   * Pièce jointe, en deux temps : `sourcePath` (fichier de ce poste) dépose le contenu au magasin de l'espace, puis rappelle la
   * méthode avec `fileRef` et `projectId`, qui écrit la ligne et pose le fichier à son chemin. Jamais le chemin d'origine en base.
   */
  async addAttachment(p: { meetingId: string; sourcePath?: string; fileRef?: FileRef; projectId?: string; asIs?: true }): Promise<Attachment> {
    if ((p.sourcePath === undefined) === (p.fileRef === undefined)) {
      throw new PosError('VALIDATION', 'Donnez soit le fichier de ce poste (« sourcePath »), soit sa référence déjà déposée (« fileRef » et « projectId »).');
    }
    const c = this.context(p.meetingId);
    assertPathId(c.meeting.id, MEETING_PATH_ID_MESSAGE);
    this.assertContentWritable(c);
    if (p.sourcePath !== undefined) {
      const deps = this.deps;
      if (!deps) {
        throw new PosError('UNSUPPORTED', 'Le magasin des contenus de l’Espace de travail n’est pas branché : pièce jointe impossible.');
      }
      // La version d'un document, jointe à la réunion, peut n'être que dans le magasin (D-500).
      let added = false;
      let placeRemoved = false;
      const ref = await withRealFile(this.s.db, placeNow(this.s.db, this.s.info.directory, p.sourcePath), async (source) => {
        let size: number;
        try {
          const st = statSync(source);
          if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier.');
          size = st.size;
        } catch (e) {
          throw readRefusal(e, source);
        }
        if (size > MAX_ATTACHMENT_BYTES) {
          throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${MAX_ATTACHMENT_BYTES / 1024 / 1024} Mo.`);
        }
        // Dépôt dans le magasin : jamais une opération (empreinte calculée pendant la copie, borne confirmée).
        return withoutPlace(source, { keep: p.asIs === true || deps.keepsPhotoPlace(), maxBytes: MAX_ATTACHMENT_BYTES }, (path, removed) => {
          placeRemoved = removed;
          return deps.files.stage(path, { maxBytes: MAX_ATTACHMENT_BYTES, onAdded: () => (added = true) });
        });
      });
      const attachment = await dropRefused(this.s.db, { sha256: ref.sha256, added }, () => this.s.outsideOperation(() => deps.call({ meetingId: p.meetingId, fileRef: ref, projectId: c.project.id })));
      return placeRemoved ? { ...attachment, placeRemoved } : attachment;
    }
    const ref = p.fileRef!;
    if (p.projectId !== c.project.id) {
      throw new PosError('VALIDATION', 'Le projet de la référence n’est pas celui de la réunion : pièce refusée.');
    }
    // Le nom gardé ici est celui qu'accepte l'arrivée chez un collègue (`attachmentRefusal`).
    const fileName = ATTACHMENT_FILE_NAME.meetings(ref.fileName);
    // Identifiant de la ligne créé dans l'opération ; le chemin déclaré en découle, déterministe.
    const id = this.s.newEntityId();
    assertPathId(id, MEETING_PATH_ID_MESSAGE);
    const relativePath = `files/meetings/${c.meeting.id}/${id}-${fileName}`;
    const files = this.deps?.files ?? null;
    const folders = projectFoldersOf(this.s.db);
    // Projet rangé dans son dossier (D-485) : la pièce y est copiée, sous un nom qui dit sa réunion.
    const own = files?.has(ref) && folders?.hasFolder(c.project.id) ? await files.lend(ref, (source) => folders.place(c.project.id, { rel: relativePath, wanted: folderFileName(c.meeting, fileName), source, sha256: ref.sha256 })) : null;
    let placed = false;
    if (files && own === null) {
      if (files.has(ref)) {
        try {
          await files.materialize(ref, relativePath);
          placed = true;
        } catch (e) {
          // Rien n'est posé, rien n'est enregistré — la garantie « copie » d'avant C5.
          throw new PosError('INTERNAL', `La copie du fichier dans l’Espace de travail a échoué (${copyFailureReason(e)}) ; rien n’a été joint à la réunion.`, { cause: ioCode(e) });
        }
      } else {
        throw new PosError('NOT_FOUND', ATTACHMENT_CONTENT_ABSENT_MESSAGE);
      }
    }
    try {
      this.s.tx(() => {
        this.ensureDetails(c);
        // Projet rangé dans son dossier pendant la copie : la pièce resterait à l'écart.
        if (own === null && folders?.hasFolder(c.project.id)) throw new PosError('CONFLICT', 'Le dossier de ce projet a changé pendant la copie. Recommencez.');
        own?.commit();
        this.s.db.run(
          'INSERT INTO meeting_attachments (id, meeting_id, project_id, file_name, relative_path, size, sha256, added_at, added_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          id, c.meeting.id, c.project.id, fileName, relativePath, ref.size, ref.sha256, this.s.now(), this.s.actor.name,
        );
        this.touch(c.meeting.id);
        this.record(c, 'attachment_added', `Pièce jointe ajoutée : ${fileName}`, { attachmentId: id, fileName });
      });
    } catch (e) {
      if (placed) removeQuietly(join(this.s.info.directory, ...relativePath.split('/')));
      await own?.undo();
      throw e;
    }
    return this.seenAttachment(id);
  }

  /** La pièce va dans la corbeille de ce poste (D-1031), sauf si son contenu n'existe plus ici, ou si l'application la refuse (`unwanted`). */
  async removeAttachment(id: string, unwanted?: true): Promise<null> {
    const row = this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Pièce jointe introuvable.', { id });
    const path = join(this.s.info.directory, ...row.relative_path.split('/'));
    // Une ligne reçue d'un autre poste peut porter un chemin hostile : jamais de suppression hors du dossier de la réunion.
    assertPathId(row.meeting_id, MEETING_PATH_ID_MESSAGE);
    const inside = relative(join(this.s.info.directory, 'files', 'meetings', row.meeting_id), path);
    if (!inside || inside.startsWith('..') || isAbsolute(inside)) {
      throw new PosError('VALIDATION', 'Pièce jointe invalide : son fichier n’est pas dans le dossier de la réunion. Rien n’a été appliqué.');
    }
    this.assertContentWritable(this.context(row.meeting_id));
    const files = isUnproven(this.s.db, { sha256: row.sha256, by: { source: 'meeting_attachments', owner: row.id } }) ? null : (this.deps?.files ?? null);
    const remove = (kept: boolean) => this.s.tx(() => {
      const c = this.context(row.meeting_id);
      this.assertContentWritable(c);
      projectFoldersOf(this.s.db)?.discard(row.relative_path, row.sha256);
      if (this.s.db.run('DELETE FROM meeting_attachments WHERE id = ?', id).changes === 0) throw new PosError('NOT_FOUND', 'Pièce jointe introuvable.', { id });
      if (kept) keepRemovedFile(this.s, { id, source: 'meeting_attachments', projectId: c.project.id, itemId: row.meeting_id, fileName: row.file_name, size: Number(row.size), sha256: row.sha256, addedAt: row.added_at, addedBy: row.added_by });
      this.touch(c.meeting.id);
      this.record(c, 'attachment_removed', `Pièce jointe retirée : ${row.file_name}`, { attachmentId: id, fileName: row.file_name, sha256: row.sha256 });
    });
    if (unwanted) remove(false);
    else await removeKeeping(this.s, files, this.attachmentRef(row), async (): Promise<string | null> => (inside.startsWith(`${row.id}-`) ? (await this.seenAttachment(id)).absolutePath : null), remove);
    try {
      // Un chemin reçu qui mène au fichier d'une autre pièce : seule la ligne part.
      if (inside.startsWith(`${row.id}-`) && existsSync(path)) unlinkSync(path);
    } catch {
      /* fichier verrouillé par une autre application : la référence est retirée, le fichier reste sur le disque */
    }
    return null;
  }

  /**
   * Rétablit le fichier d'une pièce jointe dont la ligne est connue mais le fichier absent : repose le contenu du magasin de ce
   * poste au chemin déclaré, jamais par-dessus un élément présent. Aucune écriture en base ni événement : permis quel que soit
   * le statut du projet (`assertContentWritable` n'est volontairement pas exigé).
   */
  async restoreAttachmentFile(id: string): Promise<Attachment> {
    const row = this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Pièce jointe introuvable.', { id });
    const current = await this.seenAttachment(id);
    if (current.file.state === 'available' || current.file.state === 'modified') {
      throw new PosError('CONFLICT', 'Le fichier de cette pièce jointe est présent : rien à rétablir.');
    }
    if (current.file.state === 'inaccessible') {
      throw new PosError('CONFLICT', 'Un élément occupe le chemin de cette pièce jointe : rétablissement impossible sans l’écraser.');
    }
    if (current.file.awaited) throw awaitedRefusal(`Le fichier de « ${row.file_name} »`, current.file.awaited);
    if (current.file.refused) throw new PosError('CONFLICT', REFUSED_SENTENCES[current.file.refused]);
    const files = this.deps?.files ?? null;
    const present = files ? this.restorable(row) : false;
    if (!present || !files) {
      throw new PosError('CONFLICT', 'Le contenu de cette pièce jointe n’est pas sur ce poste : il ne peut pas être rétabli ici.');
    }
    try {
      const folders = projectFoldersOf(this.s.db);
      if (folders?.placeOf(row.relative_path)) await files.lend(this.attachmentRef(row), (source) => folders.replace(row.relative_path, source));
      else await files.materialize(this.attachmentRef(row), row.relative_path);
    } catch (e) {
      // Le chemin s'est occupé entre le relevé et la pose : jamais d'écrasement (même refus qu'un chemin
      // déjà occupé), sinon cause lisible — la ligne n'est en aucun cas modifiée ni retirée.
      if ((await this.seenAttachment(id)).file.state !== 'missing') {
        throw new PosError('CONFLICT', 'Un élément occupe le chemin de cette pièce jointe : rétablissement impossible sans l’écraser.');
      }
      throw new PosError('INTERNAL', `Le rétablissement du fichier a échoué (${copyFailureReason(e)}) ; la pièce jointe n’a pas été modifiée.`, { cause: ioCode(e) });
    }
    return this.seenAttachment(id);
  }

  /* ------------------------------------------------------------ Propositions (UC-33, UC-34, UC-35) */

  protected proposableType(c: MeetingContext, typeKey: string): ObjectTypeDef {
    const type = findType(c.def, typeKey);
    if (!type) throw new PosError('VALIDATION', `Le type « ${typeKey} » n’existe pas dans la méthode du projet.`);
    // Mandat D-288, atelier-exigence : l'exigence est le type du rôle « Exigences » déclaré par la méthode (`proposable.ts`).
    if (proposalNatures(c.def, type).length === 0) {
      throw new PosError('VALIDATION', `Une réunion ne peut proposer que des actions, des décisions, des exigences, des risques ou des réserves (type « ${type.label} » refusé).`);
    }
    return type;
  }

  checkProposal(params: { meetingId: string; targetTypeKey: string; title: string }): ProposalAlert[] {
    const c = this.context(params.meetingId);
    this.proposableType(c, params.targetTypeKey);
    return proposalAlerts({
      method: c.def,
      targetTypeKey: params.targetTypeKey,
      title: params.title,
      items: this.s.items.listReadable({ projectId: c.project.id }),
      pendingProposals: this.s.proposals.list({ projectId: c.project.id, status: ['pending'] }),
    });
  }

  createProposal(params: {
    meetingId: string;
    agendaId?: string | undefined;
    targetTypeKey: string;
    title: string;
    fields?: FieldValues | undefined;
    excerpt?: string | undefined;
    presented?: { attachmentId: string; slide?: number | undefined } | undefined;
  }): MeetingProposal {
    const proposalId = this.s.tx(() => {
      const c = this.context(params.meetingId);
      this.assertContentWritable(c);
      this.proposableType(c, params.targetTypeKey);
      if (params.agendaId) {
        const row = this.agendaRow(params.agendaId);
        if (row.meeting_id !== c.meeting.id) throw new PosError('VALIDATION', 'Le point indiqué n’appartient pas à cette réunion.');
      }
      const presented = params.presented ? this.presentedSource(c, params.presented) : null;
      this.ensureDetails(c);
      const p = this.s.proposals.create({
        projectId: c.project.id,
        sourceKind: MEETING_SOURCE_KIND,
        sourceId: c.meeting.id,
        sourceExcerpt: params.excerpt?.trim() || null,
        targetTypeKey: params.targetTypeKey,
        payload: { title: params.title, ...(params.fields ? { fields: params.fields } : {}) },
      });
      this.s.db.run('INSERT INTO meeting_proposals (proposal_id, meeting_id, agenda_id) VALUES (?, ?, ?)', p.id, c.meeting.id, params.agendaId ?? null);
      if (presented) {
        this.record(c, 'proposal_presented', `Proposition « ${params.title} » faite pendant la projection de « ${presented.fileName} »${presented.slide ? `, diapositive ${presented.slide}` : ''}`, { proposalId: p.id, presented });
      }
      this.touch(c.meeting.id);
      return p.id;
    });
    const detail = this.get(params.meetingId);
    return detail.proposals.find((x) => x.proposal.id === proposalId)!;
  }

  protected meetingOfProposal(id: string): { proposal: Proposal; c: MeetingContext } {
    const proposal = this.s.proposals.get(id);
    const row = this.s.db.get<{ meeting_id: string }>('SELECT meeting_id FROM meeting_proposals WHERE proposal_id = ?', id);
    if (proposal.sourceKind !== MEETING_SOURCE_KIND || !row) throw new PosError('VALIDATION', 'Cette proposition ne provient pas d’une réunion.');
    return { proposal, c: this.context(row.meeting_id) };
  }

  /** Alertes calculées au moment de la décision humaine : conservées dans l'historique (arbitrage tracé). */
  protected alertsAtDecision(c: MeetingContext, proposal: Proposal): ProposalAlert[] {
    return proposalAlerts({
      method: c.def,
      targetTypeKey: proposal.targetTypeKey,
      title: proposal.payload.title,
      items: this.s.items.list({ projectId: c.project.id }),
      pendingProposals: this.s.proposals.list({ projectId: c.project.id, status: ['pending'] }),
      selfProposalId: proposal.id,
    });
  }

  /**
   * Validation humaine explicite (UC-33) : seul un appel de l'utilisateur crée l'objet officiel.
   * Les alertes éventuelles n'empêchent pas l'acceptation mais sont enregistrées avec la décision.
   */
  acceptProposal(params: { id: string; overrides?: { title?: string | undefined; fields?: FieldValues | undefined } | undefined; note?: string | undefined }): { proposal: Proposal; item: Item } {
    return this.s.tx(() => {
      const { proposal, c } = this.meetingOfProposal(params.id);
      this.s.projects.assertWritable(c.project);
      const alerts = proposal.status === 'pending' ? this.alertsAtDecision(c, proposal) : [];
      const result = this.s.proposals.accept(params);
      if (findType(c.def, proposal.targetTypeKey)?.traits.includes('decision')) {
        this.s.links.create({ projectId: c.project.id, fromId: result.item.id, toId: c.meeting.id, kind: 'decided_in' });
      }
      this.touch(c.meeting.id);
      const modified = result.item.origin.kind === 'proposal' && result.item.origin.modified;
      this.record(
        c,
        'proposal_accepted',
        `Proposition acceptée : ${result.item.ref} « ${result.item.title} »${modified ? ' (modifiée avant validation)' : ''}${acceptedAlertsSuffix(alerts.length)}`,
        { proposalId: proposal.id, itemId: result.item.id, itemRef: result.item.ref, modified, alertsAtDecision: alerts.map((a) => ({ kind: a.kind, targetId: a.targetId, targetRef: a.targetRef, score: a.score })) },
      );
      return result;
    });
  }

  rejectProposal(id: string, reason: string): Proposal {
    return this.s.tx(() => {
      const { proposal, c } = this.meetingOfProposal(id);
      this.s.projects.assertWritable(c.project);
      const motive = reason.trim();
      if (!motive) throw new PosError('VALIDATION', 'Le motif du rejet est obligatoire.', [{ path: 'reason', message: 'Le motif du rejet est obligatoire.' }]);
      const result = this.s.proposals.reject({ id, note: motive });
      this.touch(c.meeting.id);
      this.record(c, 'proposal_rejected', `Proposition rejetée : « ${proposal.payload.title} » — motif : ${motive}`, { proposalId: id, reason: motive });
      return result;
    });
  }
}
