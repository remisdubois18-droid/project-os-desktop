/**
 * Modèles de projet de l'Espace de travail (D-695). Mêmes règles que les modèles de schémas (D-687) : une ligne par modèle, sans version, qui
 * reste chez son auteur tant qu'il ne la propose pas à l'équipe. Le contenu est validé à l'écriture et à la lecture : il peut venir d'un autre poste.
 */
import type { ApiResult } from '../../../core/contracts/api';
import type { ProjectTemplate } from '../../../core/contracts/api/projecttemplates';
import { PosError } from '../../../core/contracts/errors';
import { encodeProjectTemplate, parseProjectTemplate } from '../../../core/project-templates/model';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  title: string;
  method_key: string;
  method_name: string;
  items: number;
  archived_at: string | null;
  team_id: string | null;
  updated_at: string;
  updated_by: string;
  rev: number;
}
/** Sans le contenu : une liste ne le lit pas. Un contenu abîmé compte zéro élément ; le lire dit pourquoi. */
const COLUMNS = `id, title, method_key, method_name, CASE WHEN json_valid(content) THEN COALESCE(json_array_length(content, '$.items'), 0) ELSE 0 END AS items, archived_at, team_id, updated_at, updated_by, rev`;

export class ProjectTemplateService {
  constructor(private readonly s: WorkspaceSession) {}

  private team(): string | null {
    return this.s.teamIdOf?.(this.s) ?? null;
  }

  private told(r: Row): ProjectTemplate {
    const team = this.team();
    return { id: r.id, title: r.title, methodKey: r.method_key, methodName: r.method_name, items: r.items, archived: r.archived_at !== null, shared: team !== null && r.team_id === team, updatedAt: r.updated_at, updatedBy: r.updated_by, rev: r.rev };
  }

  private row(id: string): Row {
    const row = this.s.db.get<Row>(`SELECT ${COLUMNS} FROM project_templates WHERE id = ?`, id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce modèle de projet n’existe plus.');
    return row;
  }

  private text(id: string): string {
    return this.s.db.get<{ content: string }>('SELECT content FROM project_templates WHERE id = ?', id)!.content;
  }

  private record(id: string, title: string, action: string, said: string, changes: { field: string; before: unknown; after: unknown }[] = []): void {
    this.s.record({ projectId: null, entityKind: 'project_template', entityId: id, action: `project_template.${action}`, ...(changes.length ? { changes } : {}), data: { ref: 'Modèle de projet', title, summary: `Modèle de projet « ${title} » ${said}` } });
  }

  list(includeArchived = false): ProjectTemplate[] {
    return this.s.db
      .all<Row>(`SELECT ${COLUMNS} FROM project_templates ${includeArchived ? '' : 'WHERE archived_at IS NULL'}`)
      .map((r) => this.told(r))
      .sort((a, b) => a.title.localeCompare(b.title, 'fr') || a.id.localeCompare(b.id));
  }

  read(id: string): ApiResult<'projecttemplate.read'> {
    const row = this.row(id);
    const content = parseProjectTemplate(this.text(id));
    if (content.methodKey !== row.method_key) throw new PosError('VALIDATION', 'Ce modèle de projet est abîmé : il ne suit pas la méthode annoncée.');
    return { ...this.told(row), content };
  }

  create(title: string, value: unknown): ProjectTemplate {
    const { content, text } = encodeProjectTemplate(value);
    return this.s.tx(() => {
      const id = this.s.newEntityId();
      const now = this.s.now();
      const by = this.s.actor.name;
      this.s.db.run('INSERT INTO project_templates (id, title, method_key, method_name, content, archived_at, team_id, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, 1)', id, title, content.methodKey, content.methodName, text, now, by, now, by);
      this.record(id, title, 'created', 'créé');
      return this.told(this.row(id));
    });
  }

  update(id: string, input: { title?: string | undefined; content?: unknown }, rev: number): ProjectTemplate {
    const next = input.content === undefined ? null : encodeProjectTemplate(input.content);
    return this.s.tx(() => {
      const before = this.row(id);
      if (before.archived_at !== null) throw new PosError('IMMUTABLE', 'Ce modèle de projet est archivé : restaurez-le avant de le modifier.');
      if (rev !== before.rev) throw new PosError('CONFLICT', `Ce modèle a été modifié entre-temps. Rien n’a été enregistré : ${next ? '« Enregistrer une copie… » garde votre saisie.' : 'fermez cette fenêtre, puis recommencez.'}`, { currentRev: before.rev });
      if (next && next.content.methodKey !== before.method_key) throw new PosError('VALIDATION', 'Un modèle de projet garde sa méthode : créez un autre modèle.');
      const title = input.title ?? before.title;
      const old = this.text(id);
      const text = next?.text ?? old;
      const isRenamed = title !== before.title;
      const isChanged = text !== old;
      if (!isRenamed && !isChanged) return this.told(before);
      this.s.db.run('UPDATE project_templates SET title = ?, content = ?, method_name = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', title, text, next?.content.methodName ?? before.method_name, this.s.now(), this.s.actor.name, id);
      // Le Journal dit que le contenu a changé, sans en garder deux copies.
      this.record(id, title, 'updated', isChanged ? 'modifié' : 'renommé', isRenamed ? [{ field: 'title', before: before.title, after: title }] : []);
      return this.told(this.row(id));
    });
  }

  archive(id: string, archived: boolean): ProjectTemplate {
    return this.s.tx(() => {
      const before = this.row(id);
      if ((before.archived_at !== null) === archived) return this.told(before);
      const now = this.s.now();
      this.s.db.run('UPDATE project_templates SET archived_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', archived ? now : null, now, this.s.actor.name, id);
      this.record(id, before.title, archived ? 'archived' : 'restored', archived ? 'archivé' : 'restauré');
      return this.told(this.row(id));
    });
  }

  /** Propose le modèle à toute l'équipe (D-660). Il ne se reprend pas : un administrateur peut l'archiver. */
  share(id: string): ProjectTemplate {
    return this.s.tx(() => {
      const before = this.row(id);
      const team = this.team();
      if (team === null) throw new PosError('CONFLICT', 'Cet Espace de travail ne fait partie d’aucune équipe.');
      if (before.team_id === team) return this.told(before);
      if (before.archived_at !== null) throw new PosError('IMMUTABLE', 'Ce modèle de projet est archivé : restaurez-le avant de le proposer à l’équipe.');
      this.s.db.run('UPDATE project_templates SET team_id = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', team, this.s.now(), this.s.actor.name, id);
      this.record(id, before.title, 'shared', 'proposé à l’équipe');
      return this.told(this.row(id));
    });
  }
}
