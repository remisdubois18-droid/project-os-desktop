/**
 * D-1506, D-1507 : les gestes sur les tâches arrivent sur la liste, le Kanban ou le calendrier des tâches, quelle que soit la méthode ;
 * « Ajouter une tâche » passe devant le réglage du raccourci et ouvre l'ajout ; Entrée ouvre la première réponse.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MethodDefinition, ViewKind } from '../../src/core/contracts/method';
import { quickType } from '../../src/core/domain/day-plan';
import { compareSemver } from '../../src/core/domain/semver';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { askAddItem, publishProjectNav, type CurrentProjectNav } from '../../src/renderer/features/projects/current-project-nav';
import { projectNavGroups, workViews } from '../../src/renderer/features/projects/projectNavAdapter';
import { projectTabs } from '../../src/renderer/features/registry';
import { findGestures, PROJECT_GESTURES } from '../../src/renderer/features/search/gestures';
import { answerOfEnter } from '../../src/renderer/features/search/use-search';
import type { ProjectContext } from '../../src/renderer/features/types';
import { routeOf } from '../../src/renderer/shell/menu/model';

const last = new Map<string, MethodDefinition>();
for (const d of [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((m) => m.definition)]) if (!last.has(d.key) || compareSemver(d.version, last.get(d.key)!.version) > 0) last.set(d.key, d);
const methods = [...last.values()];

function groupsOf(def: MethodDefinition) {
  const noop = () => undefined;
  const ctx = { project: { id: 'p', methodKey: def.key, methodVersion: def.version }, method: { key: def.key, version: def.version, definition: def }, items: [], moduleData: {}, openItem: noop, createItem: noop, showTab: noop, showView: noop } as unknown as ProjectContext;
  return projectNavGroups({ def, items: [], moduleTabs: projectTabs().filter((t) => t.isAvailable(ctx)), baselines: false, proposals: false, copy: false });
}
const navOf = (def: MethodDefinition, add = true): CurrentProjectNav => ({ projectId: 'p', projectName: 'Essai', groups: groupsOf(def), openTab: () => undefined, ...(add ? { add: () => undefined } : {}) }) as unknown as CurrentProjectNav;
/** Vue où un geste arrive, en suivant une liste fondue dans l'écran de son module. */
function landing(def: MethodDefinition, label: string): { kind: ViewKind; types: readonly string[] } | undefined {
  const tab = PROJECT_GESTURES.find((g) => g.label === label)!.tab(groupsOf(def));
  const view = def.views.find((v) => `view:${v.key}` === tab);
  return view && { kind: view.kind, types: view.typeKeys };
}

const ON_LIST = ['Ajouter une tâche (une action)', 'Exporter la liste des tâches', 'Coller un tableau d’Excel dans la liste'];

describe('D-1506 : les gestes sur les tâches trouvent les tâches', () => {
  it('chaque méthode fournie est essayée', () => expect(methods.length).toBeGreaterThan(15));

  it.each(methods.map((d) => [d.key, d] as const))('%s : la liste des actions, jamais les lots, les livrables ou les exigences', (_key, def) => {
    const work = [...workViews(def).entries()];
    if (work.length === 0) return expect(quickType(def)).toBeUndefined();
    const actions = new Set(def.objectTypes.filter((t) => t.traits.includes('action')).map((t) => t.key));
    const list = work.find(([, w]) => w.view === 'list');
    for (const label of ON_LIST) {
      const at = landing(def, label);
      expect(at, `${label} : une vue de la méthode`).toBeDefined();
      expect(at!.kind, label).toBe(list ? 'list' : 'kanban');
      expect(at!.types.some((t) => actions.has(t)), `${label} : ${at!.types.join(', ')}`).toBe(true);
    }
    const calendar = landing(def, 'Allonger ou créer une tâche à la souris dans le calendrier');
    expect(calendar?.kind).toBe(def.views.some((v) => v.kind === 'calendar' && v.typeKeys.some((t) => actions.has(t))) ? 'calendar' : undefined);
  });

  it('l’ajout ouvre la fiche du type que montre la rubrique', () => {
    for (const def of methods) {
      const [first] = findGestures('ajouter une tâche', { entries: [], project: navOf(def), routeOf });
      if (workViews(def).size === 0) continue;
      expect(first, def.key).toMatchObject({ label: 'Ajouter une tâche (une action)', action: { kind: 'add-item', projectId: 'p' } });
      const { typeKey } = first!.action as { typeKey: string };
      const view = def.views.find((v) => first!.route.kind === 'project' && `view:${v.key}` === first!.route.tab)!;
      expect(view.typeKeys, def.key).toContain(typeKey);
    }
  });

  it('un projet où rien ne s’ajoute garde le chemin, sans ouvrir d’ajout', () => {
    const [first] = findGestures('ajouter une tâche', { entries: [], project: navOf(methods[0]!, false), routeOf });
    expect(first).toMatchObject({ route: { kind: 'project' } });
    expect(first!.action).toBeUndefined();
  });

  it('hors d’un projet, le dernier projet passe avant le réglage du raccourci', () => {
    const found = findGestures('ajouter une tâche', { entries: [{ key: 'quick-add', label: 'Ajout rapide' }], project: null, recents: [navOf(methods[0]!)], routeOf }).map((g) => g.label);
    expect(found[0]).toBe('Ajouter une tâche (une action)');
    expect(found).toContain('Changer le raccourci qui ajoute une tâche');
  });
});

describe('D-1506 : ajouter dans un projet qu’on vient d’ouvrir', () => {
  afterEach(() => publishProjectNav(null));
  it('la fenêtre d’ajout s’ouvre quand la page du projet est là, une seule fois', async () => {
    const add = vi.fn();
    askAddItem('p', 'action');
    publishProjectNav({ ...navOf(methods[0]!), add });
    await vi.waitFor(() => expect(add).toHaveBeenCalledExactlyOnceWith('action'));
  });
});

describe('D-1507 : Entrée ouvre la première réponse', () => {
  const ready = { status: 'ready' as const, answered: 'budget', query: 'budget ' };
  it('un geste, ou le premier élément trouvé', () => {
    expect(answerOfEnter({ ...ready, status: 'loading' }, [{}], 0)).toBe(0);
    expect(answerOfEnter(ready, [], 3)).toBe(0);
  });
  it('rien pour un geste approchant, sans résultat, ou pour les résultats d’une saisie précédente', () => {
    expect(answerOfEnter(ready, [{ close: true }], 0)).toBe(-1);
    expect(answerOfEnter(ready, [], 0)).toBe(-1);
    expect(answerOfEnter({ ...ready, query: 'budget lot' }, [], 3)).toBe(-1);
    expect(answerOfEnter({ ...ready, status: 'loading' }, [], 3)).toBe(-1);
  });
});
