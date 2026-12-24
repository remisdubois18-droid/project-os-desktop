/** D-561 — vues enregistrées d'une liste : un nom déjà pris se voit, un remplacement et une suppression s'annulent sans écraser la suite. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ListDisplay, ListsLayout, UiDocument } from '../../src/core/ui/layout';

const PROJECT = '3f2b8c1e-7a4d-4e5f-9b6a-1c2d3e4f5a6b';
const SCOPE = `lists:${PROJECT}`;
let docs = new Map<string, UiDocument>();
let fail = false;
vi.mock('../../src/renderer/api/client', () => ({
  call: async (method: string) => {
    if (method !== 'ui.getPreferences') throw new Error(`appel inattendu : ${method}`);
    return { entries: [...docs].map(([scope, data]) => ({ scope, data: structuredClone(data) })) };
  },
}));
const { NOTHING, changeList, forgetView, saveView, viewNamed, withSaved } = await import('../../src/renderer/features/projects/tasks/list-views');

const show = (groupBy: string): ListDisplay => ({ columns: null, groupBy, sort: { key: 'ref', dir: 1 }, hideClosed: false });
const store = (viewKey = 'actions') => ({
  projectId: PROJECT,
  viewKey,
  save: async (scope: string, data: UiDocument) => {
    if (fail) throw new Error('disque plein');
    docs.set(scope, structuredClone(data));
  },
});
const entry = (viewKey = 'actions') => (docs.get(SCOPE) as ListsLayout | undefined)?.lists[viewKey] ?? NOTHING;
const names = (viewKey?: string) => entry(viewKey).saved.map((s) => `${s.name}:${s.display.groupBy}`);
const seed = async (...all: string[]) => {
  for (const one of all) await saveView(store(), one.split(':')[0]!, show(one.split(':')[1]!));
};

beforeEach(() => {
  docs = new Map();
  fail = false;
});

describe('nom déjà pris', () => {
  it('se reconnaît aux majuscules et aux espaces près', () => {
    const saved = [{ name: 'Par personne', display: show('state') }];
    expect(viewNamed(saved, '  par PERSONNE ')?.name).toBe('Par personne');
    expect(viewNamed(saved, 'par personnes')).toBeUndefined();
    expect(viewNamed(saved, '')).toBeUndefined();
  });

  it('la vue garde son nom et sa place, avec le nouvel affichage ; vingt vues au plus, un remplacement reste permis', () => {
    const saved = Array.from({ length: 20 }, (_, i) => ({ name: `Vue ${i}`, display: show('state') }));
    expect(withSaved(saved, 'de trop', show('due'))).toBeNull();
    const next = withSaved(saved, 'vue 3', show('due'))!;
    expect([next.length, next[3]]).toEqual([20, { name: 'Vue 3', display: show('due') }]);
  });
});

describe('remplacer, supprimer, annuler', () => {
  it('un remplacement s’annule, même si d’autres vues ont changé depuis', async () => {
    await seed('Retards:due', 'Par personne:label', 'Semaine:due');
    const { replaced } = await saveView(store(), 'par personne', show('none'));
    expect(replaced?.name).toBe('Par personne');
    expect(names()[1]).toBe('Par personne:none');
    // Entre-temps : une vue de plus, une autre supprimée, un autre affichage, une vue d'une autre liste du projet.
    await seed('Étiquettes:label');
    await forgetView(store(), 'Retards');
    await changeList(store(), (e) => ({ ...e!, current: show('phase') }));
    await saveView(store('risques'), 'Criticité', show('state'));
    expect(await replaced!.undo()).toBeNull();
    expect(entry().saved.map((s) => s.name)).toEqual(['Par personne', 'Semaine', 'Étiquettes']);
    expect(entry().saved[0]!.display).toEqual(show('label'));
    expect([entry().current, names('risques')]).toEqual([show('phase'), ['Criticité:state']]);
  });

  it('une suppression s’annule, à la même place ; une seconde fois ne change rien', async () => {
    await seed('A:state', 'B:due', 'C:phase');
    const gone = await forgetView(store(), 'B');
    expect(names()).toEqual(['A:state', 'C:phase']);
    expect(await gone!.undo()).toBeNull();
    expect(names()).toEqual(['A:state', 'B:due', 'C:phase']);
    expect(await gone!.undo()).toBeNull();
    expect(names()).toEqual(['A:state', 'B:due', 'C:phase']);
    expect(await forgetView(store(), 'inconnue')).toBeNull();
  });

  it('n’écrase pas une vue enregistrée depuis sous le même nom, et le dit', async () => {
    await seed('A:state');
    const gone = await forgetView(store(), 'A');
    await seed('a:due');
    expect(await gone!.undo()).toContain('Une autre vue « A » a été enregistrée depuis');
    expect(names()).toEqual(['a:due']);
    const first = await saveView(store(), 'a', show('phase'));
    const second = await saveView(store(), 'a', show('label'));
    expect(await first.replaced!.undo()).toContain('n’a pas été remise');
    expect(await second.replaced!.undo()).toBeNull();
    expect(names()).toEqual(['a:phase']);
    expect(await first.replaced!.undo()).toBeNull();
    expect(names()).toEqual(['a:due']);
  });

  it('remplacée puis supprimée : la première version revient', async () => {
    await seed('A:state');
    const { replaced } = await saveView(store(), 'A', show('due'));
    await forgetView(store(), 'A');
    expect(await replaced!.undo()).toBeNull();
    expect(names()).toEqual(['A:state']);
  });

  it('le même affichage sous le même nom ne remplace rien', async () => {
    await seed('A:state');
    expect(await saveView(store(), 'A', show('state'))).toEqual({ full: false, replaced: null });
  });

  it('plus de place, ou projet supprimé entre-temps : la raison est rendue et rien n’est écrit', async () => {
    await seed(...Array.from({ length: 20 }, (_, i) => `V${i}:state`));
    expect(await saveView(store(), 'De trop', show('due'))).toEqual({ full: true, replaced: null });
    const gone = await forgetView(store(), 'V4');
    await seed('Autre:due');
    expect(await gone!.undo()).toContain('Vous avez déjà 20 vues');
    expect(names()).toHaveLength(20);
    docs.clear();
    expect(await gone!.undo()).toContain('son projet a été supprimé');
    expect(docs.size).toBe(0);
  });

  it('deux gestes rapprochés ne se perdent pas ; une écriture en échec n’arrête pas la suivante', async () => {
    await Promise.all([saveView(store(), 'A', show('state')), saveView(store(), 'B', show('due')), saveView(store('risques'), 'C', show('state'))]);
    expect([names(), names('risques')]).toEqual([['A:state', 'B:due'], ['C:state']]);
    fail = true;
    await expect(forgetView(store(), 'A')).rejects.toThrow('disque plein');
    fail = false;
    await seed('D:label');
    expect(names()).toEqual(['A:state', 'B:due', 'D:label']);
  });
});
