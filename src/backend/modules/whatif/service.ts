/** Études du planning (D-1050, D-1051). Chaque geste est atomique, passe par `assertWritable` et laisse une ligne au Journal. */
import type { ApiParams } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { rejectsText } from '../../../core/domain/text';
import { chanceContentSchema, forgetItems, readStudy, STUDY_NAME_MAX, variantContentSchema, VARIANTS_MAX, type PlanStudy, type StudyKind } from '../../../core/whatif/model';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  project_id: string;
  kind: string;
  name: string;
  content: string;
  rev: number;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

const refuse = (message: string, path?: string): never => {
  throw new PosError('VALIDATION', message, path ? [{ path, message }] : undefined);
};
const GONE = 'Cette étude n’existe plus.';

export class WhatifService {
  constructor(private readonly s: WorkspaceSession) {}

  list(projectId: string, kind?: StudyKind): PlanStudy[] {
    this.s.projects.get(projectId);
    return this.s.db
      .all<Row>('SELECT * FROM plan_studies WHERE project_id = ? ORDER BY created_at, id', projectId)
      .filter((r) => kind === undefined || r.kind === kind)
      .flatMap((r) => this.toStudy(r) ?? []);
  }

  private toStudy(r: Row): PlanStudy | null {
    const read = readStudy(r.kind, r.content);
    if (!read) return null;
    return { id: r.id, projectId: r.project_id, name: r.name, rev: Number(r.rev), createdAt: r.created_at, createdBy: r.created_by, updatedAt: r.updated_at, updatedBy: r.updated_by, ...read } as PlanStudy;
  }

  private get(id: string): PlanStudy {
    const row = this.s.db.get<Row>('SELECT * FROM plan_studies WHERE id = ?', id);
    if (!row) throw new PosError('NOT_FOUND', GONE);
    const study = this.toStudy(row);
    if (!study) throw new PosError('UNSUPPORTED', 'Cette étude vient d’une version plus récente de Project OS : mettez l’application à jour pour l’ouvrir.');
    return study;
  }

  private name(text: string): string {
    const name = text.trim();
    if (!name) refuse('Donnez un nom à la variante.', 'name');
    if (name.length > STUDY_NAME_MAX) refuse(`Le nom compte au plus ${STUDY_NAME_MAX} signes.`, 'name');
    if (rejectsText(name)) refuse('Le nom contient un signe illisible.', 'name');
    return name;
  }

  private note(study: Pick<PlanStudy, 'id' | 'projectId' | 'kind' | 'name'>, action: string): void {
    this.s.record({ projectId: study.projectId, entityKind: 'plan_study', entityId: study.id, action: `study.${action}`, data: { ref: study.kind === 'variant' ? 'Variante' : 'Réglage', title: study.name } });
  }

  create(p: ApiParams<'study.create'>): PlanStudy {
    return this.s.tx(() => {
      this.s.projects.assertWritable(this.s.projects.get(p.projectId));
      const name = this.name(p.name);
      const count = Number(this.s.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM plan_studies WHERE project_id = ? AND kind = ?', p.projectId, p.kind)?.n ?? 0);
      if (p.kind === 'variant' && count >= VARIANTS_MAX) refuse(`Un projet garde au plus ${VARIANTS_MAX} variantes : supprimez-en une.`);
      const id = this.s.newEntityId();
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        'INSERT INTO plan_studies (id, project_id, kind, name, content, rev, created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?)',
        ...[id, p.projectId, p.kind, name, JSON.stringify(p.content), now, who, now, who],
      );
      const made = this.get(id);
      this.note(made, 'created');
      return made;
    });
  }

  update(p: ApiParams<'study.update'>): PlanStudy {
    return this.s.tx(() => {
      const current = this.get(p.id);
      this.s.projects.assertWritable(this.s.projects.get(current.projectId));
      if (current.rev !== p.rev) throw new PosError('CONFLICT', 'Cette étude vient d’être changée ailleurs : relisez-la avant de recommencer.');
      const name = p.name === undefined ? current.name : this.name(p.name);
      let content: unknown = current.content;
      if (p.content !== undefined) {
        const read = (current.kind === 'variant' ? variantContentSchema : chanceContentSchema).safeParse(p.content);
        if (!read.success) return refuse('Ce contenu n’est pas celui de cette étude.', 'content');
        content = read.data;
      }
      this.s.db.run('UPDATE plan_studies SET name = ?, content = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', name, JSON.stringify(content), this.s.now(), this.s.actor.name, p.id);
      const saved = this.get(p.id);
      this.note(saved, name === current.name ? 'updated' : 'renamed');
      return saved;
    });
  }

  remove(id: string): { id: string } {
    return this.s.tx(() => {
      const row = this.s.db.get<Row>('SELECT * FROM plan_studies WHERE id = ?', id);
      if (!row) throw new PosError('NOT_FOUND', GONE);
      this.s.projects.assertWritable(this.s.projects.get(row.project_id));
      this.s.db.run('DELETE FROM plan_studies WHERE id = ?', id);
      this.note({ id, projectId: row.project_id, kind: row.kind as StudyKind, name: row.name }, 'removed');
      return { id };
    });
  }

  /** Éléments effacés pour de bon : les études n'en parlent plus. */
  forget(itemIds: readonly string[]): void {
    const gone = new Set(itemIds);
    for (const r of this.s.db.all<Row>('SELECT * FROM plan_studies')) {
      const read = readStudy(r.kind, r.content);
      if (!read) continue;
      const next = forgetItems(read, gone);
      if (next !== JSON.stringify(read.content)) this.s.db.run('UPDATE plan_studies SET content = ?, rev = rev + 1 WHERE id = ?', next, r.id);
    }
  }
}
