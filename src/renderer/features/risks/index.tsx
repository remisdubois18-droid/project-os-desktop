/**
 * Module d'interface « risks » — responsable : Chantier E — Risques (UC-17).
 * Onglet de projet « Risques », disponible si la méthode du projet a un type d'objet de trait `risk`.
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { FeatureModule } from '../types';
import { RisksTab } from './RisksTab';
import './risks.css';

export const risksFeature: FeatureModule = {
  id: 'risks',
  sections: [],
  projectTabs: [
    {
      key: 'risks',
      label: 'Risques',
      order: 20,
      group: 'pilotage',
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'risk').length > 0,
      render: (ctx) => <RisksTab ctx={ctx} />,
    },
  ],
};
