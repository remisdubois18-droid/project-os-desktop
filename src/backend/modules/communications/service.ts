/**
 * Service du module Communications : modèles de communication d'un projet (créer, copier un standard, modifier,
 * archiver). Chaque écriture est atomique et tracée dans l'historique du projet. Les valeurs ne sont jamais stockées :
 * elles sont résolues à l'écran depuis les données réelles du projet.
 */
import type { CommunicationRecord } from '../../../core/contracts/api/communications';
import { PosError } from '../../../core/contracts/errors';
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

  create(projectId: string, input: { title: string; subject: string; body: string }, standardKey: string | null = null): CommunicationRecord {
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
        data: { ref: 'Communication', title: input.title, summary: standardKey ? `Communication « ${input.title} » copiée depuis un standard` : `Communication « ${input.title} » créée` },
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
}
