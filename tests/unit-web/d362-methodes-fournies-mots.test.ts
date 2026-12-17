/**
 * D-362 (suite de D-359) — les textes des méthodes fournies parlent la langue de la navigation en cinq parties.
 *
 * (1) Aucune version courante d'une méthode fournie ni de la bibliothèque ne dit plus « onglet » dans un texte montré : une
 *     partie d'un projet est une « rubrique » de son menu (Piloter, Gouverner, Produire).
 * (2) Les descriptions des méthodes simple et par phases rangent les rubriques par famille : chaque rubrique citée est
 *     vérifiée dans le menu que l'écran calcule pour cette méthode (`projectNavGroups`, onglets réels du registre), dans la
 *     famille où la description la place. Une description qui ment sur le menu rougit ici.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { compareSemver } from '../../src/core/domain/semver';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { projectNavGroups } from '../../src/renderer/features/projects/projectNavAdapter';
import { projectTabs } from '../../src/renderer/features/registry';
import type { ProjectContext } from '../../src/renderer/features/types';

/** Dernière version de chaque clé. */
function latest(defs: readonly MethodDefinition[]): MethodDefinition[] {
  const best = new Map<string, MethodDefinition>();
  for (const d of defs) {
    const cur = best.get(d.key);
    if (!cur || compareSemver(d.version, cur.version) > 0) best.set(d.key, d);
  }
  return [...best.values()];
}

/** Tous les textes d'une définition (clés comprises : un mot « onglet » n'a sa place nulle part). */
function texts(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) texts(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) texts(v, out);
  return out;
}

/** Menu du projet que l'écran montre pour une méthode, avec les onglets réels du registre disponibles pour un projet neuf. */
function menuOf(def: MethodDefinition): Record<string, string[]> {
  const ctx = {
    project: { id: 'p', methodKey: def.key, methodVersion: def.version },
    method: { key: def.key, version: def.version, definition: def },
    items: [],
    moduleData: {},
    openItem() {},
    createItem() {},
    showTab() {},
    showView() {},
  } as unknown as ProjectContext;
  const moduleTabs = projectTabs().filter((t) => t.isAvailable(ctx));
  const groups = projectNavGroups({ def, items: [], moduleTabs, baselines: def.objectTypes.some((t) => t.traits.includes('change')), proposals: false, copy: false });
  return Object.fromEntries(groups.map((g) => [g.label, g.tabs.map((t) => t.label)]));
}

describe('D-362 — mots des méthodes fournies', () => {
  it('aucune version courante (fournie ou de la bibliothèque) ne dit « onglet »', () => {
    const current = [...latest(BUILTIN_METHODS), ...latest(METHOD_LIBRARY.map((e) => e.definition))];
    expect(current.length).toBe(14); // simple, phases, vierge, tableau libre + dix méthodes de la bibliothèque
    for (const def of current) {
      const bad = texts(def).filter((t) => /onglet/i.test(t));
      expect(bad, `${def.key}@${def.version}`).toEqual([]);
    }
  });

  it('versions courantes : simple 1.12.0 et par phases 1.10.0 (D-393, après les 1.11.0 et 1.9.0 de D-386)', () => {
    expect(simpleMethod.version).toBe('1.12.0');
    expect(phasesMethod.version).toBe('1.10.0');
  });

  it('méthode simple : chaque rubrique citée est dans la famille annoncée', () => {
    const menu = menuOf(simpleMethod);
    expect(simpleMethod.description).toMatch(/Piloter : .* ; Gouverner : .* ; Produire : /);
    expect(menu.Piloter).toEqual(expect.arrayContaining(['Tableau de bord', 'Planning', 'Points d’avancement']));
    expect(menu.Gouverner).toEqual(expect.arrayContaining(['Fiche projet', 'RAID', 'Registre des décisions', 'Parties prenantes', 'Réunions', 'Communications']));
    expect(menu.Produire).toEqual(expect.arrayContaining(['Actions', 'Kanban', 'Calendrier', 'Mises en production', 'Documents']));
  });

  it('méthode par phases : chaque rubrique citée est dans la famille annoncée', () => {
    const menu = menuOf(phasesMethod);
    expect(phasesMethod.description).toMatch(/Piloter : .* ; Gouverner : .* ; Produire : /);
    expect(phasesMethod.description).toContain('marchés et achats');
    expect(menu.Piloter).toEqual(expect.arrayContaining(['Étapes et jalons', 'Planning', 'Références', 'Marchés et achats']));
    expect(menu.Gouverner).toEqual(expect.arrayContaining(['Fiche projet', 'RAID', 'Registre des décisions', 'Parties prenantes', 'Réunions', 'Recette']));
    expect(menu.Produire).toEqual(expect.arrayContaining(['Livrables', 'Actions', 'Changements', 'Mises en production', 'Documents']));
  });

  it('les renvois des champs nomment une rubrique qui existe dans la bonne famille', () => {
    for (const def of [simpleMethod, phasesMethod]) {
      const menu = menuOf(def);
      expect(def.projectForm?.sections.find((s) => s.key === 'cadrage')?.description).toBe('Repris par la note de cadrage : rubrique « Documents » (Produire), « Créer un livrable… ».');
      expect(menu.Produire).toContain('Documents');
      const all = texts(def).join('\n');
      expect(all).toContain('depuis la rubrique « RAID »');
      expect(all).toContain('(rubrique « Communications »)');
      expect(menu.Gouverner).toEqual(expect.arrayContaining(['RAID', 'Communications']));
    }
  });
});
