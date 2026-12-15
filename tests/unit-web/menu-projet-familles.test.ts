/**
 * D-348 (remplace UI-06 « six familles ») — menu du projet en trois familles, Piloter, Gouverner, Produire, par
 * l'adaptateur de présentation (`projectNavAdapter.ts`), sans changer le contrat partagé `ProjectTab.group`. Vérifié : ordre
 * des familles, familles vides masquées, clés `tab:`/`view:`/nues conservées pour `showTab`/`showView`/`initialTab` et les
 * liens réunions/portefeuille, planning dans Piloter, réunions et décisions dans Gouverner, vues de travail et documents
 * dans Produire, module inconnu selon son groupe déclaré, repli visible pour un groupe inconnu, copie partielle sans module
 * ni tableau de bord.
 */
import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { blankMethod } from '../../src/core/methods/builtin/blank';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import type { ProjectTab } from '../../src/renderer/features/types';
import { familyOfTab, projectNavGroups, viewNavFamily } from '../../src/renderer/features/projects/projectNavAdapter';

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
const family = (groups: ReturnType<typeof groupsOf>, key: string) => groups.find((g) => g.key === key);

describe('D-348 — Piloter, Gouverner, Produire', () => {
  it('méthode vierge : trois familles dans l’ordre, modules rangés', () => {
    const groups = groupsOf(blankMethod, { moduleTabs: [DEPENDENCIES, IMPORTS] });
    expect(groups.map((g) => g.key)).toEqual(['piloter', 'gouverner', 'produire']);
    expect(groups.map((g) => g.label)).toEqual(['Piloter', 'Gouverner', 'Produire']);
    expect(keys(groups[0])).toEqual(['cockpit', 'tab:dependencies']);
    expect(keys(groups[1])).toEqual(['sheet', 'history']);
    expect(keys(groups[2])).toEqual(['view:liste', 'view:kanban', 'view:calendrier', 'tab:imports']);
    // Première rubrique : le tableau de bord (rubrique ouverte par défaut).
    expect(groups.flatMap((g) => g.tabs)[0]!.key).toBe('cockpit');
  });

  it('méthode simple : planning dans Piloter, réunions dans Gouverner, travail dans Produire', () => {
    const groups = groupsOf(simpleMethod, { moduleTabs: [MEETINGS, DEPENDENCIES, IMPORTS, RAID, FINANCE, DOCUMENTS, TRASH] });
    expect(keys(family(groups, 'piloter'))).toEqual(['cockpit', 'view:planning', 'tab:finance', 'tab:dependencies']);
    // D-363 : « Registre des réunions » est un onglet interne de « Réunions », plus une rubrique.
    expect(keys(family(groups, 'gouverner'))).toEqual(['sheet', 'tab:raid', 'view:decisions', 'tab:meetings', 'history']);
    expect(keys(family(groups, 'produire'))).toEqual(['view:actions', 'view:kanban', 'view:calendrier', 'view:mises_en_production', 'tab:documents', 'tab:imports', 'tab:trash']);
    // Liens existants conservés : les clés ne changent pas, seule la famille.
    expect(familyOfTab(groups, 'tab:meetings')).toBe('gouverner');
    expect(familyOfTab(groups, 'tab:dependencies')).toBe('piloter');
    expect(familyOfTab(groups, 'view:reunions')).toBeUndefined();
    expect(familyOfTab(groups, 'cockpit')).toBe('piloter');
  });

  it('registre des décisions présent : la vue « Décisions » de la méthode n’est plus proposée (D-317)', () => {
    const groups = groupsOf(simpleMethod, { moduleTabs: [moduleTab('decisions', 'Registre des décisions', 'pilotage')] });
    expect(keys(family(groups, 'gouverner'))).toEqual(['sheet', 'tab:decisions', 'view:reunions', 'history']);
  });

  it('Piloter : jalons, références ; Gouverner : propositions — seulement si elles existent', () => {
    const withPhases: MethodDefinition = { ...blankMethod, phases: [{ key: 'cadrage', label: 'Cadrage' }] };
    const groups = groupsOf(withPhases, { moduleTabs: [DEPENDENCIES], baselines: true, proposals: true });
    expect(keys(family(groups, 'piloter'))).toEqual(['cockpit', 'phases', 'baselines', 'tab:dependencies']);
    expect(familyOfTab(groups, 'proposals')).toBe('gouverner');
    const minimal = groupsOf(blankMethod);
    expect(keys(family(minimal, 'piloter'))).toEqual(['cockpit']);
    expect(minimal.flatMap((g) => g.tabs).some((t) => t.key === 'phases' || t.key === 'baselines' || t.key === 'proposals')).toBe(false);
  });

  it('vues de documents : dans Produire après l’onglet du module ; vue sur un type inconnu dans Produire sous son nom', () => {
    const doc: ObjectTypeDef = { key: 'doc', label: 'Document', pluralLabel: 'Documents', refPrefix: 'D', traits: ['document'], workflow: 'action', fields: [] };
    const def: MethodDefinition = {
      ...blankMethod,
      objectTypes: [...blankMethod.objectTypes, doc],
      workflows: blankMethod.workflows,
      views: [...blankMethod.views, { key: 'docs', label: 'Documents produits', kind: 'list', typeKeys: ['doc'], columns: ['ref', 'title'] }],
    };
    const produire = keys(family(groupsOf(def, { moduleTabs: [DOCUMENTS, IMPORTS] }), 'produire'));
    expect(produire.indexOf('view:docs')).toBe(produire.indexOf('tab:documents') + 1);
    expect(viewNavFamily(def, def.views.find((v) => v.key === 'docs')!)).toBe('produire');
    const weird: MethodDefinition = { ...blankMethod, views: [{ key: 'mystere', label: 'Vue mystère', kind: 'list', typeKeys: ['inconnu'], columns: ['ref'] }] };
    const g2 = family(groupsOf(weird), 'produire')!;
    expect(keys(g2)).toEqual(['view:mystere']);
    expect(g2.tabs[0]!.label).toBe('Vue mystère');
  });

  it('module inconnu du rangement : selon son groupe déclaré ; groupe inconnu : repli visible nommé d’après sa clé', () => {
    const pilote = moduleTab('pilote-x', 'Pilote X', 'pilotage');
    const vue = moduleTab('vue-x', 'Vue X', 'vues');
    const legacy = moduleTab('tableau-ancien', 'Tableau ancien', 'suivi');
    const unknown = moduleTab('nouveau-module', 'Nouveau module', 'archives' as ProjectTab['group']);
    const groups = groupsOf(blankMethod, { moduleTabs: [pilote, vue, legacy, unknown] });
    expect(familyOfTab(groups, 'tab:pilote-x')).toBe('piloter');
    expect(familyOfTab(groups, 'tab:vue-x')).toBe('produire');
    const suivi = family(groups, 'groupe:suivi')!;
    expect(suivi.label).toBe('Suivi');
    expect(keys(suivi)).toEqual(['tab:tableau-ancien']);
    const autre = family(groups, 'groupe:archives')!;
    expect(autre.label).toBe('Archives');
    // Les rubriques de repli passent après les trois familles ; l'historique reste en fin de Gouverner.
    expect(groups.at(-1)!.key).toBe('groupe:archives');
    expect(keys(family(groups, 'gouverner')).at(-1)).toBe('history');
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
    expect(keys(family(covered, 'piloter'))).toEqual(['view:planning']);
    expect(keys(family(covered, 'gouverner'))).toEqual(['sheet', 'view:decisions', 'view:reunions', 'history']);
    expect(keys(family(covered, 'produire'))).toEqual(['view:actions', 'view:calendrier', 'view:mises_en_production']);
    // Un élément d'un type sans vue retenue fait apparaître « Éléments » en tête de Produire.
    const uncovered = groupsOf(simpleMethod, { copy: true, items: [item('action'), item('fantome')] });
    expect(keys(family(uncovered, 'produire'))[0]).toBe('elements');
    // Même avec des onglets de module passés par erreur, la copie n'en expose aucun.
    const safe = groupsOf(blankMethod, { copy: true, items: [item('action')], moduleTabs: [DEPENDENCIES, IMPORTS] });
    expect(safe.flatMap((g) => g.tabs).some((t) => t.key.startsWith('tab:'))).toBe(false);
  });
});
