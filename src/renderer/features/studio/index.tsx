/**
 * Module d'interface « studio » — responsable : Chantier B — Studio de méthodes (UC-07 à UC-13).
 * Section « Méthodes » du menu latéral : catalogue, éditeur de brouillons, simulation, publication, packs.
 */
import type { FeatureModule } from '../types';
import { StudioPage } from './StudioPage';

export const studioFeature: FeatureModule = {
  id: 'studio',
  sections: [{ key: 'studio', label: 'Méthodes', order: 10, render: () => <StudioPage /> }],
  projectTabs: [],
};
