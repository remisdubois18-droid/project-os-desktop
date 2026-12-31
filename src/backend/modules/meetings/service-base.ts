/**
 * Réunions — socle du service : dépendances, contexte et refus d'écriture, lignes, pièces jointes, propositions présentées (US-053).
 */
import { join } from 'node:path';
import type { FileRef } from '../../../core/contracts/capture';
import { type AgendaPoint, type Attachment, type AttachmentFile, type MeetingHours, type MeetingHoursColumns, type MeetingProposal, type MeetingSeriesEntry, type MeetingsConfigState, type MeetingSummary, type MeetingTypeConfig, type MinutesDraft, type MinutesMode, type MinutesVersion, type Participant, type PresentedSource, meetingHoursOfRow } from '../../../core/contracts/api/meetings';
import type { Item } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { findType, stateCategory, typesWithTrait } from '../../../core/domain/method-model';
import { meetingDate } from '../../../core/meetings/preparation';
import { meetingTypeOf, resolveMeetingsConfig } from '../../../core/meetings/config';
import { compareMeetingStart, compareSummaries } from '../../../core/meetings/order';
import { proposalAlerts } from '../../../core/meetings/similarity';
import type { FilesPort } from '../types';
import { liveEvent } from '../../workspace/aside-events';
import type { WorkspaceSession } from '../../workspace/session';
import { onShares } from '../../workspace/share-run';
import { inView } from '../../util/fs';
import { fileStateOf } from '../../util/managed-file';
import { absentAttachment, isUnproven } from '../../workspace/awaited-contents';
import { meetingHoursOf } from '../../workspace/meeting-hours';
import { projectFoldersOf } from '../../workspace/project-folders';
import { type AgendaRow, ASSISTANT_SOURCE_KIND, type AttachmentRefCall, type AttachmentRow, type DetailsRow, type DraftRow, MEETING_SOURCE_KIND, type MeetingContext, type MinutesRow, PRESENTED_ACTION, type ParticipantRow, parsePresentedEvent, toAgenda, toDraft, toParticipant, toVersion } from './service-support';

const FOLDER_UNREACHABLE = 'le dossier du projet ne répond pas';

/** Socle commun des couches du service des réunions (voir `service.ts`). */
export abstract class MeetingServiceBase {
  constructor(protected readonly s: WorkspaceSession) {}

  /**
   * Magasin des fichiers de l'espace, posé par le module à chaque gestionnaire (`attachDeps`, idempotent) : le service
   * est gardé en cache par session et peut avoir été créé sans contexte de module.
   */
  protected deps: {
    files: FilesPort;
    call: (params: AttachmentRefCall) => Promise<Attachment>;
    /** Réglage de ce poste (D-1430). */
    keepsPhotoPlace: () => boolean;
  } | null = null;
  attachDeps(deps: NonNullable<MeetingServiceBase['deps']>): void {
    this.deps = deps;
  }

  /* ------------------------------------------------------------ Contexte et règles */

  protected context(meetingId: string): MeetingContext {
    const meeting = this.s.items.get(meetingId);
    const project = this.s.projects.get(meeting.projectId);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, meeting.typeKey);
    if (!type?.traits.includes('meeting')) throw new PosError('VALIDATION', 'Cet élément n’est pas une réunion.');
    if (meeting.deletedAt) throw new PosError('IMMUTABLE', 'Cette réunion a été supprimée : restaurez-la avant de la modifier.');
    return { meeting, project, def, type, config: resolveMeetingsConfig(def), category: stateCategory(def, meeting.typeKey, meeting.state) };
  }

  /** Notes, participants, pièces jointes, propositions, compte rendu : modifiables sauf réunion annulée. */
  protected assertContentWritable(c: MeetingContext): void {
    this.s.projects.assertWritable(c.project);
    if (c.category === 'cancelled') throw new PosError('IMMUTABLE', 'Cette réunion est annulée : son contenu n’est plus modifiable.');
  }

  /** Ordre du jour : modifiable jusqu'à la tenue (UC-29). */
  protected assertAgendaWritable(c: MeetingContext): void {
    this.assertContentWritable(c);
    if (c.category === 'done') throw new PosError('IMMUTABLE', 'La réunion est tenue : l’ordre du jour ne peut plus être modifié.');
  }

  protected details(meetingId: string): DetailsRow | undefined {
    return this.s.db.get<DetailsRow>('SELECT * FROM meeting_details WHERE meeting_id = ?', meetingId);
  }

  /** Compléments de la réunion, créés à la première écriture (réunion créée hors module). */
  protected ensureDetails(c: MeetingContext): DetailsRow {
    const existing = this.details(c.meeting.id);
    if (existing) return existing;
    this.s.db.run(
      'INSERT INTO meeting_details (meeting_id, project_id, meeting_type, general_notes, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?)',
      c.meeting.id,
      c.project.id,
      meetingTypeOf(c.config.config, null).key,
      '',
      this.s.now(),
      this.s.actor.name,
    );
    return this.details(c.meeting.id)!;
  }

  protected touch(meetingId: string): void {
    this.s.db.run('UPDATE meeting_details SET updated_at = ?, updated_by = ? WHERE meeting_id = ?', this.s.now(), this.s.actor.name, meetingId);
  }

  /** `changes` : écritures par clé, gardées dans l'historique ; absent : résumé seul. */
  protected record(c: MeetingContext, action: string, summary: string, data: Record<string, unknown> = {}, changes?: Parameters<WorkspaceSession['record']>[0]['changes']): void {
    this.s.record({
      projectId: c.project.id,
      entityKind: 'meeting',
      entityId: c.meeting.id,
      action: `meetings.${action}`,
      data: { ref: c.meeting.ref, title: c.meeting.title, summary, ...data },
      ...(changes ? { changes } : {}),
    });
  }

  protected meetingTypeFor(c: MeetingContext): MeetingTypeConfig {
    return meetingTypeOf(c.config.config, this.details(c.meeting.id)?.meeting_type);
  }

  /* ------------------------------------------------------------ Lecture */

  config(projectId: string): MeetingsConfigState {
    return resolveMeetingsConfig(this.s.projects.methodOf(this.s.projects.get(projectId)));
  }

  list(projectId: string): MeetingSummary[] {
    const project = this.s.projects.get(projectId);
    const def = this.s.projects.methodOf(project);
    const config = resolveMeetingsConfig(def).config;
    const typeKeys = typesWithTrait(def, 'meeting').map((t) => t.key);
    if (typeKeys.length === 0) return [];
    const meetings = this.s.items.listReadable({ projectId, typeKeys });
    const count = (sql: string, id: string) => Number(this.s.db.get<{ n: number }>(sql, id)?.n ?? 0);
    return meetings
      .map((item) => {
        const details = this.details(item.id);
        const type = meetingTypeOf(config, details?.meeting_type);
        const lastVersion = this.s.db.get<{ v: number | null }>('SELECT MAX(version) AS v FROM meeting_minutes WHERE meeting_id = ?', item.id)?.v;
        return {
          item,
          meetingType: type.key,
          meetingTypeLabel: type.label,
          date: meetingDate(def, item),
          category: stateCategory(def, item.typeKey, item.state),
          agendaCount: count('SELECT COUNT(*) AS n FROM meeting_agenda WHERE meeting_id = ?', item.id),
          // Celles de l'assistant s'examinent au même endroit : le même nombre que l'onglet « Propositions » de la réunion.
          pendingProposals: [MEETING_SOURCE_KIND, ASSISTANT_SOURCE_KIND].reduce((n, sourceKind) => n + this.s.proposals.list({ projectId, sourceKind, sourceId: item.id, status: ['pending'] }).length, 0),
          minutesVersion: lastVersion === null || lastVersion === undefined ? null : Number(lastVersion),
          hours: meetingHoursOfRow(details),
          seriesId: details?.series_id ?? null,
        };
      })
      .sort(compareSummaries);
  }

  /** Heures des réunions du projet : lecture légère des écrans qui n'ont que les éléments (tableau de bord, calendrier, rappels). */
  hours(projectId: string): Record<string, MeetingHours> {
    return Object.fromEntries(meetingHoursOf(this.s.db, this.s.projects.get(projectId).id));
  }

  /** Réunions vivantes de la série (D-566) : date, heure de début, puis ordre de création ; vide pour une réunion seule. */
  protected seriesRows(c: MeetingContext, details: DetailsRow | undefined): MeetingSeriesEntry[] {
    if (!details?.series_id) return [];
    const hours = new Map(
      this.s.db
        .all<MeetingHoursColumns & { id: string }>('SELECT meeting_id AS id, start_time, end_time, time_zone FROM meeting_details WHERE series_id = ? AND project_id = ?', details.series_id, c.project.id)
        .map((r) => [r.id, meetingHoursOfRow(r)]),
    );
    return this.s.items
      .listReadable({ projectId: c.project.id, ids: [...hours.keys()] })
      .map((i) => ({ i, entry: { id: i.id, ref: i.ref, date: meetingDate(c.def, i), category: stateCategory(c.def, i.typeKey, i.state) } }))
      .sort(
        (a, b) =>
          compareMeetingStart({ date: a.entry.date, hours: hours.get(a.i.id) }, { date: b.entry.date, hours: hours.get(b.i.id) }) || a.i.createdAt.localeCompare(b.i.createdAt) || a.i.ref.localeCompare(b.i.ref, 'fr', { numeric: true }),
      )
      .map((x) => x.entry);
  }

  agenda(meetingId: string): AgendaPoint[] {
    return this.s.db.all<AgendaRow>('SELECT * FROM meeting_agenda WHERE meeting_id = ? ORDER BY position', meetingId).map(toAgenda);
  }

  /** Participants de la réunion, dans l'ordre. */
  protected participants(meetingId: string): Participant[] {
    return this.s.db
      .all<ParticipantRow>('SELECT * FROM meeting_participants WHERE meeting_id = ? ORDER BY position', meetingId)
      .map(toParticipant);
  }

  /** Noms de participants et d'intervenants de toutes les réunions du projet, corbeille comprise : un texte gardé peut encore les citer. */
  names(projectId: string): string[] {
    this.s.projects.get(projectId);
    return this.s.db
      .all<{ name: string }>(
        `SELECT DISTINCT n.name AS name
           FROM (SELECT meeting_id, name FROM meeting_participants UNION ALL SELECT meeting_id, presenter AS name FROM meeting_agenda WHERE presenter IS NOT NULL) n
           JOIN items i ON i.id = n.meeting_id
          WHERE i.project_id = ? ORDER BY n.name`,
        projectId,
      )
      .map((r) => r.name);
  }

  /** Référence du contenu de la ligne, reconstruite des colonnes de la ligne (C5) — aucun identifiant inventé. */
  protected attachmentRef(r: AttachmentRow): FileRef {
    return { sha256: r.sha256, size: Number(r.size), fileName: r.file_name };
  }

  /**
   * Contenu au magasin de l'espace de ce poste (`files/.contents`) : le fichier peut être reposé sans réseau.
   * `files.has` peut refuser (magasin refusé, espace en cours de fermeture) : toute erreur vaut « absent » —
   * un faux « rétablissable » promettrait une action impossible (revue de la décision REP-20261009-2130).
   */
  protected restorable(r: AttachmentRow): boolean {
    const files = this.deps?.files;
    if (!files || isUnproven(this.s.db, { sha256: r.sha256, by: { source: 'meeting_attachments', owner: r.id } })) return false;
    try {
      return files.has(this.attachmentRef(r));
    } catch {
      return false;
    }
  }

  /** État du fichier au chemin déclaré (relevé par `util/managed-file.ts`) ; la réunion y ajoute « rétablissable ». */
  protected fileStateOf(r: AttachmentRow, absolutePath: string): AttachmentFile {
    const file = { ...fileStateOf(Number(r.size), absolutePath), restorable: this.restorable(r) };
    if (file.state !== 'missing') return file;
    const absent = absentAttachment(this.s.db, 'meetings', { id: r.id, owner: r.meeting_id, project: r.project_id, name: r.file_name, rel: r.relative_path, sha256: r.sha256 }, file.restorable);
    return { ...file, ...absent, restorable: file.restorable && absent.awaited === undefined && absent.refused === undefined };
  }

  /** Dans l'Espace de travail, ou dans le dossier de son projet (D-485). */
  private attachmentPath(r: AttachmentRow): string {
    if (isUnproven(this.s.db, { sha256: r.sha256, by: { source: 'meeting_attachments', owner: r.id } })) return `${join(this.s.info.directory, 'files', 'meetings', r.id)}.en-chemin`;
    return projectFoldersOf(this.s.db)?.placeOf(r.relative_path)?.path ?? join(this.s.info.directory, ...r.relative_path.split('/'));
  }

  /** Dernier état relevé de chaque pièce rangée dans un dossier de projet. */
  private readonly lastStates = new Map<string, AttachmentFile>();

  /**
   * Le dossier du projet n'est relevé que par un geste mené sur une vue (`onShares`), si un contrôle vient de réussir ; sinon, le dernier
   * état connu sert, sans toucher au disque.
   */
  private attachmentFile(r: AttachmentRow, absolutePath: string): AttachmentFile {
    const folders = projectFoldersOf(this.s.db);
    const place = folders?.placeOf(r.relative_path) ?? null;
    if (place === null) return this.fileStateOf(r, absolutePath);
    const unknown: AttachmentFile = { state: 'inaccessible', detail: FOLDER_UNREACHABLE, restorable: false };
    if (folders!.unreachable(place.projectId)) return unknown;
    if (!inView() || !folders!.fresh(place.projectId)) return this.lastStates.get(r.id) ?? unknown;
    const state = this.fileStateOf(r, absolutePath);
    this.lastStates.set(r.id, state);
    return state;
  }

  protected toAttachment(r: AttachmentRow): Attachment {
    const absolutePath = this.attachmentPath(r);
    return {
      id: r.id,
      meetingId: r.meeting_id,
      fileName: r.file_name,
      relativePath: r.relative_path,
      absolutePath,
      size: Number(r.size),
      sha256: r.sha256,
      addedAt: r.added_at,
      addedBy: r.added_by,
      file: this.attachmentFile(r, absolutePath),
    };
  }

  /** La même, son fichier relevé dans le dossier du projet. */
  protected seenAttachment(id: string): Attachment | Promise<Attachment> {
    return onShares(this.s, () => this.toAttachment(this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', id)!));
  }

  protected attachments(meetingId: string): Attachment[] {
    return this.s.db.all<AttachmentRow>('SELECT * FROM meeting_attachments WHERE meeting_id = ? ORDER BY added_at', meetingId).map((r) => this.toAttachment(r));
  }

  protected meetingProposals(c: MeetingContext): MeetingProposal[] {
    const all = this.s.proposals.list({ projectId: c.project.id, sourceKind: MEETING_SOURCE_KIND, sourceId: c.meeting.id });
    if (all.length === 0) return [];
    const presentedOf = this.presentedByProposal(c.meeting.id);
    const agendaOf = new Map(
      this.s.db.all<{ proposal_id: string; agenda_id: string | null }>('SELECT proposal_id, agenda_id FROM meeting_proposals WHERE meeting_id = ?', c.meeting.id).map((r) => [r.proposal_id, r.agenda_id]),
    );
    const items = this.s.items.listReadable({ projectId: c.project.id });
    const pending = this.s.proposals.list({ projectId: c.project.id, status: ['pending'] });
    return all.map((proposal) => ({
      proposal,
      agendaId: agendaOf.get(proposal.id) ?? null,
      alerts:
        proposal.status === 'pending'
          ? proposalAlerts({ method: c.def, targetTypeKey: proposal.targetTypeKey, title: proposal.payload.title, items, pendingProposals: pending, selfProposalId: proposal.id })
          : [],
      resultItem: proposal.resultItemId ? this.safeItem(proposal.resultItemId) : null,
      presented: presentedOf.get(proposal.id) ?? null,
    }));
  }

  /**
   * Mandat D-288, B-4 (L2bis-E1) : version présentée de chaque proposition, relue dans le journal de la réunion (événement
   * `meetings.proposal_presented`, en ajout seul ; index `events_entity`) ; le premier événement d'une proposition fait foi.
   * Lecture tolérante : une donnée de forme inattendue est ignorée (aucune provenance plutôt qu'une provenance fausse).
   */
  protected presentedByProposal(meetingId: string): Map<string, PresentedSource> {
    const out = new Map<string, PresentedSource>();
    const rows = this.s.db.all<{ data: string | null }>(`SELECT data FROM events WHERE entity_id = ? AND entity_kind = 'meeting' AND action = ? AND ${liveEvent(this.s.db, 'events')} ORDER BY seq`, meetingId, PRESENTED_ACTION);
    for (const r of rows) {
      const parsed = parsePresentedEvent(r.data);
      if (parsed && !out.has(parsed.proposalId)) out.set(parsed.proposalId, parsed.presented);
    }
    return out;
  }

  /**
   * Pièce projetée donnée à la proposition (L2bis-E1) : une pièce **de cette réunion** ; nom et empreinte relevés sur sa
   * ligne. Une pièce introuvable refuse la proposition.
   */
  protected presentedSource(c: MeetingContext, p: { attachmentId: string; slide?: number | undefined }): PresentedSource | null {
    const row = this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', p.attachmentId);
    if (!row || row.meeting_id !== c.meeting.id) {
      throw new PosError('VALIDATION', 'La pièce projetée n’est pas une pièce jointe de cette réunion : rien n’a été enregistré.', { attachmentId: p.attachmentId });
    }
    return { attachmentId: row.id, fileName: row.file_name, sha256: row.sha256, slide: p.slide ?? null };
  }

  protected safeItem(id: string): Item | null {
    try {
      return this.s.items.get(id);
    } catch {
      return null;
    }
  }

  protected produced(c: MeetingContext): Item[] {
    const ids = new Set(this.s.links.list({ projectId: c.project.id, itemId: c.meeting.id, kind: 'produced_by' }).filter((l) => l.toId === c.meeting.id).map((l) => l.fromId));
    return ids.size ? this.s.items.listReadable({ projectId: c.project.id, ids: [...ids] }) : [];
  }

  protected draft(meetingId: string): MinutesDraft | null {
    const r = this.s.db.get<DraftRow>('SELECT * FROM meeting_minutes_drafts WHERE meeting_id = ?', meetingId);
    return r ? toDraft(r) : null;
  }

  protected versions(meetingId: string): MinutesVersion[] {
    return this.s.db.all<MinutesRow>('SELECT * FROM meeting_minutes WHERE meeting_id = ? ORDER BY version', meetingId).map(toVersion);
  }

  protected agendaRow(id: string): AgendaRow {
    const row = this.s.db.get<AgendaRow>('SELECT * FROM meeting_agenda WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Point de l’ordre du jour introuvable.', { id });
    return row;
  }

  protected participantRow(id: string): ParticipantRow {
    const row = this.s.db.get<ParticipantRow>('SELECT * FROM meeting_participants WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Participant introuvable.', { id });
    return row;
  }

  protected choiceRow(meetingId: string) {
    return this.s.db.get<{ mode: MinutesMode | null; recording_id: string | null; is_default: number; drafted_mode: MinutesMode | null; drafted_spoken: number | null; joined_ids: string | null }>(
      'SELECT mode, recording_id, is_default, drafted_mode, drafted_spoken, joined_ids FROM meeting_minutes_choice WHERE meeting_id = ?',
      meetingId,
    );
  }
}
