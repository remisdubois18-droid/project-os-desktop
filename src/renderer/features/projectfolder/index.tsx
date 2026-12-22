/** « Dossier du projet » (D-485) : carte de la Fiche projet. */
import type { FeatureModule } from '../types';
import { ProjectFolderCard } from './ProjectFolderCard';

export const projectfolderFeature: FeatureModule = {
  id: 'projectfolder',
  projectSheetPanels: [{ key: 'project-folder', order: 10, render: (ctx) => <ProjectFolderCard projectId={ctx.project.project.id} writable={ctx.project.project.status === 'active' && ctx.project.project.handedBack === undefined} /> }],
};
