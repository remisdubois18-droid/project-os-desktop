/** Liens typés entre objets d'un même projet (relations, dépendances, provenance de réunion). */
import { PosError } from '../../../core/contracts/errors';
import type { Link } from '../../../core/contracts/entities';
import { newId } from '../../../core/domain/ids';
import type { WorkspaceSession } from '../../workspace/session';
import { notFound } from './errors';

interface LinkRow {
  id: string;
  project_id: string;
  from_id: string;
  to_id: string;
  kind: string;
  created_at: string;
  created_by: string;
}

const toLink = (r: LinkRow): Link => ({
  id: r.id,
  projectId: r.project_id,
  fromId: r.from_id,
  toId: r.to_id,
  kind: r.kind,
  createdAt: r.created_at,
  createdBy: r.created_by,
});

export const LINK_KIND_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)?$/;

export class LinkService {
  constructor(private readonly s: WorkspaceSession) {}

  list(params: { projectId: string; itemId?: string | undefined; kind?: string | undefined }): Link[] {
    return this.s.db
      .all<LinkRow>(
        `SELECT * FROM links WHERE project_id = ? AND (? IS NULL OR from_id = ? OR to_id = ?) AND (? IS NULL OR kind = ?) ORDER BY created_at`,
        params.projectId,
        params.itemId ?? null,
        params.itemId ?? null,
        params.itemId ?? null,
        params.kind ?? null,
        params.kind ?? null,
      )
      .map(toLink);
  }

  create(params: { projectId: string; fromId: string; toId: string; kind: string }): Link {
    return this.s.tx(() => {
      if (!LINK_KIND_PATTERN.test(params.kind)) throw new PosError('VALIDATION', 'Genre de lien invalide.');
      if (params.fromId === params.toId) throw new PosError('VALIDATION', 'Un élément ne peut pas être lié à lui-même.');
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      for (const id of [params.fromId, params.toId]) {
        const item = this.s.items.get(id);
        if (item.projectId !== project.id) throw new PosError('VALIDATION', 'Les deux éléments doivent appartenir au même projet.');
        if (item.deletedAt) throw new PosError('VALIDATION', 'Impossible de lier un élément supprimé.');
      }
      const existing = this.s.db.get<LinkRow>('SELECT * FROM links WHERE from_id = ? AND to_id = ? AND kind = ?', params.fromId, params.toId, params.kind);
      if (existing) return toLink(existing);
      const id = newId();
      this.s.db.run(
        'INSERT INTO links (id, project_id, from_id, to_id, kind, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id,
        project.id,
        params.fromId,
        params.toId,
        params.kind,
        this.s.now(),
        this.s.actor.name,
      );
      this.s.record({ projectId: project.id, entityKind: 'link', entityId: id, action: 'created', data: { fromId: params.fromId, toId: params.toId, kind: params.kind } });
      return toLink(this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', id)!);
    });
  }

  delete(id: string): null {
    return this.s.tx(() => {
      const row = this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', id);
      if (!row) throw notFound('Lien', id);
      this.s.projects.assertWritable(this.s.projects.get(row.project_id));
      this.s.db.run('DELETE FROM links WHERE id = ?', id);
      this.s.record({ projectId: row.project_id, entityKind: 'link', entityId: id, action: 'deleted', data: { fromId: row.from_id, toId: row.to_id, kind: row.kind } });
      return null;
    });
  }
}
