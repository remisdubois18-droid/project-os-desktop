/**
 * Relecture du Planning, défaut 7 (UC-16) : la Frise et le Calendrier donnaient à un parent ses dates propres, alors que le Gantt donne celles de
 * ses sous-éléments. Une seule règle désormais, `shownSpans`, comparée ici au modèle du Gantt. Janvier 2027 est montré ; dates écrites à la main.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { shownSpans } from '../../src/core/domain/wbs-rollup';
import { fixedChipProps } from '../../src/renderer/features/projects/views/CalendarParts';
import { buildGanttModel } from '../../src/renderer/features/projects/gantt/gantt-model';
import { action, cell, context, def } from '../helpers/vues-planning';

vi.mock('../../src/renderer/api/hooks', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data: true, error: null, loading: false, failed: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/features/projects/views/use-project-calendars', () => ({ DAYS_UNREAD: '', useProjectCalendars: () => ({ calendars: null, failed: false }) }));
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));
vi.mock('../../src/renderer/features/projects/views/use-plan-days', async (orig) => ({ ...(await orig<object>()), usePlanDays: () => null }));
vi.mock('../../src/renderer/features/projects/views/board-columns-view', () => ({
  columnsSource: () => ({ ok: false, reason: 'none' }),
  useBoardColumnsView: () => ({ ready: true, available: false, mode: 'mixed', columns: [], items: [], columnsRead: false }),
}));
/** Références que le filtre cache. */
let hidden: string[] = [];
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _view: unknown, items: Item[]) => {
    const kept = items.filter((i) => !hidden.includes(i.ref));
    return { kept, hidden: hidden.length, archived: 0, active: hidden.length > 0, allowed: items, viewEmpties: () => false, frameProps: {}, labels: { limited: true, ready: true, state: null, labelsOf: () => [] }, barProps: {}, colors: { of: () => undefined, byId: new Map(), legend: [] } };
  },
}));
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({
  ...(await orig<object>()),
  useDisplay: (name: string) => [name === 'calendar' ? { mode: 'month', anchor: '2027-01-10' } : { scale: 'day', groupBy: 'none' }, () => undefined],
}));

const { CalendarView } = await import('../../src/renderer/features/projects/views/CalendarView');
const { TimelineView } = await import('../../src/renderer/features/projects/views/TimelineView');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 10, 10, 0, 0));
  hidden = [];
});
afterEach(() => vi.useRealTimers());

const viewOf = (kind: string, method = def) => method.views.find((v) => v.kind === kind)!;
const timeline = (items: Item[], method = def) => renderToStaticMarkup(createElement(TimelineView, { view: viewOf('timeline', method), ctx: context(items, method) }));
const calendar = (items: Item[], method = def) => renderToStaticMarkup(createElement(CalendarView, { view: viewOf('calendar', method), ctx: context(items, method) }));

// Le parent du relevé : dates propres du 04/01 au 29/01, sous-éléments jusqu'au 15/01.
const lot = action('A-1', '2027-01-04', '2027-01-29');
const first = action('A-2', '2027-01-04', '2027-01-08', { parentId: 'A-1' });
const second = action('A-3', '2027-01-11', '2027-01-15', { parentId: 'A-1' });
const bare = action('A-4', null, null);
const child = action('A-5', '2027-01-12', '2027-01-14', { parentId: 'A-4' });

describe('une seule règle, celle du Gantt', () => {
  it('même période que les lignes du Gantt : arbre à plusieurs niveaux, sans date, annulés, plusieurs racines', () => {
    const items = [
      lot, first, second, bare, child,
      // Sous-éléments tous annulés, ou sans date : le parent garde ses dates propres.
      action('A-6', '2027-01-05', '2027-01-06'),
      action('A-7', '2027-02-01', '2027-02-20', { parentId: 'A-6', state: 'annulee' }),
      action('A-8', '2027-01-07', null),
      action('A-9', null, null, { parentId: 'A-8' }),
      // Trois niveaux : la racine va jusqu'au dernier petit-enfant.
      action('A-10', null, '2027-01-02'),
      action('A-11', null, null, { parentId: 'A-10' }),
      action('A-12', '2027-01-20', '2027-03-01', { parentId: 'A-11' }),
      action('A-13', null, null),
      action('A-14', '2027-01-09', '2027-01-03'),
    ];
    const typeKeys = viewOf('timeline').typeKeys;
    const spans = shownSpans(def, items, typeKeys);
    const gantt = buildGanttModel({ def, viewItems: items, kept: items, projectItems: items, links: [], phases: null });
    expect(new Map(items.flatMap((i) => (spans.of(i) ? [[i.ref, spans.of(i)] as const] : [])))).toEqual(new Map(items.flatMap((i) => gantt.rows.filter((r) => r.id === i.id).map((r) => [i.ref, { start: r.start, end: r.end }] as const))));
    expect(items.filter((i) => spans.of(i) === null).map((i) => i.id).sort()).toEqual(gantt.unplanned.map((i) => i.id).sort());
    expect(spans.parentIds).toEqual(gantt.parentIds);
    expect(spans.of(items.find((i) => i.ref === 'A-10')!)).toEqual({ start: '2027-01-20', end: '2027-03-01' });
    expect(spans.of(items.find((i) => i.ref === 'A-6')!)).toEqual({ start: '2027-01-05', end: '2027-01-06' });
  });
  it('un sous-élément supprimé, ou d’un type que le Planning ne montre pas, ne compte pas', () => {
    const gone = { ...second, deletedAt: '2027-01-09T00:00:00.000Z' } as Item;
    const meeting = action('RE-1', null, null, { typeKey: 'reunion', parentId: 'A-1', fields: { date_reunion: '2027-01-28' } });
    const spans = shownSpans(def, [lot, first, gone, meeting], ['action']);
    expect(spans.of(lot)).toEqual({ start: '2027-01-04', end: '2027-01-08' });
    expect(spans.of(meeting)).toEqual({ start: '2027-01-28', end: '2027-01-28' });
  });
});

describe('Frise : la barre d’un parent couvre ses sous-éléments', () => {
  it('du 04/01 au 15/01, comme le Gantt, et non jusqu’à sa date propre', () => {
    expect(timeline([lot, first, second])).toContain('A-1 — Titre A-1 : 04/01/2027 → 15/01/2027');
  });
  it('un parent sans date propre a sa barre et n’est plus « Non planifié »', () => {
    const html = timeline([bare, child]);
    expect(html).toContain('A-4 — Titre A-4 : 12/01/2027 → 14/01/2027');
    expect(html).not.toContain('Non planifiés');
  });
  it('un sous-élément caché par le filtre compte toujours ; seul reste le parent : même période', () => {
    hidden = ['A-3', 'A-5'];
    const html = timeline([lot, first, second, bare, child]);
    expect(html).toContain('04/01/2027 → 15/01/2027');
    expect(html).toContain('12/01/2027 → 14/01/2027');
  });
  it('un jalon qui a des sous-éléments est une barre, pas un point', () => {
    const method = structuredClone(def) as MethodDefinition;
    method.objectTypes.find((t) => t.key === 'action')!.traits.push('milestone');
    const html = timeline([lot, first, second], method);
    expect(html.match(/is-milestone/g)).toHaveLength(2);
    expect(html).toContain('A-1 — Titre A-1 : 04/01/2027 → 15/01/2027');
  });
});

describe('Calendrier : le même parent aux mêmes jours', () => {
  it('pastille au 15/01, fin de ses sous-éléments ; rien au 29/01', () => {
    const html = calendar([lot, first, second]);
    expect(cell(html, '2027-01-15')).toContain('data-item-ref="A-1"');
    expect(cell(html, '2027-01-15')).toContain('depuis le 04/01/2027');
    expect(cell(html, '2027-01-29')).not.toContain('data-item-ref="A-1"');
  });
  it('un parent sans date propre est placé, plus compté « sans date », même si le filtre cache ses sous-éléments', () => {
    hidden = ['A-5'];
    const html = calendar([bare, child]);
    expect(cell(html, '2027-01-14')).toContain('data-item-ref="A-4"');
    expect(html).not.toContain('sans date');
  });
  it('la pastille d’un parent n’annonce pas de déplacement au clavier ; celle d’un sous-élément, si', () => {
    const html = calendar([lot, first, second]);
    expect(html.match(/calendar-chip /g)).toHaveLength(3);
    expect(html.match(/aria-keyshortcuts/g)).toHaveLength(2);
  });
  it('glisser ou Alt + flèche sur cette pastille dit pourquoi, et rien ne bouge ; les autres touches passent', () => {
    const say = vi.fn();
    const prevent = vi.fn();
    const props = fixedChipProps(say);
    props.onDragStart({ preventDefault: prevent } as never);
    props.onKeyDown({ key: 'ArrowRight', altKey: true, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault: prevent } as never);
    expect([say.mock.calls.length, prevent.mock.calls.length]).toEqual([2, 2]);
    props.onKeyDown({ key: 'Enter', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, preventDefault: prevent } as never);
    expect([say.mock.calls.length, prevent.mock.calls.length]).toEqual([2, 2]);
  });
  it('méthode dont le Calendrier ne montre pas les sous-éléments : la période est celle du Planning', () => {
    const hybrid = METHOD_LIBRARY.map((e) => e.definition).filter((m) => m.key === 'pret.hybride').at(-1)!;
    const typed = (typeKey: string, ref: string, start: string, end: string, parentId?: string): Item => {
      const roles = hybrid.objectTypes.find((t) => t.key === typeKey)!.roles!;
      return { ...action(ref, null, null, parentId ? { parentId } : {}), typeKey, state: null, fields: { [roles.start!]: start, [roles.due!]: end } } as unknown as Item;
    };
    expect(viewOf('calendar', hybrid).typeKeys).not.toContain('tache');
    const html = calendar([typed('iteration', 'IT-1', '2027-01-04', '2027-01-29'), typed('tache', 'TA-9', '2027-01-05', '2027-01-20', 'IT-1')], hybrid);
    expect(cell(html, '2027-01-20')).toContain('data-item-ref="IT-1"');
    expect(html).not.toContain('TA-9');
  });
});
