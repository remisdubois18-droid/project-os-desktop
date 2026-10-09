/**
 * Module backend « imports » — responsable : Chantier H — Import d'un projet déjà commencé (UC-06).
 * Migrations : identifiants `imports.NNNN_nom`. Méthodes d'API : `imports.*` (contrat : src/core/contracts/api/imports.ts).
 * Aperçu sans écriture, exécution confirmée dans une transaction par les services du noyau, lots d'import tracés.
 */
import type { ImportsApi } from '../../../core/contracts/api';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers } from '../types';
import { importsMigrations } from './migrations';
import { ImportService } from './service';

const service = (s: WorkspaceSession) => s.service('imports', (x) => new ImportService(x));

export const importsModule: BackendModule = {
  id: 'imports',
  migrations: importsMigrations,
  createHandlers: (ctx): Handlers<keyof ImportsApi & string> => ({
    'imports.preview': (p) => service(ctx.requireSession()).preview(p),
    'imports.execute': (p) => service(ctx.requireSession()).execute(p),
    'imports.list': (p) => service(ctx.requireSession()).list(p.projectId),
    'imports.get': (p) => service(ctx.requireSession()).get(p.id),
    'imports.revert': (p) => service(ctx.requireSession()).revert(p.id, p.reason),
    'imports.exportReport': (p) => service(ctx.requireSession()).exportReport(p.id, p.targetPath, p.overwrite),
    'imports.scanDocuments': (p) => service(ctx.requireSession()).scanDocuments(p),
    'imports.recordDocuments': (p) => service(ctx.requireSession()).recordDocuments(p),
  }),
  /** Portées des tables (R-48 ; proposées par K au lot L0) : sans effet sur la capture (aucune réplication déclarée). */
  tableScopes: {
    import_batches: { kind: 'project', project: { column: 'project_id' } },
    import_rows: { kind: 'project', project: { column: 'batch_id', via: [{ table: 'import_batches', key: 'id', column: 'project_id' }] } },
  },
};
