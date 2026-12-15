/**
 * CH-70 tranche B.1 — UI-06 « Projet en six familles » : rangement des onglets par l'adaptateur de présentation
 * (`projectNavAdapter.ts`), sans changer le contrat partagé `ProjectTabGroup`. Vérifié : ordre des six familles,
 * familles vides masquées, clés `tab:`/`view:`/nues conservées pour `showTab`/`showView`/`initialTab` et les liens
 * réunions/portefeuille, vues de réunions et de documents au second niveau de leur famille, vue mixte ou inconnue
 * dans Travail sous son nom, repli visible pour un groupe de module inconnu, copie partielle sans module ni
 * tableau de bord.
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

const keys = (g: { key: string; label: string; tabs: { key: string; label: string }[] }) => g.tabs.map((t) => t.key);

describe('UI-06 — six familles', () => {
  it('méthode vierge : quatre familles, modules rangés, aucune famille vide', () => {
    const groups = groupsOf(blankMethod, { moduleTabs: [DEPENDENCIES, IMPORTS] });
    expect(groups.map((g) => g.key)).toEqual(['synthese', 'travail', 'pilotage', 'projet']);
    expect(groups.map((g) => g.label)).toEqual(['Synthèse', 'Travail', 'Pilotage', 'Projet']);
    expect(keys(groups[0]!)).toEqual(['cockpit']);
    expect(keys(groups[1]!)).toEqual(['view:liste', 'view:kanban', 'view:calendrier']);
    expect(keys(groups[2]!)).toEqual(['tab:dependencies']);
    expect(keys(groups[3]!)).toEqual(['sheet', 'history', 'tab:imports']);
    // Aucune famille Réunions ni Documents sans contenu : masquées.
    expect(groups.some((g) => g.key === 'reunions' || g.key === 'documents')).toBe(false);
  });

  it('méthode simple : vues de travail dans Travail, module réunions puis registre dans Réunions', () => {
    const groups = groupsOf(simpleMethod, { moduleTabs: [MEETINGS, DEPENDENCIES, IMPORTS] });
    const travail = groups.find((g) => g.key === 'travail')!;
    // Vue mixte (actions + réunions) : garde son nom dans Travail.
    expect(keys(travail)).toEqual(['view:actions', 'view:kanban', 'view:planning', 'view:calendrier', 'view:decisions', 'view:mises_en_production']);
    const reunions = groups.find((g) => g.key === 'reunions')!;
    expect(reunions.label).toBe('Réunions');
    expect(keys(reunions)).toEqual(['tab:meetings', 'view:reunions']);
    // Liens existants conservés : tab:meetings (réunions), tab:dependencies (portefeuille) ouvrent leur famille.
    expect(familyOfTab(groups, 'tab:meetings')).toBe('reunions');
    expect(familyOfTab(groups, 'tab:dependencies')).toBe('pilotage');
    expect(familyOfTab(groups, 'view:reunions')).toBe('reunions');
    expect(familyOfTab(groups, 'cockpit')).toBe('synthese');
  });

  it('pilotage : phases, références, modules de pilotage puis propositions — seulement si elles existent', () => {
    const withPhases: MethodDefinition = {
      ...blankMethod,
      phases: [{ key: 'cadrage', label: 'Cadrage' }],
    };
    const groups = groupsOf(withPhases, {
      moduleTabs: [moduleTab('risks', 'Risques', 'pilotage'), DEPENDENCIES, IMPORTS],
      baselines: true,
      proposals: true,
    });
    expect(keys(groups.find((g) => g.key === 'pilotage')!)).toEqual(['phases', 'baselines', 'tab:risks', 'tab:dependencies', 'proposals']);
    expect(familyOfTab(groups, 'proposals')).toBe('pilotage');
    // Sans phases ni références ni propositions : la famille ne garde que les modules.
    const minimal = groupsOf(blankMethod, { moduleTabs: [DEPENDENCIES] });
    expect(keys(minimal.find((g) => g.key === 'pilotage')!)).toEqual(['tab:dependencies']);
  });

  it('vues de documents : rangées dans Documents après l’onglet du module', () => {
    const doc: ObjectTypeDef = {
      key: 'doc',
      label: 'Document',
      pluralLabel: 'Documents',
      refPrefix: 'D',
      traits: ['document'],
      workflow: 'action',
      fields: [],
    };
    const def: MethodDefinition = {
      ...blankMethod,
      objectTypes: [...blankMethod.objectTypes, doc],
      workflows: blankMethod.workflows,
      views: [...blankMethod.views, { key: 'docs', label: 'Documents produits', kind: 'list', typeKeys: ['doc'], columns: ['ref', 'title'] }],
    };
    const groups = groupsOf(def, { moduleTabs: [DOCUMENTS, IMPORTS] });
    const docs = groups.find((g) => g.key === 'documents')!;
    expect(keys(docs)).toEqual(['tab:documents', 'view:docs']);
    expect(viewNavFamily(def, def.views.find((v) => v.key === 'docs')!)).toBe('documents');
    // Une vue sur un type inconnu reste dans Travail sous son nom.
    const weird: MethodDefinition = { ...blankMethod, views: [{ key: 'mystere', label: 'Vue mystère', kind: 'list', typeKeys: ['inconnu'], columns: ['ref'] }] };
    const g2 = groupsOf(weird);
    expect(keys(g2.find((g) => g.key === 'travail')!)).toEqual(['view:mystere']);
    expect(g2.find((g) => g.key === 'travail')!.tabs[0]!.label).toBe('Vue mystère');
  });

  it('repli visible : groupe « suivi » historique, puis groupe inconnu nommé d’après sa clé', () => {
    const legacy = moduleTab('tableau-ancien', 'Tableau ancien', 'suivi');
    const unknown = moduleTab('nouveau-module', 'Nouveau module', 'archives' as ProjectTab['group']);
    const groups = groupsOf(blankMethod, { moduleTabs: [legacy, unknown] });
    const suivi = groups.find((g) => g.key === 'groupe:suivi')!;
    expect(suivi.label).toBe('Suivi');
    expect(keys(suivi)).toEqual(['tab:tableau-ancien']);
    const autre = groups.find((g) => g.key === 'groupe:archives')!;
    expect(autre.label).toBe('Archives');
    expect(keys(autre)).toEqual(['tab:nouveau-module']);
    // Les rubriques de repli passent après les six familles.
    expect(groups.at(-1)!.key).toBe('groupe:archives');
    expect(familyOfTab(groups, 'tab:nouveau-module')).toBe('groupe:archives');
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
    expect(covered.map((g) => g.key)).toEqual(['travail', 'reunions', 'projet']);
    expect(keys(covered.find((g) => g.key === 'travail')!)).toEqual(['view:actions', 'view:planning', 'view:calendrier', 'view:decisions', 'view:mises_en_production']);
    expect(keys(covered.find((g) => g.key === 'reunions')!)).toEqual(['view:reunions']);
    expect(keys(covered.find((g) => g.key === 'projet')!)).toEqual(['sheet', 'history']);
    // Un élément d'un type sans vue retenue fait apparaître « Éléments » en tête de Travail.
    const uncovered = groupsOf(simpleMethod, { copy: true, items: [item('action'), item('fantome')] });
    expect(keys(uncovered.find((g) => g.key === 'travail')!)[0]).toBe('elements');
    // Même avec des onglets de module passés par erreur, la copie n'en expose aucun.
    const safe = groupsOf(blankMethod, { copy: true, items: [item('action')], moduleTabs: [DEPENDENCIES, IMPORTS] });
    expect(safe.flatMap((g) => g.tabs).some((t) => t.key.startsWith('tab:'))).toBe(false);
  });
});
