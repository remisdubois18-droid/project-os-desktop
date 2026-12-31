/**
 * Tâche interrompue d'un planning Microsoft Project (D-1526 ; UC-06, UC-16) : reconnue au temps de travail plus long que sa durée, dans les calendriers du
 * fichier ; un congé, un jour férié ou un horaire particulier n'en sont pas une. Les arrêts viennent des jours travaillés, quand le fichier les donne.
 */
import { describe, expect, it } from 'vitest';
import { stopsBetween } from '../../src/core/imports/mspdi-calendars';
import { mspdiTaskTable, parseMspdi } from '../../src/core/imports/mspdi';

const HOURS = '<WorkingTimes><WorkingTime><FromTime>08:00:00</FromTime><ToTime>12:00:00</ToTime></WorkingTime><WorkingTime><FromTime>13:00:00</FromTime><ToTime>17:00:00</ToTime></WorkingTime></WorkingTimes>';
const week = (off: number[] = [1, 7], times = HOURS) => `<WeekDays>${[1, 2, 3, 4, 5, 6, 7].map((d) => `<WeekDay><DayType>${d}</DayType><DayWorking>${off.includes(d) ? 0 : 1}</DayWorking>${off.includes(d) ? '' : times}</WeekDay>`).join('')}</WeekDays>`;
const span = (from: string, to: string) => `<TimePeriod><FromDate>${from}T00:00:00</FromDate><ToDate>${to}T23:59:00</ToDate></TimePeriod>`;
const exceptions = (...list: string[]) => `<Exceptions>${list.map((x) => `<Exception>${x}<DayWorking>0</DayWorking></Exception>`).join('')}</Exceptions>`;
const STANDARD = `<Calendar><UID>1</UID><IsBaseCalendar>1</IsBaseCalendar><BaseCalendarUID>-1</BaseCalendarUID>${week()}</Calendar>`;

interface Case {
  start?: string;
  finish: string;
  hours: number;
  calendars?: string;
  resources?: string;
  assignments?: string;
  extra?: string;
}
/** Une tâche qui commence le lundi 1er mars 2027 à 8 h. */
function marks(c: Case) {
  const xml = `<Project xmlns="http://schemas.microsoft.com/project"><MinutesPerDay>480</MinutesPerDay><CalendarUID>1</CalendarUID>${c.calendars === '' ? '' : `<Calendars>${c.calendars ?? STANDARD}</Calendars>`}<Tasks><Task><UID>1</UID><ID>1</ID><Name>Peindre</Name><Start>${c.start ?? '2027-03-01T08:00:00'}</Start><Finish>${c.finish}</Finish><Duration>PT${c.hours}H0M0S</Duration>${c.extra ?? ''}</Task></Tasks><Resources>${c.resources ?? ''}</Resources><Assignments>${c.assignments ?? ''}</Assignments></Project>`;
  const project = parseMspdi(xml);
  expect(project.issues).toEqual([]);
  return mspdiTaskTable(project).planningMarks?.[0] ?? null;
}
const TWO_WEEKS = '2027-03-12T17:00:00';

describe('tâche interrompue', () => {
  it('durée plus courte que le temps de travail entre ses dates', () => {
    expect(marks({ finish: TWO_WEEKS, hours: 40 })).toEqual({ interrupted: { days: 5, taken: 10 } });
    expect(marks({ finish: TWO_WEEKS, hours: 80 })).toBeNull();
    // Une demi-journée d'écart n'est pas un arrêt.
    expect(marks({ finish: '2027-03-05T17:00:00', hours: 36 })?.interrupted).toBeUndefined();
    // Sans calendrier dans le fichier : du lundi au vendredi, hors jours fériés (lundi de Pâques, le 29 mars).
    expect(marks({ finish: TWO_WEEKS, hours: 40, calendars: '' })).toEqual({ interrupted: { days: 5, taken: 10 } });
    expect(marks({ start: '2027-03-26T08:00:00', finish: '2027-03-30T17:00:00', hours: 16, calendars: '' })).toBeNull();
  });

  it('jamais une tâche parente, un jalon ou une durée en temps écoulé', () => {
    for (const extra of ['<Summary>1</Summary>', '<Milestone>1</Milestone>', '<DurationFormat>8</DurationFormat>']) expect(marks({ finish: TWO_WEEKS, hours: 40, extra })?.interrupted).toBeUndefined();
  });

  it('les jours chômés du fichier comptent : fermeture, exception ancienne ou qui revient, semaine particulière', () => {
    const closed = (inside: string) => marks({ finish: TWO_WEEKS, hours: 40, calendars: STANDARD.replace('</Calendar>', `${inside}</Calendar>`) });
    expect(closed(exceptions(span('2027-03-08', '2027-03-12')))).toBeNull();
    expect(closed(exceptions(span('2027-03-08', '2027-03-08')))).toEqual({ interrupted: { days: 5, taken: 9 } });
    expect(marks({ finish: TWO_WEEKS, hours: 40, calendars: STANDARD.replace('</WeekDays>', `<WeekDay><DayType>0</DayType><DayWorking>0</DayWorking>${span('2027-03-08', '2027-03-12')}</WeekDay></WeekDays>`) })).toBeNull();
    expect(closed(`<WorkWeeks><WorkWeek>${span('2027-03-08', '2027-03-14')}${week([1, 2, 3, 4, 5, 6, 7])}</WorkWeek></WorkWeeks>`)).toBeNull();
    // Tous les vendredis (6 en `DaysOfWeek`, un bit par jour dès le dimanche).
    expect(marks({ finish: TWO_WEEKS, hours: 64, calendars: STANDARD.replace('</Calendar>', `${exceptions(`${span('2027-01-01', '2027-12-31')}<Type>6</Type><Period>1</Period><DaysOfWeek>32</DaysOfWeek>`)}</Calendar>`) })).toBeNull();
    // Chaque 1er mars, et le premier lundi de mars.
    for (const type of ['<Type>2</Type><Month>2</Month><MonthDay>8</MonthDay>', '<Type>3</Type><Month>2</Month><MonthItem>4</MonthItem><MonthPosition>1</MonthPosition>', '<Type>4</Type><MonthDay>8</MonthDay>', '<Type>5</Type><MonthItem>4</MonthItem><MonthPosition>1</MonthPosition>']) {
      expect(marks({ finish: TWO_WEEKS, hours: 72, calendars: STANDARD.replace('</Calendar>', `${exceptions(`${span('2025-01-01', '2030-12-31')}${type}`)}</Calendar>`) }), type).toBeNull();
    }
  });

  it('le congé d’une personne affectée n’est pas une interruption, ni son temps partiel', () => {
    const own = (inside: string) => ({
      calendars: `${STANDARD}<Calendar><UID>2</UID><IsBaseCalendar>0</IsBaseCalendar><BaseCalendarUID>1</BaseCalendarUID>${inside}</Calendar>`,
      resources: '<Resource><UID>1</UID><Name>Camille Martin</Name><Type>1</Type><CalendarUID>2</CalendarUID></Resource>',
      assignments: '<Assignment><TaskUID>1</TaskUID><ResourceUID>1</ResourceUID></Assignment>',
    });
    expect(marks({ finish: TWO_WEEKS, hours: 40, ...own('') })).toEqual({ interrupted: { days: 5, taken: 10 } });
    expect(marks({ finish: TWO_WEEKS, hours: 40, ...own(exceptions(span('2027-03-08', '2027-03-12'))) })).toBeNull();
    expect(marks({ finish: TWO_WEEKS, hours: 48, ...own(week([1, 4, 6, 7])) })).toBeNull();
  });

  it('calendrier propre à la tâche : le travail est le temps commun avec la personne', () => {
    const four = `<Calendar><UID>3</UID><IsBaseCalendar>1</IsBaseCalendar><BaseCalendarUID>-1</BaseCalendarUID>${week([1, 6, 7])}</Calendar>`;
    const own = (inside: string) => ({
      calendars: `${STANDARD}${four}<Calendar><UID>2</UID><IsBaseCalendar>0</IsBaseCalendar><BaseCalendarUID>1</BaseCalendarUID>${inside}</Calendar>`,
      resources: '<Resource><UID>1</UID><Name>Camille Martin</Name><Type>1</Type><CalendarUID>2</CalendarUID></Resource>',
      assignments: '<Assignment><TaskUID>1</TaskUID><ResourceUID>1</ResourceUID></Assignment>',
      extra: '<CalendarUID>3</CalendarUID>',
    });
    // Du lundi au jeudi, la deuxième semaine en congé : huit jours du 1er au 18 mars.
    expect(marks({ finish: '2027-03-18T17:00:00', hours: 64, ...own(exceptions(span('2027-03-08', '2027-03-12'))) })).toBeNull();
    expect(marks({ finish: '2027-03-18T17:00:00', hours: 64, ...own('') })?.interrupted).toMatchObject({ days: 8, taken: 12 });
  });

  it('les arrêts se lisent dans les jours travaillés, comme Microsoft Project les écrit', () => {
    const worked = (days: [string, string, number][]) => ({ assignments: `<Assignment><TaskUID>1</TaskUID><ResourceUID>-65535</ResourceUID>${days.map(([from, to, h]) => `<TimephasedData><Type>1</Type><Start>${from}</Start><Finish>${to}</Finish><Unit>2</Unit><Value>PT${h}H0M0S</Value></TimephasedData>`).join('')}</Assignment>` });
    // Microsoft Project compte ses journées d'une fin à l'autre après un premier arrêt.
    const days: [string, string, number][] = [['2027-03-01T08:00:00', '2027-03-02T08:00:00', 8], ['2027-03-02T08:00:00', '2027-03-02T17:00:00', 8], ['2027-03-02T17:00:00', '2027-03-03T17:00:00', 0], ['2027-03-07T17:00:00', '2027-03-08T17:00:00', 8], ['2027-03-09T17:00:00', '2027-03-10T17:00:00', 8], ['2027-03-10T17:00:00', '2027-03-12T17:00:00', 16]];
    expect(marks({ finish: TWO_WEEKS, hours: 48, ...worked(days) })?.interrupted).toEqual({ days: 6, taken: 10, stops: [{ from: '2027-03-03', to: '2027-03-05' }, { from: '2027-03-09', to: '2027-03-09' }] });
    // Jours donnés en partie seulement : l'interruption est dite, sans dates.
    expect(marks({ finish: TWO_WEEKS, hours: 48, ...worked(days.slice(0, 2)) })?.interrupted).toEqual({ days: 6, taken: 10 });
  });

  it('un fichier fait pour occuper l’ordinateur n’est pas suivi jusqu’au bout', () => {
    const t0 = Date.now();
    const many = Array.from({ length: 3000 }, (_, i) => `<Exception>${span('2027-03-08', '2027-03-08')}<Name>${i}</Name><DayWorking>0</DayWorking></Exception>`).join('');
    expect(marks({ start: '1984-01-01T08:00:00', finish: '2049-12-31T17:00:00', hours: 40, calendars: STANDARD.replace('</Calendar>', `<Exceptions>${many}</Exceptions></Calendar>`) })).toBeNull();
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});

describe('périodes travaillées d’un .mpp', () => {
  it('les arrêts sont les jours entre deux périodes, hors fins de semaine', () => {
    expect(stopsBetween([{ from: '2027-03-01T08:00', to: '2027-03-02T17:00' }, { from: '2027-03-08T08:00', to: '2027-03-12T17:00' }])).toEqual([{ from: '2027-03-03', to: '2027-03-05' }]);
    // Vendredi soir au lundi matin, ou une heure de pause : aucun jour d'arrêt.
    expect(stopsBetween([{ from: '2027-03-01T08:00', to: '2027-03-05T17:00' }, { from: '2027-03-08T08:00', to: '2027-03-08T12:00' }, { from: '2027-03-08T14:00', to: '2027-03-09T17:00' }])).toEqual([]);
  });
});
