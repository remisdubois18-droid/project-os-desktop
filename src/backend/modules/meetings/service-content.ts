/**
 * Réunions — contenu d'une réunion : planification, notes, accès, ordre du jour, participants, pièces jointes et propositions (US-053).
 */
import { existsSync, statSync, unlinkSync } from 'node:fs';
import { isAbsolute, join, relative } from 'node:path';
import type { FileRef } from '../../../core/contracts/capture';
import { type AgendaPoint, type Attachment, type Attendance, type MeetingAccess, type MeetingDetail, type MeetingHours, type MeetingModality, type MeetingPrivateNotes, type MeetingProposal, type MeetingRecoveryCopy, RECOVERY_KEY_PATTERN, type Participant, type Preparation, type ProposalAlert, MEETING_MODALITY_LABELS, meetingHoursLabel, meetingHoursOfRow } from '../../../core/contracts/api/meetings';
import type { FieldValues, Item, Proposal } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { projectWriteRefusal } from '../../../core/domain/project-trash';
import type { ObjectTypeDef } from '../../../core/contracts/method';
import { toIsoDate } from '../../../core/domain/dates';
import { findType, typesWithTrait } from '../../../core/domain/method-model';
import { buildPreparation, meetingDate } from '../../../core/meetings/preparation';
import { meetingTypeOf, resolveMeetingsConfig } from '../../../core/meetings/config';
import { acceptedAlertsSuffix, proposalAlerts } from '../../../core/meetings/similarity';
import { proposalNatures } from '../../../core/meetings/proposable';
import { assertPathId, copyFailureReason, ioCode } from '../../util/managed-file';
import { removeQuietly } from '../../util/files';
import { folderFileName, projectFoldersOf } from '../../workspace/project-folders';
import { AGENDA_LINK_KIND, ATTACHMENT_CONTENT_ABSENT_MESSAGE, type AttachmentRow, MAX_ATTACHMENT_BYTES, MEETING_PATH_ID_MESSAGE, MEETING_SOURCE_KIND, type MeetingContext, judgedAccessLink, judgedHours, safeFileName, toAgenda, toParticipant } from './service-support';
import { MeetingMinutesInput } from './service-minutes-input';

/** Couche du contenu du service des réunions (voir `service.ts`). */
export abstract class MeetingContent extends MeetingMinutesInput {
  get(meetingId: string): MeetingDetail {
    const c = this.context(meetingId);
    const details = this.details(meetingId);
    return {
      meeting: c.meeting,
      meetingType: meetingTypeOf(c.config.config, details?.meeting_type),
      date: meetingDate(c.def, c.meeting),
      category: c.category,
      generalNotes: details?.general_notes ?? '',
      editable: {
        agenda: c.project.status === 'active' && !this.s.handedBack(c.project.id) && c.category !== 'done' && c.category !== 'cancelled',
        content: c.project.status === 'active' && !this.s.handedBack(c.project.id) && c.category !== 'cancelled',
      },
      agenda: this.agenda(meetingId),
      participants: this.participants(meetingId),
      attachments: this.attachments(meetingId),
      proposals: this.meetingProposals(c),
      produced: this.produced(c),
      minutesDraft: this.draftWithFreshness(c, meetingId),
      minutesVersions: this.versions(meetingId),
      modality: details?.modality ?? null,
      accessLink: details?.access_link ?? null,
      hours: meetingHoursOfRow(details),
    };
  }

  preparation(meetingId: string): Preparation {
    const c = this.context(meetingId);
    return buildPreparation({
      method: c.def,
      meeting: c.meeting,
      items: this.s.items.list({ projectId: c.project.id }),
      pendingProposals: this.s.proposals.list({ projectId: c.project.id, status: ['pending'] }),
      links: this.s.links.list({ projectId: c.project.id, kind: 'produced_by' }),
      agendaItemIds: this.agenda(meetingId)
        .map((p) => p.itemId)
        .filter((x): x is string => !!x),
      today: toIsoDate(new Date(this.s.now())),
    });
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
      (meetingType.agenda ?? []).forEach((title, i) => {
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

  updateNotes(meetingId: string, generalNotes: string): MeetingDetail {
    this.s.tx(() => {
      const c = this.context(meetingId);
      this.assertContentWritable(c);
      const before = this.ensureDetails(c).general_notes;
      if (before === generalNotes) return;
      this.s.db.run('UPDATE meeting_details SET general_notes = ?, updated_at = ?, updated_by = ? WHERE meeting_id = ?', generalNotes, this.s.now(), this.s.actor.name, meetingId);
      this.record(c, 'notes_updated', 'Notes générales modifiées', {}, [{ field: 'generalNotes', before, after: generalNotes }]);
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
    });
    // Relance 1 (R1) : la modalité et le lien gardés seulement, jamais le détail complet (réduit, en équipe, par le contrôle d'accès).
    const after = this.details(p.meetingId);
    // Heures rendues seulement si elles existent (absentes : journée entière) : la réponse d'une réunion sans heures est inchangée.
    const hours = meetingHoursOfRow(after);
    return { modality: after?.modality ?? null, accessLink: after?.access_link ?? null, ...(hours ? { hours } : {}) };
  }

  /**
   * Mandat D-288, r3-avant (RD-2g, D-299) : note privée de l'animateur, **propre à ce poste** (`meeting_private_notes`,
   * `stationTables`). Méthode non captée ; aucun événement du Journal ; jamais lue par `get`, le brouillon, l'empreinte, la
   * recherche ni la copie d'un invité. Refus : projet clôturé, archivé ou supprimé (`FORBIDDEN`, sans la confirmation d'un projet
   * prêté : rien n'est transporté) ; réunion annulée ; point d'une autre réunion ; espace d'équipe (hors V1 : indisponible, une
   * note gardée sur le poste ne doit pas se lire par un autre compte). Texte vide : la note est retirée.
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

  /** Lecture à part des notes privées de ce poste (D-299) ; vide en espace d'équipe. Notes d'un point retiré : non rendues. */
  privateNotes(meetingId: string): MeetingPrivateNotes {
    this.context(meetingId);
    const rows = this.s.db.all<{ agenda_id: string; text: string }>('SELECT agenda_id, text FROM meeting_private_notes WHERE meeting_id = ?', meetingId);
    const byPoint = new Map(rows.map((r) => [r.agenda_id, r.text]));
    return {
      available: true,
      general: byPoint.get('') ?? '',
      points: this.agenda(meetingId)
        .filter((x) => byPoint.has(x.id))
        .map((x) => ({ agendaId: x.id, text: byPoint.get(x.id)! })),
    };
  }

  /**
   * Constat SAP-01 (audit du 21/12/2026) : réunion d'une clé de copie de secours (`general:` et `minutes:` portent la réunion,
   * `notes:` le point de l'ordre du jour). `null` : point inconnu de cet espace.
   */
  private recoveryMeeting(key: string): string | null {
    const m = RECOVERY_KEY_PATTERN.exec(key);
    if (!m) throw new PosError('VALIDATION', 'Clé de copie de secours invalide : rien n’a été écrit.');
    if (m[1] !== 'notes') return m[2]!;
    return this.s.db.get<{ meeting_id: string }>('SELECT meeting_id FROM meeting_agenda WHERE id = ?', m[2]!)?.meeting_id ?? null;
  }

  /**
   * Constat SAP-01 : copie de secours d'une saisie pas encore enregistrée (notes générales, notes d'un point, corrections du
   * brouillon du compte rendu), gardée dans la base chiffrée de l'espace, **propre au poste** (`meeting_unsaved_copies`,
   * `stationTables`). Méthode non captée ; aucun événement du Journal ; jamais lue par `get`, l'empreinte, la recherche ni une
   * demande à l'IA. `value` nul : la copie est retirée (toujours permis). Écriture refusée comme une note privée : projet
   * clôturé, archivé, supprimé ou rendu depuis ce poste (`FORBIDDEN`), réunion annulée (`IMMUTABLE`).
   */
  saveRecovery(p: { key: string; value: string | null; at?: string | undefined }): MeetingRecoveryCopy | null {
    return this.s.tx(() => {
      const meetingId = this.recoveryMeeting(p.key);
      if (p.value === null) {
        this.s.db.run('DELETE FROM meeting_unsaved_copies WHERE copy_key = ?', p.key);
        return null;
      }
      if (meetingId === null) throw new PosError('NOT_FOUND', 'Ce point de l’ordre du jour n’existe pas dans cet espace : rien n’a été écrit.');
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

  addAgendaPoint(params: { meetingId: string; title?: string | undefined; itemId?: string | undefined }): AgendaPoint {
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
        `INSERT INTO meeting_agenda (id, meeting_id, position, title, item_id, notes, uncertain, created_at, created_by, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?, '', 0, ?, ?, ?, ?)`,
        id,
        c.meeting.id,
        position,
        title,
        params.itemId ?? null,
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

  updateAgendaPoint(params: { id: string; title?: string | undefined; notes?: string | undefined; uncertain?: boolean | undefined }): AgendaPoint {
    return this.s.tx(() => {
      const row = this.agendaRow(params.id);
      const c = this.context(row.meeting_id);
      if (params.title !== undefined && params.title.trim() !== row.title) this.assertAgendaWritable(c);
      else this.assertContentWritable(c);
      const next = {
        title: params.title?.trim() || row.title,
        notes: params.notes ?? row.notes,
        uncertain: params.uncertain === undefined ? Number(row.uncertain) === 1 : params.uncertain,
      };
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
      if (changes.length === 0) return toAgenda(row);
      this.s.db.run(
        'UPDATE meeting_agenda SET title = ?, notes = ?, uncertain = ?, updated_at = ?, updated_by = ? WHERE id = ?',
        next.title,
        next.notes,
        next.uncertain ? 1 : 0,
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

  /** Invitation d'un compte (R-48) : V1 individuelle (D-313), l'espace n'a pas de comptes. */
  protected accountForInvitation(_accountId: string): { id: string; name: string } {
    throw new PosError('VALIDATION', 'Cet espace n’a pas de comptes : ajoutez le participant par son nom.', [{ path: 'accountId', message: 'Aucun compte dans cet espace.' }]);
  }

  protected assertUniqueName(meetingId: string, name: string, selfId?: string): void {
    const clash = this.participants(meetingId).find((p) => p.id !== selfId && p.name.toLocaleLowerCase('fr') === name.toLocaleLowerCase('fr'));
    if (clash) throw new PosError('CONFLICT', `« ${name} » figure déjà parmi les participants.`);
  }

  /**
   * Participant ajouté : nom libre (`name`, Q-8) ou compte de l'équipe invité (`accountId`, R-48 L4.2). Un
   * compte relié donnait à ce compte la lecture dérivée de la réunion (port `meetingGuests`, retiré, D-428) ; l'événement porte
   * `accountId` pour la remise de la copie (L4.4+).
   */
  addParticipant(params: {
    meetingId: string;
    name?: string | undefined;
    role?: string | undefined;
    attendance?: Attendance | undefined;
    accountId?: string | undefined;
    email?: string | null | undefined;
  }): Participant {
    return this.s.tx(() => {
      const c = this.context(params.meetingId);
      this.assertContentWritable(c);
      this.ensureDetails(c);
      const account = params.accountId === undefined ? null : this.accountForInvitation(params.accountId);
      const free = params.name?.trim() ?? '';
      if (account && free && free !== account.name) {
        throw new PosError('VALIDATION', `Le nom affiché d’un participant relié à un compte est celui du compte (« ${account.name} »).`, [
          { path: 'name', message: `Le nom attendu est « ${account.name} ».` },
        ]);
      }
      const name = account?.name ?? free;
      if (!name) {
        throw new PosError('VALIDATION', 'Indiquez un nom ou un compte de l’équipe à inviter.', [{ path: 'name', message: 'Nom obligatoire sans compte relié.' }]);
      }
      this.assertUniqueName(c.meeting.id, name);
      const position = Number(this.s.db.get<{ p: number | null }>('SELECT MAX(position) AS p FROM meeting_participants WHERE meeting_id = ?', c.meeting.id)?.p ?? 0) + 1;
      const id = this.s.newEntityId();
      this.s.db.run(
        'INSERT INTO meeting_participants (id, meeting_id, position, name, role, attendance, account_id, email) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        id,
        c.meeting.id,
        position,
        name,
        params.role?.trim() || null,
        params.attendance ?? 'unknown',
        account?.id ?? null,
        params.email?.trim() || null,
      );
      this.touch(c.meeting.id);
      // Mandat D-288, suites-cr (D-310 Q6) : jamais l'adresse au journal, seulement le fait qu'il y en a une.
      this.record(c, 'participant_added', `Participant ajouté : ${name}`, { participantId: id, accountId: account?.id ?? null, ...(params.email?.trim() ? { withEmail: true } : {}) });
      return toParticipant(this.participantRow(id));
    });
  }

  /**
   * Modification d'un participant, dont la liaison à un compte (R-48 L4.2) : `accountId` = inviter un compte
   * actif ou changer de compte ; `null` = délier (retrait de l'invitation). Le nom affiché d'un participant
   * relié est celui du compte : refuser un `name` différent plutôt que le garder en silence. Le retrait
   * d'invitation est signalé à l'historique par `withdrawnAccountId` (L4.5 y lira les retraits de copie).
   */
  updateParticipant(params: {
    id: string;
    name?: string | undefined;
    role?: string | null | undefined;
    attendance?: Attendance | undefined;
    accountId?: string | null | undefined;
    email?: string | null | undefined;
  }): Participant {
    return this.s.tx(() => {
      const row = this.participantRow(params.id);
      const c = this.context(row.meeting_id);
      this.assertContentWritable(c);
      const previousAccountId = row.account_id;
      let nextAccountId = previousAccountId;
      let nextAccountName: string | null = row.account_name ?? null;
      if (params.accountId !== undefined) {
        if (params.accountId === null) {
          nextAccountId = null;
          nextAccountName = null;
        } else if (params.accountId !== previousAccountId) {
          const account = this.accountForInvitation(params.accountId);
          nextAccountId = account.id;
          nextAccountName = account.name;
        }
      }
      // Nom stocké : celui du compte tant qu'un compte est relié ; à la déliaison, repli sur le dernier nom
      // connu du compte (jointure), puis le nom stocké ; un `name` fourni prime alors.
      const name = nextAccountId ? (nextAccountName ?? row.name) : params.name?.trim() || (params.accountId === null ? (row.account_name ?? row.name) : row.name);
      if (params.name !== undefined && nextAccountId && params.name.trim() !== name) {
        throw new PosError('VALIDATION', 'Le nom affiché d’un participant relié à un compte est celui du compte.', [
          { path: 'name', message: `Le nom attendu est « ${name} ».` },
        ]);
      }
      if (name !== (row.account_name ?? row.name)) this.assertUniqueName(c.meeting.id, name, row.id);
      const role = params.role === undefined ? row.role : params.role?.trim() || null;
      const attendance = params.attendance ?? row.attendance;
      const previousEmail = row.email ?? null;
      const email = params.email === undefined ? previousEmail : params.email?.trim() || null;
      if (name === row.name && role === row.role && attendance === row.attendance && nextAccountId === previousAccountId && email === previousEmail) return toParticipant(row);
      this.s.db.run('UPDATE meeting_participants SET name = ?, role = ?, attendance = ?, account_id = ?, email = ? WHERE id = ?', name, role, attendance, nextAccountId, email, row.id);
      this.touch(c.meeting.id);
      const linkNote = nextAccountId === previousAccountId ? '' : previousAccountId === null ? ' (compte invité)' : nextAccountId === null ? ' (compte délié)' : ' (compte changé)';
      // Mandat D-288, suites-cr (D-310 Q6) : l'adresse n'est jamais écrite au journal ; seul son changement est dit.
      const emailNote = email === previousEmail ? '' : email === null ? ' (adresse retirée)' : previousEmail === null ? ' (adresse ajoutée)' : ' (adresse modifiée)';
      this.record(c, 'participant_updated', `Participant modifié : ${name}${linkNote}${emailNote}`, {
        participantId: row.id,
        attendance,
        accountId: nextAccountId,
        ...(previousAccountId !== null && previousAccountId !== nextAccountId ? { withdrawnAccountId: previousAccountId } : {}),
        ...(email !== previousEmail ? { emailChanged: true } : {}),
      });
      return toParticipant(this.participantRow(row.id));
    });
  }

  /**
   * Participant retiré. Compte relié : la ligne disparait, l'invitation prend fin — `withdrawnAccountId` dans
   * l'événement est le signal déterministe que la remise (L4.4+) lira pour retirer la copie de ce compte.
   */
  removeParticipant(id: string): null {
    return this.s.tx(() => {
      const row = this.participantRow(id);
      const c = this.context(row.meeting_id);
      this.assertContentWritable(c);
      this.s.db.run('DELETE FROM meeting_participants WHERE id = ?', id);
      this.touch(c.meeting.id);
      this.record(c, 'participant_removed', `Participant retiré : ${row.account_name ?? row.name}`, { participantId: id, withdrawnAccountId: row.account_id });
      return null;
    });
  }

  /* ------------------------------------------------------------ Pièces jointes (C5, L4.7) */

  /**
   * Pièce jointe — modèle « fichier par empreinte » (C5, arbitrage REP-20261009-0920 point 1) :
   * - forme `sourcePath` (premier niveau seulement, jamais transportée — motif « chemin local ») : le contenu est
   *   déposé dans le magasin de l'espace (`files.stage`, jamais une opération), puis l'écriture est demandée par un
   *   appel capturable de la même méthode en forme `fileRef` (`outsideOperation`, parcours écrit de `FilesPort`) ;
   * - forme `fileRef` + `projectId` : écriture capturée, rejouée au point et aux postes ; la ligne porte l'empreinte,
   *   la taille et le projet (clé (empreinte, projet) du magasin), le nom affiché et le chemin de matérialisation
   *   déterministes — jamais le chemin de la source ni les octets.
   * Le fichier n'est posé au chemin déclaré que si le contenu est au magasin de ce poste ; la passe de réception de
   * `sync` le posera sinon (rejeu avant l'arrivée du contenu).
   */
  async addAttachment(p: { meetingId: string; sourcePath?: string; fileRef?: FileRef; projectId?: string }): Promise<Attachment> {
    if ((p.sourcePath === undefined) === (p.fileRef === undefined)) {
      throw new PosError('VALIDATION', 'Donnez soit le fichier de ce poste (« sourcePath »), soit sa référence déjà déposée (« fileRef » et « projectId »).');
    }
    const c = this.context(p.meetingId);
    assertPathId(c.meeting.id, MEETING_PATH_ID_MESSAGE);
    this.assertContentWritable(c);
    if (p.sourcePath !== undefined) {
      const deps = this.deps;
      if (!deps) {
        throw new PosError('UNSUPPORTED', 'Le magasin des contenus de l’espace n’est pas branché : pièce jointe impossible.');
      }
      let size: number;
      try {
        const st = statSync(p.sourcePath);
        if (!st.isFile()) throw new PosError('VALIDATION', 'Le chemin indiqué n’est pas un fichier.');
        size = st.size;
      } catch (e) {
        if (PosError.is(e)) throw e;
        throw new PosError('NOT_FOUND', 'Fichier introuvable ou illisible.', { path: p.sourcePath });
      }
      if (size > MAX_ATTACHMENT_BYTES) {
        throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${MAX_ATTACHMENT_BYTES / 1024 / 1024} Mo.`);
      }
      // Dépôt dans le magasin : jamais une opération (empreinte calculée pendant la copie, borne confirmée).
      const ref = await deps.files.stage(p.sourcePath, { maxBytes: MAX_ATTACHMENT_BYTES });
      return await this.s.outsideOperation(() => deps.call({ meetingId: p.meetingId, fileRef: ref, projectId: c.project.id }));
    }
    const ref = p.fileRef!;
    if (p.projectId !== c.project.id) {
      throw new PosError('VALIDATION', 'Le projet de la référence n’est pas celui de la réunion : pièce refusée.');
    }
    const fileName = safeFileName(ref.fileName);
    // Identifiant de la ligne créé dans l'opération ; le chemin déclaré en découle, déterministe.
    const id = this.s.newEntityId();
    assertPathId(id, MEETING_PATH_ID_MESSAGE);
    const relativePath = `files/meetings/${c.meeting.id}/${id}-${fileName}`;
    const files = this.deps?.files ?? null;
    const folders = projectFoldersOf(this.s.db);
    // Projet rangé dans son dossier (D-485) : la pièce y est copiée, sous un nom qui dit sa réunion.
    const own = files?.has(ref) && folders?.hasFolder(c.project.id) ? await folders.place(c.project.id, { rel: relativePath, wanted: folderFileName(c.meeting, fileName), source: files.pathOf(ref), sha256: ref.sha256 }) : null;
    let placed = false;
    if (files && own === null) {
      if (files.has(ref)) {
        try {
          await files.materialize(ref, relativePath);
          placed = true;
        } catch (e) {
          // Rien n'est posé, rien n'est enregistré — la garantie « copie » d'avant C5.
          throw new PosError('INTERNAL', `La copie du fichier dans l’espace a échoué (${copyFailureReason(e)}) ; rien n’a été joint à la réunion.`, { cause: ioCode(e) });
        }
      } else {
        throw new PosError('NOT_FOUND', ATTACHMENT_CONTENT_ABSENT_MESSAGE);
      }
    }
    try {
      return this.s.tx(() => {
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
        return this.toAttachment(this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', id)!);
      });
    } catch (e) {
      if (placed) removeQuietly(join(this.s.info.directory, ...relativePath.split('/')));
      await own?.undo();
      throw e;
    }
  }

  removeAttachment(id: string): null {
    const row = this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Pièce jointe introuvable.', { id });
    const path = join(this.s.info.directory, ...row.relative_path.split('/'));
    // Une ligne reçue d'un autre poste peut porter un chemin hostile : jamais de suppression hors du dossier de la réunion.
    assertPathId(row.meeting_id, MEETING_PATH_ID_MESSAGE);
    const inside = relative(join(this.s.info.directory, 'files', 'meetings', row.meeting_id), path);
    if (!inside || inside.startsWith('..') || isAbsolute(inside)) {
      throw new PosError('VALIDATION', 'Pièce jointe invalide : son fichier n’est pas dans le dossier de la réunion. Rien n’a été appliqué.');
    }
    this.s.tx(() => {
      const c = this.context(row.meeting_id);
      this.assertContentWritable(c);
      projectFoldersOf(this.s.db)?.discard(row.relative_path, row.sha256);
      this.s.db.run('DELETE FROM meeting_attachments WHERE id = ?', id);
      this.touch(c.meeting.id);
      this.record(c, 'attachment_removed', `Pièce jointe retirée : ${row.file_name}`, { attachmentId: id, fileName: row.file_name, sha256: row.sha256 });
    });
    try {
      if (existsSync(path)) unlinkSync(path);
    } catch {
      /* fichier verrouillé par une autre application : la référence est retirée, le fichier reste sur le disque */
    }
    return null;
  }

  /**
   * Rétablit le fichier d'une pièce jointe dont la ligne est connue mais le fichier absent
   * (REP-20261009-2130) : repose le contenu du magasin de ce poste au chemin déclaré, jamais par-dessus un
   * élément présent ni en modifiant la ligne. Réparation propre au poste : **aucune écriture en base**, aucun
   * événement, opération jamais captée ; ouverte quel que soit le statut du projet (réparation locale, pas
   * une modification du contenu synchronisé — `assertContentWritable` n'est volontairement pas exigé).
   *
   * Contenu absent du magasin : `sync.fetchContent` (méthode facultative de K, REP-20261009-2230 point 3) est
   * tentée une fois — son absence (`UNSUPPORTED`) ou son refus laissent le refus « contenu absent » exact.
   */
  async restoreAttachmentFile(id: string): Promise<Attachment> {
    const row = this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Pièce jointe introuvable.', { id });
    const current = this.toAttachment(row);
    if (current.file.state === 'available' || current.file.state === 'modified') {
      throw new PosError('CONFLICT', 'Le fichier de cette pièce jointe est présent : rien à rétablir.');
    }
    if (current.file.state === 'inaccessible') {
      throw new PosError('CONFLICT', 'Un élément occupe le chemin de cette pièce jointe : rétablissement impossible sans l’écraser.');
    }
    const files = this.deps?.files ?? null;
    const present = files ? this.restorable(row) : false;
    if (!present || !files) {
      throw new PosError('CONFLICT', 'Le contenu de cette pièce jointe n’est pas sur ce poste : il ne peut pas être rétabli ici.');
    }
    try {
      const folders = projectFoldersOf(this.s.db);
      if (folders?.placeOf(row.relative_path)) await folders.replace(row.relative_path, files.pathOf(this.attachmentRef(row)));
      else await files.materialize(this.attachmentRef(row), row.relative_path);
    } catch (e) {
      // Le chemin s'est occupé entre le relevé et la pose : jamais d'écrasement (même refus qu'un chemin
      // déjà occupé), sinon cause lisible — la ligne n'est en aucun cas modifiée ni retirée.
      if (this.fileStateOf(row, current.absolutePath).state !== 'missing') {
        throw new PosError('CONFLICT', 'Un élément occupe le chemin de cette pièce jointe : rétablissement impossible sans l’écraser.');
      }
      throw new PosError('INTERNAL', `Le rétablissement du fichier a échoué (${copyFailureReason(e)}) ; la pièce jointe n’a pas été modifiée.`, { cause: ioCode(e) });
    }
    return this.toAttachment(row);
  }

  /* ------------------------------------------------------------ Propositions (UC-33, UC-34, UC-35) */

  protected proposableType(c: MeetingContext, typeKey: string): ObjectTypeDef {
    const type = findType(c.def, typeKey);
    if (!type) throw new PosError('VALIDATION', `Le type « ${typeKey} » n’existe pas dans la méthode du projet.`);
    // Mandat D-288, atelier-exigence : l'exigence est le type du rôle « Exigences » déclaré par la méthode (`proposable.ts`).
    if (proposalNatures(c.def, type).length === 0) {
      throw new PosError('VALIDATION', `Une réunion ne peut proposer que des actions, des décisions ou des exigences (type « ${type.label} » refusé).`);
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
      items: this.s.items.list({ projectId: c.project.id }),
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
