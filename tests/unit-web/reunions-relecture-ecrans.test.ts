/**
 * Relecture des réunions, à l'écran (rendu statique) : même ordre et heure devant le titre partout (reunions-4), « À clore » dans
 * Portefeuille › Réunions (reunions-10).
 */
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GuestMeetingSummary, MeetingHours, MeetingSummary } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { simpleMethod } from '../../src/core/methods/builtin';
import { computeReminders } from '../../src/core/reminders/compute';
import type { MyWork, ProjectWork } from '../../src/renderer/features/my-work/data';

vi.useFakeTimers({ now: new Date('2026-12-24T13:14:00'), toFake: ['Date'] });
afterAll(() => void vi.useRealTimers());
(globalThis as unknown as { window: object }).window = { addEventListener: () => undefined, removeEventListener: () => undefined };

const Q = vi.hoisted(() => ({ data: {} as Record<string, unknown>, failing: [] as string[], pending: [] as string[] }));
vi.mock('../../src/renderer/api/hooks', async (orig) => ({
  ...(await orig<object>()),
  useQuery: (fn: () => Promise<unknown>) => {
    const src = fn.toString();
    const has = (m: string) => src.includes(m);
    const reload = () => undefined;
    if (Q.failing.some(has)) return { data: undefined, error: null, failed: true, loading: false, status: 'error', reload };
    if (Q.pending.some(has)) return { data: undefined, error: null, failed: false, loading: true, status: 'loading', reload };
    // La méthode au nom le plus long d'abord : `meetings.listInvited` contient `meetings.list`.
    const key = Object.keys(Q.data)
      .sort((a, b) => b.length - a.length)
      .find(has);
    return { data: key ? Q.data[key] : undefined, error: null, failed: false, loading: false, status: 'ready', reload };
  },
}));
vi.mock('../../src/renderer/shell/menu/usePreferences', () => ({
  usePrefs: () => ({ canSave: true, cannotSaveReason: null, dashboard: () => null, projectDashboard: () => null, hasOwnDashboard: () => false, save: async () => undefined, reset: async () => undefined }),
}));
vi.mock('../../src/renderer/api/client', async (orig) => ({ ...(await orig<object>()), call: () => Promise.resolve(null), onAppEvent: () => () => undefined }));
vi.mock('../../src/renderer/features/registry', async (orig) => ({ ...(await orig<object>()), cockpitCards: () => [], projectTabs: () => [] }));

const { ToastProvider } = await import('../../src/renderer/components/toast');
const { NavigationContext } = await import('../../src/renderer/shell/navigation');
const { AllMeetingsPage, meetingRows } = await import('../../src/renderer/features/meetings/AllMeetingsPage');
const { MyWorkPage } = await import('../../src/renderer/features/my-work/MyWorkPage');
const { weekOf } = await import('../../src/renderer/features/my-work/MyWorkWeek');
const { CockpitView } = await import('../../src/renderer/features/projects/CockpitView');
const { CalendarView } = await import('../../src/renderer/features/projects/views/CalendarView');
const { CalendarDayDialog } = await import('../../src/renderer/features/projects/views/CalendarDayDialog');
const { CalendarList } = await import('../../src/renderer/features/projects/views/CalendarParts');
const { ReminderPanel } = await import('../../src/renderer/features/reminders/ReminderCenter');

const TODAY = '2026-12-24';
const DEMAIN = '2026-12-25';
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const h = (start: string, end: string, timeZone = ZONE): MeetingHours => ({ start, end, timeZone });
const noop = () => undefined;

const item = (ref: string, date: string, title: string, over: object = {}): Item =>
  ({ id: ref, projectId: 'p', typeKey: 'reunion', ref, title, state: 'planifiee', fields: { date_reunion: date }, createdAt: '', rev: 1, deletedAt: null, phase: null, ...over }) as unknown as Item;
const summary = (ref: string, date: string | null, title: string, hours: MeetingHours | null = null, category = 'todo'): MeetingSummary =>
  ({ item: item(ref, date ?? '', title), meetingType: 'x', meetingTypeLabel: 'Réunion', date, category, agendaCount: 0, pendingProposals: 0, minutesVersion: null, hours }) as MeetingSummary;
const project = (id: string, name: string) => ({ id, name, code: null, status: 'active', counts: { total: 0, todo: 0, active: 0, done: 0, cancelled: 0, none: 0 } }) as never;

const text = (html: string) => html.split(/<[^>]+>/).join('').replace(/\s+/g, ' ');
const draw = (node: ReactElement) =>
  renderToStaticMarkup(createElement(ToastProvider, null, createElement(NavigationContext.Provider, { value: { route: { kind: 'my-work' }, navigate: noop } as never }, node)));
/** Titres dans l'ordre de l'écran. */
const order = (html: string, titles: string[]) => {
  const t = text(html);
  for (const x of titles) expect(t, x).toContain(x);
  return [...titles].sort((a, b) => t.indexOf(a) - t.indexOf(b));
};

beforeEach(() => {
  Q.data = {};
  Q.failing = [];
  Q.pending = [];
});

describe('Portefeuille › Réunions', () => {
  const rows = [
    { project: project('a', 'Site'), meeting: summary('R-3', DEMAIN, 'Atelier de 16 h', h('16:00', '17:00')) },
    { project: project('a', 'Site'), meeting: summary('R-4', DEMAIN, 'Atelier de 9 h', h('09:00', '10:00')) },
    { project: project('b', 'Paie'), meeting: summary('R-1', DEMAIN, 'Paie de 7 h', h('07:00', '08:00')) },
    { project: project('b', 'Paie'), meeting: summary('R-2', DEMAIN, 'Paie de 18 h', h('18:00', '19:00')) },
  ];
  const page = () => draw(createElement(AllMeetingsPage));

  it('ordre des heures entre tous les projets, heure visible avant le titre', () => {
    Q.data = { loadAllMeetings: { rows, failed: 0 }, 'projects.list': { rows, failed: 0 }, 'meetings.listInvited': [] };
    const html = page();
    expect(order(html, ['Atelier de 16 h', 'Atelier de 9 h', 'Paie de 7 h', 'Paie de 18 h'])).toEqual(['Paie de 7 h', 'Atelier de 9 h', 'Atelier de 16 h', 'Paie de 18 h']);
    expect(text(html)).toMatch(/25\/12\/2026, 09 h 00 – 10 h 00\s*R-4 Atelier de 9 h/);
  });

  it('« Passées » : la plus récente d’abord, heures comprises ; sans date à la fin de « Toutes »', () => {
    const past = [
      { project: project('a', 'Site'), meeting: summary('R-1', '2026-12-17', 'matin', h('09:00', '10:00')) },
      { project: project('a', 'Site'), meeting: summary('R-2', '2026-12-17', 'soir', h('18:00', '19:00')) },
      { project: project('a', 'Site'), meeting: summary('R-3', null, 'sans date') },
      { project: project('a', 'Site'), meeting: summary('R-4', '2026-12-18', 'lendemain') },
    ];
    const titles = (period: 'past' | 'all') => meetingRows(past, { period, query: '', today: TODAY }).map((r) => r.meeting.item.title);
    expect(titles('past')).toEqual(['lendemain', 'soir', 'matin']);
    expect(titles('all')).toEqual(['matin', 'soir', 'lendemain', 'sans date']);
  });

  it('reunions-10 : une réunion passée non tenue est « À clore », jamais « À venir »', () => {
    const past = (ref: string, date: string, category: string) => ({ project: project('a', 'Site'), meeting: summary(ref, date, `T ${ref}`, null, category) });
    const list = [
      past('R-1', '2026-12-17', 'todo'),
      past('R-2', '2026-12-17', 'active'),
      past('R-3', '2026-12-17', 'done'),
      past('R-4', '2026-12-17', 'cancelled'),
      past('R-5', TODAY, 'todo'),
      past('R-6', TODAY, 'active'),
    ];
    Q.data = { loadAllMeetings: { rows: list, failed: 0 }, 'projects.list': { rows: list, failed: 0 }, 'meetings.listInvited': [] };
    const html = draw(createElement(AllMeetingsPage, { initialPeriod: 'all' }));
    const state = (ref: string) =>
      text(
        html
          .slice(html.indexOf(`data-item-ref="${ref}"`))
          .split('</tr>')[0]!
          .split('<td>')[4]!,
      );
    expect(['R-1', 'R-2', 'R-3', 'R-4', 'R-5', 'R-6'].map(state)).toEqual(['À clore', 'À clore', 'Tenue', 'Annulée', 'À venir', 'En cours']);
  });

  it('copie d’une réunion passée où l’on est invité : « Passée », rien à clore ici', () => {
    const guest = (meetingId: string, date: string): GuestMeetingSummary =>
      ({ meetingId, title: meetingId, date, category: 'todo', projectName: 'Site', meetingTypeLabel: 'Réunion', minutesVersion: null, unreadable: false }) as unknown as GuestMeetingSummary;
    Q.data = { loadAllMeetings: { rows: [], failed: 0 }, 'projects.list': { rows: [], failed: 0 }, 'meetings.listInvited': [guest('ancienne', '2026-12-17'), guest('prochaine', DEMAIN)] };
    const html = text(page());
    expect(html).toMatch(/ancienne.*Passée.*prochaine.*À venir/);
    expect(html).not.toContain('À clore');
  });
});

describe('Mon travail', () => {
  const meetings = (p: string, ...m: MeetingSummary[]) =>
    ({ project: project(p, `Projet ${p}`), overdue: [], decisions: [], proposals: [], failed: [], week: [], open: [], upcoming: [], meetings: m }) as unknown as ProjectWork;
  const work: MyWork = {
    today: TODAY,
    weekEnd: '2026-12-30',
    projects: [
      meetings('a', summary('R-3', DEMAIN, 'Atelier de 16 h', h('16:00', '17:00')), summary('R-4', DEMAIN, 'Atelier de 9 h', h('09:00', '10:00'))),
      meetings('b', summary('R-1', DEMAIN, 'Paie de 7 h', h('07:00', '08:00')), summary('R-2', DEMAIN, 'Paie de 18 h', h('18:00', '19:00'))),
    ],
    activeCount: 2,
  } as unknown as MyWork;
  const attendu = ['Paie de 7 h', 'Atelier de 9 h', 'Atelier de 16 h', 'Paie de 18 h'];

  it('« Réunions de la semaine » : ordre des heures, heure devant le titre', () => {
    Q.data = { loadMyWork: work };
    const html = draw(createElement(MyWorkPage));
    const card = html.slice(html.indexOf('Réunions de la semaine'));
    expect(order(card, attendu)).toEqual(attendu);
    expect(text(card)).toMatch(/09 h 00 Projet a · R-4 Atelier de 9 h/);
  });

  it('les sept jours : même ordre', () => {
    const day = weekOf(work, { due: true, meetings: true }).find((d) => d.date === DEMAIN)!;
    expect(day.meetings.map(({ m }) => m.item.title)).toEqual(attendu);
  });
});

describe('projet : tableau de bord et calendrier', () => {
  const items = [item('R-3', DEMAIN, 'Atelier de 16 h'), item('R-4', DEMAIN, 'Atelier de 9 h'), item('R-5', DEMAIN, 'Journée')];
  const hours = { 'R-3': h('16:00', '17:00'), 'R-4': h('09:00', '10:00') };
  const ctx = (list: Item[]) =>
    ({
      project: { ...(project('p', 'Projet') as object), rev: 1, methodKey: simpleMethod.key, methodVersion: simpleMethod.version, fields: {} },
      method: { key: simpleMethod.key, version: simpleMethod.version, name: simpleMethod.name, definition: simpleMethod },
      items: list,
      moduleData: {},
      openItem: noop,
      showView: noop,
      showTab: noop,
      createItem: noop,
    }) as never;
  const nextCard = (list: Item[]) => {
    const page = draw(createElement(CockpitView, { ctx: ctx(list) }));
    const at = page.indexOf('data-cockpit="prochaine-reunion"');
    return at < 0 ? null : text(page.slice(at, page.indexOf('</section>', at)).replace(/^[^>]*>/, ''));
  };

  it('tableau de bord : la réunion de 9 h, avec son heure', () => {
    Q.data = { 'meetings.hours': hours };
    const card = nextCard(items.slice(0, 2));
    expect(card).toMatch(/09 h 00 R-4 Atelier de 9 h/);
    expect(card).not.toContain('Atelier de 16 h');
  });

  it('tableau de bord : une réunion du jour déjà finie laisse la place à la suivante', () => {
    Q.data = { 'meetings.hours': { ...hours, 'R-1': h('08:00', '08:30') } };
    expect(nextCard([item('R-1', TODAY, 'Point du matin'), ...items.slice(0, 2)])).toContain('Atelier de 9 h');
    expect(nextCard([item('R-1', TODAY, 'Point du matin')])).toContain('Aucune réunion à venir');
  });

  it('heures non lues : la page reste, avec la réunion au jour près ; en cours de lecture, aucune n’est annoncée', () => {
    Q.failing = ['meetings.hours'];
    expect(nextCard(items.slice(0, 2))).toContain('Atelier de 16 h');
    Q.failing = [];
    Q.pending = ['meetings.hours'];
    expect(nextCard(items.slice(0, 2))).toContain('Chargement…');
    expect(nextCard(items.slice(0, 2))).not.toContain('Atelier');
  });

  it('calendrier : la journée entière, puis les heures dans l’ordre, écrites devant le titre', () => {
    Q.data = { 'meetings.hours': hours };
    const view = simpleMethod.views.find((v) => v.kind === 'calendar')!;
    const html = draw(createElement(CalendarView, { view: { ...view, typeKeys: [...new Set([...view.typeKeys, 'reunion'])] }, ctx: ctx(items) }));
    const cell = html.slice(html.indexOf(`data-date="${DEMAIN}"`)).split('</td>')[0]!;
    expect(order(cell, ['Atelier de 16 h', 'Atelier de 9 h', 'Journée'])).toEqual(['Journée', 'Atelier de 9 h', 'Atelier de 16 h']);
    expect(text(cell)).toMatch(/09 h 00 R-4 Atelier de 9 h/);
  });

  it('calendrier : l’heure aussi dans la liste du mois et dans la fenêtre du jour', () => {
    const map = new Map(Object.entries(hours));
    const common = { defOf: () => simpleMethod, late: new Set<string>(), blocked: new Map<string, string>(), hours: map };
    const list = draw(
      createElement(CalendarList, { ...common, days: [{ iso: DEMAIN, mark: undefined, entries: [{ item: items[1]!, start: DEMAIN, end: DEMAIN, person: null }] }], today: TODAY, onOpen: noop }),
    );
    expect(text(list)).toContain('09 h 00 Atelier de 9 h');
    const dialog = draw(createElement(CalendarDayDialog, { ...common, iso: DEMAIN, items, onClose: noop, onOpenItem: noop }));
    expect(text(dialog)).toContain('09 h 00 R-4 Atelier de 9 h');
  });
});

describe('Rappels du jour', () => {
  it('l’heure est devant le titre, avec son fuseau s’il n’est pas celui du poste', () => {
    const zone = ZONE === 'America/New_York' ? 'Europe/Paris' : 'America/New_York';
    const meetingHours = new Map([
      ['R-1', h('18:00', '19:00')],
      ['R-2', h('07:00', '08:00')],
      ['R-3', h('19:00', '20:00', zone)],
    ]);
    const reminders = computeReminders(
      [{ id: 'p', name: 'Projet', definition: simpleMethod, items: [item('R-1', TODAY, 'Soir'), item('R-2', TODAY, 'Matin'), item('R-3', TODAY, 'Loin')], meetingHours }],
      TODAY,
      null,
    );
    const html = draw(
      createElement(ReminderPanel, {
        reminders,
        today: TODAY,
        settings: { available: false, enabled: true, frequency: 'daily', hour: 9, background: false, taskHours: false },
        skipped: { failed: 0, phases: 0 },
        onOpen: noop,
        onSettings: noop,
        settingsError: null,
      }),
    );
    expect(order(html, ['Soir', 'Matin', 'Loin'])).toEqual(['Matin', 'Soir', 'Loin']);
    expect(text(html)).toMatch(/07 h 00 R-2\s*Matin/);
    // L'heure d'ici suit, et le fuseau se lit au survol (D-1256).
    expect(text(html)).toMatch(/19 h 00 \(\d\d h \d\d ici[^)]*\) R-3/);
    expect(html).toContain(`(fuseau ${zone}), soit `);
  });
});
