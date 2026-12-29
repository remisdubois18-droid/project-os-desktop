/** D-1130 : ce que la page de la journée reprend, et ce qu'elle écarte. */
import { describe, expect, it } from 'vitest';
import { dayPageSchema, type MyDay } from '../../src/core/contracts/api/myday';
import { dayPageOf, type MeetingMore } from '../../src/renderer/features/my-work/carry-day';
import type { MyWork } from '../../src/renderer/features/my-work/data';

const TODAY = '2026-12-29';
const due = (id: string, date: string, title = id) => ({ id, ref: id.toUpperCase(), title, date });
const meeting = (id: string, date: string) => ({ item: { id, ref: id.toUpperCase(), title: `Réunion ${id}` }, date, hours: { start: '14:00', end: '15:00', timeZone: 'Europe/Paris' } });
const work = {
  today: TODAY,
  weekEnd: '2027-01-04',
  activeCount: 1,
  daysOff: ['2027-01-01'],
  projects: [{ project: { id: 'p', name: 'Alpha', code: 'AL' }, def: null, overdue: [due('r1', '2026-12-20')], blocked: [], week: [due('d1', TODAY, 'Sans\u0000signe \ud800 caché'), due('d2', '2026-12-31')], meetings: [meeting('m1', TODAY), meeting('m2', '2026-12-30')] }],
} as unknown as MyWork;
const task = (id: string, over: object = {}) => ({ id, title: id, dueOn: null, high: false, minutes: 30, repeat: null, doneAt: null, ...over });
const day = {
  entries: [{ kind: 'own', id: 't1', day: TODAY, minutes: 30 }, { kind: 'own', id: 't2', day: TODAY, minutes: null }],
  tasks: [task('t1'), task('t2', { doneAt: '2026-12-29T08:00:00.000Z' })],
  timer: null,
  follows: [],
} as unknown as MyDay;
const more = new Map<string, MeetingMore>([['m1', { place: 'Horizon', link: 'http://exemple.test', agenda: ['Budget'] }], ['m2', { place: '', link: 'https://exemple.test/salon', agenda: [] }]]);

describe('page de la journée', () => {
  it('aujourd’hui : plan, échéances du jour, réunions et retards, sans ce qui est fait', () => {
    const page = dayPageOf(work, work, day, false, more);
    expect(dayPageSchema.safeParse(page).success).toBe(true);
    expect(page.days).toHaveLength(1);
    expect(page.days[0]!.tasks.map((t) => t.title)).toEqual(['t1', 'Sans signe   caché']);
    expect(page.days[0]!.tasks[1]!.notes).toBe('Alpha · à rendre aujourd’hui');
    // Une adresse qui n'est pas https ne part pas.
    expect(page.days[0]!.meetings).toMatchObject([{ title: 'Réunion m1', place: 'Horizon', link: null, agenda: ['Budget'] }]);
    expect(page.late).toMatchObject([{ ref: expect.stringMatching(/R1$/), late: true }]);
  });

  it('sept jours : un jour par section, jour non travaillé dit', () => {
    const page = dayPageOf(work, work, day, true, more);
    expect(dayPageSchema.safeParse(page).success).toBe(true);
    expect(page.days).toHaveLength(7);
    expect(page.days.find((d) => d.date === '2026-12-30')!.meetings).toMatchObject([{ link: 'https://exemple.test/salon' }]);
    expect(page.days.find((d) => d.date === '2026-12-31')!.tasks).toMatchObject([{ ref: expect.stringMatching(/D2$/) }]);
    expect(page.days.find((d) => d.date === '2027-01-01')!.off).toBe(true);
  });

  it('dit combien de lignes ne tiennent pas', () => {
    const many = { ...day, entries: [], tasks: Array.from({ length: 230 }, (_, n) => task(`x${n}`, { dueOn: TODAY })) } as unknown as MyDay;
    const page = dayPageOf(work, work, many, false, more);
    expect(page.days[0]!.tasks).toHaveLength(200);
    expect(page.left).toBe(31);
    expect(dayPageSchema.safeParse(page).success).toBe(true);
  });
});
