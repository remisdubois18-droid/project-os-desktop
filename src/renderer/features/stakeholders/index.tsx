/**
 * Module d'interface « stakeholders » — responsable : chantier BAO-12 (parties prenantes).
 * Onglet de projet « Parties prenantes », présent seulement si la méthode du projet porte un bloc `modules.stakeholders`
 * valide (ou si le module a des données pour le projet), et emplacement « Parties prenantes » du Studio (onglet « Types
 * d'objets ») qui propose l'exemple recommandé. Aucune méthode installée d'office ne porte ce bloc : c'est voulu.
 * Audit US-020 : le plan de communication du bloc s'affiche dans l'onglet « Communications » ; ici restent le registre, la carte et la
 * matrice RACI.
 */
import { resolveStakeholdersConfig } from '../../../core/stakeholders';
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const StakeholdersTab = lazyScreen(() => import('./StakeholdersTab'), 'StakeholdersTab');
import { RecommendedInsert } from './StudioInsert';
import './stakeholders.css';
import { lazyScreen } from '../../components/lazy-screen';

export const stakeholdersFeature: FeatureModule = {
  id: 'stakeholders',
  sections: [],
  projectTabs: [
    {
      key: 'stakeholders',
      label: 'Parties prenantes',
      order: 22,
      group: 'pilotage',
      isAvailable: (ctx) => resolveStakeholdersConfig(ctx.method.definition).config !== null || ctx.moduleData.stakeholders === true,
      render: (ctx) => <StakeholdersTab ctx={ctx} />,
    },
  ],
  studioInserts: [{ key: 'stakeholders-recommended', target: 'types', order: 30, render: (ctx) => <RecommendedInsert {...ctx} /> }],
};
