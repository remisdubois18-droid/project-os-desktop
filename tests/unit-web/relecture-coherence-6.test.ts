/**
 * Relecture, défauts coherence-6 et G-planning-11 (UC-16) : une tâche annulée était dessinée en vert dans l'Équipe, et annoncée « terminé » ; au
 * Calendrier, sa barre de plusieurs jours était verte aussi. Janvier 2027 est montré.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { action, cell, context, def } from '../helpers/vues-planning';

vi.mock('../../src/renderer/api/hooks', async (orig) => ({ ...(await orig<object>()), useQuery: () => ({ data: null, error: null, loading: false, failed: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/features/projects/views/use-project-calendars', () => ({ DAYS_UNREAD: '', useProjectCalendars: () => ({ calendars: null, failed: false }) }));
vi.mock('../../src/renderer/features/projects/views/KanbanFilterBar', () => ({ KanbanFilterBar: () => null }));
vi.mock('../../src/renderer/features/projects/views/export-scope-publisher', () => ({ ExportScopePublisher: () => null }));
vi.mock('../../src/renderer/features/projects/views/KanbanArchivePanel', () => ({ ArchiveMention: () => null }));
vi.mock('../../src/renderer/features/projects/views/use-shared-filter', () => ({
  useViewFilter: (_ctx: unknown, _view: unknown, items: Item[]) => ({ kept: items, unarchived: items, hidden: 0, archived: 0, active: false, allowed: items, viewEmpties: () => false, frameProps: {}, labels: {}, barProps: {}, colors: { of: () => undefined, byId: new Map(), legend: [] } }),
}));
vi.mock('../../src/renderer/features/projects/views/view-display-memory', async (orig) => ({
  ...(await orig<object>()),
  useDisplay: (name: string) => [name === 'team' ? { weeks: 4, anchor: '2027-01-04', others: false, everyone: false } : { mode: 'month', anchor: '2027-01-10' }, () => undefined],
}));

const { CalendarView } = await import('../../src/renderer/features/projects/views/CalendarView');
const { TeamView } = await import('../../src/renderer/features/projects/views/TeamView');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2027, 0, 20, 10, 0, 0));
});
afterEach(() => vi.useRealTimers());

const viewOf = (kind: string, method = def) => method.views.find((v) => v.kind === kind)!;
const render = (View: typeof TeamView, kind: string, items: Item[], method = def) =>
  renderToStaticMarkup(createElement(View, { view: viewOf(kind, method), ctx: context(items, method) })).replace(/<!-- -->/g, '');
const of = (ref: string, state: string) => {
  const item = action(ref, '2027-01-05', '2027-01-07', { state });
  return { ...item, fields: { ...item.fields, responsable: 'Camille Martin' } } as Item;
};
/** Balise ouvrante de la barre d'une tâche dans l'Équipe. */
const bar = (html: string, ref: string) => html.split('<button').find((b) => b.includes('team-bar') && b.includes(`data-item-ref="${ref}"`))!.split('>')[0]!;

describe('Équipe', () => {
  it('une tâche annulée porte le nom de son statut et son propre dessin ; une tâche terminée garde le sien', () => {
    const html = render(TeamView, 'timeline', [of('A-7', 'annulee'), of('A-8', 'terminee')]);
    expect(bar(html, 'A-7')).toContain('aria-label="A-7 Titre A-7, Camille Martin, du 05/01/2027 au 07/01/2027, Annulée"');
    expect(bar(html, 'A-7')).toMatch(/class="team-bar is-cancelled"/);
    expect(bar(html, 'A-8')).toContain('au 07/01/2027, Terminée"');
    expect(bar(html, 'A-8')).toMatch(/class="team-bar is-closed"/);
    expect(html).not.toContain('terminé"');
  });
  it('le nom vient de la méthode du projet, pas d’un mot écrit dans l’application', () => {
    const method = structuredClone(def) as MethodDefinition;
    method.workflows.find((w) => w.key === 'action')!.states.find((s) => s.key === 'annulee')!.label = 'Sans suite';
    expect(bar(render(TeamView, 'timeline', [of('A-7', 'annulee')], method), 'A-7')).toContain(', Sans suite"');
  });
  it('annulée ou terminée, elle ne prend aucun jour ; ouverte et passée, elle reste « en retard »', () => {
    expect(render(TeamView, 'timeline', [of('A-7', 'annulee'), of('A-8', 'terminee')])).toContain('<small>Libre</small>');
    const late = render(TeamView, 'timeline', [of('A-9', 'en_cours')]);
    expect(late).toContain('<small>3 j pris sur 20</small>');
    expect(bar(late, 'A-9')).toContain(', en retard"');
  });
});

describe('Calendrier : la barre d’avant l’échéance', () => {
  const tail = (state: string) => /class="(calendar-tail(?!-line)[^"]*)"/.exec(cell(render(CalendarView, 'calendar', [of('A-7', state)]), '2027-01-05'))![1];
  it('annulée : son propre dessin, pas celui de « Terminée »', () => {
    expect(tail('annulee')).toBe('calendar-tail is-first is-cancelled');
    expect(tail('terminee')).toBe('calendar-tail is-first is-closed');
    expect(tail('en_cours')).toBe('calendar-tail is-first');
  });
});
