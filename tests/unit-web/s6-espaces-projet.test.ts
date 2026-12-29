/**
 * S6 de l'audit de simplicité (D-443, remplace les familles de D-348 et le repli « Plus » de D-370) — menu du projet en huit
 * espaces au plus, chacun réservé à un sujet, par l'adaptateur de présentation (`projectNavAdapter.ts`), sans changer le contrat
 * partagé `ProjectTab.group`. Vérifié : ordre des espaces, espaces vides masqués, clés `tab:`/`view:`/nues conservées pour
 * `showTab`/`showView`/`initialTab` et les liens, rangement des vues d'après leurs types, module inconnu dans l'espace de son groupe
 * déclaré (jamais de neuvième espace), copie partielle sans module ni tableau de bord, rendu du menu (seul l'espace ouvert déplie ses
 * rubriques) et reprise de la dernière rubrique d'un espace.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import type { ProjectTab } from '../../src/renderer/features/types';
import {
  clearNavSessionsForTests,
  entryTabOf,
  projectNavGroups,
  rememberNavTab,
  SPACE_PURPOSES,
  spaceOfTab,
  viewSpace,
} from '../../src/renderer/features/projects/projectNavAdapter';
import { ProjectMenu } from '../../src/renderer/features/projects/project-menu/ProjectMenu';

/** Onglet de module tel que le registre le fournit, déjà filtré disponible. */
function moduleTab(key: string, label: string, group?: ProjectTab['group']): ProjectTab {
  return { key, label, order: 0, ...(group ? { group } : {}), isAvailable: () => true, render: () => null };
}

const DEPENDENCIES = moduleTab('dependencies', 'Dépendances', 'pilotage');
const IMPORTS = moduleTab('imports', 'Imports', 'projet');
const MEETINGS = moduleTab('meetings', 'Réunions'); // groupe non déclaré : « suivi » historique
const DOCUMENTS = moduleTab('documents', 'Documents'); // idem
const RAID = moduleTab('raid', 'RAID', 'pilotage');
const FINANCE = moduleTab('finance', 'Budget', 'pilotage');
const TRASH = moduleTab('trash', 'Éléments supprimés', 'projet');

function groupsOf(def: MethodDefinition, over: Partial<Parameters<typeof projectNavGroups>[0]> = {}) {
  return projectNavGroups({
    def,
    items: [],
    moduleTabs: [],
    baselines: false,
    proposals: false,
    copy: false,
    ...over,
  });
}

const keys = (g: { key: string; label: string; tabs: { key: string; label: string }[] } | undefined) => (g ? g.tabs.map((t) => t.key) : []);
const space = (groups: ReturnType<typeof groupsOf>, key: string) => groups.find((g) => g.key === key);

describe('S6 — huit espaces distincts', () => {
  it('méthode vierge : espaces dans l’ordre, modules rangés, espaces vides masqués', () => {
    const groups = groupsOf(blankMethod, { moduleTabs: [DEPENDENCIES, IMPORTS] });
    expect(groups.map((g) => g.key)).toEqual(['tableau', 'taches', 'planning', 'documents', 'fiche']);
    expect(groups.map((g) => g.label)).toEqual(['Tableau de bord', 'Tâches', 'Planning', 'Documents', 'Fiche projet']);
    expect(keys(space(groups, 'tableau'))).toEqual(['cockpit']);
    expect(keys(space(groups, 'taches'))).toEqual(['view:liste', 'view:kanban', 'view:calendrier']);
    expect(keys(space(groups, 'planning'))).toEqual(['tab:dependencies']);
    expect(keys(space(groups, 'fiche'))).toEqual(['sheet', 'history']);
    // Première rubrique : le tableau de bord (rubrique ouverte par défaut).
    expect(groups.flatMap((g) => g.tabs)[0]!.key).toBe('cockpit');
  });

  it('méthode simple : chaque rubrique dans l’espace de son sujet', () => {
    const groups = groupsOf(simpleMethod, { moduleTabs: [MEETINGS, DEPENDENCIES, IMPORTS, RAID, FINANCE, DOCUMENTS, TRASH] });
    expect(groups.map((g) => g.label)).toEqual(['Tableau de bord', 'Tâches', 'Planning', 'Risques et décisions', 'Réunions et communication', 'Budget et achats', 'Documents', 'Fiche projet']);
    expect(keys(space(groups, 'taches'))).toEqual(['view:actions', 'view:kanban', 'view:calendrier']);
    expect(keys(space(groups, 'planning'))).toEqual(['view:planning', 'tab:dependencies']);
    expect(keys(space(groups, 'risques'))).toEqual(['tab:raid', 'view:decisions']);
    // D-363 : « Registre des réunions » est un onglet interne de « Réunions », plus une rubrique.
    expect(keys(space(groups, 'reunions'))).toEqual(['tab:meetings']);
    expect(keys(space(groups, 'budget'))).toEqual(['tab:finance']);
    expect(keys(space(groups, 'documents'))).toEqual(['tab:documents', 'tab:imports', 'view:mises_en_production']);
    expect(keys(space(groups, 'fiche'))).toEqual(['sheet', 'history', 'view:enseignements', 'tab:trash']);
    // Liens existants conservés : les clés ne changent pas, seul l'espace.
    expect(spaceOfTab(groups, 'tab:meetings')).toBe('reunions');
    expect(spaceOfTab(groups, 'view:reunions')).toBeUndefined();
    expect(spaceOfTab(groups, 'cockpit')).toBe('tableau');
  });

  it('registre des décisions présent : la vue « Décisions » de la méthode n’est plus proposée (D-317)', () => {
    const groups = groupsOf(simpleMethod, { moduleTabs: [moduleTab('decisions', 'Registre des décisions', 'pilotage')] });
    expect(keys(space(groups, 'risques'))).toEqual(['tab:decisions']);
    expect(keys(space(groups, 'reunions'))).toEqual(['view:reunions']);
  });

  it('Planning : jalons et références ; Tableau de bord : propositions — seulement si elles existent', () => {
    const withPhases: MethodDefinition = { ...blankMethod, phases: [{ key: 'cadrage', label: 'Cadrage' }] };
    const groups = groupsOf(withPhases, { moduleTabs: [DEPENDENCIES], baselines: true, proposals: true });
    expect(keys(space(groups, 'planning'))).toEqual(['phases', 'baselines', 'tab:dependencies']);
    expect(spaceOfTab(groups, 'proposals')).toBe('tableau');
    const minimal = groupsOf(blankMethod);
    expect(minimal.flatMap((g) => g.tabs).some((t) => t.key === 'phases' || t.key === 'baselines' || t.key === 'proposals')).toBe(false);
  });

  it('vues rangées d’après leurs types : documents, décisions, changements, coûts ; type inconnu dans Tâches sous son nom', () => {
    const doc: ObjectTypeDef = { key: 'doc', label: 'Document', pluralLabel: 'Documents', refPrefix: 'D', traits: ['document'], workflow: 'action', fields: [] };
    const chg: ObjectTypeDef = { ...doc, key: 'chg', label: 'Changement', pluralLabel: 'Changements', refPrefix: 'C', traits: ['change'] };
    const cout: ObjectTypeDef = { ...doc, key: 'cout', label: 'Coût', pluralLabel: 'Coûts', refPrefix: 'K', traits: ['cost'] };
    const def: MethodDefinition = {
      ...blankMethod,
      objectTypes: [...blankMethod.objectTypes, doc, chg, cout],
      views: [
        ...blankMethod.views,
        { key: 'docs', label: 'Documents produits', kind: 'list', typeKeys: ['doc'], columns: ['ref', 'title'] },
        { key: 'chgs', label: 'Changements', kind: 'list', typeKeys: ['chg'], columns: ['ref', 'title'] },
        { key: 'couts', label: 'Coûts', kind: 'list', typeKeys: ['cout'], columns: ['ref', 'title'] },
      ],
    };
    const view = (k: string) => def.views.find((v) => v.key === k)!;
    expect(viewSpace(def, view('docs'))).toBe('documents');
    expect(viewSpace(def, view('chgs'))).toBe('risques');
    expect(viewSpace(def, view('couts'))).toBe('budget');
    const documents = keys(space(groupsOf(def, { moduleTabs: [DOCUMENTS, IMPORTS] }), 'documents'));
    expect(documents).toEqual(['tab:documents', 'tab:imports', 'view:docs']);
    const weird: MethodDefinition = { ...blankMethod, views: [{ key: 'mystere', label: 'Vue mystère', kind: 'list', typeKeys: ['inconnu'], columns: ['ref'] }] };
    const g2 = space(groupsOf(weird), 'taches')!;
    expect(keys(g2)).toEqual(['view:mystere']);
    expect(g2.tabs[0]!.label).toBe('Vue mystère');
  });

  it('rubriques rangées là où on les cherche (D-900) : programme et déploiement au Planning, réserves aux Tâches, exigences aux Risques', () => {
    const evenement = METHOD_LIBRARY.find((e) => e.definition.key === 'pret.evenement')!.definition;
    const groups = groupsOf(evenement, { moduleTabs: ['rollout', 'visits', 'compliance'].map((k) => moduleTab(k, k)), baselines: true });
    expect(keys(space(groups, 'planning')).slice(0, 2)).toEqual(['view:planning', 'phases']);
    expect(spaceOfTab(groups, 'view:programme')).toBe('planning');
    expect(spaceOfTab(groups, 'tab:rollout')).toBe('planning');
    expect(spaceOfTab(groups, 'tab:visits')).toBe('taches');
    expect(spaceOfTab(groups, 'tab:compliance')).toBe('risques');
    expect(spaceOfTab(groups, 'view:enseignements')).toBe('fiche');
  });

  it('module inconnu du rangement : dans l’espace de son groupe déclaré, jamais un neuvième espace', () => {
    const pilote = moduleTab('pilote-x', 'Pilote X', 'pilotage');
    const vue = moduleTab('vue-x', 'Vue X', 'vues');
    const legacy = moduleTab('tableau-ancien', 'Tableau ancien', 'suivi');
    const unknown = moduleTab('nouveau-module', 'Nouveau module', 'archives' as ProjectTab['group']);
    const groups = groupsOf(blankMethod, { moduleTabs: [pilote, vue, legacy, unknown] });
    expect(spaceOfTab(groups, 'tab:pilote-x')).toBe('tableau');
    expect(spaceOfTab(groups, 'tab:vue-x')).toBe('taches');
    expect(spaceOfTab(groups, 'tab:tableau-ancien')).toBe('fiche');
    expect(spaceOfTab(groups, 'tab:nouveau-module')).toBe('fiche');
    expect(groups.length).toBeLessThanOrEqual(8);
  });

  it('méthode par phases, tous les modules : huit espaces, aucune rubrique perdue', () => {
    const all = ['reports', 'analyses', 'agile', 'timesheets', 'dependencies', 'workload', 'resources', 'leveling', 'raid', 'decisions', 'changes', 'meetings', 'stakeholders', 'communications', 'surveys', 'finance', 'procurement', 'documents', 'diagrams', 'quality', 'imports', 'assistants', 'connectors', 'trash'];
    const groups = groupsOf(phasesMethod, { moduleTabs: all.map((k) => moduleTab(k, k)), baselines: true, proposals: true });
    expect(groups.map((g) => g.key)).toEqual(['tableau', 'taches', 'planning', 'risques', 'reunions', 'budget', 'documents', 'fiche']);
    const tabs = groups.flatMap((g) => g.tabs.map((t) => t.key));
    for (const k of all) expect(tabs).toContain(`tab:${k}`);
    expect(new Set(tabs).size).toBe(tabs.length);
    expect(keys(space(groups, 'planning'))).toEqual(['view:planning', 'phases', 'baselines', 'tab:dependencies', 'tab:workload', 'tab:resources', 'tab:leveling']);
  });

  it('copie partielle : ni tableau de bord ni modules ; kanban retiré ; « Éléments » si le périmètre déborde', () => {
    const item = (typeKey: string): Item => ({
      id: `i-${typeKey}`,
      projectId: 'p',
      typeKey,
      ref: 'X-1',
      title: 'x',
      state: null,
      fields: {},
      origin: { kind: 'manual' },
      createdAt: '',
      createdBy: '',
      updatedAt: '',
      updatedBy: '',
      rev: 1,
      deletedAt: null,
      phase: null,
      copy: true,
    });
    const covered = groupsOf(simpleMethod, { copy: true, items: [item('action'), item('reunion')] });
    expect(covered.map((g) => g.key)).toEqual(['taches', 'planning', 'risques', 'reunions', 'documents', 'fiche']);
    expect(keys(space(covered, 'taches'))).toEqual(['view:actions', 'view:calendrier']);
    expect(keys(space(covered, 'planning'))).toEqual(['view:planning']);
    expect(keys(space(covered, 'fiche'))).toEqual(['sheet', 'history', 'view:enseignements']);
    // Un élément d'un type sans vue retenue fait apparaître « Éléments » en tête de Tâches.
    const uncovered = groupsOf(simpleMethod, { copy: true, items: [item('action'), item('fantome')] });
    expect(keys(space(uncovered, 'taches'))[0]).toBe('elements');
    // Même avec des onglets de module passés par erreur, la copie n'en expose aucun.
    const safe = groupsOf(blankMethod, { copy: true, items: [item('action')], moduleTabs: [DEPENDENCIES, IMPORTS] });
    expect(safe.flatMap((g) => g.tabs).some((t) => t.key.startsWith('tab:'))).toBe(false);
  });
});

describe('S6 — rendu du menu et reprise de la rubrique d’un espace', () => {
  const groups = groupsOf(simpleMethod, { moduleTabs: [MEETINGS, DEPENDENCIES, IMPORTS, RAID, FINANCE, DOCUMENTS, TRASH] });
  const render = (active: string) => renderToStaticMarkup(createElement(ProjectMenu<string>, { groups, active, onChange: () => undefined, onSpace: () => undefined }));

  it('seul l’espace ouvert déplie ses rubriques ; les autres ne montrent que leur nom', () => {
    const html = render('view:planning');
    expect(html).toMatch(/aria-current="true"[^>]*data-espace="planning"/);
    expect(html).toMatch(/aria-current="page"[^>]*data-tab="view:planning"/);
    expect(html).toContain('data-tab="tab:dependencies"');
    // Rubriques des autres espaces absentes de la page (on ne voit que le planning).
    expect(html).not.toContain('data-tab="view:actions"');
    expect(html).not.toContain('data-tab="tab:raid"');
    expect(html.match(/data-espace=/g)).toHaveLength(8);
    expect(html.match(/class="project-space-tabs"/g)).toHaveLength(1);
    // Espace à plusieurs rubriques : déplié ou replié, dit au lecteur d'écran ; la sous-liste est nommée par l'espace ouvert.
    expect(html).toMatch(/aria-expanded="true" aria-controls="project-space-planning"[^>]*data-espace="planning"|data-espace="planning"[^>]*aria-expanded="true"/);
    expect(html).toContain('id="project-space-planning"');
    expect(html).toMatch(/aria-expanded="false"[^>]*data-espace="taches"|data-espace="taches"[^>]*aria-expanded="false"/);
  });

  it('espace d’une seule rubrique : le bouton de l’espace ouvre la rubrique, sans sous-liste', () => {
    const html = render('tab:finance');
    expect(html).toMatch(/aria-current="page"[^>]*data-espace="budget"[^>]*data-tab="tab:finance"/);
    expect(html).not.toContain('project-space-tabs');
  });

  it('chaque espace porte la liste de ses rubriques (aide d’essai) et sa phrase d’aide', () => {
    const html = renderToStaticMarkup(
      createElement(ProjectMenu<string>, { groups: groups.map((g) => ({ ...g, purpose: SPACE_PURPOSES[g.key] })), active: 'cockpit', onChange: () => undefined, onSpace: () => undefined }),
    );
    expect(html).toContain('title="Voir et ajuster les dates"');
    expect(html).toContain('data-rubriques="[{&quot;key&quot;:&quot;view:planning&quot;,&quot;label&quot;:&quot;Planning&quot;}');
  });

  it('revenir dans un espace rouvre la dernière rubrique qu’on y avait ouverte, pour la session', () => {
    clearNavSessionsForTests();
    const planning = space(groups, 'planning')!;
    expect(entryTabOf('p1', planning)).toBe('view:planning');
    rememberNavTab('p1', 'tab:dependencies', 'planning');
    rememberNavTab('p1', 'tab:raid', 'risques');
    expect(entryTabOf('p1', planning)).toBe('tab:dependencies');
    // Rubrique retenue disparue de l'espace : la première.
    expect(entryTabOf('p1', { ...planning, tabs: planning.tabs.filter((t) => t.key !== 'tab:dependencies') })).toBe('view:planning');
    // Autre projet : rien de repris.
    expect(entryTabOf('p2', planning)).toBe('view:planning');
  });
});
