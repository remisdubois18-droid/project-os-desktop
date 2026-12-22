/**
 * Module backend « projectcopy » — responsable : chantier etat-depose (D-485). La clé de chaque dossier de projet et sa copie chiffrée.
 * Aucune méthode d'API pour l'instant, et rien ici ne tire encore de clé : le dépôt automatique et son écran viennent ensuite.
 */
import { inBackground } from '../../shared/call-place';
import { attachProjectKeys } from '../../workspace/project-keys';
import type { WorkspaceSession } from '../../workspace/session';
import { projectFolderService } from '../projectfolder/index';
import type { BackendModule } from '../types';
import { ProjectKeys } from './keys';
import { projectcopyMigrations } from './migrations';

export const projectKeysOf = (s: WorkspaceSession): ProjectKeys => s.service('projectcopy', () => new ProjectKeys(s, projectFolderService(s).access));

export const projectcopyModule: BackendModule = {
  id: 'projectcopy',
  migrations: projectcopyMigrations,
  onSessionOpen: (session) => {
    const keys = projectKeysOf(session);
    attachProjectKeys(session.db, (sheet) => keys.onSheet(sheet));
    inBackground(() => void keys.atOpen().catch(() => undefined));
  },
  replication: { stationTables: ['project_copy_keys', 'project_copy_own_signatures'] },
};
