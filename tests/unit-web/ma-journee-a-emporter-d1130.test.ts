/** D-1130 : ce que la page de la journée reprend, et ce qu'elle écarte. */
import { describe, expect, it } from 'vitest';
import { dayPageSchema, type MyDay } from '../../src/core/contracts/api/myday';
import { meetingHere } from '../../src/core/meetings/here';
import { dayPageOf, placeOf, type MeetingMore } from '../../src/renderer/features/my-work/carry-day';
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
const task = (id: string, over: object = {}) => ({ id, title: id, dueOn: null, high: false, minutes: 30, start: null, repeat: null, doneAt: null, ...over });
const day = {
  entries: [{ kind: 'own', id: 't1', day: TODAY, minutes: 30 }, { kind: 'own', id: 't2', day: TODAY, minutes: null }],
  tasks: [task('t1'), task('t2', { doneAt: '2026-12-29T08:00:00.000Z' })],
  timer: null,
  follows: [],
} as unknown as MyDay;
const more = new Map<string, MeetingMore>([['m1', { place: 'Horizon', link: 'http://exemple.test', agenda: ['Budget'] }], ['m2', { place: '', link: 'https://exemple.test/salon', agenda: [] }]]);

describe('page de la journée', () => {
  it('aujourd’hui : plan, échéances du jour, réunions et retards, sans ce qui est fait', () => {
    const page = dayPageOf(work, day, false, more);
    expect(dayPageSchema.safeParse(page).success).toBe(true);
    expect(page.days).toHaveLength(1);
    expect(page.days[0]!.tasks.map((t) => t.title)).toEqual(['t1', 'Sans signe   caché']);
    expect(page.days[0]!.tasks[1]!.notes).toBe('Alpha · à rendre aujourd’hui');
    // Une adresse qui n'est pas https ne part pas.
    expect(page.days[0]!.meetings).toMatchObject([{ title: 'Réunion m1', place: 'Horizon', link: null, agenda: ['Budget'] }]);
    expect(page.late).toMatchObject([{ ref: expect.stringMatching(/R1$/), late: true }]);
  });

  it('sept jours : un jour par section, jour non travaillé dit', () => {
    const page = dayPageOf(work, day, true, more);
    expect(dayPageSchema.safeParse(page).success).toBe(true);
    expect(page.days).toHaveLength(7);
    expect(page.days.find((d) => d.date === '2026-12-30')!.meetings).toMatchObject([{ link: 'https://exemple.test/salon' }]);
    expect(page.days.find((d) => d.date === '2026-12-31')!.tasks).toMatchObject([{ ref: expect.stringMatching(/D2$/) }]);
    expect(page.days.find((d) => d.date === '2027-01-01')!.off).toBe(true);
  });

  it('l’heure choisie se lit en premier, avec sa fin si la durée est connue (D-1391)', () => {
    const timed = { ...day, entries: [{ kind: 'own', id: 't1', day: TODAY, start: '14:00', minutes: 30 }], tasks: [task('t1', { start: '14:00' }), task('t3', { dueOn: TODAY, start: '09:00', minutes: null })] } as unknown as MyDay;
    const page = dayPageOf(work, timed, false, more);
    expect(page.days[0]!.tasks.slice(0, 2).map((t) => [t.title, t.notes])).toEqual([['t1', '14 h 00 – 14 h 30'], ['t3', '09 h 00 · à rendre aujourd’hui']]);
  });

  it('une réunion d’un autre fuseau est à l’heure d’ici, l’heure d’origine à côté (D-1256)', () => {
    const far = meetingHere({ ...meeting('m9', '2026-12-30'), hours: { start: '08:00', end: '09:00', timeZone: 'Australia/Sydney' } } as never, 'Europe/Paris');
    const page = dayPageOf({ ...work, projects: [{ ...work.projects[0]!, meetings: [far] }] }, day, false, new Map());
    expect(page.days[0]!.meetings).toMatchObject([{ title: 'Réunion m9', hours: '22 h 00 – 23 h 00 (08 h 00 – 09 h 00, fuseau Australia/Sydney)' }]);
  });

  it('le lieu écrit dans la fiche part, sans redire la salle réservée (D-1256)', () => {
    expect(placeOf('Atelier, salle Horizon', ['Salle Horizon'])).toBe('Atelier, salle Horizon');
    expect(placeOf('Atelier', ['Horizon', 'Horizon'])).toBe('Atelier, Horizon');
    expect(placeOf('Salle 12', ['Salle 1'])).toBe('Salle 12, Salle 1');
    expect([placeOf('Atelier', []), placeOf('', ['Horizon']), placeOf('', [])]).toEqual(['Atelier', 'Horizon', '']);
  });

  it('dit combien de lignes ne tiennent pas', () => {
    const many = { ...day, entries: [], tasks: Array.from({ length: 230 }, (_, n) => task(`x${n}`, { dueOn: TODAY })) } as unknown as MyDay;
    const page = dayPageOf(work, many, false, more);
    expect(page.days[0]!.tasks).toHaveLength(200);
    expect(page.left).toBe(31);
    expect(dayPageSchema.safeParse(page).success).toBe(true);
  });
});
