/**
 * Module d'interface « communications » — responsable : chantier COM-1a (UC-23 à UC-25, UC-32).
 * Onglet de projet « Communications » : textes prêts à copier (avancement, relance, alertes, compte rendu…) aux valeurs
 * réelles du projet. Aucune planification : la personne copie, puis colle dans sa messagerie, ou envoie par courriel
 * (BAO-9, facultatif : par une voie existante, toujours après aperçu exact et accord).
 */
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const CommunicationsTab = lazyScreen(() => import('./CommunicationsTab'), 'CommunicationsTab');
import './communications.css';
import { lazyScreen } from '../../components/lazy-screen';

export const communicationsFeature: FeatureModule = {
  id: 'communications',
  sections: [],
  projectTabs: [
    {
      key: 'communications',
      label: 'Communications',
      order: 60,
      group: 'suivi',
      isAvailable: () => true,
      render: (ctx) => <CommunicationsTab ctx={ctx} />,
    },
  ],
};
