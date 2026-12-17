/**
 * Module backend « trash » — responsable : chantier CORBEILLE-PURGE (audit du 2026-12-11, DATA-03, DATA-05, US-015, US-016 ; D-326).
 * Migrations : identifiants `trash.NNNN_nom` (trace minimale des suppressions définitives). Méthodes d'API : `trash.*` (contrat :
 * src/core/contracts/api/trash.ts).
 *
 * La corbeille réunit les lignes du crochet `trashSources` de chaque module (`ctx.app.modules`) et fait effacer à chacun ses propres
 * données (`purgeItemData`, `TrashSource.purge`) : le module n'importe aucun autre module.
 */
import type { TrashApi } from '../../../core/contracts/api/trash';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { trashMigrations } from './migrations';
import { listTrash, purgeTrash, restoreFromTrash } from './purge';
import { purgeProject } from './purge-project';

function createTrashHandlers(ctx: ModuleContext): Handlers<keyof TrashApi & string> {
  return {
    'trash.list': (p) => listTrash(ctx.requireSession(), ctx.app.modules, p.projectId),
    'trash.restore': (p) => restoreFromTrash(ctx.requireSession(), ctx.app.modules, p.kind, p.id),
    'trash.purge': (p) => purgeTrash(ctx.requireSession(), ctx.app.modules, p.projectId, p.targets),
    'trash.empty': (p) => purgeTrash(ctx.requireSession(), ctx.app.modules, p.projectId, 'all'),
    'trash.purgeProject': (p) => purgeProject(ctx.requireSession(), ctx.app.modules, p.projectId, p.confirmName),
  };
}

export const trashModule: BackendModule = {
  id: 'trash',
  migrations: trashMigrations,
  createHandlers: createTrashHandlers,
  replication: { replicatedTables: ['trash_purges'] },
  tableScopes: { trash_purges: { kind: 'project', project: { column: 'project_id' } } },
};
