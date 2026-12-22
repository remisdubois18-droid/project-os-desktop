/**
 * Module backend « projectfolder » — responsable : chantier dossiers-projet-1 (D-485). Migrations : `projectfolder.NNNN_nom`, tables
 * propres au poste. Méthodes d'API : `projectfolder.*` (contrat : src/core/contracts/api/projectfolder.ts).
 */
import type { ProjectfolderApi } from '../../../core/contracts/api/projectfolder';
import { attachProjectFolders } from '../../workspace/project-folders';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { LocationGate } from './location';
import { projectfolderMigrations } from './migrations';
import { ProjectFolderService } from './service';

/** Un seul pour tout le processus : les fils du disque sont communs à tous les Espaces de travail ouverts tour à tour. */
const gate = new LocationGate();

export const projectFolderService = (s: WorkspaceSession): ProjectFolderService => s.service('projectfolder', () => new ProjectFolderService(s, gate));

function createProjectfolderHandlers(ctx: ModuleContext): Handlers<keyof ProjectfolderApi & string> {
  const svc = () => projectFolderService(ctx.requireSession());
  return {
    'projectfolder.state': (p) => svc().state(p.projectId, p.retry === true),
    'projectfolder.list': () => svc().list(),
    'projectfolder.issues': (p) => svc().issues(p.projectId),
    'projectfolder.move': (p) => svc().move(p.projectId, p.folderPath),
    'projectfolder.bringBack': (p) => svc().bringBack(p.projectId),
    'projectfolder.resume': (p) => svc().resume(p.projectId),
    'projectfolder.cancel': (p) => svc().cancel(p.projectId),
    'projectfolder.findFile': (p) => svc().findFile(p.fileId, p.filePath),
    'projectfolder.settle': (p) => svc().settle(p.fileId),
    'projectfolder.recreateAttachment': (p) => svc().recreateAttachment(p.fileId),
    'projectfolder.check': (p) => svc().check(p.projectId, p.folderPath),
    'projectfolder.relocate': (p) => svc().relocate(p.projectId, p.folderPath, p.takeOver === true),
    'projectfolder.accept': (p) => svc().accept(p.projectId),
    'projectfolder.restoreMarker': (p) => svc().restoreMarker(p.projectId),
    'projectfolder.recover': (p) => svc().recover(p.projectId),
  };
}

export const projectfolderModule: BackendModule = {
  id: 'projectfolder',
  migrations: projectfolderMigrations,
  createHandlers: createProjectfolderHandlers,
  onSessionOpen: (session) => {
    const service = projectFolderService(session);
    attachProjectFolders(session.db, service.access);
    void service.atOpen().catch(() => undefined);
  },
  purgeItemData: (session, { projectId, itemIds }) => {
    projectFolderService(session).purgeItems(projectId, itemIds);
    return {};
  },
  purgeProjectData: (session, projectId) => projectFolderService(session).purgeProject(projectId),
  // Le chemin d'un dossier ne vaut que sur ce poste : jamais dans le fichier d'un projet, ni dans un export.
  replication: { stationTables: [
      'project_folders',
      'project_folder_files',
      'project_folder_moves',
      'project_folder_move_files',
      'project_folder_removals',
      'project_folder_asides',
      'project_folder_traces',
      'project_folder_minutes',
    ], uncapturedMethods: ['projectfolder.*'] },
};
