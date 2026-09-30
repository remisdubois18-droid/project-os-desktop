/**
 * Module backend « documents » — responsable : Chantier D — Documents (UC-23 à UC-28).
 * Migrations : identifiants `documents.NNNN_nom`. Méthodes d'API : `documents.*` (contrat : src/core/contracts/api/documents.ts).
 */
import type { DocumentsApi } from '../../../core/contracts/api';
import type { ModuleCell } from '../../../core/contracts/entities';
import { DOCUMENT_REVIEW_COLUMN, documentReviewCell } from '../../../core/documents/columns';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { resolveDocumentsAccessTarget } from './access';
import { documentsMigrations } from './migrations';
import { exportView } from './export-view';
import { converterStatus } from './converter';
import { exportPdf } from './conversions';
import { DocumentService } from './service';

function createDocumentsHandlers(ctx: ModuleContext): Handlers<keyof DocumentsApi & string> {
  const d = () => ctx.requireSession().service('documents', (s) => new DocumentService(s));
  return {
    'documents.sources': (p) => d().sources(p.methodKey, p.methodVersion, p.typeKey),
    'documents.listTemplates': (p) => d().listTemplates(p ?? {}),
    'documents.getTemplate': (p) => d().getTemplate(p.templateId),
    'documents.importTemplate': (p) => d().importTemplate(p),
    'documents.inspectFile': (p) => d().inspectFile(p.sourcePath),
    'documents.reviewTemplate': (p) => d().reviewTemplate(p),
    'documents.library': () => d().library(),
    'documents.addFromLibrary': (p) => d().addFromLibrary(p),
    'documents.copyTemplate': (p) => d().copyTemplate(p),
    'documents.exportTemplateFile': (p) => d().exportTemplateFile(p),
    'documents.exportView': (p) => exportView(ctx, p),
    'documents.converterStatus': (p) => converterStatus(p?.refresh ?? false),
    'documents.exportPdf': (p) => exportPdf(ctx, d(), p),
    'documents.associateTemplate': (p) => d().associateTemplate(p),
    'documents.dissociateTemplate': (p) => d().dissociateTemplate(p.templateId),
    'documents.importTemplateVersion': (p) => d().importTemplateVersion(p),
    'documents.updateTemplate': (p) => d().updateTemplate(p),
    'documents.setBindings': (p) => d().setBindings(p.versionId, p.bindings),
    'documents.validateBindings': (p) => d().validateBindingsOf(p.versionId, p.methodVersion),
    'documents.checkMethodVersion': (p) => d().checkMethodVersion(p.methodKey, p.version),
    'documents.publishTemplateVersion': (p) => d().publishTemplateVersion(p.versionId, p.methodVersion),
    'documents.discardTemplateDraft': (p) => d().discardTemplateDraft(p.versionId),
    'documents.previewTemplate': (p) => d().previewTemplate(p.versionId, p.projectId),
    'documents.list': (p) => d().list(p.projectId, p.includeArchived),
    'documents.get': (p) => d().get(p.documentId),
    'documents.generate': (p) => d().generate(p),
    'documents.importFile': (p) => d().importFile(p),
    'documents.importVersion': (p) => d().importVersion(p),
    'documents.syncExternal': (p) => d().syncExternal(p),
    'documents.pathToOpen': (p) => d().pathToOpen(p.documentId, p.versionId),
    'documents.search': (p) => d().search(p.projectId, p.query, p.includeArchived),
    'documents.setArchived': (p) => d().setArchived(p.documentId, p.archived),
    'documents.divergences': (p) => d().divergences(p.documentId, p.versionId),
    'documents.applyDivergence': (p) => d().applyDivergence(p.documentId, p.versionId, p.key),
  };
}

export const documentsModule: BackendModule = {
  id: 'documents',
  // Documents gérés du projet, même si le type a perdu le trait `document` (EC-21).
  hasProjectData: (session, projectId) => !!session.db.get('SELECT 1 FROM document_details WHERE project_id = ? LIMIT 1', projectId),
  // Colonne « À examiner » des vues génériques (EC-16) : même signal que l'encart du tableau de bord.
  viewColumnValues: (session, project, _definition, column) => {
    if (column !== DOCUMENT_REVIEW_COLUMN) return {};
    const out: Record<string, ModuleCell> = {};
    for (const d of session.service('documents', (s) => new DocumentService(s)).list(project.id)) {
      const cell = documentReviewCell(d);
      if (cell) out[d.item.id] = cell;
    }
    return out;
  },
  // Contrôle d'accès (réponse K-3) : projet et objet d'un appel à partir des identifiants du module.
  resolveAccessTarget: resolveDocumentsAccessTarget,
  migrations: documentsMigrations,
  createHandlers: createDocumentsHandlers,
};
