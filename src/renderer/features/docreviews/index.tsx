/**
 * Module d'interface « docreviews » — chantier BAO-21, étape 3 (UC-27, UC-36). Un seul apport : l'encart « Visas » de la fiche d'un
 * élément (point d'extension `itemFieldMarks`), rendu seulement pour un type qui porte le trait `document`. Aucun onglet, aucune
 * section, aucun passage dans la fiche elle-même.
 */
import type { FeatureModule } from '../types';
import { VisaPanel } from './VisaPanel';

export const docReviewsFeature: FeatureModule = {
  id: 'docreviews',
  itemFieldMarks: [{ key: 'docreviews-visas', order: 20, render: (ctx) => (ctx.type.traits.includes('document') ? <VisaPanel ctx={ctx} /> : null) }],
};
