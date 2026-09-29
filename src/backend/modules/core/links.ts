/**
 * Liens typés entre objets (relations, dépendances, provenance de réunion). Un lien appartient au projet de
 * l'objet source ; seuls les genres de `CROSS_PROJECT_LINK_KINDS` peuvent viser un autre projet (UC-21).
 */
import { PosError } from '../../../core/contracts/errors';
import { CROSS_PROJECT_LINK_KINDS, type Link } from '../../../core/contracts/entities';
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

  list(params: { projectId: string; itemId?: string | undefined; kind?: string | undefined; includeIncoming?: boolean | undefined }): Link[] {
    return this.s.db
      .all<LinkRow>(
        `SELECT * FROM links
         WHERE (project_id = ? OR (? = 1 AND to_id IN (SELECT id FROM items WHERE project_id = ?)))
           AND (? IS NULL OR from_id = ? OR to_id = ?) AND (? IS NULL OR kind = ?)
         ORDER BY created_at, id`,
        params.projectId,
        params.includeIncoming ? 1 : 0,
        params.projectId,
        params.itemId ?? null,
        params.itemId ?? null,
        params.itemId ?? null,
        params.kind ?? null,
        params.kind ?? null,
      )
      .map(toLink);
  }

  /** Vrai si `toId` dépend déjà, directement ou non, de `fromId` (le nouveau lien fermerait un cycle). */
  private wouldCycle(fromId: string, toId: string, kind: string): boolean {
    const seen = new Set<string>();
    const stack = [toId];
    while (stack.length) {
      const id = stack.pop()!;
      if (id === fromId) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const r of this.s.db.all<{ to_id: string }>('SELECT to_id FROM links WHERE from_id = ? AND kind = ?', id, kind)) stack.push(r.to_id);
    }
    return false;
  }

  create(params: { projectId: string; fromId: string; toId: string; kind: string }): Link {
    return this.s.tx(() => {
      if (!LINK_KIND_PATTERN.test(params.kind)) throw new PosError('VALIDATION', 'Genre de lien invalide.');
      if (params.fromId === params.toId) throw new PosError('VALIDATION', 'Un élément ne peut pas être lié à lui-même.');
      const project = this.s.projects.get(params.projectId);
      this.s.projects.assertWritable(project);
      const from = this.s.items.get(params.fromId);
      const to = this.s.items.get(params.toId);
      if (from.projectId !== project.id) throw new PosError('VALIDATION', 'L’élément source doit appartenir au projet du lien.');
      if (to.projectId !== project.id && !(CROSS_PROJECT_LINK_KINDS as readonly string[]).includes(params.kind)) {
        throw new PosError('VALIDATION', 'Les deux éléments doivent appartenir au même projet pour ce genre de lien.');
      }
      if (from.deletedAt || to.deletedAt) throw new PosError('VALIDATION', 'Impossible de lier un élément supprimé.');
      if (params.kind === 'depends_on' && this.wouldCycle(params.fromId, params.toId, params.kind)) {
        throw new PosError('VALIDATION', `Dépendance circulaire : ${to.ref} dépend déjà, directement ou non, de ${from.ref}.`);
      }
      const existing = this.s.db.get<LinkRow>('SELECT * FROM links WHERE from_id = ? AND to_id = ? AND kind = ?', params.fromId, params.toId, params.kind);
      if (existing) return toLink(existing);
      this.s.authorizeServiceWrite('link', 'links.create', { projectId: project.id, typeKey: from.typeKey, objectId: from.id });
      const id = this.s.newEntityId();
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
      this.s.record({
        projectId: project.id,
        entityKind: 'link',
        entityId: id,
        action: 'created',
        data: { fromId: params.fromId, toId: params.toId, kind: params.kind, ...(to.projectId !== project.id ? { toProjectId: to.projectId } : {}) },
      });
      return toLink(this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', id)!);
    });
  }

  delete(id: string): null {
    return this.s.tx(() => {
      const row = this.s.db.get<LinkRow>('SELECT * FROM links WHERE id = ?', id);
      if (!row) throw notFound('Lien', id);
      this.s.projects.assertWritable(this.s.projects.get(row.project_id));
      const from = this.s.db.get<{ type_key: string }>('SELECT type_key FROM items WHERE id = ?', row.from_id);
      this.s.authorizeServiceWrite('delete', 'links.delete', { projectId: row.project_id, ...(from ? { typeKey: from.type_key } : {}), objectId: row.from_id });
      // Projet de la cible lu avant la suppression, pour tracer une dépendance entre projets comme à sa création
      // (`toProjectId`, demande F-6 / F-9) ; une cible supprimée logiquement garde son projet.
      const target = this.s.db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ?', row.to_id);
      this.s.db.run('DELETE FROM links WHERE id = ?', id);
      this.s.record({
        projectId: row.project_id,
        entityKind: 'link',
        entityId: id,
        action: 'deleted',
        data: { fromId: row.from_id, toId: row.to_id, kind: row.kind, ...(target && target.project_id !== row.project_id ? { toProjectId: target.project_id } : {}) },
      });
      return null;
    });
  }
}
