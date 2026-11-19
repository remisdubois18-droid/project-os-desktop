/**
 * Module d'interface « raid » — responsable : chantier BAO-11 (UC-17, UC-15).
 * Onglet de projet « RAID » (groupe « pilotage ») : disponible si la méthode a un type de trait `risk`, `action` ou
 * `decision`, ou un bloc `modules.raid`. Emplacement du Studio pour régler le bloc et ajouter l'exemple « Problème ».
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { MethodDefinition } from '../../../core/contracts/method';
import type { FeatureModule } from '../types';
import { RaidStudioInsert } from './RaidStudio';
import { RaidTab } from './RaidTab';
import './raid.css';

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
      render: (ctx) => <RaidTab ctx={ctx} />,
    },
  ],
  studioInserts: [{ key: 'raid-studio', target: 'types', order: 30, render: (ctx) => <RaidStudioInsert {...ctx} /> }],
};
