/**
 * Relecture du Planning, défaut 14 (UC-16) : une tâche qui n'a qu'un début était dite « sans date » par le Calendrier, alors que la Frise, le
 * Gantt et l'Équipe la montrent à son début. Février 2027 est montré.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { action, cell, context, def } from '../helpers/vues-planning';

vi.mock('../../src/renderer/api/hooks', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data: true, error: null, loading: false, failed: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/features/projects/views/use-project-calendars', () => ({ DAYS_UNREAD: '', useProjectCalendars: () => ({ calendars: null, failed: false }) }));
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _view: unknown, items: Item[]) => ({
    kept: items, hidden: 0, archived: 0, active: false, allowed: items, viewEmpties: (shown: (i: Item) => boolean) => !items.some(shown), frameProps: {}, labels: {}, barProps: {}, colors: { of: () => undefined, byId: new Map(), legend: [] },
  }),
}));
let mode = 'month';
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({ ...(await orig<object>()), useDisplay: () => [{ mode, anchor: '2027-02-10' }, () => undefined] }));
vi.mock('../../src/renderer/features/projects/views/FilterHidesAll', () => ({ ViewHidesAll: () => 'VUE VIDE' }));

const { CalendarView } = await import('../../src/renderer/features/projects/views/CalendarView');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 1, 10, 10, 0, 0));
  mode = 'month';
});
afterEach(() => vi.useRealTimers());

const view = def.views.find((v) => v.kind === 'calendar')!;
const render = (items: Item[]) => renderToStaticMarkup(createElement(CalendarView, { view, ctx: context(items) }));

describe('Calendrier : une tâche qui n’a qu’un début est à son début', () => {
  it('pastille au 3 février, dans le mois, la semaine et la liste ; aucune mention « sans date »', () => {
    const items = [action('A-1', '2027-02-03', null)];
    const month = render(items);
    expect(cell(month, '2027-02-03')).toContain('data-item-ref="A-1"');
    expect(month).not.toContain('sans date');
    expect(month).not.toContain('VUE VIDE');
    mode = 'list';
    expect(render(items)).toContain('data-item-ref="A-1"');
  });

  it('sans aucune date : comptée « sans date », comme avant ; une échéance seule reste à l’échéance', () => {
    const html = render([action('A-1', null, null), action('A-2', null, '2027-02-05')]);
    expect(html).toContain('1 élément sans date non affiché');
    expect(cell(html, '2027-02-05')).toContain('data-item-ref="A-2"');
  });

  it('deux dates inversées : la pastille reste à l’échéance, celle que le geste déplace', () => {
    const html = render([action('A-1', '2027-02-12', '2027-02-08')]);
    expect(cell(html, '2027-02-08')).toContain('calendar-chip');
    expect(cell(html, '2027-02-12')).not.toContain('data-item-ref');
  });

  it('son début ne se change pas d’ici (D-558) : la pastille le dit, sans annoncer de raccourci', () => {
    const chip = cell(render([action('A-1', '2027-02-03', null)]), '2027-02-03');
    expect(chip).not.toContain('aria-keyshortcuts');
    expect(cell(render([action('A-2', null, '2027-02-05')]), '2027-02-05')).toContain('aria-keyshortcuts');
  });
});
