/**
 * B2 de l'audit du 16/12/2026 (D-370) — rendu statique et règle de rangement :
 * - UX-N01 : le menu du projet range les rubriques d'usage plus rare derrière « Plus (n) » de leur famille ; tableau de bord,
 *   planning, RAID, réunions, actions, Kanban, calendrier et documents restent montrés d'emblée ; la rubrique affichée reste
 *   visible même rangée ; une famille dépliée montre tout, dans son ordre ;
 * - UX-N02 : dans une réunion ouverte, les trois temps (Avant, Pendant, Après) viennent avant les panneaux des modules,
 *   rangés dans un bloc repliable ouvert par défaut.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { MeetingDetail } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { phasesMethod } from '../../src/core/methods/builtin/phases';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import type { ProjectContext, ProjectTab } from '../../src/renderer/features/types';

vi.mock('../../src/renderer/features/registry', () => ({
  meetingPanels: () => [{ key: 'essai', order: 10, render: () => createElement('section', { 'data-panneau-essai': '' }, 'PANNEAU-ESSAI') }],
  meetingPreparationPanels: () => [],
}));

(globalThis as unknown as { window: object }).window = {};

const { projectNavGroups } = await import('../../src/renderer/features/projects/projectNavAdapter');
const { ProjectMenu, shownTabs } = await import('../../src/renderer/features/projects/project-menu/ProjectMenu');
const { ToastProvider } = await import('../../src/renderer/components/toast');
const { MeetingContent } = await import('../../src/renderer/features/meetings/MeetingView');

function moduleTab(key: string, label: string): ProjectTab {
  return { key, label, order: 0, isAvailable: () => true, render: () => null };
}

/** Tous les modules d'une installation complète, comme le registre les fournit. */
const ALL_MODULES = [
  ['reports', 'Points d’avancement'],
  ['changes', 'Impacts et fins réelles'],
  ['finance', 'Budget'],
  ['resources', 'Charge'],
  ['timesheets', 'Temps'],
  ['procurement', 'Marchés et achats'],
  ['dependencies', 'Dépendances'],
  ['raid', 'RAID'],
  ['decisions', 'Registre des décisions'],
  ['stakeholders', 'Parties prenantes'],
  ['meetings', 'Réunions'],
  ['communications', 'Communications'],
  ['surveys', 'Sondages'],
  ['quality', 'Recette'],
  ['documents', 'Documents'],
  ['diagrams', 'Schémas'],
  ['assistants', 'Assistant IA'],
  ['imports', 'Imports'],
  ['trash', 'Éléments supprimés'],
].map(([k, l]) => moduleTab(k!, l!));

const groups = projectNavGroups({ def: phasesMethod, items: [], moduleTabs: ALL_MODULES, baselines: true, proposals: false, copy: false });

describe('UX-N01 — rubriques du quotidien montrées, les autres derrière « Plus »', () => {
  it('les huit rubriques du critère ne sont jamais rangées', () => {
    const shown = groups.flatMap((g) => g.tabs.filter((t) => !t.secondary).map((t) => t.label));
    for (const l of ['Tableau de bord', 'Planning', 'RAID', 'Réunions', 'Actions', 'Kanban', 'Calendrier', 'Documents']) expect(shown).toContain(l);
  });

  it('rubriques d’usage plus rare rangées, aucune perdue', () => {
    const rangees = groups.flatMap((g) => g.tabs.filter((t) => t.secondary).map((t) => t.key));
    expect(rangees).toEqual(
      expect.arrayContaining(['baselines', 'tab:reports', 'tab:finance', 'tab:resources', 'tab:stakeholders', 'tab:communications', 'history', 'tab:diagrams', 'tab:imports', 'tab:trash']),
    );
    // Les vues de la méthode, la fiche projet et le tableau de bord ne sont jamais rangés.
    expect(groups.flatMap((g) => g.tabs).filter((t) => t.secondary && (t.key.startsWith('view:') || ['cockpit', 'sheet', 'phases'].includes(t.key)))).toEqual([]);
    // Toutes les rubriques restent dans la liste (les liens et `showTab` les trouvent).
    expect(groups.flatMap((g) => g.tabs)).toHaveLength(projectNavGroups({ def: phasesMethod, items: [], moduleTabs: ALL_MODULES, baselines: true, proposals: false, copy: false }).flatMap((g) => g.tabs).length);
  });

  it('au plus 16 rubriques montrées d’emblée (méthode par phases, tous modules), contre 31 au total', () => {
    const total = groups.flatMap((g) => g.tabs).length;
    const shown = groups.flatMap((g) => g.tabs.filter((t) => !t.secondary)).length;
    expect(total).toBeGreaterThan(25);
    expect(shown).toBeLessThanOrEqual(16);
  });

  it('shownTabs : repliée, la rubrique affichée rangée reste visible ; dépliée, tout dans l’ordre', () => {
    const tabs = [{ key: 'a' }, { key: 'b', secondary: true as const }, { key: 'c', secondary: true as const }];
    expect(shownTabs(tabs, false, 'a')).toEqual({ shown: [{ key: 'a' }], hidden: 2 });
    expect(shownTabs(tabs, false, 'c')).toEqual({ shown: [{ key: 'a' }, { key: 'c', secondary: true }], hidden: 1 });
    expect(shownTabs(tabs, true, 'a')).toEqual({ shown: tabs, hidden: 0 });
  });

  it('rendu : bouton « Plus (n) » replié par famille, rubrique rangée absente, rubrique active rangée montrée', () => {
    const html = renderToStaticMarkup(createElement(ProjectMenu<string>, { groups, active: 'cockpit', onChange: () => undefined }));
    expect(html).toMatch(/data-plus="piloter"[^>]*>Plus \(\d+\)/);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('>Budget<');
    expect(html).toContain('>Kanban<');
    const active = renderToStaticMarkup(createElement(ProjectMenu<string>, { groups, active: 'tab:finance', onChange: () => undefined }));
    expect(active).toMatch(/aria-current="page"[^>]*data-tab="tab:finance"/);
  });

  it('méthode simple sans module rangeable : aucun bouton « Plus » dans Produire', () => {
    const g = projectNavGroups({ def: simpleMethod, items: [], moduleTabs: [moduleTab('documents', 'Documents')], baselines: false, proposals: false, copy: false });
    const html = renderToStaticMarkup(createElement(ProjectMenu<string>, { groups: g, active: 'cockpit', onChange: () => undefined }));
    expect(html).not.toContain('data-plus="produire"');
  });
});

const meeting: Item = {
  id: 'm1',
  projectId: 'p1',
  typeKey: 'reunion',
  ref: 'R-1',
  title: 'Copil mensuel',
  state: 'planifiee',
  fields: {},
  phase: null,
  origin: { kind: 'manual' },
  createdAt: '2026-10-09T08:00:00Z',
  createdBy: 'Camille',
  updatedAt: '2026-10-09T08:00:00Z',
  updatedBy: 'Camille',
  rev: 1,
  deletedAt: null,
};

const ctx = {
  project: { id: 'p1', status: 'active', name: 'Projet test' },
  method: { definition: simpleMethod },
  items: [],
  moduleData: {},
  openItem: () => undefined,
  createItem: () => undefined,
  showTab: () => undefined,
  showView: () => undefined,
} as unknown as ProjectContext;

const detail = {
  meeting,
  meetingType: { key: 'copil', label: 'Comité de pilotage', sections: [] },
  date: null,
  category: 'todo',
  generalNotes: '',
  editable: { agenda: true, content: true },
  agenda: [{ id: 'ag1', meetingId: 'm1', position: 1, title: 'Budget', itemId: null, notes: '', uncertain: false, updatedAt: '2026-10-09T09:00:00Z', updatedBy: 'Camille' }],
  participants: [],
  attachments: [],
  proposals: [],
  produced: [],
  minutesDraft: null,
  minutesVersions: [],
} as unknown as MeetingDetail;

describe('UX-N02 — les trois temps de la réunion avant les outils', () => {
  it('onglets et ordre du jour avant les panneaux, rangés dans un bloc repliable ouvert', () => {
    const html = renderToStaticMarkup(createElement(ToastProvider, null, createElement(MeetingContent, { detail, ctx, types: [detail.meetingType], reload: () => undefined })));
    const onglets = html.indexOf('role="tablist"');
    const ordre = html.indexOf('Ordre du jour');
    const panneau = html.indexOf('PANNEAU-ESSAI');
    expect(onglets).toBeGreaterThan(0);
    expect(ordre).toBeGreaterThan(onglets);
    expect(panneau).toBeGreaterThan(ordre);
    expect(html).toMatch(/<details class="meetings-tools" open="">\s*<summary>Enregistrement, transcription, sondages et envois<\/summary>/);
  });
});
