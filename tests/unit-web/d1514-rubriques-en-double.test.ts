/** UXE-23 (D-1514) — rubriques qui montrent les mêmes éléments : la liste dit laquelle, « Lissage » est un affichage de « Charge ». */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { sameRowsModule } from '../../src/core/ui/register-views';
import { projectNavGroups, shownTabs } from '../../src/renderer/features/projects/projectNavAdapter';

const definitions = METHOD_LIBRARY.map((m) => m.definition as MethodDefinition);
const tab = (key: string, label: string) => ({ key, label, group: 'pilotage' as const, order: 0, isAvailable: () => true, render: () => null });

describe('UXE-23 — rubriques en double', () => {
  it('chaque liste d’une méthode fournie qui répète un module le dit', () => {
    const found = new Set<string>();
    for (const def of definitions) for (const v of def.views) {
      const module = sameRowsModule(def, v);
      if (module) found.add(`${v.label} = ${module}`);
    }
    expect([...found].sort()).toEqual(expect.arrayContaining(['Programme = guests', 'Registre des documents = documents', 'Sprints = agile']));
    expect([...found].some((x) => x.startsWith('Carnet de produit'))).toBe(false);
  });
  it('« Lissage » : une rubrique dans le menu complet, un affichage de « Charge » ailleurs, toujours atteint par sa clé', () => {
    const def = definitions[0]!;
    const modules = [tab('workload', 'Charge'), tab('leveling', 'Lissage')];
    const groups = (merged: boolean) => projectNavGroups({ def, items: [], moduleTabs: modules, baselines: false, proposals: false, copy: false, merged });
    const labels = (merged: boolean) => groups(merged).flatMap((g) => g.tabs.map((t) => t.label));
    expect(labels(false)).toEqual(expect.arrayContaining(['Charge', 'Lissage']));
    expect(labels(true)).toContain('Charge');
    expect(labels(true)).not.toContain('Lissage');
    expect(shownTabs(groups(true)).map((t) => t.key)).toContain('tab:leveling');
  });
});
