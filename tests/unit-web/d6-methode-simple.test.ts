/**
 * Chantier D6 de l'audit du 18/12/2026 (REG-01, PIL-01, REG-06, MOT-17 ; D-479) — méthode simple vraiment simple.
 *
 * Vérifié : le bloc `modules.menu` (forme, contrôles, lecture tolérante) ; la Méthode simple 1.15.0 le porte, la 1.14.0 non (figée) ;
 * le menu d'un projet en 1.15.0 montre six rubriques dans les espaces Risques, Réunions, Budget, Documents et Fiche (plus Historique et
 * Éléments supprimés) ; « Afficher les outils avancés » rend les autres ; une rubrique demandée par un lien ou qui porte des données du
 * projet reste au menu ; le réglage de la personne (portée `tools`) est strict et éteint par défaut ; les écrans simples ne valent que
 * tant que le réglage est éteint.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { simpleMethod_1_14_0 } from '../../src/core/methods/builtin/simple-1.14.0';
import { hasSimpleScreen, MENU_MODULE_ID, menuBlockIssues, resolveMenuBlock } from '../../src/core/methods/menu-block';
import { documentFitsScope, readDocument, ToolsPreferenceSchema, uiScopeSchema, UiDocumentSchema } from '../../src/core/ui/layout';
import { advancedToolsNote, simpleScreensOf, toolsPreferenceOf } from '../../src/renderer/features/projects/advanced-tools';
import { hiddenAdvancedTabs, methodHasAdvancedTools, projectNavGroups, type ProjectNavInput } from '../../src/renderer/features/projects/projectNavAdapter';
import { ProjectMenu } from '../../src/renderer/features/projects/project-menu/ProjectMenu';
import { projectTabs } from '../../src/renderer/features/registry';
import type { ProjectContext } from '../../src/renderer/features/types';

/** Rubriques réelles du registre disponibles pour un projet neuf de cette méthode. */
function input(def: MethodDefinition, over: Partial<ProjectNavInput> = {}): ProjectNavInput {
  const ctx = {
    project: { id: 'p', methodKey: def.key, methodVersion: def.version },
    method: { key: def.key, version: def.version, definition: def },
    items: [],
    moduleData: {},
  } as unknown as ProjectContext;
  return { def, items: [], moduleTabs: projectTabs().filter((t) => t.isAvailable(ctx)), baselines: false, proposals: false, copy: false, ...over };
}

const menu = (i: ProjectNavInput) => Object.fromEntries(projectNavGroups(i).map((g) => [g.key, g.tabs.map((t) => t.label)]));

function item(typeKey: string): Item {
  return { id: `i-${typeKey}`, projectId: 'p', typeKey, ref: 'X-1', title: 'x', state: null, fields: {}, origin: { kind: 'manual' }, createdAt: '', createdBy: '', updatedAt: '', updatedBy: '', rev: 1, deletedAt: null, phase: null } as Item;
}

describe('D6 — bloc `modules.menu`', () => {
  it('Méthode simple 1.15.0 : bloc valide, écrans simples « raid » et « planning » ; 1.14.0 et par phases sans bloc', () => {
    expect(simpleMethod.version).toBe('1.15.0');
    expect(menuBlockIssues(simpleMethod)).toEqual([]);
    const block = resolveMenuBlock(simpleMethod)!;
    expect([...block.advanced.keys()]).toEqual(['tab:stakeholders', 'tab:communications', 'tab:surveys', 'tab:diagrams', 'tab:imports', 'view:mises_en_production']);
    expect([...block.simpleScreens]).toEqual(['raid', 'planning']);
    expect(hasSimpleScreen(simpleMethod, 'planning')).toBe(true);
    for (const def of [simpleMethod_1_14_0, phasesMethod]) {
      expect(resolveMenuBlock(def)).toBeNull();
      expect(methodHasAdvancedTools(def)).toBe(false);
    }
    expect(methodHasAdvancedTools(simpleMethod)).toBe(true);
    // Types, champs, circuits et vues inchangés : seul le bloc s'ajoute (passage sans perte).
    expect(simpleMethod.objectTypes.map((t) => [t.key, t.fields.map((f) => f.key)])).toEqual(simpleMethod_1_14_0.objectTypes.map((t) => [t.key, t.fields.map((f) => f.key)]));
    expect(simpleMethod.workflows).toEqual(simpleMethod_1_14_0.workflows);
    expect(simpleMethod.views).toEqual(simpleMethod_1_14_0.views);
  });

  it('bloc invalide : problèmes nommés à la publication, lecture tolérante (menu complet)', () => {
    const withBlock = (menuBlock: unknown): MethodDefinition => ({ ...simpleMethod, modules: { ...simpleMethod.modules, [MENU_MODULE_ID]: menuBlock } });
    expect(menuBlockIssues(withBlock({ advanced: [{ key: 'onglet:x' }] }))[0]!.message).toContain('Rubrique attendue');
    expect(menuBlockIssues(withBlock({ advanced: [{ key: 'view:inconnue' }] }))).toEqual([{ path: 'modules.menu.advanced.0.key', message: 'Vue inconnue de la méthode : inconnue.' }]);
    expect(menuBlockIssues(withBlock({ advanced: [{ key: 'tab:surveys', types: ['fantome'] }] }))).toEqual([{ path: 'modules.menu.advanced.0.types.0', message: 'Type inconnu de la méthode : fantome.' }]);
    expect(menuBlockIssues(withBlock({ advanced: [{ key: 'tab:surveys' }, { key: 'tab:surveys' }] }))[0]!.message).toBe('Rubrique en double : tab:surveys.');
    expect(menuBlockIssues(withBlock({ advanced: [], extra: true })).length).toBeGreaterThan(0);
    expect(menuBlockIssues(withBlock({ advanced: [], simpleScreens: ['gantt'] })).length).toBeGreaterThan(0);
    // Bloc illisible : rien n'est caché.
    const bad = withBlock({ advanced: 'tout' });
    expect(resolveMenuBlock(bad)).toBeNull();
    expect(hiddenAdvancedTabs(input(bad))).toEqual([]);
  });
});

describe('D6 — menu de la Méthode simple 1.15.0 (REG-01)', () => {
  it('outils avancés éteints : six rubriques dans les cinq espaces de l’audit, les huit espaces gardés (D-443)', () => {
    const m = menu(input(simpleMethod));
    expect(Object.keys(m)).toEqual(['tableau', 'taches', 'planning', 'risques', 'reunions', 'budget', 'documents', 'fiche']);
    expect(m.risques).toEqual(['Risques', 'Registre des décisions']);
    expect(m.reunions).toEqual(['Réunions']);
    expect(m.budget).toEqual(['Budget']);
    expect(m.documents).toEqual(['Documents']);
    expect(m.fiche).toEqual(['Fiche projet', 'Historique', 'Éléments supprimés']);
    expect(hiddenAdvancedTabs(input(simpleMethod)).map((t) => t.label)).toEqual(['Parties prenantes', 'Communications', 'Sondages', 'Schémas', 'Imports', 'Mises en production']);
  });

  it('outils avancés allumés : tout revient, sous les noms d’avant', () => {
    const on = input(simpleMethod, { advanced: { on: true } });
    const m = menu(on);
    expect(m.risques).toEqual(['Risques et points ouverts', 'Registre des décisions']);
    expect(m.reunions).toEqual(['Réunions', 'Parties prenantes', 'Communications', 'Sondages']);
    expect(m.documents).toEqual(['Documents', 'Schémas', 'Imports', 'Mises en production']);
    expect(hiddenAdvancedTabs(on)).toEqual([]);
    // Un projet en 1.14.0 garde son menu complet sans rien régler.
    expect(menu(input(simpleMethod_1_14_0))).toEqual(menu({ ...input(simpleMethod_1_14_0), advanced: { on: true } }));
  });

  it('rien ne disparaît : rubrique demandée par un lien, données du projet, données d’un module', () => {
    const keep = menu(input(simpleMethod, { advanced: { on: false, keep: 'tab:surveys' } }));
    expect(keep.reunions).toEqual(['Réunions', 'Sondages']);
    const withItems = menu(input(simpleMethod, { items: [item('partie_prenante'), item('mise_en_production')] }));
    expect(withItems.reunions).toEqual(['Réunions', 'Parties prenantes']);
    expect(withItems.documents).toEqual(['Documents', 'Mises en production']);
    const deleted = { ...item('mise_en_production'), deletedAt: '2026-12-21T10:00:00Z' };
    expect(menu(input(simpleMethod, { items: [deleted] })).documents).toEqual(['Documents']);
    // Les rubriques d'un module ayant des données pour le projet (`moduleData`) restent aussi.
    expect(menu(input(simpleMethod, { advanced: { on: false, moduleData: { stakeholders: true } } })).reunions).toEqual(['Réunions', 'Parties prenantes']);
  });

  it('la case « Afficher les outils avancés » se place sous les espaces du menu', () => {
    const groups = projectNavGroups(input(simpleMethod));
    const html = renderToStaticMarkup(
      createElement(ProjectMenu<string>, { groups, active: 'cockpit', onChange: () => undefined, onSpace: () => undefined, footer: createElement('p', { 'data-testid': 'pied' }, 'pied') }),
    );
    expect(html.indexOf('data-testid="pied"')).toBeGreaterThan(html.lastIndexOf('data-espace='));
    expect(advancedToolsNote(6, false)).toBe('6 rubriques rangées (outils avancés).');
    expect(advancedToolsNote(1, false)).toBe('1 rubrique rangée (outil avancé).');
    expect(advancedToolsNote(0, true)).toBe('Toutes les rubriques de la méthode sont affichées.');
  });
});

describe('D6 — réglage de la personne (portée `tools`)', () => {
  const DOC = { format: 'project-os/ui-tools', version: 1, advanced: true } as const;

  it('document strict, dans la portée `tools` seulement ; éteint par défaut', () => {
    expect(UiDocumentSchema.parse(DOC)).toEqual(DOC);
    expect(uiScopeSchema.parse('tools')).toBe('tools');
    expect(documentFitsScope('tools', ToolsPreferenceSchema.parse(DOC))).toBe(true);
    expect(documentFitsScope('menu', ToolsPreferenceSchema.parse(DOC))).toBe(false);
    expect(readDocument('tools', JSON.stringify(DOC))).toEqual(DOC);
    expect(readDocument('analyses', JSON.stringify(DOC))).toBeNull();
    for (const bad of [{ ...DOC, version: 2 }, { ...DOC, extra: 1 }, { ...DOC, advanced: 'oui' }, { format: 'project-os/ui-tools', version: 1 }]) {
      expect(ToolsPreferenceSchema.safeParse(bad).success, JSON.stringify(bad)).toBe(false);
    }
    expect(toolsPreferenceOf([])).toBe(false);
    expect(toolsPreferenceOf([{ scope: 'tools', data: DOC }])).toBe(true);
    expect(toolsPreferenceOf([{ scope: 'tools', data: { ...DOC, extra: 1 } }])).toBe(false);
  });

  it('écrans simples : ceux de la méthode, tant que le réglage est éteint', () => {
    expect([...simpleScreensOf(simpleMethod, false)]).toEqual(['raid', 'planning']);
    expect([...simpleScreensOf(simpleMethod, true)]).toEqual([]);
    expect([...simpleScreensOf(phasesMethod, false)]).toEqual([]);
  });
});
