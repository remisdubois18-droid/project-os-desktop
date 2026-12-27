/**
 * Service du module Communications : modèles de communication d'un projet (créer, copier un standard, modifier,
 * archiver). Chaque écriture est atomique et tracée dans l'historique du projet. Les valeurs ne sont jamais stockées :
 * elles sont résolues à l'écran depuis les données réelles du projet.
 * Les modèles de messages de l'espace (D-624) suivent les mêmes règles, sans projet.
 */
import type { CommunicationRecord, MessageTemplate } from '../../../core/contracts/api/communications';
import { PosError } from '../../../core/contracts/errors';
import { teamRightNote } from '../../../core/domain/project-writable';
import { standardCommunication } from '../../../core/communications';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  project_id: string | null;
  title: string;
  subject: string;
  body: string;
  standard_key: string | null;
  archived_at: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
  rev: number;
}

const toRecord = (r: Row): CommunicationRecord => ({
  id: r.id,
  projectId: r.project_id,
  title: r.title,
  subject: r.subject,
  body: r.body,
  standardKey: r.standard_key,
  archived: r.archived_at !== null,
  createdAt: r.created_at,
  createdBy: r.created_by,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
  rev: r.rev,
});

const ENTITY = 'communication';

interface TemplateRow {
  id: string;
  title: string;
  subject: string;
  body: string;
  archived_at: string | null;
  team_id: string | null;
  updated_at: string;
  updated_by: string;
  rev: number;
}

const toTemplate = (r: TemplateRow, team: string | null): MessageTemplate => ({ id: r.id, title: r.title, subject: r.subject, body: r.body, archived: r.archived_at !== null, shared: team !== null && r.team_id === team, updatedAt: r.updated_at, updatedBy: r.updated_by, rev: r.rev });

const TEMPLATE_ENTITY = 'message_template';

export class CommunicationsService {
  constructor(private readonly s: WorkspaceSession) {}

  list(projectId: string, includeArchived = false): CommunicationRecord[] {
    this.s.projects.get(projectId);
    return this.s.db
      .all<Row>(
        `SELECT * FROM communications WHERE project_id = ? ${includeArchived ? '' : 'AND archived_at IS NULL'} ORDER BY updated_at DESC, title`,
        projectId,
      )
      .map(toRecord);
  }

  /** Ligne du projet donné ; une communication d'un autre projet (ou commune) n'est pas modifiable par ce chemin. */
  private row(projectId: string, id: string): Row {
    const row = this.s.db.get<Row>('SELECT * FROM communications WHERE id = ? AND project_id = ?', id, projectId);
    if (!row) throw new PosError('NOT_FOUND', 'Cette communication n’existe pas dans ce projet.');
    return row;
  }

  create(projectId: string, input: { title: string; subject: string; body: string }, standardKey: string | null = null, origin = standardKey ? 'copiée depuis un standard' : 'créée'): CommunicationRecord {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
      const id = this.s.newEntityId();
      const now = this.s.now();
      this.s.db.run(
        `INSERT INTO communications (id, project_id, title, subject, body, standard_key, archived_at, created_at, created_by, updated_at, updated_by, rev)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 1)`,
        id,
        projectId,
        input.title,
        input.subject,
        input.body,
        standardKey,
        now,
        this.s.actor.name,
        now,
        this.s.actor.name,
      );
      this.s.record({
        projectId,
        entityKind: ENTITY,
        entityId: id,
        action: 'communications.created',
        data: { ref: 'Communication', title: input.title, summary: `Communication « ${input.title} » ${origin}` },
      });
      return toRecord(this.row(projectId, id));
    });
  }

  copyStandard(projectId: string, standardKey: string): CommunicationRecord {
    const standard = standardCommunication(standardKey);
    if (!standard) throw new PosError('NOT_FOUND', 'Cette communication standard n’existe pas.');
    return this.create(projectId, { title: standard.title, subject: standard.subject, body: standard.body }, standard.key);
  }

  update(projectId: string, id: string, input: { title: string; subject: string; body: string }, rev?: number): CommunicationRecord {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
      const before = this.row(projectId, id);
      if (rev !== undefined && rev !== before.rev) {
        throw new PosError('CONFLICT', 'Cette communication a été modifiée entre-temps : rechargez-la avant de l’enregistrer.', { currentRev: before.rev });
      }
      const changes = (['title', 'subject', 'body'] as const)
        .filter((f) => before[f] !== input[f])
        .map((f) => ({ field: f, before: before[f], after: input[f] }));
      if (changes.length === 0) return toRecord(before);
      this.s.db.run(
        'UPDATE communications SET title = ?, subject = ?, body = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ? AND project_id = ?',
        input.title,
        input.subject,
        input.body,
        this.s.now(),
        this.s.actor.name,
        id,
        projectId,
      );
      this.s.record({
        projectId,
        entityKind: ENTITY,
        entityId: id,
        action: 'communications.updated',
        changes,
        data: { ref: 'Communication', title: input.title, summary: `Communication « ${input.title} » modifiée` },
      });
      return toRecord(this.row(projectId, id));
    });
  }

  archive(projectId: string, id: string, archived: boolean): CommunicationRecord {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(projectId));
      const before = this.row(projectId, id);
      if ((before.archived_at !== null) === archived) return toRecord(before);
      this.s.db.run(
        'UPDATE communications SET archived_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ? AND project_id = ?',
        archived ? this.s.now() : null,
        this.s.now(),
        this.s.actor.name,
        id,
        projectId,
      );
      this.s.record({
        projectId,
        entityKind: ENTITY,
        entityId: id,
        action: archived ? 'communications.archived' : 'communications.restored',
        data: { ref: 'Communication', title: before.title, summary: `Communication « ${before.title} » ${archived ? 'archivée' : 'restaurée'}` },
      });
      return toRecord(this.row(projectId, id));
    });
  }

  /** Message préparé par un automatisme, dont le geste est annulé (D-707) : archivé, sauf s'il a servi depuis ou si la personne ne peut pas l'archiver. */
  withdraw(id: string): void {
    this.s.tx(() => {
      const row = this.s.db.get<{ project_id: string | null; rev: number }>('SELECT project_id, rev FROM communications WHERE id = ?', id);
      if (!row?.project_id) return;
      if (row.rev > 1) throw new PosError('CONFLICT', 'Cette communication a été modifiée depuis.');
      const teamRights = this.s.teamRightsOf?.(this.s, row.project_id);
      const refusal = teamRights ? teamRightNote({ teamRights }, 'pilotage', 'delete') : null;
      if (refusal) throw new PosError('FORBIDDEN', refusal);
      this.archive(row.project_id, id, true);
    });
  }

  /* ---------------------------------------------------------------- Modèles de messages de l'espace (D-624) */

  listTemplates(includeArchived = false): MessageTemplate[] {
    return this.s.db
      .all<TemplateRow>(`SELECT * FROM message_templates ${includeArchived ? '' : 'WHERE archived_at IS NULL'}`)
      .map((r) => toTemplate(r, this.s.teamIdOf?.(this.s) ?? null))
      .sort((a, b) => a.title.localeCompare(b.title, 'fr') || a.id.localeCompare(b.id));
  }

  private told(row: TemplateRow): MessageTemplate {
    return toTemplate(row, this.s.teamIdOf?.(this.s) ?? null);
  }

  private templateRow(id: string): TemplateRow {
    const row = this.s.db.get<TemplateRow>('SELECT * FROM message_templates WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce modèle de message n’existe plus.');
    return row;
  }

  private recordTemplate(id: string, title: string, action: string, said: string, changes: { field: string; before: unknown; after: unknown }[] = []): void {
    this.s.record({ projectId: null, entityKind: TEMPLATE_ENTITY, entityId: id, action: `communications.template_${action}`, ...(changes.length ? { changes } : {}), data: { ref: 'Modèle de message', title, summary: `Modèle de message « ${title} » ${said}` } });
  }

  createTemplate(input: { title: string; subject: string; body: string }): MessageTemplate {
    return this.s.tx(() => {
      const id = this.s.newEntityId();
      const now = this.s.now();
      this.s.db.run(
        'INSERT INTO message_templates (id, title, subject, body, archived_at, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, 1)',
        id,
        input.title,
        input.subject,
        input.body,
        now,
        this.s.actor.name,
        now,
        this.s.actor.name,
      );
      this.recordTemplate(id, input.title, 'created', 'créé');
      return this.told(this.templateRow(id));
    });
  }

  updateTemplate(id: string, input: { title: string; subject: string; body: string }, rev: number): MessageTemplate {
    return this.s.tx(() => {
      const before = this.templateRow(id);
      if (rev !== before.rev) throw new PosError('CONFLICT', 'Ce modèle a été modifié entre-temps. Rien n’a été enregistré.', { currentRev: before.rev });
      const changes = (['title', 'subject', 'body'] as const).filter((f) => before[f] !== input[f]).map((f) => ({ field: f, before: before[f], after: input[f] }));
      if (changes.length === 0) return this.told(before);
      this.s.db.run('UPDATE message_templates SET title = ?, subject = ?, body = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', input.title, input.subject, input.body, this.s.now(), this.s.actor.name, id);
      this.recordTemplate(id, input.title, 'updated', 'modifié', changes);
      return this.told(this.templateRow(id));
    });
  }

  archiveTemplate(id: string, archived: boolean): MessageTemplate {
    return this.s.tx(() => {
      const before = this.templateRow(id);
      if ((before.archived_at !== null) === archived) return this.told(before);
      const now = this.s.now();
      this.s.db.run('UPDATE message_templates SET archived_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', archived ? now : null, now, this.s.actor.name, id);
      this.recordTemplate(id, before.title, archived ? 'archived' : 'restored', archived ? 'archivé' : 'restauré');
      return this.told(this.templateRow(id));
    });
  }

  /** Propose le modèle à toute l'équipe (D-660). Il ne se reprend pas : un administrateur peut l'archiver. */
  shareTemplate(id: string): MessageTemplate {
    return this.s.tx(() => {
      const before = this.templateRow(id);
      const team = this.s.teamIdOf?.(this.s) ?? null;
      if (team === null) throw new PosError('CONFLICT', 'Cet Espace de travail ne fait partie d’aucune équipe.');
      if (before.team_id === team) return this.told(before);
      if (before.archived_at !== null) throw new PosError('IMMUTABLE', 'Ce modèle de message est archivé : restaurez-le avant de le proposer à l’équipe.');
      const now = this.s.now();
      this.s.db.run('UPDATE message_templates SET team_id = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', team, now, this.s.actor.name, id);
      this.recordTemplate(id, before.title, 'shared', 'proposé à l’équipe');
      return this.told(this.templateRow(id));
    });
  }

  copyTemplate(projectId: string, templateId: string): CommunicationRecord {
    const t = this.templateRow(templateId);
    if (t.archived_at !== null) throw new PosError('IMMUTABLE', 'Ce modèle de message est archivé : restaurez-le dans « Modèles de documents » pour l’ajouter à un projet.');
    return this.create(projectId, { title: t.title, subject: t.subject, body: t.body }, null, 'copiée depuis un modèle de l’Espace de travail');
  }
}
