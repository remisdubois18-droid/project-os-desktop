/**
 * Module d'interface « appearance » — D-348. Rubrique « Apparence » de la partie « Paramètres » : le choix du thème
 * (UI-SOMBRE, D-253), la taille du texte (DSA-23) et la présentation des écrans qui en ont plusieurs (D-757), le point des fonctions nouvelles (D-1415), gardés sur ce poste et appliqués tout de suite. Le thème était dans la fenêtre « Personnaliser le menu »,
 * retirée avec les menus fixes des cinq parties.
 */
import type { FeatureModule } from '../types';
import { ThemeChoicePanel } from '../../shell/theme-panel';
import { LooksPanel } from '../../shell/looks-panel';
import { TextSizePanel } from '../../shell/text-size-panel';
import { NewMarksPanel } from '../../shell/new-marks-panel';

export const APPEARANCE_SECTION_KEY = 'apparence';
export const APPEARANCE_SECTION_LABEL = 'Apparence';

function AppearancePage() {
  return (
    <div className="page appearance-page" data-testid="appearance-page">
      <h1>{APPEARANCE_SECTION_LABEL}</h1>
      <ThemeChoicePanel />
      <TextSizePanel />
      <NewMarksPanel />
      <LooksPanel />
    </div>
  );
}

export const appearanceFeature: FeatureModule = {
  id: 'appearance',
  sections: [{ key: APPEARANCE_SECTION_KEY, label: APPEARANCE_SECTION_LABEL, order: 25, render: () => <AppearancePage /> }],
};
