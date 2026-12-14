/**
 * Module d'interface « imports » — responsable : Chantier H — Import d'un projet déjà commencé (UC-06).
 * Section d'espace « Import » (assistant : projet existant ou nouveau, fichier, correspondances, aperçu, compte rendu)
 * et onglet de projet « Imports », disponible pour tout projet (réponse H-1) : lots tracés, annulation, nouvel import,
 * documents existants (si la méthode a un type de trait `document`).
 */
import type { FeatureModule } from '../types';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const ImportsPage = lazyScreen(() => import('./ImportsPage'), 'ImportsPage');
const ImportsTab = lazyScreen(() => import('./ImportsTab'), 'ImportsTab');
import './imports.css';
import { lazyScreen } from '../../components/lazy-screen';

export const importsFeature: FeatureModule = {
  id: 'imports',
  sections: [{ key: 'imports', label: 'Import', order: 6, render: () => <ImportsPage /> }],
  projectTabs: [
    {
      key: 'imports',
      label: 'Imports',
      order: 90,
      group: 'projet',
      isAvailable: () => true,
      render: (ctx) => <ImportsTab ctx={ctx} />,
    },
  ],
};
