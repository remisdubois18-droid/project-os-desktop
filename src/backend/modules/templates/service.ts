/**
 * Versions précédentes et fichiers des modèles (D-738, D-739). Lecture seule sur les modèles : chaque sorte garde son service, et c'est lui qui écrit.
 */
import type { ApiParsedParams, ApiResult } from '../../../core/contracts/api';
import type { TemplateVersion } from '../../../core/contracts/api/templates';
import type { EntityKind } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { readStoredTemplate, readTemplateFile, TEMPLATE_FILE_EXTENSION, TEMPLATE_FILE_MAX_BYTES, templateOutline, writeTemplateFile, type AnyTemplate, type TemplateFamily } from '../../../core/templates';
import { WORK_TEMPLATE_LABELS } from '../../../core/work-templates/model';
import { LINK_REFUSAL, readBoundedFile } from '../../util/bounded-file';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import type { WorkspaceSession } from '../../workspace/session';

interface VersionRow {
  seq: number;
  family: TemplateFamily;
  template_id: string;
  title: string;
  content: string;
  saved_at: string;
  saved_by: string;
}

const SOURCES: Readonly<Record<TemplateFamily, { table: string; content: string; kind: EntityKind; label: string }>> = {
  project: { table: 'project_templates', content: 'content', kind: 'project_template', label: 'Modèle de projet' },
  work: { table: 'work_templates', content: 'content', kind: 'work_template', label: 'Modèle' },
  diagram: { table: 'diagram_templates', content: 'content', kind: 'diagram_template', label: 'Modèle de schéma' },
  message: { table: 'message_templates', content: "json_object('subject', subject, 'body', body)", kind: 'message_template', label: 'Modèle de message' },
};

const told = (r: Omit<VersionRow, 'content'>): TemplateVersion => ({ id: r.seq, title: r.title, savedAt: r.saved_at, savedBy: r.saved_by });
const labelOf = (t: AnyTemplate): string => (t.family === 'work' ? WORK_TEMPLATE_LABELS[t.content.kind] : SOURCES[t.family].label);

export class TemplateService {
  constructor(private readonly s: WorkspaceSession) {}

  versions(family: TemplateFamily, id: string): TemplateVersion[] {
    return this.s.db.all<VersionRow>('SELECT seq, title, saved_at, saved_by FROM template_versions WHERE family = ? AND template_id = ? ORDER BY seq DESC', family, id).map(told);
  }

  readVersion(seq: number): ApiResult<'template.readVersion'> {
    const row = this.s.db.get<VersionRow>('SELECT * FROM template_versions WHERE seq = ?', seq);
    if (!row) throw new PosError('NOT_FOUND', 'Cette version n’est plus gardée.');
    const template = readStoredTemplate(row.family, row.content);
    return { ...told(row), family: row.family, templateId: row.template_id, template, outline: templateOutline(template) };
  }

  forgetVersions(family: TemplateFamily, id: string): { removed: number } {
    const { kind, table } = SOURCES[family];
    return this.s.tx(() => {
      const removed = this.versions(family, id).length;
      if (removed === 0) return { removed };
      this.s.db.run('DELETE FROM template_versions WHERE family = ? AND template_id = ?', family, id);
      const title = this.s.db.get<{ title: string }>(`SELECT title FROM ${table} WHERE id = ?`, id)?.title ?? '';
      const ref = SOURCES[family].label;
      this.s.record({ projectId: null, entityKind: kind, entityId: id, action: `${kind}.versions_forgotten`, data: { ref, title, summary: `${ref} « ${title} » : versions précédentes effacées sur un ordinateur` } });
      return { removed };
    });
  }

  exportFile(p: ApiParsedParams<'template.exportFile'>): { path: string; replaced: boolean } {
    const source = SOURCES[p.family];
    const row = this.s.db.get<{ title: string; content: string }>(`SELECT title, ${source.content} AS content FROM ${source.table} WHERE id = ?`, p.id);
    if (!row) throw new PosError('NOT_FOUND', 'Ce modèle n’existe plus.');
    const template = readStoredTemplate(p.family, row.content);
    const target = prepareExportTarget(p.targetPath, { workspaceDir: this.s.info.directory, overwrite: p.overwrite, what: 'Le modèle exporté', example: `C:\\Users\\vous\\Documents\\modele.${TEMPLATE_FILE_EXTENSION}`, extension: `.${TEMPLATE_FILE_EXTENSION}` });
    const written = writeExportFile(target, Buffer.from(writeTemplateFile(row.title, template), 'utf8'), 'Le modèle n’a pas pu être écrit à cet emplacement.');
    const ref = labelOf(template);
    this.s.tx(() => this.s.record({ projectId: null, entityKind: source.kind, entityId: p.id, action: `${source.kind}.exported`, data: { ref, title: row.title, summary: `${ref} « ${row.title} » exporté dans un fichier` } }));
    return { path: written.path, replaced: written.replaced };
  }

  readFile(filePath: string): ApiResult<'template.readFile'> {
    let bytes: Buffer;
    try {
      bytes = readBoundedFile(filePath, TEMPLATE_FILE_MAX_BYTES, 'Le fichier choisi', { noFollow: true });
    } catch (e) {
      if (PosError.is(e)) throw e;
      if ((e as NodeJS.ErrnoException).code === 'ELOOP') throw new PosError('VALIDATION', LINK_REFUSAL(filePath));
      throw new PosError('NOT_FOUND', 'Ce fichier est introuvable ou ne peut pas être lu. Vérifiez son emplacement, puis recommencez.');
    }
    const { title, template } = readTemplateFile(new TextDecoder('utf-8').decode(bytes));
    return { title, template, outline: templateOutline(template) };
  }
}
