/**
 * Module d'interface « risks » — responsable : Chantier E — Risques (UC-17).
 * Onglet de projet « Risques » et encart du tableau de bord, disponibles si la méthode du projet a un type
 * d'objet de trait `risk`.
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { FeatureModule } from '../types';
import { RisksCockpitCard } from './RisksCockpitCard';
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
  cockpitCards: [
    {
      key: 'risks',
      order: 20,
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'risk').length > 0,
      render: (ctx) => <RisksCockpitCard ctx={ctx} />,
    },
  ],
};
