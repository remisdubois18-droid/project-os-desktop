/**
 * BAO-26, étape 2 — jalons ponctuels dans la frise et le calendrier (rendu réel des deux vues, lectures simulées) :
 * - un élément de trait `milestone` est un point (classe `is-milestone`), nom accessible « R-3 Mise en service, jalon le 12 mars 2027 » ;
 * - un élément ordinaire reste une barre ; un type à seul rôle `date` sans le trait (réunion) reste une barre, sans le mot ;
 * - calendrier : mot « Jalon » sur la pastille du jalon seulement.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import { addMilestoneType, milestoneViewChoices } from '../../src/core/studio-extras/milestone-type';
import { withoutTags } from '../helpers/texte-html';
import { isPointMilestone, milestoneTimelineName } from '../../src/renderer/features/projects/milestones/milestone-marks';

vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: () => ({ data: undefined, error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/features/projects/views/use-plan-days', async (orig) => ({ ...(await orig<object>()), usePlanDays: () => null }));
vi.mock('../../src/renderer/features/projects/views/use-project-calendars', () => ({ DAYS_UNREAD: '', useProjectCalendars: () => ({ calendars: null, failed: false }) }));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _types: unknown, items: Item[]) => ({ kept: items, hidden: 0, archived: 0, active: false, allowed: [], viewEmpties: () => false, frameProps: {}, labels: { limited: true, ready: true, state: null, labelsOf: () => [] }, barProps: {}, colors: { of: () => undefined, byId: new Map(), legend: [] } }),
}));
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));
vi.mock('../../src/renderer/features/projects/views/board-columns-view', () => ({
  columnsSource: () => ({ ok: false, reason: 'none' }),
  useBoardColumnsView: () => ({ ready: true, available: false, mode: 'mixed', columns: [], items: [], columnsRead: false }),
}));
const display = { scale: 'day', groupBy: 'none', mode: 'month', anchor: '2027-03-12' };
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({ ...(await orig<object>()), useDisplay: () => [display, () => undefined] }));

const { TimelineView } = await import('../../src/renderer/features/projects/views/TimelineView');
const { CalendarView } = await import('../../src/renderer/features/projects/views/CalendarView');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 2, 1, 10, 0, 0));
});
afterEach(() => vi.useRealTimers());

/** Méthode simple + type Jalon (aide du Studio) ; la réunion (seul rôle `date`, sans le trait) est ajoutée aux deux vues. */
function method(): MethodDefinition {
  const base = structuredClone(simpleMethod) as MethodDefinition;
  const picked = milestoneViewChoices(base).filter((c) => c.suggested).map((c) => c.key);
  const def = addMilestoneType(base, picked).definition!;
  def.views = def.views.map((v) => (v.kind === 'timeline' || v.kind === 'calendar' ? { ...v, typeKeys: [...v.typeKeys, 'reunion'] } : v));
  return def;
}
const def = method();
const items: Item[] = [
  { id: 'j', projectId: 'p1', typeKey: 'jalon', ref: 'R-3', title: 'Mise en service', state: 'prevu', deletedAt: null, fields: { date: '2027-03-12' } },
  { id: 'a', projectId: 'p1', typeKey: 'action', ref: 'A-1', title: 'Recette', state: 'a_faire', deletedAt: null, fields: { debut: '2027-03-08', echeance: '2027-03-12' } },
  { id: 'r', projectId: 'p1', typeKey: 'reunion', ref: 'RE-1', title: 'Comité', state: null, deletedAt: null, fields: { date_reunion: '2027-03-12' } },
] as unknown as Item[];
const ctx = { project: { id: 'p1', name: 'Alpha', status: 'active', rev: 1, fields: {}, methodKey: 'builtin.simple', methodVersion: '1.6.0' }, method: { definition: def }, items, openItem: () => undefined, openTab: () => undefined } as never;
const render = (kind: 'timeline' | 'calendar') => {
  const view = def.views.find((v) => v.kind === kind)!;
  return renderToStaticMarkup(createElement(kind === 'timeline' ? TimelineView : CalendarView, { view, ctx }));
};
/** Bouton de la frise (barre ou point) de la ligne de référence `ref`. */
const bar = (html: string, ref: string) => new RegExp(`data-item-ref="${ref}"[\\s\\S]*?<button type="button" class="(timeline-bar[^"]*)"[^>]*aria-label="([^"]*)"`).exec(html);
/** Pastille du calendrier de référence `ref` : son texte. */
const chip = (html: string, ref: string) => {
  const found = new RegExp(`<li data-item-ref="${ref}" data-item-id="[^"]*"><button[^>]*>([\\s\\S]*?)</button>`).exec(html)?.[1];
  return found === undefined ? undefined : withoutTags(found);
};

describe('BAO-26 — jalons ponctuels', () => {
  it('trait seulement : le jalon oui, la réunion (seul rôle date) et l’action non', () => {
    expect(isPointMilestone(def, 'jalon')).toBe(true);
    expect(isPointMilestone(def, 'reunion')).toBe(false);
    expect(isPointMilestone(def, 'action')).toBe(false);
    expect(isPointMilestone(def, 'inconnu')).toBe(false);
    expect(milestoneTimelineName('R-3', 'Mise en service', '2027-03-12')).toBe('R-3 Mise en service, jalon le 12 mars 2027');
    expect(milestoneTimelineName('R-3', 'Mise en service', '2027-03-01', true)).toBe('R-3 Mise en service, jalon le 1er mars 2027, en retard');
  });

  it('frise : le jalon est un point nommé « jalon le … » ; l’action et la réunion restent des barres', () => {
    const html = render('timeline');
    const j = bar(html, 'R-3')!;
    expect(j[1]).toContain('is-milestone');
    expect(j[2]).toBe('R-3 Mise en service, jalon le 12 mars 2027');
    const a = bar(html, 'A-1')!;
    expect(a[1]).not.toContain('is-milestone');
    expect(a[2]).toMatch(/^A-1 Recette, du /);
    const r = bar(html, 'RE-1')!;
    expect(r[1]).not.toContain('is-milestone');
    expect(r[2]).not.toContain('jalon');
    expect(r[2]).toMatch(/^RE-1 Comité, du /);
  });

  it('calendrier : mot « Jalon » sur la pastille du jalon seulement', () => {
    const html = render('calendar');
    expect(chip(html, 'R-3')).toBe('Jalon R-3 Mise en service');
    expect(chip(html, 'RE-1')).toBe('RE-1 Comité');
    // L'action dure plusieurs jours : une barre, dont le segment porte le nom (D-557).
    const action = /<li data-item-ref="A-1" data-item-id="a" class="is-lane is-lane-end"><button[^>]*>([\s\S]*?)<\/button>/.exec(html);
    expect(withoutTags(action?.[1] ?? '')).toBe('A-1 Recette depuis le 08/03/2027');
    expect((html.match(/data-milestone="true"/g) ?? []).length).toBe(1);
  });
});
