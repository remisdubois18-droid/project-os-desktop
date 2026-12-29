/**
 * Module backend « trash » — responsable : chantier CORBEILLE-PURGE (audit du 2026-12-11, DATA-03, DATA-05, US-015, US-016 ; D-326).
 * Migrations : identifiants `trash.NNNN_nom` (trace minimale des suppressions définitives). Méthodes d'API : `trash.*` (contrat :
 * src/core/contracts/api/trash.ts).
 *
 * La corbeille réunit les lignes du crochet `trashSources` de chaque module (`ctx.app.modules`) et fait effacer à chacun ses propres
 * données (`purgeItemData`, `TrashSource.purge`) : le module n'importe aucun autre module.
 */
import type { TrashApi } from '../../../core/contracts/api/trash';
import { TRASH_PORT, type TrashPort } from '../../../core/trash/port';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { deleteRowsWhere, owned } from '../../util/purge-rows';
import { projectFoldersOf } from '../../workspace/project-folders';
import { trashMigrations } from './migrations';
import { liftProtections, listTrash, purgeTrash, restoreFromTrash } from './purge';
import { removedFilesSource, restoreRemovedFile } from './files';
import { countPendingFiles, removePendingFiles } from './pending-files';
import { dropReceived, eraseClosedProject, eraseProjectRows, PROJECT_COPY_ASIDE_SUMMARY, PROJECT_COPY_PURGE_SUMMARY, purgeProject, RECEIVED_PROJECT_PURGE_SUMMARY } from './purge-project';

function createTrashHandlers(ctx: ModuleContext): Handlers<keyof TrashApi & string> {
  // Port interne (D-469) : l'effacement d'un projet, pour la règle de conservation.
  ctx.app.onWorkspaceChanged(() => {
    const { modules } = ctx.app;
    ctx.app.currentSession?.service<TrashPort>(TRASH_PORT, (s) => ({
      eraseClosedProject: (projectId, options) => eraseClosedProject(s, modules, projectId, options),
      lift: () => liftProtections(s.db),
      eraseReceivedProject: (projectId, purgeId) => void eraseProjectRows(s, modules, projectId, purgeId, { summary: RECEIVED_PROJECT_PURGE_SUMMARY }),
      eraseCopy: (projectId, purgeId, movedAside) => {
        projectFoldersOf(s.db)?.forgetProject(projectId);
        eraseProjectRows(s, modules, projectId, purgeId, { summary: movedAside ? PROJECT_COPY_ASIDE_SUMMARY : PROJECT_COPY_PURGE_SUMMARY, movedAside, copyOnly: true });
      },
      dropReceived: (kind, projectId, purgeId, ids) => dropReceived(s, modules, kind, projectId, purgeId, ids),
      removeNotedFiles: () => void removePendingFiles(s),
    }));
  });
  return {
    'trash.list': (p) => listTrash(ctx.requireSession(), ctx.app.modules, p.projectId),
    'trash.filesLeft': () => ({ count: countPendingFiles(ctx.requireSession()) }),
    'trash.restore': (p) => p.kind === 'file' ? restoreRemovedFile(ctx, p.id) : restoreFromTrash(ctx.requireSession(), ctx.app.modules, p.kind, p.id),
    'trash.purge': (p) => purgeTrash(ctx.requireSession(), ctx.app.modules, p.projectId, p.targets),
    'trash.empty': (p) => purgeTrash(ctx.requireSession(), ctx.app.modules, p.projectId, 'all'),
    'trash.purgeProject': async (p) => {
      const session = ctx.requireSession();
      const result = purgeProject(session, ctx.app.modules, p.projectId, p.confirmName);
      // Dossier du projet (D-485) : l'effacement est fait ; ce qui reste dans un dossier absent est dit, et repris plus tard.
      const reports = await (projectFoldersOf(session.db)?.finishRemovals() ?? Promise.resolve([])).catch(() => []);
      const projectFolder = reports.findLast((r) => r.projectId === p.projectId);
      return projectFolder ? { ...result, projectFolder } : result;
    },
  };
}

export const trashModule: BackendModule = {
  id: 'trash',
  migrations: trashMigrations,
  trashSources: [removedFilesSource],
  /** Élément effacé pour de bon : ses pièces déjà retirées partent avec lui, et leur contenu. */
  purgeItemData: (session, { itemIds }) => owned(deleteRowsWhere(session.db, 'trash_files', 'item_id', itemIds, { sha256Columns: ['sha256'] })),
  createHandlers: createTrashHandlers,
  /** Effacement d'un projet ou d'éléments interrompu avant le retrait de ses fichiers : repris ici (D-469). */
  onSessionOpen: (session) => {
    try {
      removePendingFiles(session);
    } catch (e) {
      // Repris à l'ouverture suivante : un fichier à retirer n'empêche jamais d'ouvrir l'espace.
      console.error('[trash] fichiers d’un effacement interrompu', e instanceof Error ? e.message : e);
    }
  },
  replication: { replicatedTables: ['trash_purges'], stationTables: ['trash_pending_files', 'trash_files'] },
  tableScopes: { trash_purges: { kind: 'project', project: { column: 'project_id' } } },
};
