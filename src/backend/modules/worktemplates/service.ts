/**
 * Modèles de page, de rapport, de sondage et de tâche (D-714), et abaques (D-1345). Mêmes règles que les modèles de projet (D-695) : une ligne par modèle, sans version, qui
 * reste chez son auteur tant qu'il ne la propose pas à l'équipe. Le contenu est validé à l'écriture et à la lecture : il peut venir d'un autre poste.
 */
import type { ApiResult } from '../../../core/contracts/api';
import type { WorkTemplate } from '../../../core/contracts/api/worktemplates';
import { PosError } from '../../../core/contracts/errors';
import { encodeWorkTemplate, parseWorkTemplate, WORK_TEMPLATE_LABELS, type WorkTemplateKind } from '../../../core/work-templates/model';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  title: string;
  kind: WorkTemplateKind;
  parts: number;
  archived_at: string | null;
  team_id: string | null;
  updated_at: string;
  updated_by: string;
  rev: number;
}
/** Sans le contenu : une liste ne le lit pas. Un contenu abîmé compte zéro partie ; le lire dit pourquoi. */
const PARTS = `CASE kind WHEN 'page' THEN '$.blocks' WHEN 'report' THEN '$.definition.widgets' WHEN 'survey' THEN '$.questionnaire.questions' WHEN 'abacus' THEN '$.sizes' ELSE '$.task.items' END`;
const COLUMNS = `id, title, kind, CASE WHEN json_valid(content) THEN COALESCE(json_array_length(content, ${PARTS}), 0) ELSE 0 END AS parts, archived_at, team_id, updated_at, updated_by, rev`;

export class WorkTemplateService {
  constructor(private readonly s: WorkspaceSession) {}

  private team(): string | null {
    return this.s.teamIdOf?.(this.s) ?? null;
  }

  private told(r: Row): WorkTemplate {
    const team = this.team();
    return { id: r.id, title: r.title, kind: r.kind, parts: r.parts, archived: r.archived_at !== null, shared: team !== null && r.team_id === team, updatedAt: r.updated_at, updatedBy: r.updated_by, rev: r.rev };
  }

  private row(id: string): Row {
    const row = this.s.db.get<Row>(`SELECT ${COLUMNS} FROM work_templates WHERE id = ?`, id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce modèle n’existe plus.');
    return row;
  }

  private text(id: string): string {
    return this.s.db.get<{ content: string }>('SELECT content FROM work_templates WHERE id = ?', id)!.content;
  }

  private record({ id, kind }: Pick<Row, 'id' | 'kind'>, title: string, action: string, said: string, changes: { field: string; before: unknown; after: unknown }[] = []): void {
    const ref = WORK_TEMPLATE_LABELS[kind];
    this.s.record({ projectId: null, entityKind: 'work_template', entityId: id, action: `work_template.${action}`, ...(changes.length ? { changes } : {}), data: { ref, title, summary: `${ref} « ${title} » ${said}` } });
  }

  list(kind?: WorkTemplateKind, includeArchived = false): WorkTemplate[] {
    return this.s.db
      .all<Row>(`SELECT ${COLUMNS} FROM work_templates WHERE (? IS NULL OR kind = ?) ${includeArchived ? '' : 'AND archived_at IS NULL'}`, kind ?? null, kind ?? null)
      .map((r) => this.told(r))
      .sort((a, b) => a.title.localeCompare(b.title, 'fr') || a.id.localeCompare(b.id));
  }

  read(id: string): ApiResult<'worktemplate.read'> {
    const row = this.row(id);
    const content = parseWorkTemplate(this.text(id));
    if (content.kind !== row.kind) throw new PosError('VALIDATION', 'Ce modèle est abîmé : il n’est pas de la sorte annoncée.');
    return { ...this.told(row), content };
  }

  create(title: string, value: unknown): WorkTemplate {
    const { content, text } = encodeWorkTemplate(value);
    return this.s.tx(() => {
      const id = this.s.newEntityId();
      const now = this.s.now();
      const by = this.s.actor.name;
      this.s.db.run('INSERT INTO work_templates (id, title, kind, content, archived_at, team_id, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, 1)', id, title, content.kind, text, now, by, now, by);
      this.record({ id, kind: content.kind }, title, 'created', 'créé');
      return this.told(this.row(id));
    });
  }

  update(id: string, input: { title?: string | undefined; content?: unknown }, rev: number): WorkTemplate {
    const next = input.content === undefined ? null : encodeWorkTemplate(input.content);
    return this.s.tx(() => {
      const before = this.row(id);
      if (before.archived_at !== null) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : restaurez-le avant de le modifier.');
      if (rev !== before.rev) throw new PosError('CONFLICT', `Ce modèle a été modifié entre-temps. Rien n’a été enregistré : ${next ? 'gardez votre saisie comme un nouveau modèle.' : 'fermez cette fenêtre, puis recommencez.'}`, { currentRev: before.rev });
      if (next && next.content.kind !== before.kind) throw new PosError('VALIDATION', 'Un modèle garde sa sorte : créez un autre modèle.');
      const title = input.title ?? before.title;
      const old = this.text(id);
      const text = next?.text ?? old;
      const isRenamed = title !== before.title;
      const isChanged = text !== old;
      if (!isRenamed && !isChanged) return this.told(before);
      this.s.db.run('UPDATE work_templates SET title = ?, content = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', title, text, this.s.now(), this.s.actor.name, id);
      // Le Journal dit que le contenu a changé, sans en garder deux copies.
      this.record(before, title, 'updated', isChanged ? 'modifié' : 'renommé', isRenamed ? [{ field: 'title', before: before.title, after: title }] : []);
      return this.told(this.row(id));
    });
  }

  archive(id: string, archived: boolean): WorkTemplate {
    return this.s.tx(() => {
      const before = this.row(id);
      if ((before.archived_at !== null) === archived) return this.told(before);
      const now = this.s.now();
      this.s.db.run('UPDATE work_templates SET archived_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', archived ? now : null, now, this.s.actor.name, id);
      this.record(before, before.title, archived ? 'archived' : 'restored', archived ? 'archivé' : 'restauré');
      return this.told(this.row(id));
    });
  }

  /** Propose le modèle à toute l'équipe (D-660). Il ne se reprend pas : un administrateur peut l'archiver. */
  share(id: string): WorkTemplate {
    return this.s.tx(() => {
      const before = this.row(id);
      const team = this.team();
      if (team === null) throw new PosError('CONFLICT', 'Cet Espace de travail ne fait partie d’aucune équipe.');
      if (before.team_id === team) return this.told(before);
      if (before.archived_at !== null) throw new PosError('IMMUTABLE', 'Ce modèle est archivé : restaurez-le avant de le proposer à l’équipe.');
      this.s.db.run('UPDATE work_templates SET team_id = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', team, this.s.now(), this.s.actor.name, id);
      this.record(before, before.title, 'shared', 'proposé à l’équipe');
      return this.told(this.row(id));
    });
  }
}
