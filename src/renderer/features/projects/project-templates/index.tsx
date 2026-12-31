/**
 * Module d'interface « modèles de projet » (D-695 à D-697 ; UC-04, UC-05) : rubrique du Studio, et « Garder comme modèle… » dans la fiche d'un projet.
 */
import { besideBridge } from '../../../api/beside';
import { lazyScreen } from '../../../components/lazy-screen';
import type { FeatureModule } from '../../types';
import { KeepProjectPanel } from './KeepProjectPanel';
// Écran chargé à la demande (US-018, D-327).
const ProjectTemplatesPage = lazyScreen(() => import('./ProjectTemplatesPage'), 'ProjectTemplatesPage');

export const projectTemplatesFeature: FeatureModule = {
  id: 'project-templates',
  sections: [{ key: 'project-templates', label: 'Modèles de projet', order: 20.6, render: () => <ProjectTemplatesPage /> }],
  projectSheetPanels: [{ key: 'project-template-keep', order: 40, render: (ctx) => (besideBridge() ? null : <KeepProjectPanel project={ctx.project.project} />) }],
};
