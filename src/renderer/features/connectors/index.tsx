/**
 * Module d'interface « connectors » — responsable : Chantier J — Connecteurs vers des outils externes (UC-39).
 * Section d'espace « Connecteurs » : connexions par fichier (tableur d'échange, agenda), analyse puis application
 * confirmée, état et historique. Onglet de projet « Connecteurs » seulement pour un projet qui a une connexion
 * (écart EC-21, `hasProjectData` du module backend) : la liste des onglets figée par `tests/e2e/tranche1.spec.ts`
 * ne change pas.
 */
import type { FeatureModule } from '../types';
import { microsoftMeetingPanels } from './microsoft';
import './connectors.css';
import { lazyScreen } from '../../components/lazy-screen';

// Écrans chargés à la demande (US-018, D-327).
const ConnectorsPage = lazyScreen(() => import('./ConnectorsPage'), 'ConnectorsPage');
const ProjectConnectorsTab = lazyScreen(() => import('./ProjectConnectorsTab'), 'ProjectConnectorsTab');

export const connectorsFeature: FeatureModule = {
  id: 'connectors',
  sections: [{ key: 'connectors', label: 'Connecteurs', order: 7, render: () => <ConnectorsPage /> }],
  projectTabs: [
    {
      key: 'connectors',
      label: 'Connecteurs',
      order: 95,
      group: 'projet',
      isAvailable: (ctx) => ctx.moduleData.connectors === true,
      render: (ctx) => <ProjectConnectorsTab ctx={ctx} />,
    },
  ],
  meetingPanels: microsoftMeetingPanels,
};
