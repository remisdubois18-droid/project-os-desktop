/**
 * Relecture, défauts coherence-7 et mots-7 (UC-16) : Planning, Frise, « Regrouper par › Colonne » était refusé avec « ce projet n'en a pas » dans un
 * projet qui a un Kanban, parce que le Planning montre aussi les mises en production, absentes du tableau. Méthode simple ; janvier 2027.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { groupHeading } from '../../src/core/documents/timeline-print';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { columnsReason, groupTitle } from '../../src/renderer/features/projects/views/timeline-messages';
import { action, context, def } from '../helpers/vues-planning';

vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));
vi.mock('../../src/renderer/features/projects/views/use-plan-days', async (orig) => ({ ...(await orig<object>()), usePlanDays: () => null }));
// Le tableau est lu, sans colonne à lui : ses colonnes sont les étapes de la méthode, comme au Kanban.
vi.mock('../../src/renderer/features/projects/views/use-board-state', async (orig) => ({ ...(await orig<object>()), useBoardState: () => ({ board: null, ready: true }) }));
vi.mock('../../src/renderer/features/projects/views/use-archive-state', async (orig) => ({ ...(await orig<object>()), useArchiveState: () => ({ archivedColumns: new Set(), hidden: new Set(), intakeId: null, ready: true, failed: false }) }));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _view: unknown, items: Item[]) => ({ kept: items, hidden: 0, archived: 0, active: false, allowed: items, viewEmpties: () => false, frameProps: {}, labels: { limited: true, ready: true, state: null, labelsOf: () => [] }, barProps: {}, colors: { of: () => undefined, byId: new Map(), legend: [] } }),
}));
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({ ...(await orig<object>()), useDisplay: () => [{ scale: 'day', groupBy: 'column' }, () => undefined] }));

const { TimelineView } = await import('../../src/renderer/features/projects/views/TimelineView');
const { columnsSource } = await import('../../src/renderer/features/projects/views/board-columns-view');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 10, 10, 0, 0));
});
afterEach(() => vi.useRealTimers());

const timeline = def.views.find((v) => v.kind === 'timeline')!;
const kanban = def.views.find((v) => v.kind === 'kanban')!;
const release = action('MEP-1', '2027-01-29', null, { typeKey: 'mise_en_production', state: null });
/** Groupes de la frise : titre, puis références, dans l'ordre. */
const lanes = (html: string) =>
  html.split('class="timeline-lane"').slice(1).map((l) => [/timeline-lane-title">([^<]*)</.exec(l)![1], ...[...l.matchAll(/data-item-ref="([^"]*)"/g)].map((m) => m[1])]);

describe('Frise de la méthode simple, regroupée par colonne', () => {
  it('le Planning montre un type que le tableau n’a pas : c’est le cas du défaut', () => {
    expect(timeline.typeKeys.filter((k) => !kanban.typeKeys.includes(k))).toEqual(['mise_en_production']);
  });
  it('le choix est offert ; une mise en production va sous « Dans aucune colonne », en dernier', () => {
    const items = [release, action('A-1', '2027-01-12', '2027-01-14', { state: 'en_cours' }), action('A-2', '2027-01-04', '2027-01-06')];
    const html = renderToStaticMarkup(createElement(TimelineView, { view: timeline, ctx: context(items) })).replace(/<!-- -->/g, '');
    expect(html).not.toContain('ce projet n’en a pas');
    expect(lanes(html)).toEqual([
      ['Colonne : À faire · 1 élément', 'A-2'],
      ['Colonne : En cours · 1 élément', 'A-1'],
      ['Dans aucune colonne · 1 élément', 'MEP-1'],
    ]);
  });
  it('le PDF de la frise nomme ce groupe comme l’écran', () => {
    expect(groupTitle('column', null, 2)).toBe('Dans aucune colonne · 2 éléments');
    expect(groupHeading('column', null, 2)).toBe('Dans aucune colonne (2)');
  });
});

describe('la raison dite est la vraie', () => {
  it('« ce projet n’en a pas » : seulement sans aucun tableau dans la méthode', () => {
    expect(columnsSource({ ...def, views: def.views.filter((v) => v.kind !== 'kanban') }, timeline)).toEqual({ ok: false, reason: 'none' });
    expect(columnsReason('none')).toBe('Possible avec un tableau Kanban ; ce projet n’en a pas.');
    for (const m of METHOD_LIBRARY.map((e) => e.definition)) {
      for (const v of m.views.filter((x) => x.kind === 'timeline')) {
        const source = columnsSource(m, v);
        if (!source.ok && source.reason === 'none') expect(m.views.filter((x) => x.kind === 'kanban'), m.key).toEqual([]);
      }
    }
  });
  it('aucun type commun, ou un tableau de types aux statuts différents : pas de tableau commun', () => {
    expect(columnsSource(def, { typeKeys: ['reunion'] })).toEqual({ ok: false, reason: 'mixed' });
    const mixed = structuredClone(def) as MethodDefinition;
    mixed.views.find((v) => v.kind === 'kanban')!.typeKeys = ['action', 'decision'];
    expect(columnsSource(mixed, timeline)).toEqual({ ok: false, reason: 'mixed' });
    expect(columnsReason('mixed')).toBe('Les éléments de cette vue n’ont pas un tableau commun.');
  });
  it('plusieurs tableaux : la phrase dit ce qui bloque, sans renvoyer à un réglage qui n’existe pas', () => {
    expect(columnsReason('several')).toBe('Possible avec un seul tableau Kanban ; ce projet en a plusieurs.');
  });
});
