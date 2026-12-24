/**
 * Relecture du Planning, défaut 9 (D-555, D-558) : le Calendrier et l'Équipe préviennent comme le Gantt quand un geste dépasse une date imposée, et
 * l'Équipe ne dit plus « Dans le calendrier… ». Le vrai crochet des deux vues est joué ; les jours, les liens et l'écriture sont donnés.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../src/core/contracts/entities';
import { createWorkCalendar } from '../../src/core/domain/workdays';
import { simpleMethod } from '../../src/core/methods/builtin/simple';
import type { CalendarMove } from '../../src/renderer/features/projects/calendar-move/use-calendar-move';
import { find, keyEvent, renderWith, type FakeHooks, type ReactNode } from '../fixtures/tableau-blanc/crochets';

const { fake, written } = await vi.hoisted(async () => ({ fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks, written: [] as Record<string, unknown>[] }));
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K) => ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[name] as (...a: unknown[]) => unknown)(...args))) as never;
  const useCallback = (fn: unknown, deps: readonly unknown[]) => (fake.on ? fake.useMemo(() => fn, deps) : real.useCallback(fn as never, deps));
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect'), useCallback };
});
vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<object>()),
  call: async (_method: string, p: { id: string; rev: number; fields: Record<string, unknown> }) => {
    written.push(p.fields);
    const item = items.find((i) => i.id === p.id)!;
    return { ...item, rev: p.rev + 1, fields: { ...item.fields, ...p.fields } };
  },
}));
/** Lundi à vendredi. */
const team = { calendar: createWorkCalendar({ weekdays: [1, 2, 3, 4, 5] }), origin: 'default' };
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (read: () => unknown) => {
    const source = String(read);
    return { data: source.includes('loadTeamCalendar') ? team : source.includes('loadDueDays') ? { of: null } : links, error: null, failed: false, loading: false };
  },
}));
const { useCalendarMove } = await import('../../src/renderer/features/projects/calendar-move/use-calendar-move');
const { TEAM_HINT } = await import('../../src/renderer/features/projects/views/team-messages');

const action = (id: string, ref: string, debut: string, echeance: string, more: object = {}): Item =>
  ({ id, projectId: 'p1', typeKey: 'action', ref, title: ref, state: 'a_faire', rev: 1, deletedAt: null, fields: { debut, echeance, responsable: 'Zoé Lambert' }, ...more }) as unknown as Item;
const until = (date: string) => ({ constraintType: 'fnlt', constraintDate: date });
let items: Item[] = [];
let links: object[] = [];

/** Joue un geste, puis rend la phrase dite sous la vue. `hint` : consigne de l'Équipe, absente pour le Calendrier. */
async function said(gesture: (move: CalendarMove) => void, hint?: string): Promise<string> {
  const ctx = { project: { id: 'p1', status: 'active' }, method: { definition: simpleMethod }, items } as never;
  const play = (): CalendarMove => renderWith(fake, (() => useCalendarMove(ctx, ['action'], hint)) as unknown as (p: object) => ReactNode, {}) as unknown as CalendarMove;
  gesture(play());
  await new Promise((done) => setTimeout(done));
  return find(play().bar, 'data-testid', 'calendar-move-announce').props.children as string;
}
const nextDay = (id: string) => (move: CalendarMove) => move.place(id, 1, false);

beforeEach(() => {
  fake.reset();
  written.length = 0;
  links = [];
});

describe('planning-9 : date imposée dépassée par un geste', () => {
  const WARNING = 'Attention : A-1 ne tient plus sa contrainte (Finir au plus tard le 06/01/2027).';
  it('Équipe : barre déplacée d’un jour, la phrase du Gantt est dite', async () => {
    items = [action('a', 'A-1', '2027-01-04', '2027-01-06', until('2027-01-06'))];
    expect(await said(nextDay('a'), TEAM_HINT)).toContain(WARNING);
    expect(written).toEqual([{ debut: '2027-01-05', echeance: '2027-01-07' }]);
  });
  it('Calendrier : pastille déplacée au clavier ou déposée, la même phrase', async () => {
    items = [action('a', 'A-1', '2027-01-04', '2027-01-06', until('2027-01-06'))];
    expect(await said((move) => move.chipProps(items[0]!).onKeyDown(keyEvent('ArrowRight', { alt: true }) as never))).toContain(WARNING);
    fake.reset();
    const drop = { preventDefault: () => undefined, currentTarget: { removeAttribute: () => undefined }, dataTransfer: { getData: () => 'a' } };
    expect(await said((move) => move.cellProps('2027-01-11').onDrop(drop as never))).toContain(WARNING);
  });
  it('contrainte tenue, ou aucune : rien de plus', async () => {
    items = [action('a', 'A-1', '2027-01-04', '2027-01-06', until('2027-01-08')), action('b', 'A-2', '2027-01-04', '2027-01-06')];
    expect(await said(nextDay('a'), TEAM_HINT)).not.toContain('contrainte');
    expect(await said(nextDay('b'), TEAM_HINT)).not.toContain('contrainte');
  });
  it('« ne pas commencer avant » : c’est le début gardé avec la durée qui est jugé', async () => {
    items = [action('a', 'A-1', '2027-01-05', '2027-01-07', { constraintType: 'snet', constraintDate: '2027-01-05' })];
    expect(await said((move) => move.place('a', -1, false), TEAM_HINT)).toContain('A-1 ne tient plus sa contrainte (Ne pas commencer avant le 05/01/2027).');
  });
  it('un parent suit ses sous-éléments : sa contrainte n’agit plus, rien n’est dit', async () => {
    items = [action('a', 'A-1', '2027-01-04', '2027-01-06', until('2027-01-06')), action('b', 'A-2', '2027-01-04', '2027-01-05', { parentId: 'a' })];
    expect(await said(nextDay('a'), TEAM_HINT)).not.toContain('contrainte');
  });
  it('Équipe : les suivantes à repousser sont dites sans parler du calendrier', async () => {
    items = [action('a', 'A-1', '2027-01-04', '2027-01-06'), action('b', 'A-2', '2027-01-07', '2027-01-08')];
    links = [{ id: 'l', projectId: 'p1', kind: 'depends_on', fromId: 'b', toId: 'a' }];
    const text = await said(nextDay('a'), TEAM_HINT);
    expect(text).toContain('1 suivante ne respecte plus son lien : A-2. Les éléments qui en dépendent ne bougent pas seuls : le bouton les repousse.');
    expect(text).not.toMatch(/dans le calendrier/i);
  });
});
