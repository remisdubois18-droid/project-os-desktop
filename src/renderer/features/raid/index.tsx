/**
 * Module d'interface « raid » — responsable : chantier BAO-11 (UC-17, UC-15).
 * Onglet de projet « RAID » (groupe « pilotage ») : disponible si la méthode a un type de trait `risk`, `action` ou
 * `decision`, ou un bloc `modules.raid`. Emplacement du Studio pour régler le bloc et ajouter l'exemple « Problème ».
 * Audit US-020 (FUN-10) : l'ancien module « risks » y est fusionné. La section « Risques » porte la matrice probabilité × impact, et
 * l'encart « Risques principaux » du tableau de bord mène ici.
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { FeatureModule } from '../types';
import { RaidRisksCard } from './RaidRisksCard';
import { RaidStudioInsert } from './RaidStudio';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const RaidTab = lazyScreen(() => import('./RaidTab'), 'RaidTab');
// ERG-12 : traitement dans la fiche d'un risque, chargé avec la première fiche de risque ouverte.
const RiskSheetTreatment = lazyScreen(() => import('./RiskSheetTreatment'), 'RiskSheetTreatment');
import './raid.css';
import { lazyScreen } from '../../components/lazy-screen';

export function raidAvailable(def: MethodDefinition): boolean {
  return def.modules?.raid !== undefined || (['risk', 'action', 'decision'] as const).some((t) => typesWithTrait(def, t).length > 0);
}

export const raidFeature: FeatureModule = {
  id: 'raid',
  projectTabs: [
    {
      key: 'raid',
      label: 'RAID',
      order: 22,
      group: 'pilotage',
      isAvailable: (ctx) => raidAvailable(ctx.method.definition),
      createTypes: (ctx) => typesWithTrait(ctx.method.definition, 'risk').map((t) => t.key),
      render: (ctx) => <RaidTab ctx={ctx} />,
    },
  ],
  cockpitCards: [
    {
      key: 'risks',
      order: 20,
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'risk').length > 0,
      render: (ctx) => <RaidRisksCard ctx={ctx} />,
    },
  ],
  itemFieldMarks: [
    {
      key: 'risk-treatment',
      order: 5,
      placement: 'status',
      render: ({ projectId, item, type, sheet }) =>
        type.traits.includes('risk') && !item.deletedAt && sheet ? <RiskSheetTreatment key={item.id} projectId={projectId} item={item} {...sheet} /> : null,
    },
  ],
  studioInserts: [{ key: 'raid-studio', target: 'types', order: 30, render: (ctx) => <RaidStudioInsert {...ctx} /> }],
};
