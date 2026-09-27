/**
 * Module d'interface « connectors » — responsable : Chantier J — Connecteurs vers des outils externes (UC-39).
 * Section d'espace « Connecteurs » : connexions par fichier (tableur d'échange, agenda), analyse puis application
 * confirmée, état et historique. Aucun onglet de projet tant que l'écart EC-21 n'est pas livré (la liste des onglets
 * figée par `tests/e2e/tranche1.spec.ts` ne change pas).
 */
import type { FeatureModule } from '../types';
import { ConnectorsPage } from './ConnectorsPage';
import './connectors.css';

export const connectorsFeature: FeatureModule = {
  id: 'connectors',
  sections: [{ key: 'connectors', label: 'Connecteurs', order: 7, render: () => <ConnectorsPage /> }],
  projectTabs: [],
};
