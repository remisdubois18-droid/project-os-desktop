/**
 * Module d'interface « quality » — responsable : chantier BAO-14 — Recette et qualité (UC-16, UC-11 et UC-20 en partie).
 * Étape 1 : insertion guidée du bloc `modules.quality` dans le brouillon du Studio (emplacement `studioInserts`).
 */
import type { FeatureModule } from '../types';
import { QualityInsert } from './QualityInsert';

export const qualityFeature: FeatureModule = {
  id: 'quality',
  studioInserts: [{ key: 'quality', target: 'types', order: 50, render: (ctx) => <QualityInsert {...ctx} /> }],
};
