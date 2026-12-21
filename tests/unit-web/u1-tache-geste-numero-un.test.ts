/**
 * Audit du 18/12/2026, chantier U1 — « La tâche, geste numéro un » (TRV-04, PIL-03, TRV-15, GES-08, PAR-12, PAR-01) :
 * - l'espace « Tâches » s'ouvre sur la liste des tâches dans toutes les méthodes, jamais sur les livrables ;
 * - le geste « Ajouter une tâche » mène à cette liste (projet affiché, ou dernier projet ouvert depuis « Mon travail ») ;
 * - un seul mot à l'écran dans les méthodes fournies courantes : « Tâche » ;
 * - la fiche de création montre responsable, échéance, priorité et début d'abord ; le reste sous « Plus de détails » ;
 * - « Ajouter une tâche » de « Mon travail » crée le type « action » de la méthode du projet.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { MORE_DETAILS_LABEL, quickEntryLayout } from '../../src/core/domain/method-model';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { phasesMethod_1_11_0 } from '../../src/core/methods/builtin/phases-1.11.0';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { simpleMethod_1_13_0 } from '../../src/core/methods/builtin/simple-1.13.0';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { isTaskListView, projectNavGroups } from '../../src/renderer/features/projects/projectNavAdapter';
import { findGestures } from '../../src/renderer/features/search/gestures';
import { taskTypeOf } from '../../src/renderer/features/my-work/AddTaskDialog';
import type { Route } from '../../src/renderer/shell/navigation';

const groupsOf = (def: MethodDefinition) => projectNavGroups({ def, items: [], moduleTabs: [], baselines: false, proposals: false, copy: false });
const tasksSpace = (def: MethodDefinition) => groupsOf(def).find((g) => g.key === 'taches')!;
const typeOf = (def: MethodDefinition, key: string) => def.objectTypes.find((t) => t.key === key)!;

describe('U1 — l’espace « Tâches » s’ouvre sur la liste des tâches (TRV-04, PIL-03)', () => {
  it('méthode par phases : la liste des tâches passe avant les livrables, l’ordre du reste est gardé', () => {
    expect(tasksSpace(phasesMethod).tabs.map((t) => t.label)).toEqual(['Liste des tâches', 'Livrables', 'Kanban', 'Calendrier']);
    // Ancienne version (projets existants, mot « Action ») : la règle ne dépend pas du nom, seulement du type.
    expect(tasksSpace(phasesMethod_1_11_0).tabs[0]).toEqual({ key: 'view:actions', label: 'Actions' });
  });

  it('méthode simple : inchangée, la liste des tâches est déjà en tête', () => {
    expect(tasksSpace(simpleMethod).tabs.map((t) => t.label)).toEqual(['Liste des tâches', 'Kanban', 'Calendrier']);
  });

  it('méthodes de la bibliothèque : quand une liste des seules tâches existe, elle ouvre l’espace', () => {
    for (const { definition: def } of METHOD_LIBRARY) {
      const space = groupsOf(def).find((g) => g.key === 'taches');
      const taskList = def.views.find((v) => isTaskListView(def, v));
      if (!space || !taskList) continue;
      expect(space.tabs[0]!.key, `${def.key}@${def.version}`).toBe(`view:${taskList.key}`);
    }
  });

  it('une vue liste qui mêle tâches et livrables n’est pas « la liste des tâches »', () => {
    const view = { key: 'tout', label: 'Tout', kind: 'list' as const, typeKeys: ['livrable', 'action'] };
    expect(isTaskListView(phasesMethod, view)).toBe(false);
    expect(isTaskListView(phasesMethod, { ...view, typeKeys: ['action'] })).toBe(true);
    expect(isTaskListView(phasesMethod, { ...view, kind: 'kanban' as const, typeKeys: ['action'] })).toBe(false);
  });
});

describe('U1 — geste « Ajouter une tâche » (TRV-04)', () => {
  const entries = [{ key: 'shell:my-work', label: 'Mon travail' }];
  const routeOf = (key: string): Route => ({ kind: 'section', key });

  it('dans un projet par phases, il mène à la liste des tâches, plus aux livrables', () => {
    const project = { projectId: 'p1', projectName: 'Refonte', openTab: () => undefined, groups: groupsOf(phasesMethod) };
    for (const q of ['ajouter une tâche', 'tâche', 'nouvelle action']) {
      const g = findGestures(q, { entries, project, routeOf }).find((x) => x.label === 'Ajouter une tâche');
      expect(g, q).toBeDefined();
      expect(g!.route).toEqual({ kind: 'project', projectId: 'p1', tab: 'view:actions' });
      expect(g!.where).toBe('Projet « Refonte » › Tâches › Liste des tâches');
    }
  });

  it('hors d’un projet, le geste du dernier projet ouvert mène à sa liste des tâches (U3)', () => {
    const recent = { projectId: 'p1', projectName: 'Refonte', groups: groupsOf(phasesMethod) };
    const [g] = findGestures('ajouter une tâche', { entries, project: null, recent, routeOf });
    expect(g).toMatchObject({ label: 'Ajouter une tâche', route: { kind: 'project', projectId: 'p1', tab: 'view:actions' } });
  });
});

describe('U1 — un seul mot : « Tâche » dans les méthodes fournies courantes (TRV-04, PIL-03)', () => {
  it('type, vue, circuit et messages disent « tâche » ; clés inchangées', () => {
    for (const def of [simpleMethod, phasesMethod]) {
      const action = typeOf(def, 'action');
      expect([action.label, action.pluralLabel, action.refPrefix]).toEqual(['Tâche', 'Tâches', 'A']);
      expect(def.views.find((v) => v.key === 'actions')!.label).toBe('Liste des tâches');
      expect(def.workflows.find((w) => w.key === 'action')!.label).toBe('Suivi des tâches');
      // Aucun nom affiché ne dit plus « Action » (la description d'une stratégie de risque garde le mot ordinaire « actions »).
      const shown = [...def.objectTypes.flatMap((t) => [t.label, t.pluralLabel ?? '', ...(t.rules ?? []).map((r) => r.message)]), ...def.views.map((v) => v.label), ...def.workflows.map((w) => w.label)];
      expect(shown.filter((s) => /\baction/i.test(s)), `${def.key}@${def.version}`).toEqual([]);
    }
  });

  it('méthodes de la bibliothèque : leur dernière version ne dit plus « Action » (mot confirmé le 20/12/2026)', () => {
    const latest = new Map<string, MethodDefinition>();
    for (const { definition: d } of METHOD_LIBRARY) latest.set(d.key, d);
    for (const def of latest.values()) {
      const shown = [...def.objectTypes.flatMap((t) => [t.label, t.pluralLabel ?? '']), ...def.views.map((v) => v.label), ...def.workflows.map((w) => w.label)];
      expect(shown.filter((x) => /\baction/i.test(x)), `${def.key}@${def.version}`).toEqual([]);
    }
  });

  it('les projets existants gardent leur version (et leur mot) : les versions précédentes sont toujours fournies', () => {
    expect(typeOf(simpleMethod_1_13_0, 'action').label).toBe('Action');
    expect(typeOf(phasesMethod_1_11_0, 'action').label).toBe('Action');
    expect([simpleMethod.version, phasesMethod.version]).toEqual(['1.15.0', '1.12.0']);
  });
});

describe('U1 — fiche rapide : qui, quand, d’abord (TRV-15, GES-08, PAR-12)', () => {
  it('tâche : responsable, échéance, priorité, début ; description et durée calculée sous « Plus de détails »', () => {
    const layout = quickEntryLayout(typeOf(simpleMethod, 'action'))!;
    expect(layout.first.map((f) => f.key)).toEqual(['responsable', 'echeance', 'priorite', 'debut']);
    expect(layout.more.map((f) => f.key)).toEqual(['description', 'duree']);
    expect(MORE_DETAILS_LABEL).toBe('Plus de détails');
  });

  it('autres types (risque, décision, livrable) : mise en page de la méthode, rien n’est replié', () => {
    for (const key of ['risque', 'decision']) expect(quickEntryLayout(typeOf(simpleMethod, key)), key).toBeNull();
    expect(quickEntryLayout(typeOf(phasesMethod, 'livrable'))).toBeNull();
  });

  it('un champ obligatoire reste dans le premier bloc ; rien n’est perdu', () => {
    const type: ObjectTypeDef = {
      ...typeOf(simpleMethod, 'action'),
      fields: [...typeOf(simpleMethod, 'action').fields, { key: 'lot', label: 'Lot', type: 'text', required: true }],
    };
    const layout = quickEntryLayout(type)!;
    expect(layout.first.map((f) => f.key)).toContain('lot');
    expect([...layout.first, ...layout.more].map((f) => f.key).sort()).toEqual(type.fields.map((f) => f.key).sort());
  });

  it('type avec sa propre mise en page, ou sans responsable ni échéance : mise en page de la méthode', () => {
    expect(quickEntryLayout({ ...typeOf(simpleMethod, 'action'), form: { sections: [{ key: 's', label: 'S', fields: ['description'] }] } })).toBeNull();
    expect(quickEntryLayout({ ...typeOf(simpleMethod, 'action'), roles: { description: 'description' } })).toBeNull();
  });
});

describe('U1 — « Ajouter une tâche » de « Mon travail » (TRV-15)', () => {
  it('crée le type « action » de la méthode du projet, quel que soit son nom', () => {
    expect(taskTypeOf(simpleMethod)).toMatchObject({ key: 'action', label: 'Tâche' });
    expect(taskTypeOf(phasesMethod_1_11_0)).toMatchObject({ key: 'action', label: 'Action' });
    expect(taskTypeOf({ ...simpleMethod, objectTypes: simpleMethod.objectTypes.filter((t) => !t.traits.includes('action')) })).toBeUndefined();
  });
});
