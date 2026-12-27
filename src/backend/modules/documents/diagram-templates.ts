/**
 * Modèles de schémas de l'Espace de travail (D-687) : une carte d'idées, une procédure ou un tableau blanc dessiné une fois, repris dans
 * les projets. Mêmes règles que les modèles de messages : une ligne par modèle, sans version, qui reste chez son auteur tant qu'il ne la
 * propose pas à l'équipe. Le contenu est validé à l'écriture et à la lecture : il peut venir d'un autre poste.
 */
import type { ApiResult } from '../../../core/contracts/api';
import type { DiagramTemplate } from '../../../core/contracts/api/documents';
import { PosError } from '../../../core/contracts/errors';
import { asDiagramTemplate, diagramOutline, encodeDiagramTemplate, parseDiagramBytes, type AnyDiagramKind } from '../../../core/diagrams';
import type { WorkspaceSession } from '../../workspace/session';

interface Row {
  id: string;
  title: string;
  kind: AnyDiagramKind;
  archived_at: string | null;
  team_id: string | null;
  updated_at: string;
  updated_by: string;
  rev: number;
}
/** Sans le dessin : une liste ne le lit pas. */
const COLUMNS = 'id, title, kind, archived_at, team_id, updated_at, updated_by, rev';

export class DiagramTemplateService {
  constructor(private readonly s: WorkspaceSession) {}

  private team(): string | null {
    return this.s.teamIdOf?.(this.s) ?? null;
  }

  private told(r: Row): DiagramTemplate {
    const team = this.team();
    return { id: r.id, title: r.title, kind: r.kind, archived: r.archived_at !== null, shared: team !== null && r.team_id === team, updatedAt: r.updated_at, updatedBy: r.updated_by, rev: r.rev };
  }

  private row(id: string): Row {
    const row = this.s.db.get<Row>(`SELECT ${COLUMNS} FROM diagram_templates WHERE id = ?`, id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce modèle de schéma n’existe plus.');
    return row;
  }

  private record(id: string, title: string, action: string, said: string, changes: { field: string; before: unknown; after: unknown }[] = []): void {
    this.s.record({ projectId: null, entityKind: 'diagram_template', entityId: id, action: `documents.diagram_template_${action}`, ...(changes.length ? { changes } : {}), data: { ref: 'Modèle de schéma', title, summary: `Modèle de schéma « ${title} » ${said}` } });
  }

  list(includeArchived = false): DiagramTemplate[] {
    return this.s.db
      .all<Row>(`SELECT ${COLUMNS} FROM diagram_templates ${includeArchived ? '' : 'WHERE archived_at IS NULL'}`)
      .map((r) => this.told(r))
      .sort((a, b) => a.title.localeCompare(b.title, 'fr') || a.id.localeCompare(b.id));
  }

  read(id: string): ApiResult<'documents.readDiagramTemplate'> {
    const row = this.row(id);
    const stored = this.s.db.get<{ content: string }>('SELECT content FROM diagram_templates WHERE id = ?', id)!;
    // Reçu d'un collègue : ni lien vers une tâche ni vote, et la sorte annoncée dans la liste.
    const content = asDiagramTemplate(parseDiagramBytes(new TextEncoder().encode(stored.content)));
    if (content.kind !== row.kind) throw new PosError('VALIDATION', 'Ce modèle de schéma est abîmé : son dessin n’est pas de la sorte annoncée.');
    return { ...this.told(row), content, outline: diagramOutline(content) };
  }

  create(title: string, content: unknown): DiagramTemplate {
    const { model, text } = encodeDiagramTemplate(content);
    return this.s.tx(() => {
      const id = this.s.newEntityId();
      const now = this.s.now();
      const by = this.s.actor.name;
      this.s.db.run('INSERT INTO diagram_templates (id, title, kind, content, archived_at, team_id, created_at, created_by, updated_at, updated_by, rev) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, 1)', id, title, model.kind, text, now, by, now, by);
      this.record(id, title, 'created', 'créé');
      return this.told(this.row(id));
    });
  }

  update(id: string, input: { title?: string | undefined; content?: unknown }, rev: number): DiagramTemplate {
    const next = input.content === undefined ? null : encodeDiagramTemplate(input.content);
    return this.s.tx(() => {
      const before = this.row(id);
      if (before.archived_at !== null) throw new PosError('IMMUTABLE', 'Ce modèle de schéma est archivé : restaurez-le avant de le modifier.');
      if (rev !== before.rev) throw new PosError('CONFLICT', `Ce modèle a été modifié entre-temps. Rien n’a été enregistré : ${next ? '« Enregistrer une copie… » garde votre dessin.' : 'fermez cette fenêtre, puis recommencez.'}`, { currentRev: before.rev });
      if (next && next.model.kind !== before.kind) throw new PosError('VALIDATION', 'Un modèle de schéma garde sa sorte : créez un autre modèle.');
      const title = input.title ?? before.title;
      const content = this.s.db.get<{ content: string }>('SELECT content FROM diagram_templates WHERE id = ?', id)!.content;
      const text = next?.text ?? content;
      const isRenamed = title !== before.title;
      const isRedrawn = text !== content;
      if (!isRenamed && !isRedrawn) return this.told(before);
      this.s.db.run('UPDATE diagram_templates SET title = ?, content = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', title, text, this.s.now(), this.s.actor.name, id);
      // Le Journal dit que le dessin a changé, sans en garder deux copies.
      this.record(id, title, 'updated', isRedrawn ? 'modifié' : 'renommé', isRenamed ? [{ field: 'title', before: before.title, after: title }] : []);
      return this.told(this.row(id));
    });
  }

  archive(id: string, archived: boolean): DiagramTemplate {
    return this.s.tx(() => {
      const before = this.row(id);
      if ((before.archived_at !== null) === archived) return this.told(before);
      const now = this.s.now();
      this.s.db.run('UPDATE diagram_templates SET archived_at = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', archived ? now : null, now, this.s.actor.name, id);
      this.record(id, before.title, archived ? 'archived' : 'restored', archived ? 'archivé' : 'restauré');
      return this.told(this.row(id));
    });
  }

  /** Propose le modèle à toute l'équipe (D-660). Il ne se reprend pas : un administrateur peut l'archiver. */
  share(id: string): DiagramTemplate {
    return this.s.tx(() => {
      const before = this.row(id);
      const team = this.team();
      if (team === null) throw new PosError('CONFLICT', 'Cet Espace de travail ne fait partie d’aucune équipe.');
      if (before.team_id === team) return this.told(before);
      if (before.archived_at !== null) throw new PosError('IMMUTABLE', 'Ce modèle de schéma est archivé : restaurez-le avant de le proposer à l’équipe.');
      this.s.db.run('UPDATE diagram_templates SET team_id = ?, updated_at = ?, updated_by = ?, rev = rev + 1 WHERE id = ?', team, this.s.now(), this.s.actor.name, id);
      this.record(id, before.title, 'shared', 'proposé à l’équipe');
      return this.told(this.row(id));
    });
  }
}
