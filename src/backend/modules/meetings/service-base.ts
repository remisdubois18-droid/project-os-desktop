/**
 * Réunions — socle du service : dépendances, contexte et droits d'écriture, lignes, pièces jointes, propositions présentées (US-053).
 */
import { join } from 'node:path';
import type { FileRef } from '../../../core/contracts/capture';
import type { ApiResponse } from '../../../core/contracts/api';
import { type AgendaPoint, type Attachment, type AttachmentFile, type MeetingProposal, type MeetingsConfigState, type MeetingSummary, type MeetingTypeConfig, type MinutesDraft, type MinutesMode, type MinutesVersion, type Participant, type PresentedSource, meetingHoursOfRow } from '../../../core/contracts/api/meetings';
import type { Item } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { findType, stateCategory, typesWithTrait } from '../../../core/domain/method-model';
import { meetingDate } from '../../../core/meetings/preparation';
import { meetingTypeOf, resolveMeetingsConfig } from '../../../core/meetings/config';
import { proposalAlerts } from '../../../core/meetings/similarity';
import type { FilesPort } from '../types';
import type { WorkspaceSession } from '../../workspace/session';
import { fileStateOf } from '../../util/managed-file';
import { type AgendaRow, type AttachmentRefCall, type AttachmentRow, type DetailsRow, type DraftRow, MEETING_SOURCE_KIND, type MeetingContext, type MinutesRow, PRESENTED_ACTION, type ParticipantRow, parsePresentedEvent, toAgenda, toDraft, toParticipant, toVersion } from './service-support';

/** Socle commun des couches du service des réunions (voir `service.ts`). */
export abstract class MeetingServiceBase {
  constructor(protected readonly s: WorkspaceSession) {}

  /**
   * Dépendances du canal « contenus » (C5), posées par le module à chaque gestionnaire. Le service est gardé en cache
   * par session (`session.service`) et peut y avoir été créé par le port des invités sans contexte de module :
   * `attachDeps` complète alors l'instance en place, idempotent.
   */
  protected deps: {
    files: FilesPort;
    call: (params: AttachmentRefCall) => Promise<Attachment>;
    /**
     * Appel d'une méthode facultative du poste (`sync.fetchContent`, lot transport de K) : rendue par
     * `ctx.app.invoke`, qui répond `UNSUPPORTED` tant que la méthode n'est pas branchée — jamais d'erreur
     * attendue levée, la méthode est consommée défensivement (REP-20261009-2230, point 3).
     */
    invoke?: (method: string, params: unknown) => Promise<ApiResponse>;
  } | null = null;
  attachDeps(deps: NonNullable<MeetingServiceBase['deps']>): void {
    this.deps = deps;
  }

  /**
   * Marques de dépôt (SD-CONTENUS-EMPREINTE, CH-299). La forme `fileRef` lit le magasin de ce poste **par empreinte**, sans
   * décision d'accès sur le contenu : à l'origine, en espace d'équipe, elle n'est donc acceptée que pour un contenu que
   * l'appel `sourcePath` **en cours** de ce service vient d'y déposer. Clé : réunion, empreinte, taille. Marque posée juste
   * avant le rappel hors opération, **consommée** par la forme `fileRef`, et bornée dans le `finally` de l'appel `sourcePath`
   * (aucune marque ne survit aux appels en cours). Mémoire seule (une instance par session, la même pour l'appel et son
   * rappel) : jamais un paramètre, jamais en base ni sur disque, jamais lue au rejeu. Deux compteurs plutôt qu'un ensemble :
   * deux ajouts simultanés du même fichier sur la même réunion ont chacun leur marque, et la fin de l'un ne retire pas celle de l'autre.
   */
  protected readonly staged = new Map<string, { calls: number; marks: number }>();
  protected static stagedKey(targetId: string, ref: { sha256: string; size: number }): string {
    return `${targetId}\n${ref.sha256}\n${ref.size}`;
  }
  protected markStaged(key: string): void {
    const e = this.staged.get(key) ?? { calls: 0, marks: 0 };
    this.staged.set(key, { calls: e.calls + 1, marks: e.marks + 1 });
  }
  protected takeStaged(key: string): boolean {
    const e = this.staged.get(key);
    if (!e || e.marks <= 0) return false;
    e.marks -= 1;
    return true;
  }
  protected endStaged(key: string): void {
    const e = this.staged.get(key);
    if (!e) return;
    e.calls -= 1;
    e.marks = Math.min(e.marks, e.calls);
    if (e.calls <= 0) this.staged.delete(key);
  }

  /**
   * Espace d'équipe (`access_settings.team`, lecture seule) : en espace individuel, la marque de dépôt n'est pas exigée.
   * **Fermé en cas d'erreur** : un réglage illisible vaut espace d'équipe — la marque est exigée, la garde ne s'ouvre
   * jamais sur une lecture en échec (la forme `sourcePath`, qui pose sa marque, reste servie).
   */
  protected teamSpace(): boolean {
    try {
      return false;
    } catch {
      return true;
    }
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

  /** `changes` : écritures par clé que la détection de conflits de l'équipe compare (COLLAB-S2-REUNIONS) ; absent : résumé seul. */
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
    const meetings = this.s.items.list({ projectId, typeKeys });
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
          pendingProposals: this.s.proposals.list({ projectId, sourceKind: MEETING_SOURCE_KIND, sourceId: item.id, status: ['pending'] }).length,
          minutesVersion: lastVersion === null || lastVersion === undefined ? null : Number(lastVersion),
          hours: meetingHoursOfRow(details),
        };
      })
      // Même jour : une réunion à heures après les journées entières, puis par heure de début.
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || (a.hours?.start ?? '').localeCompare(b.hours?.start ?? '') || a.item.createdAt.localeCompare(b.item.createdAt));
  }

  agenda(meetingId: string): AgendaPoint[] {
    return this.s.db.all<AgendaRow>('SELECT * FROM meeting_agenda WHERE meeting_id = ? ORDER BY position', meetingId).map(toAgenda);
  }

  /**
   * Participants de la réunion, dans l'ordre. V1 individuelle (D-313) : aucun compte relié, le nom stocké fait foi.
   */
  protected participants(meetingId: string): Participant[] {
    return this.s.db
      .all<ParticipantRow>(
        `SELECT p.*, NULL AS account_name FROM meeting_participants p
         WHERE p.meeting_id = ? ORDER BY p.position`,
        meetingId,
      )
      .map(toParticipant);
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
    if (!files) return false;
    try {
      return files.has(this.attachmentRef(r));
    } catch {
      return false;
    }
  }

  /** État du fichier au chemin déclaré (relevé par `util/managed-file.ts`) ; la réunion y ajoute « rétablissable ». */
  protected fileStateOf(r: AttachmentRow, absolutePath: string): AttachmentFile {
    return { ...fileStateOf(Number(r.size), absolutePath), restorable: this.restorable(r) };
  }

  protected toAttachment(r: AttachmentRow): Attachment {
    const absolutePath = join(this.s.info.directory, ...r.relative_path.split('/'));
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
      file: this.fileStateOf(r, absolutePath),
    };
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
    const items = this.s.items.list({ projectId: c.project.id });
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
    const rows = this.s.db.all<{ data: string | null }>("SELECT data FROM events WHERE entity_id = ? AND entity_kind = 'meeting' AND action = ? ORDER BY seq", meetingId, PRESENTED_ACTION);
    for (const r of rows) {
      const parsed = parsePresentedEvent(r.data);
      if (parsed && !out.has(parsed.proposalId)) out.set(parsed.proposalId, parsed.presented);
    }
    return out;
  }

  /**
   * Pièce projetée donnée à la proposition (L2bis-E1) : une pièce **de cette réunion** ; nom et empreinte relevés sur sa
   * ligne (répliquée : même résultat au rejeu). Au rejeu, une pièce introuvable n'empêche pas la proposition déjà acceptée
   * au point : la provenance est seulement omise (jamais devinée).
   */
  protected presentedSource(c: MeetingContext, p: { attachmentId: string; slide?: number | undefined }): PresentedSource | null {
    const row = this.s.db.get<AttachmentRow>('SELECT * FROM meeting_attachments WHERE id = ?', p.attachmentId);
    if (!row || row.meeting_id !== c.meeting.id) {
      if (this.s.callInfo().replayed) return null;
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
    return ids.size ? this.s.items.list({ projectId: c.project.id, ids: [...ids] }) : [];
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
    const row = this.s.db.get<ParticipantRow>(
      `SELECT p.*, NULL AS account_name FROM meeting_participants p
       WHERE p.id = ?`,
      id,
    );
    if (!row) throw new PosError('NOT_FOUND', 'Participant introuvable.', { id });
    return row;
  }

  protected choiceRow(meetingId: string) {
    return this.s.db.get<{ mode: MinutesMode | null; recording_id: string | null; is_default: number; drafted_mode: MinutesMode | null; drafted_spoken: number | null }>(
      'SELECT mode, recording_id, is_default, drafted_mode, drafted_spoken FROM meeting_minutes_choice WHERE meeting_id = ?',
      meetingId,
    );
  }
}
