/**
 * Module d'interface « quality » — responsable : chantier BAO-14 — Recette et qualité (UC-16, UC-11 et UC-20 en partie).
 * Étape 1 : insertion guidée du bloc `modules.quality` dans le brouillon du Studio (emplacement `studioInserts`).
 * Étape 2 : onglet de projet « Recette » (groupe « pilotage », ordre 37), seulement si le bloc de la méthode est valide.
 * Pas d'encart de tableau de bord (il exigerait `MODULE_DASHBOARD_CARDS`, fichier de la coordination).
 */
import type { FeatureModule } from '../types';
import { QualityInsert } from './QualityInsert';
import { qualityAvailable, qualityCreateTypes, RecetteTab } from './RecetteTab';
import './quality.css';

export const qualityFeature: FeatureModule = {
  id: 'quality',
  projectTabs: [
    {
      key: 'quality',
      label: 'Recette',
      order: 37,
      group: 'pilotage',
      isAvailable: (ctx) => qualityAvailable(ctx.method.definition),
      render: (ctx) => <RecetteTab ctx={ctx} />,
      // Audit du 18/12/2026 (REG-08) : la page avait ni bouton bleu ni « Autre… » ; le bouton principal crée une campagne.
      createTypes: (ctx) => qualityCreateTypes(ctx.method.definition),
    },
  ],
  studioInserts: [{ key: 'quality', target: 'types', order: 50, render: (ctx) => <QualityInsert {...ctx} /> }],
};
