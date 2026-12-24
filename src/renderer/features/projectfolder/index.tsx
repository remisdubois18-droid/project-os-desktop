/** « Dossier du projet » (D-485) : carte de la Fiche projet. */
import type { FeatureModule } from '../types';
import { projectWritable } from '../../../core/domain/project-writable';
import { ProjectFolderCard } from './ProjectFolderCard';

export const projectfolderFeature: FeatureModule = {
  id: 'projectfolder',
  projectSheetPanels: [{ key: 'project-folder', order: 10, render: (ctx) => <ProjectFolderCard projectId={ctx.project.project.id} writable={projectWritable(ctx.project.project)} /> }],
};
