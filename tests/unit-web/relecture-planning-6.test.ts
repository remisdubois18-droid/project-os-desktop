/**
 * Relecture du Planning, défaut 6 (UC-16) : l'affichage « Liste » du Calendrier taisait une tâche en cours tout le mois mais qui finit après,
 * alors que l'affichage « Mois » la dessine. Février 2027 est montré ; dates écrites à la main.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { action, context, def } from '../helpers/vues-planning';
import { withoutTags } from '../helpers/texte-html';

vi.mock('../../src/renderer/api/hooks', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data: true, error: null, loading: false, failed: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/features/projects/views/use-project-calendars', () => ({ DAYS_UNREAD: '', useProjectCalendars: () => ({ calendars: null, failed: false }) }));
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _view: unknown, items: Item[]) => ({ kept: items, hidden: 0, archived: 0, active: false, allowed: items, viewEmpties: () => false, frameProps: {}, labels: {}, barProps: {}, colors: { of: () => undefined, byId: new Map(), legend: [] } }),
}));
let display = { mode: 'list', anchor: '2027-02-10' };
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({ ...(await orig<object>()), useDisplay: () => [display, () => undefined] }));

const { CalendarView } = await import('../../src/renderer/features/projects/views/CalendarView');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 1, 10, 10, 0, 0));
  display = { mode: 'list', anchor: '2027-02-10' };
});
afterEach(() => vi.useRealTimers());

const view = def.views.find((v) => v.kind === 'calendar')!;
const render = (items: Item[]) => renderToStaticMarkup(createElement(CalendarView, { view, ctx: context(items) }));
/** Références montrées par la liste, dans l'ordre. */
const refs = (html: string) => [...html.matchAll(/data-item-ref="([^"]+)"/g)].map((m) => m[1]);
/** Texte d'une ligne de la liste. */
const line = (html: string, ref: string) => withoutTags('<' + html.split(`data-item-ref="${ref}"`)[1]!.split('</li>')[0]!);

describe('Calendrier, « Liste » : tout ce que « Mois » dessine sur le mois', () => {
  it('une tâche du 15/01 au 10/03 figure en février, avec sa période', () => {
    const html = render([action('A-1', '2027-01-15', '2027-03-10')]);
    expect(refs(html)).toEqual(['A-1']);
    expect(line(html, 'A-1')).toContain('du 15/01/2027 au 10/03/2027');
    expect(html).toContain('En cours, fin après février 2027');
    expect(html).not.toContain('Rien à cette date ce mois-ci.');
  });

  it('avant les jours du mois, la fin la plus proche d’abord ; une tâche qui commence le dernier jour y est, celles d’avant et d’après non', () => {
    const html = render([
      action('A-1', '2027-02-03', '2027-02-12'),
      action('A-2', '2027-02-28', '2027-03-20'),
      action('A-3', '2027-01-15', '2027-03-10'),
      action('A-4', '2027-01-04', '2027-01-29'),
      action('A-5', '2027-03-01', '2027-03-05'),
      action('A-6', '2027-01-20', '2027-02-28'),
    ]);
    expect(refs(html)).toEqual(['A-3', 'A-2', 'A-1', 'A-6']);
    expect(html.match(/En cours, fin après/g)).toHaveLength(1);
    expect(line(html, 'A-6')).toContain('depuis le 20/01/2027');
  });

  it('sans tâche qui dépasse le mois : pas de groupe ; mois vide : la phrase', () => {
    expect(render([action('A-1', '2027-02-03', '2027-02-12')])).not.toContain('fin après');
    expect(render([action('A-1', '2027-03-01', '2027-03-05')])).toContain('Rien à cette date ce mois-ci.');
  });

  it('un mois passé : le retard se compte depuis l’échéance de la tâche', () => {
    display = { mode: 'list', anchor: '2027-01-10' };
    const html = render([action('A-1', '2027-01-15', '2027-02-04')]);
    expect(line(html, 'A-1')).toContain('6 jours de retard');
  });
});
