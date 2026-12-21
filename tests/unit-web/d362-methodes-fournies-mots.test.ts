/**
 * D-362 (suite de D-359) — les textes des méthodes fournies parlent la langue de la navigation en cinq parties.
 *
 * (1) Aucune version courante d'une méthode fournie ni de la bibliothèque ne dit plus « onglet » dans un texte montré : une
 *     partie d'un projet est une « rubrique » de son menu (rangée dans un espace depuis S6).
 * (2) Les descriptions des méthodes simple et par phases rangent les rubriques par espace (S6, D-443) : chaque rubrique citée est
 *     vérifiée dans le menu que l'écran calcule pour cette méthode (`projectNavGroups`, onglets réels du registre), dans
 *     l'espace où la description la place. Une description qui ment sur le menu rougit ici.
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
import raidTabSource from '../../src/renderer/features/raid/RaidTab.tsx?raw';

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
function menuOf(def: MethodDefinition, advanced = false): Record<string, string[]> {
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
  const groups = projectNavGroups({ def, items: [], moduleTabs, baselines: def.objectTypes.some((t) => t.traits.includes('change')), proposals: false, copy: false, advanced: { on: advanced } });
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

  it('versions courantes : simple 1.15.0 (D6, D-479) et par phases 1.12.0 (U1, mot « Tâche », après les 1.13.0 et 1.11.0 de S6, D-443)', () => {
    expect(simpleMethod.version).toBe('1.15.0');
    expect(phasesMethod.version).toBe('1.12.0');
  });

  // S6 (D-443) : les descriptions nomment les huit espaces du menu du projet ; chaque rubrique citée est dans l'espace annoncé.
  // D6 (D-479) : la 1.15.0 ne cite que l'essentiel ; le reste est nommé comme rangé derrière « Afficher les outils avancés ».
  it('méthode simple : chaque rubrique citée est dans l’espace annoncé, les outils avancés rangés', () => {
    const menu = menuOf(simpleMethod);
    expect(simpleMethod.description).toMatch(/l’essentiel seulement : Tableau de bord ; Tâches .* ; Planning ; Risques et décisions ; Réunions ; Budget ; Documents ; Fiche projet /);
    expect(simpleMethod.description).toContain('Parties prenantes, communications, sondages, schémas, imports et mises en production restent disponibles derrière « Afficher les outils avancés »');
    expect(Object.keys(menu)).toEqual(['Tableau de bord', 'Tâches', 'Planning', 'Risques et décisions', 'Réunions et communication', 'Budget et achats', 'Documents', 'Fiche projet']);
    expect(menu['Tableau de bord']).toEqual(expect.arrayContaining(['Tableau de bord', 'Points d’avancement']));
    expect(menu['Tâches']).toEqual(expect.arrayContaining(['Liste des tâches', 'Kanban', 'Calendrier']));
    expect(menu['Risques et décisions']).toEqual(['Risques', 'Registre des décisions']);
    expect(menu['Réunions et communication']).toEqual(['Réunions']);
    expect(menu['Budget et achats']).toEqual(['Budget']);
    expect(menu.Documents).toEqual(['Documents']);
    expect(menu['Fiche projet']).toContain('Fiche projet');
    // Outils avancés allumés : tout revient, sous les noms d'avant.
    const full = menuOf(simpleMethod, true);
    expect(full['Risques et décisions']).toEqual(expect.arrayContaining(['Risques et points ouverts', 'Registre des décisions']));
    expect(full['Réunions et communication']).toEqual(expect.arrayContaining(['Réunions', 'Parties prenantes', 'Communications', 'Sondages']));
    expect(full.Documents).toEqual(expect.arrayContaining(['Documents', 'Schémas', 'Imports', 'Mises en production']));
  });

  it('méthode par phases : chaque rubrique citée est dans l’espace annoncé', () => {
    const menu = menuOf(phasesMethod);
    expect(phasesMethod.description).toMatch(/huit espaces : Tableau de bord ; Tâches .* ; Planning .* ; Risques et décisions .* ; Réunions et communication .* ; Budget et achats .* ; Documents .* ; Fiche projet /);
    expect(phasesMethod.description).toContain('marchés et achats');
    expect(menu['Tâches']).toEqual(expect.arrayContaining(['Livrables', 'Liste des tâches']));
    expect(menu.Planning).toEqual(expect.arrayContaining(['Planning', 'Étapes et jalons', 'Références', 'Dates réelles de fin']));
    // Audit du 18/12/2026 (REG-07) : « changements » de la description = la page « Demandes de changement ».
    expect(menu['Risques et décisions']).toEqual(expect.arrayContaining(['Risques et points ouverts', 'Registre des décisions', 'Demandes de changement']));
    expect(menu['Réunions et communication']).toEqual(expect.arrayContaining(['Réunions', 'Parties prenantes']));
    expect(menu['Budget et achats']).toEqual(expect.arrayContaining(['Budget', 'Marchés et achats']));
    expect(menu.Documents).toEqual(expect.arrayContaining(['Documents', 'Recette', 'Mises en production']));
    expect(menu['Fiche projet']).toContain('Fiche projet');
  });

  it('les renvois des champs nomment une rubrique qui existe dans le bon espace', () => {
    for (const def of [simpleMethod, phasesMethod]) {
      const menu = menuOf(def);
      expect(def.projectForm?.sections.find((s) => s.key === 'cadrage')?.description).toBe('Repris par la note de cadrage : espace « Documents », « Créer un livrable… ».');
      expect(menu.Documents).toContain('Documents');
      const all = texts(def).join('\n');
      // Audit du 18/12/2026 (U4) : la rubrique « RAID » s'appelle « Risques et points ouverts » ; les méthodes publiées disent
      // encore « depuis la rubrique « RAID » » jusqu'à leur prochaine version : la page rappelle l'ancien nom (essai ci-dessous).
      if (def === simpleMethod) {
        // D6 (D-479) : la 1.15.0 renvoie à « Risques » et dit que « Communications » est parmi les outils avancés.
        expect(all).toContain('depuis la rubrique « Risques » (outils avancés affichés)');
        expect(all).toContain('(rubrique « Communications », parmi les outils avancés)');
        expect(menu['Risques et décisions']).toContain('Risques');
        expect(menuOf(def, true)['Réunions et communication']).toContain('Communications');
        continue;
      }
      expect(all).toContain('depuis la rubrique « RAID »');
      expect(all).toContain('(rubrique « Communications »)');
      expect(menu['Risques et décisions']).toContain('Risques et points ouverts');
      expect(raidTabSource).toContain('Ancien nom de la rubrique : « RAID »');
      expect(menu['Réunions et communication']).toContain('Communications');
    }
  });
});
