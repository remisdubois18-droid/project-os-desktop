/**
 * D-602 — bouton et panneau « Rappels », fenêtre « Choisir la date et l'heure… » : le nombre attend les deux lectures, une ligne dit le nom du
 * projet une seule fois, une saisie ne se perd pas sans question. Composants réels joués par les crochets simulés (ni jsdom ni happy-dom).
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PersonalReminder } from '../../src/core/contracts/api/reminders';
import { computeCaseReminders } from '../../src/core/reminders/board-cards';
import type { ReminderLine, Reminders } from '../../src/core/reminders/compute';
import { elements, find, flush, renderWith, type FakeHooks, type ReactElement } from '../fixtures/tableau-blanc/crochets';

const { fake, world } = await vi.hoisted(async () => ({
  fake: (await import('../fixtures/tableau-blanc/crochets')).makeFakeHooks() as FakeHooks,
  world: { projects: (): Promise<unknown> => Promise.reject(new Error('non réglé')), personal: {} as unknown, clashes: { data: [] as unknown[] | undefined, failed: false } },
}));
vi.mock('react', async (orig) => {
  const real = await orig<typeof import('react')>();
  const either = <K extends 'useState' | 'useRef' | 'useMemo' | 'useEffect'>(name: K) => ((...args: unknown[]) => (fake.on ? (fake[name] as (...a: unknown[]) => unknown)(...args) : (real[name] as (...a: unknown[]) => unknown)(...args))) as never;
  return { ...real, useState: either('useState'), useRef: either('useRef'), useMemo: either('useMemo'), useEffect: either('useEffect'), useId: () => 'id' };
});
vi.mock('../../src/renderer/api/client', async () => ({ call: async () => Promise.reject(new Error('non lu')), onAppEvent: () => () => undefined, toApiError: (e: unknown) => e }));
vi.mock('../../src/renderer/shell/navigation', async (orig) => ({ ...(await orig<object>()), useNavigation: () => ({ navigate: () => undefined }) }));
vi.mock('../../src/renderer/components/toast', async (orig) => ({ ...(await orig<object>()), useToast: () => ({}) }));
// Les étapes de déroulé du jour (D-819) ont leurs propres essais.
vi.mock('../../src/renderer/components/runsheet-steps', async (orig) => ({ ...(await orig<object>()), useRunsheetSteps: () => ({ mine: [], all: [], today: '2026-12-24', failed: false }) }));
vi.mock('../../src/renderer/features/reminders/data', async (orig) => ({ ...(await orig<object>()), loadRemindersShared: () => world.projects() }));
vi.mock('../../src/renderer/features/reminders/PersonalSection', async (orig) => ({ ...(await orig<object>()), useDueReminders: () => world.personal }));
vi.mock('../../src/renderer/features/reminders/BookingClashes', async (orig) => ({ ...(await orig<object>()), useBookingClashes: () => world.clashes }));
// Les fiches de fournisseurs changées (D-1207) ont leurs propres essais.
vi.mock('../../src/renderer/features/reminders/SupplierChanges', async (orig) => ({ ...(await orig<object>()), useSupplierChanges: () => ({ data: { changes: [], to: '' }, error: null, loading: false, reload: () => undefined }) }));
// Les jours de travail changés par un collègue (D-1482) ont les leurs.
vi.mock('../../src/renderer/api/workcal', async (orig) => ({ ...(await orig<object>()), useWorkdaysNews: () => ({ data: { news: [], to: '' }, error: null, loading: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/features/reminders/ConnectionChanges', async (orig) => ({ ...(await orig<object>()), useConnectionChanges: () => ({ data: [], error: null, loading: false, reload: () => undefined }) }));
vi.mock('../../src/renderer/features/reminders/AutoStops', async (orig) => ({ ...(await orig<object>()), useAutoStops: () => ({ stopped: [], unsure: [] }) }));
// Les rapports non déposés (D-1545) ont leurs propres essais.
vi.mock('../../src/renderer/features/reminders/MissedDeposits', async (orig) => ({ ...(await orig<object>()), useMissedDeposits: () => [] }));

const { ReminderCenter, ReminderPanel } = await import('../../src/renderer/features/reminders/ReminderCenter');
const { PersonalSection } = await import('../../src/renderer/features/reminders/PersonalSection');
const { WhenDialog } = await import('../../src/renderer/features/reminders/RemindMe');
const { ConfirmClose, Modal } = await import('../../src/renderer/components/ui');
const { arrivedText } = await import('../../src/renderer/features/reminders/personal-model');

const reminder = (over: Partial<PersonalReminder> = {}): PersonalReminder => ({
  id: 'r1', itemId: 'i1', projectId: 'p1', projectName: 'Refonte', title: 'Relire le devis', ref: 'A-1', note: '', when: { kind: 'at', at: '2026-12-24T08:00:00.000Z' }, at: '2026-12-24T08:00:00.000Z', notified: true, rev: 1, ...over,
});
const line = (over: Partial<ReminderLine> = {}): ReminderLine => ({ group: 'overdue', projectId: 'p1', projectName: 'Refonte', itemId: 'i1', ref: 'A-1', title: 'Relire le devis', date: '2026-12-20', days: -4, phaseKey: null, ...over });
const COUNTS = { overdue: 0, milestones: 0, meetings: 0, soon: 0, decisions: 0, modules: 0 };
const reminders = (lines: ReminderLine[]): Reminders => ({ groups: [{ key: 'overdue', lines }], counts: { ...COUNTS, overdue: lines.length }, total: lines.length });
const load = (lines: ReminderLine[]) => ({ today: '2026-12-24', reminders: reminders(lines), skipped: { failed: 0, phases: 0 }, boardProjects: [], caseProjects: [], visas: [] });
const read = (due: PersonalReminder[] | null, failed = false) => ({ list: due ?? [], due: due ?? [], now: '', read: { data: due ?? undefined, failed } });

beforeEach(() => {
  fake.reset();
  vi.useRealTimers();
});

describe('nombre du bouton « Rappels »', () => {
  const button = (): ReactElement => find(renderWith(fake, ReminderCenter as (p: object) => unknown, {}), 'data-testid', 'reminders-button');
  const seen = () => {
    const parts = elements(button());
    return { count: parts.find((e) => e.props.className === 'reminders-count')?.props.children ?? null, name: parts.find((e) => e.props.className === 'sr-only')?.props.children };
  };
  const settle = async () => {
    flush(fake);
    await new Promise((r) => setTimeout(r, 0));
  };

  it('attend la fin des deux lectures', async () => {
    let finish: (v: unknown) => void = () => undefined;
    world.projects = () => new Promise((r) => (finish = r));
    world.personal = read([reminder()]);
    expect(seen()).toEqual({ count: null, name: ' du jour' });
    await settle();
    expect(seen().count).toBeNull();
    finish(load([line(), line({ itemId: 'i2' })]));
    await settle();
    expect(seen()).toEqual({ count: 3, name: ' du jour : 3' });
    // Les réservations en conflit (D-822) comptent aussi.
    world.clashes = { data: [{}, {}], failed: false };
    expect(seen().count).toBe(5);
    world.clashes = { data: [], failed: false };
    world.personal = read(null);
    expect(seen().count).toBeNull();
  });

  it('panneau ouvert avant la fin : « Chargement… », ni phrase du nombre ni « Rien à signaler »', async () => {
    world.projects = () => Promise.resolve(load([]));
    world.personal = read(null);
    (button().props.onClick as () => void)();
    await settle();
    const panel = () => elements(renderWith(fake, ReminderCenter as (p: object) => unknown, {})).find((e) => e.type === ReminderPanel);
    expect(panel()).toBeUndefined();
    world.personal = read(null, true);
    expect(panel()!.props.personalUnread).toBe(true);
    world.personal = read([]);
    expect(panel()!.props.personalUnread).toBe(false);
  });

  it('une lecture en échec ne cache pas l’autre ; les deux en échec : aucun nombre', async () => {
    world.projects = () => Promise.reject(new Error('illisible'));
    world.personal = read([reminder()]);
    button();
    await settle();
    expect(seen().count).toBe(1);
    world.personal = read(null, true);
    expect(seen().count).toBeNull();
    fake.reset();
    world.projects = () => Promise.resolve(load([line()]));
    button();
    await settle();
    expect(seen().count).toBe(1);
  });
});

it('rappels de la personne non lus : le panneau ne dit pas « Rien à signaler »', () => {
  const html = (personalUnread: boolean) =>
    renderToStaticMarkup(createElement(ReminderPanel, { reminders: reminders([]), today: '2026-12-24', settings: { available: true, enabled: true, frequency: 'daily' as const, hour: 9, background: false, taskHours: false }, skipped: { failed: 0, phases: 0 }, onOpen: () => undefined, onSettings: () => undefined, settingsError: null, personalUnread }));
  expect(html(true)).not.toContain('Rien à signaler');
  expect(html(false)).toContain('Rien à signaler');
});

describe('une ligne dit le nom du projet une seule fois', () => {
  const times = (html: string) => html.split('Refonte').length - 1;
  const panel = (code?: string) =>
    renderToStaticMarkup(
      createElement(ReminderPanel, {
        reminders: reminders([line(code ? { projectCode: code } : {})]), today: '2026-12-24', settings: { available: true, enabled: true, frequency: 'daily' as const, hour: 9, background: false, taskHours: false }, skipped: { failed: 0, phases: 0 },
        onOpen: () => undefined, onSettings: () => undefined, settingsError: null,
        board: { groups: [{ key: 'overdue', lines: [line()] }, { key: 'soon', lines: [] }], counts: { overdue: 1, soon: 0 }, total: 1, skippedDone: 0 },
        cases: computeCaseReminders([{ id: 'p1', name: 'Refonte', cards: [{ id: 'c1', ref: 'C-1', title: 'Payer', dues: ['2026-11-01'] }] }], '2026-12-24'),
      }),
    );
  it('rappels du projet, cartes du tableau et cases : sans code, la référence seule ; avec un code, le code', () => {
    expect(times(panel())).toBe(3);
    expect(panel()).toContain('<span class="ref">C-1</span>');
    expect(panel('REF')).toContain('<span class="ref">REF\u00a0·\u00a0A-1</span>');
  });
  it('rappels de la personne', () => {
    const html = renderToStaticMarkup(createElement(PersonalSection, { reminders: read([reminder()]) as never, onOpen: () => undefined }));
    expect(times(html)).toBe(1);
  });
});

describe('« Choisir la date et l’heure… » : une saisie ne se perd pas sans question', () => {
  const closed = vi.fn();
  const render = () => renderWith(fake, WhenDialog as (p: object) => unknown, { title: 'Me le rappeler', note: 'Appeler', noteRequired: false, onClose: closed, onSave: async () => null });
  const asked = () => elements(render()).find((e) => e.type === ConfirmClose);
  const escape = () => (elements(render()).find((e) => e.type === Modal)!.props.onClose as () => void)();
  const type = (id: string, value: string) => (find(render(), 'id', id).props.onChange as (e: unknown) => void)({ target: { value } });
  beforeEach(() => closed.mockClear());

  it('rien n’a changé : la fenêtre se ferme, même si l’heure tourne', () => {
    vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z') });
    render();
    vi.setSystemTime(new Date('2026-12-24T10:07:00Z'));
    escape();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it.each([['la note', 'id-note', 'Appeler avant midi'], ['la date', 'id-day', '2099-01-02'], ['l’heure', 'id-time', '03:21']])('%s a changé : la question est posée, puis « Continuer » ou « Abandonner »', (_what, id, value) => {
    render();
    type(id, value);
    escape();
    expect(closed).not.toHaveBeenCalled();
    (asked()!.props.onContinue as () => void)();
    expect(asked()).toBeUndefined();
    expect(find(render(), 'id', id).props.value).toBe(value);
    escape();
    (asked()!.props.onDiscard as () => void)();
    expect(closed).toHaveBeenCalledTimes(1);
  });
});

describe('message à l’écran', () => {
  it('ne dit pas « demandés » : un automatisme a pu les poser', () => {
    expect(arrivedText([reminder(), reminder({ id: 'r2' })])).toBe('2 rappels pour maintenant');
    expect(arrivedText([reminder()])).toBe('Rappel : Relire le devis');
  });
});
