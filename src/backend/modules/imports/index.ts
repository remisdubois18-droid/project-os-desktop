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
import { accessStatus } from './access';
import { odbStatus } from './odb';
import { PosError } from '../../../core/contracts/errors';

const service = (s: WorkspaceSession, active: () => WorkspaceSession) => s.service('imports', (x) => new ImportService(x, () => {
  if (active() !== s) throw new PosError('CONFLICT', 'L’espace actif a changé pendant la lecture ; relancez l’aperçu.');
}));

export const importsModule: BackendModule = {
  id: 'imports',
  migrations: importsMigrations,
  createHandlers: (ctx): Handlers<keyof ImportsApi & string> => ({
    'imports.accessStatus': (p) => accessStatus(p?.refresh ?? false),
    'imports.odbStatus': (p) => odbStatus(p?.refresh ?? false),
    'imports.preview': (p) => service(ctx.requireSession(), ctx.requireSession).preview(p),
    'imports.execute': (p) => service(ctx.requireSession(), ctx.requireSession).execute(p),
    'imports.list': (p) => service(ctx.requireSession(), ctx.requireSession).list(p.projectId),
    'imports.get': (p) => service(ctx.requireSession(), ctx.requireSession).get(p.id),
    'imports.revert': (p) => service(ctx.requireSession(), ctx.requireSession).revert(p.id, p.reason),
    'imports.exportReport': (p) => service(ctx.requireSession(), ctx.requireSession).exportReport(p.id, p.targetPath, p.overwrite),
    'imports.scanDocuments': (p) => service(ctx.requireSession(), ctx.requireSession).scanDocuments(p),
    'imports.recordDocuments': (p) => service(ctx.requireSession(), ctx.requireSession).recordDocuments(p),
  }),
  /** Portées des tables (R-48 ; proposées par K au lot L0) : sans effet sur la capture (aucune réplication déclarée). */
  tableScopes: {
    import_batches: { kind: 'project', project: { column: 'project_id' } },
    import_rows: { kind: 'project', project: { column: 'batch_id', via: [{ table: 'import_batches', key: 'id', column: 'project_id' }] } },
  },
  /** Fichier source d'un lot sous `files/imports/<lot>/` (`service.ts`) : suit sa ligne (R-48 b, T1 de `sync-documents`). */
  objectFileDirs: [{ table: 'import_batches', idColumn: 'id', dir: 'imports' }],
};
