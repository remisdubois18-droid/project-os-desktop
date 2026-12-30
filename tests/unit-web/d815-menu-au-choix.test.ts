/** Menu au choix (D-815) : aucune rubrique perdue d'une présentation à l'autre, et les rubriques jumelles réunies. */
import { describe, expect, it } from 'vitest';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { menuEntryOf, SPACES, spaceMenu, type MenuStyle } from '../../src/core/ui/spaces';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { ProjectTab } from '../../src/renderer/features/types';
import { clearNavSessionsForTests, entryTabOf, menuTabOf, projectNavGroups, rememberNavTab, shownTabs, spaceOfTab } from '../../src/renderer/features/projects/projectNavAdapter';

const STYLES: MenuStyle[] = ['short', 'groups', 'columns'];
const available = [...SPACES.flatMap((s) => s.groups.flatMap((g) => g.entries)), 'extension-inconnue'].map((key) => ({ key, label: key }));

describe('menu de gauche', () => {
  it.each(STYLES)('%s : chaque rubrique du menu complet reste au menu, ou s’ouvre depuis sa jumelle', (style) => {
    for (const { key: space } of SPACES) {
      const full = spaceMenu(space, available).flatMap((g) => g.entries.map((e) => e.key));
      const own = spaceMenu(space, available, style).flatMap((g) => g.entries.map((e) => e.key));
      expect(new Set(own).size).toBe(own.length);
      expect([...own].sort()).toEqual(full.filter((k) => menuEntryOf(k, style) === k).sort());
      expect(own[0]).toBe(full[0]);
      for (const k of full) expect(own).toContain(menuEntryOf(k, style));
    }
  });
  it('D-1287 : les menus qui se voient sans défiler laissent « Planifier et décider » sous « Autres vues » de la vue d’ensemble', () => {
    for (const style of ['short', 'columns'] as const) expect(menuEntryOf('portfolio-roadmap', style)).toBe('portfolio');
    for (const style of ['full', 'groups'] as const) expect(menuEntryOf('portfolio-roadmap', style)).toBe('portfolio-roadmap');
    expect(menuEntryOf('all-tasks', 'short')).toBe('all-tasks');
  });
  it('menu complet : « Enregistrements » garde son entrée', () => {
    expect(menuEntryOf('recordings')).toBe('recordings');
    expect(menuEntryOf('documents', 'short')).toBe('studio-home');
  });
});

const tab = (key: string, label: string): ProjectTab => ({ key, label, order: 0, isAvailable: () => true, render: () => null });
const MODULES = [tab('raid', 'RAID'), tab('changes', 'Suivi des changements'), tab('documents', 'Documents'), tab('deliverables', 'Suivi des livrables')];
const nav = (def: MethodDefinition, merged: boolean, moduleTabs = MODULES) => projectNavGroups({ def, items: [], moduleTabs, baselines: false, proposals: false, copy: false, merged });

describe('rubriques réunies d’un projet', () => {
  it.each([['par phases', phasesMethod], ['simple', simpleMethod]] as const)('méthode %s : les mêmes écrans restent atteignables', (_, def) => {
    expect(shownTabs(nav(def, true)).map((t) => t.key).sort()).toEqual(shownTabs(nav(def, false)).map((t) => t.key).sort());
  });
  it('changements et livrables : une rubrique chacun, deux affichages', () => {
    const groups = nav(phasesMethod, true);
    const list = phasesMethod.views.find((v) => v.kind === 'list' && v.label === 'Changements')!;
    expect(menuTabOf(groups, `view:${list.key}`)).toMatchObject({ key: 'tab:changes', label: 'Changements', views: [{ key: 'tab:changes' }, { key: `view:${list.key}`, label: 'Liste complète' }] });
    expect(spaceOfTab(groups, 'tab:changes')).toBe('risques');
    expect(spaceOfTab(groups, 'tab:deliverables')).toBe('taches');
    expect(groups.flatMap((g) => g.tabs.map((t) => t.label)).filter((l) => /^Suivi des/.test(l))).toEqual([]);
  });
  it('sans l’écran du module, ou sans liste jumelle, chacun garde sa rubrique et son nom', () => {
    const plain = (merged: boolean) => shownTabs(nav(phasesMethod, merged, [])).map((t) => ({ key: t.key, label: t.label }));
    expect(plain(true)).toEqual(plain(false));
    const alone = { ...phasesMethod, views: phasesMethod.views.filter((v) => v.kind !== 'list') };
    expect(menuTabOf(nav(alone, true), 'tab:changes')?.label).toBe('Suivi des changements');
  });
  it('une liste qui ne montre qu’une partie reste une rubrique à elle', () => {
    const cut = { ...phasesMethod, views: phasesMethod.views.map((v) => (v.label === 'Changements' ? { ...v, showPeriod: { field: 'date', period: 'week' } as never } : v)) };
    const labels = nav(cut, true).flatMap((g) => g.tabs.map((t) => t.label));
    expect(labels).toEqual(expect.arrayContaining(['Changements', 'Suivi des changements']));
  });
  it('toutes les méthodes fournies : mêmes écrans, et aucun nom de rubrique perdu hors « Suivi des… »', () => {
    let merged = 0;
    for (const definition of [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((m) => m.definition)]) {
      const [full, own] = [nav(definition, false), nav(definition, true)];
      expect(shownTabs(own).map((t) => t.key).sort()).toEqual(shownTabs(full).map((t) => t.key).sort());
      const names = (groups: typeof full) => groups.flatMap((g) => g.tabs.map((t) => t.label));
      const lost = names(full).filter((l) => !names(own).includes(l));
      expect(lost.filter((l) => l !== 'Suivi des changements' && l !== 'Suivi des livrables'), definition.key).toEqual([]);
      merged += lost.length;
    }
    expect(merged).toBeGreaterThan(0);
  });
  it('la recherche retrouve la rubrique réunie sous son autre nom', () => {
    expect(menuTabOf(nav(phasesMethod, true), 'tab:changes')?.aliases).toBe('Suivi des changements');
  });
  it('l’affichage laissé ouvert est repris en revenant dans l’espace', () => {
    clearNavSessionsForTests();
    const groups = nav(phasesMethod, true);
    const list = phasesMethod.views.find((v) => v.label === 'Changements')!;
    rememberNavTab('p1', `view:${list.key}`, 'risques');
    expect(entryTabOf('p1', groups.find((g) => g.key === 'risques')!)).toBe(`view:${list.key}`);
  });
});
