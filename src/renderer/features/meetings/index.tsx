/**
 * Module d'interface « meetings » — responsable : Chantier C — Réunions et décisions (UC-29 à UC-35).
 * Onglet de projet « Réunions », disponible si la méthode du projet a un type d'objet de trait `meeting`.
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { FeatureModule } from '../types';
import { MeetingsTab } from './MeetingsTab';
import './meetings.css';

export const meetingsFeature: FeatureModule = {
  id: 'meetings',
  sections: [],
  projectTabs: [
    {
      key: 'meetings',
      label: 'Réunions',
      order: 10,
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'meeting').length > 0,
      render: (ctx) => <MeetingsTab ctx={ctx} />,
    },
  ],
};
