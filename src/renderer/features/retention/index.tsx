/**
 * Module d'interface « retention » (FDP-09, D-469) : rubrique « Durées de conservation » de la partie « Paramètres », et bandeau en tête de
 * l'espace pour un effacement annoncé, empêché ou fait. La ligne de « Mon travail » est dans `components/RetentionReminder.tsx`.
 */
import { RETENTION_SECTION_KEY } from '../../components/RetentionReminder';
import { lazyScreen } from '../../components/lazy-screen';
import type { FeatureModule } from '../types';
import { RetentionBanner } from './RetentionBanner';

const RetentionPage = lazyScreen(() => import('./RetentionPage'), 'RetentionPage');

export const RETENTION_SECTION_LABEL = 'Durées de conservation';

export const retentionFeature: FeatureModule = {
  id: 'retention',
  sections: [{ key: RETENTION_SECTION_KEY, label: RETENTION_SECTION_LABEL, order: 27, render: () => <RetentionPage /> }],
  moduleBanners: [{ key: 'retention', order: 12, render: () => <RetentionBanner /> }],
};
