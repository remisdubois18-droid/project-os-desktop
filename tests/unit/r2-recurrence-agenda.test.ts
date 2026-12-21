/**
 * Chantier R2 (audit du 18/12/2026, D-480) — calcul pur : série sans fin créée par tranches (horizon), nouvelle fin après un
 * changement de rythme, règle de répétition d'agenda (RRULE) écrite et relue pour chacun des quatre rythmes, refus dits en clair,
 * agenda ICS d'une série (RRULE, EXDATE, RECURRENCE-ID) relu sans doublon, invitation récurrente reprise comme une série.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { buildIcs, calendarStateKey, parseIcs, unfoldIcs, type CalendarEvent } from '../../src/core/connectors/ics';
import { endlessProblem, endlessUntil, SERIES_HORIZON_DAYS, SERIES_MAX_SESSIONS, seriesDates, sessionDate, untilProblem, type MeetingRhythm } from '../../src/core/meetings/recurrence';
import { readRule, seriesRule } from '../../src/core/meetings/recurrence-ics';
import { INVITATION_SERIES_TEXTS } from '../../src/core/meetings/invitation-series';
import { readInvitation } from '../../src/core/meetings/invitation';
import { addDays } from '../../src/core/domain/dates';

const zoneBefore = process.env.TZ;
afterEach(() => {
  if (zoneBefore === undefined) delete process.env.TZ;
  else process.env.TZ = zoneBefore;
});

const PARIS = { timeZone: 'Europe/Paris' };
const cal = (...lines: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...lines, 'END:VCALENDAR', ''].join('\r\n');
const event = (...lines: string[]) => cal('BEGIN:VEVENT', 'UID:serie@partenaire.example.invalid', 'SUMMARY:Point d’équipe', ...lines, 'END:VEVENT');


/** R3 (D-481) : les heures d'une invitation sont essayées dans `tests/unit/r3-reunions-ajustements.test.ts` ; ici, la série seule. */
const serie = <T extends object | null | undefined | false>(r: T) => (r ? { ...r, hours: undefined } : r);
const sansHeures = (p: string[] | false) => (p ? p.filter((x) => x !== INVITATION_SERIES_TEXTS.hoursNoEnd && !x.startsWith('L’invitation est écrite en heure universelle')) : p);

describe('série sans fin : séances créées par tranches', () => {
  it('jusqu’à trois mois devant la date du jour, quel que soit le fuseau du poste', () => {
    for (const tz of ['Europe/Paris', 'America/New_York', 'Pacific/Auckland', 'UTC']) {
      process.env.TZ = tz;
      expect(SERIES_HORIZON_DAYS).toBe(92);
      // Lundi 4 janvier 2027 → horizon mardi 6 avril : dernière séance le lundi 5 avril (14 séances).
      expect(endlessUntil('2027-01-04', 'weekly', '2027-01-04')).toBe('2027-04-05');
      expect(seriesDates('2027-01-04', 'weekly', endlessUntil('2027-01-04', 'weekly', '2027-01-04'))).toHaveLength(14);
      // Plus tard : l'horizon avance avec la date du jour, la série reste sur son rythme (traversée du changement d'heure de mars).
      expect(endlessUntil('2027-01-04', 'weekly', '2027-02-15')).toBe('2027-05-17');
    }
  });

  it('au moins deux séances, même si la deuxième est au-delà de l’horizon ; jamais plus que la borne', () => {
    expect(endlessUntil('2027-01-29', 'monthly_weekday', '2026-01-01')).toBe(sessionDate('2027-01-29', 'monthly_weekday', 3));
    // Première séance dans un an : l'horizon part d'elle, pas d'aujourd'hui.
    expect(endlessUntil('2028-01-31', 'monthly_day', '2027-01-01')).toBe('2028-04-30');
    // Série commencée il y a des années : l'horizon suit la date du jour, au-delà de la 60e séance (la série grandit par tranches).
    expect(endlessUntil('2020-01-06', 'weekly', '2027-01-04')).toBe('2027-04-05');
    // Mais une première tranche de plus de 60 séances n'est jamais créée d'un coup : refus dit à la planification.
    expect(endlessProblem('2020-01-06', 'weekly', '2027-01-04')).toContain(`au plus ${SERIES_MAX_SESSIONS} séances`);
    expect(endlessProblem('2026-10-05', 'weekly', '2027-01-04')).toBeNull();
    // Date du jour avant la première séance : l'horizon part de la première séance.
    expect(endlessUntil('2027-01-04', 'biweekly', addDays('2027-01-04', -400))).toBe('2027-03-29');
  });

  it('nouvelle dernière date après un changement de rythme : une séance suffit, au plus la borne', () => {
    expect(untilProblem('2027-03-01', 'weekly', '2027-03-01', 1)).toBeNull();
    expect(untilProblem('2027-03-01', 'weekly', '2027-03-01', 2)).toContain('au moins deux');
    expect(untilProblem('2027-03-01', 'weekly', '2027-02-22', 1)).toContain('après le changement de rythme');
    expect(untilProblem('2027-03-01', 'weekly', '2029-03-01', 1)).toContain('au plus 60');
  });
});

describe('règle de répétition d’agenda : écrite puis relue pour chaque rythme', () => {
  const firsts = ['2027-01-04', '2027-01-29', '2027-01-31', '2027-03-30', '2027-02-28', '2028-02-29', '2027-06-15', '2027-07-22', '2027-10-31', '2027-12-26'];
  it.each(firsts)('première séance le %s', (first) => {
    for (const rhythm of ['weekly', 'biweekly', 'monthly_day', 'monthly_weekday'] as MeetingRhythm[]) {
      const rule = seriesRule(rhythm, first);
      expect(readRule(rule, first), `${rhythm} ${rule}`).toEqual({ ok: true, rhythm });
      expect(readRule(`${rule};COUNT=6`, first)).toEqual({ ok: true, rhythm, count: 6 });
    }
  });

  /** Déroulé indépendant (RFC 5545, formes écrites par `seriesRule`) : 24 premières dates, pour comparer au calcul des séances. */
  function expand(rule: string, first: string): string[] {
    const parts = Object.fromEntries(rule.split(';').map((p) => p.split('=') as [string, string]));
    const out: string[] = [];
    const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
    const dow = (y: number, m: number, d: number) => (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
    const codes = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
    if (parts.FREQ === 'WEEKLY') {
      for (let k = 0; out.length < 24; k++) out.push(addDays(first, 7 * Number(parts.INTERVAL ?? 1) * k));
      return out;
    }
    let [y, m] = first.split('-').map(Number) as [number, number];
    while (out.length < 24) {
      const n = dim(y, m);
      let days: number[] = [];
      if (parts.BYMONTHDAY) days = parts.BYMONTHDAY.split(',').map(Number).map((d) => (d < 0 ? n + 1 + d : d)).filter((d) => d >= 1 && d <= n);
      if (parts.BYDAY) {
        const mm = /^(-?\d)?([A-Z]{2})$/.exec(parts.BYDAY)!;
        const all = Array.from({ length: n }, (_, i) => i + 1).filter((d) => codes[dow(y, m, d)] === mm[2]);
        const rank = Number(mm[1]);
        days = [rank < 0 ? all[all.length + rank]! : all[rank - 1]!];
      }
      days.sort((a, b) => a - b);
      if (parts.BYSETPOS) days = [days.at(Number(parts.BYSETPOS))!];
      for (const d of days) if (iso(y, m, d) >= first) out.push(iso(y, m, d));
      m++;
      if (m > 12) {
        m = 1;
        y++;
      }
    }
    return out;
  }

  it.each(firsts)('les dates de la règle écrite sont exactement celles des séances (première séance le %s)', (first) => {
    for (const rhythm of ['weekly', 'biweekly', 'monthly_day', 'monthly_weekday'] as MeetingRhythm[]) {
      expect(expand(seriesRule(rhythm, first), first), `${rhythm}`).toEqual(Array.from({ length: 24 }, (_, k) => sessionDate(first, rhythm, k)));
    }
  });

  it('formes écrites : jour de la semaine, rang, dernier jour ; « le 29 » ou « le 30 » des mois courts', () => {
    expect(seriesRule('weekly', '2027-01-05')).toBe('FREQ=WEEKLY;BYDAY=TU');
    expect(seriesRule('biweekly', '2027-01-05')).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=TU');
    expect(seriesRule('monthly_weekday', '2027-01-12')).toBe('FREQ=MONTHLY;BYDAY=2TU');
    expect(seriesRule('monthly_weekday', '2027-01-29')).toBe('FREQ=MONTHLY;BYDAY=-1FR');
    expect(seriesRule('monthly_day', '2027-01-15')).toBe('FREQ=MONTHLY;BYMONTHDAY=15');
    expect(seriesRule('monthly_day', '2027-01-31')).toBe('FREQ=MONTHLY;BYMONTHDAY=-1');
    expect(seriesRule('monthly_day', '2027-01-30')).toBe('FREQ=MONTHLY;BYMONTHDAY=28,29,30;BYSETPOS=-1');
    expect(seriesRule('monthly_day', '2027-01-29')).toBe('FREQ=MONTHLY;BYMONTHDAY=28,29;BYSETPOS=-1');
  });

  it('fin lue telle qu’écrite (date seule, heure en UTC ou flottante)', () => {
    expect(readRule('FREQ=WEEKLY;UNTIL=20270329', '2027-01-04')).toEqual({ ok: true, rhythm: 'weekly', until: { date: '2027-03-29', time: null, utc: false } });
    expect(readRule('FREQ=WEEKLY;UNTIL=20270329T090000Z', '2027-01-04')).toEqual({ ok: true, rhythm: 'weekly', until: { date: '2027-03-29', time: '09:00:00', utc: true } });
    expect(readRule('freq=weekly;wkst=su', '2027-01-04')).toEqual({ ok: true, rhythm: 'weekly' });
  });

  it.each([
    ['FREQ=DAILY', 'chaque jour'],
    ['FREQ=YEARLY', 'chaque année'],
    ['FREQ=WEEKLY;INTERVAL=3', 'toutes les 3 semaines'],
    ['FREQ=WEEKLY;BYDAY=MO,WE', 'plusieurs jours par semaine'],
    ['FREQ=WEEKLY;BYDAY=TU', 'un autre jour de la semaine'],
    ['FREQ=MONTHLY;INTERVAL=2', 'tous les 2 mois'],
    ['FREQ=MONTHLY;BYDAY=5MO', 'le 5e jour de ce nom'],
    ['FREQ=MONTHLY;BYDAY=MO', 'chaque semaine du mois'],
    ['FREQ=MONTHLY;BYMONTH=1,6', 'certains mois seulement'],
    ['FREQ=WEEKLY;BYHOUR=9,14', 'plusieurs heures dans la journée'],
    ['FREQ=WEEKLY;COUNT=3;UNTIL=20270301', 'règle illisible'],
    ['FREQ=WEEKLY;UNTIL=20270231', 'date de fin de la répétition illisible'],
    ['RIEN', 'règle illisible'],
  ])('refus dit en clair : %s', (rule, reason) => {
    const r = readRule(rule, '2027-01-04');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toContain(reason);
  });

  it('mois : le 31 sans repli, le dernier jour d’une autre date, le 4e jour qui est aussi le dernier sont refusés', () => {
    expect(readRule('FREQ=MONTHLY', '2027-01-31')).toEqual({ ok: false, reason: 'le 31 de chaque mois, en sautant les mois plus courts' });
    expect(readRule('FREQ=MONTHLY;BYMONTHDAY=30', '2027-01-30').ok).toBe(false);
    expect(readRule('FREQ=MONTHLY;BYMONTHDAY=-1', '2027-04-30').ok).toBe(false);
    // Le 25 janvier 2027 est le 4e et le dernier lundi : « 4MO » ne donne pas les mêmes dates que « le dernier lundi ».
    expect(readRule('FREQ=MONTHLY;BYDAY=4MO', '2027-01-25').ok).toBe(false);
    expect(readRule('FREQ=MONTHLY;BYDAY=-1MO', '2027-01-25')).toEqual({ ok: true, rhythm: 'monthly_weekday' });
    expect(readRule('FREQ=MONTHLY;BYDAY=MO;BYSETPOS=-1', '2027-01-25')).toEqual({ ok: true, rhythm: 'monthly_weekday' });
  });
});

describe('agenda ICS d’une série', () => {
  const master: CalendarEvent = {
    uid: 's1-serie@project-os',
    date: '2027-01-05',
    summary: 'Comité',
    description: '',
    categories: ['Réunion'],
    sequence: 2,
    lastModified: null,
    hours: { start: '10:00', end: '11:00', timeZone: 'Europe/Paris' },
    repeat: { rule: 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270302T090000Z', exceptDates: ['2027-01-19', '2027-02-02'], lastYear: 2027 },
  };
  const moved: CalendarEvent = { ...master, repeat: undefined, date: '2027-01-27', summary: 'Comité (déplacé)', hours: { start: '14:00', end: '15:00', timeZone: 'Europe/Paris' }, recurrenceOf: { date: '2027-01-26', start: { time: '10:00', timeZone: 'Europe/Paris' } } } as CalendarEvent;

  it('règle, dates retirées au format du début, séance modifiée seule ; relue comme un seul événement, sans doublon', () => {
    const text = buildIcs({ calendarName: 'Projet', events: [master, moved], stamp: '2026-12-21T10:00:00.000Z' });
    const lines = unfoldIcs(text);
    expect(lines).toEqual(expect.arrayContaining(['RRULE:FREQ=WEEKLY;BYDAY=TU;UNTIL=20270302T090000Z', 'EXDATE;TZID=Europe/Paris:20270119T100000,20270202T100000', 'RECURRENCE-ID;TZID=Europe/Paris:20270126T100000']));
    const parsed = parseIcs(text);
    expect(parsed.events).toHaveLength(1);
    expect(parsed.problems.filter((p) => p.includes('double'))).toEqual([]);
    const e = parsed.events[0]!;
    expect(e.rrules).toEqual(['FREQ=WEEKLY;BYDAY=TU;UNTIL=20270302T090000Z']);
    expect(e.exdates).toEqual([
      { date: '2027-01-19', time: '10:00', timeZone: 'Europe/Paris' },
      { date: '2027-02-02', time: '10:00', timeZone: 'Europe/Paris' },
    ]);
    expect(e.overrides?.map((o) => [o.recurrenceAt, o.date, o.time, o.summary])).toEqual([[{ date: '2027-01-26', time: '10:00', timeZone: 'Europe/Paris' }, '2027-01-27', '14:00', 'Comité (déplacé)']]);
  });

  it('journée entière : dates retirées et séance modifiée en dates seules ; heure universelle : en Z', () => {
    const allDay = buildIcs({ calendarName: 'P', stamp: '2026-12-21T10:00:00.000Z', events: [{ ...master, hours: undefined, repeat: { rule: 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270302', exceptDates: ['2027-01-19'], lastYear: 2027 } } as CalendarEvent, { ...moved, hours: undefined, recurrenceOf: { date: '2027-01-26', start: null } } as CalendarEvent] });
    expect(unfoldIcs(allDay)).toEqual(expect.arrayContaining(['EXDATE;VALUE=DATE:20270119', 'RECURRENCE-ID;VALUE=DATE:20270126']));
    const utc = buildIcs({ calendarName: 'P', stamp: '2026-12-21T10:00:00.000Z', events: [{ ...master, hours: { start: '09:00', end: '10:00', timeZone: 'UTC' } }] });
    expect(unfoldIcs(utc)).toEqual(expect.arrayContaining(['EXDATE:20270119T090000Z,20270202T090000Z']));
    expect(utc).not.toContain('BEGIN:VTIMEZONE');
  });

  it('exception écrite avant l’événement principal : rattachée à lui ; l’état de l’agenda change avec une date retirée', () => {
    const text = buildIcs({ calendarName: 'Projet', events: [moved, master], stamp: '2026-12-21T10:00:00.000Z' });
    const parsed = parseIcs(text);
    expect(parsed.events.map((e) => [e.summary, e.overrides?.length ?? 0])).toEqual([['Comité', 1]]);
    const other = buildIcs({ calendarName: 'Projet', events: [{ ...master, repeat: { ...master.repeat!, exceptDates: ['2027-01-19'] } }, moved], stamp: '2026-12-21T10:00:00.000Z' });
    expect(calendarStateKey(other)).not.toBe(calendarStateKey(text));
    expect(calendarStateKey(buildIcs({ calendarName: 'Autre nom', events: [master, moved], stamp: '2027-01-01T00:00:00.000Z' }))).toBe(calendarStateKey(text));
  });

  it('fuseau décrit sur toute la durée de la série (changements d’heure des années suivantes)', () => {
    const text = buildIcs({ calendarName: 'P', stamp: '2026-12-21T10:00:00.000Z', events: [{ ...master, repeat: { rule: 'FREQ=WEEKLY;BYDAY=TU', exceptDates: [], lastYear: 2029 } }] });
    expect(text).toContain('DTSTART:20290325T020000');
    expect(text).toContain('DTSTART:20281029T030000');
  });
});

describe('invitation récurrente reprise comme une série', () => {
  const read = (...lines: string[]) => readInvitation(event(...lines), undefined, PARIS);

  it('chaque semaine, nombre de séances ; date retirée ; séance annulée ; séance déplacée', () => {
    const text = cal(
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Point', 'DTSTART;TZID=Europe/Paris:20270105T100000', 'RRULE:FREQ=WEEKLY;COUNT=8', 'EXDATE;TZID=Europe/Paris:20270119T100000', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Point', 'RECURRENCE-ID;TZID=Europe/Paris:20270126T100000', 'STATUS:CANCELLED', 'DTSTART;TZID=Europe/Paris:20270126T100000', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Point', 'RECURRENCE-ID;TZID=Europe/Paris:20270202T100000', 'DTSTART;TZID=Europe/Paris:20270203T100000', 'END:VEVENT',
    );
    const r = readInvitation(text, undefined, PARIS);
    expect(serie(r.ok && r.invitation.repeat)).toEqual({ rhythm: 'weekly', end: { kind: 'count', count: 8 }, skip: ['2027-01-19', '2027-01-26'], moves: [{ date: '2027-02-02', to: '2027-02-03' }] });
    expect(sansHeures(r.ok && r.invitation.problems)).toEqual([]);
  });

  it('fin en UTC comparée à l’heure de début dans le fuseau de l’invitation (même jour, plus tôt : séance exclue)', () => {
    // Séances à 10 h à Paris (9 h UTC) ; fin le 29 mars 2027 à 8 h 59 UTC : la séance du 29 mars n'en est pas (heure d'été : 8 h UTC).
    const r = read('DTSTART;TZID=Europe/Paris:20270104T100000', 'RRULE:FREQ=WEEKLY;UNTIL=20270329T075900Z');
    expect(r.ok && r.invitation.repeat?.end).toEqual({ kind: 'until', until: '2027-03-22' });
    const r2 = read('DTSTART;TZID=Europe/Paris:20270104T100000', 'RRULE:FREQ=WEEKLY;UNTIL=20270329T080000Z');
    expect(r2.ok && r2.invitation.repeat?.end).toEqual({ kind: 'until', until: '2027-03-29' });
    const day = read('DTSTART;VALUE=DATE:20270104', 'RRULE:FREQ=WEEKLY;UNTIL=20270201');
    expect(day.ok && day.invitation.repeat?.end).toEqual({ kind: 'until', until: '2027-02-01' });
  });

  it('chaque mois, le dernier vendredi, sans fin', () => {
    const r = read('DTSTART;TZID=Europe/Paris:20270129T140000', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR');
    expect(serie(r.ok && r.invitation.repeat)).toEqual({ rhythm: 'monthly_weekday', end: { kind: 'endless' }, skip: [], moves: [] });
  });

  it('une seule séance par la règle : réunion seule, dite ; exception seule d’une série : réunion seule, dite', () => {
    const one = read('DTSTART;TZID=Europe/Paris:20270104T100000', 'RRULE:FREQ=WEEKLY;COUNT=1');
    expect(one.ok && [one.invitation.repeat, one.invitation.problems]).toEqual([null, [INVITATION_SERIES_TEXTS.oneSession]]);
    const alone = read('RECURRENCE-ID;TZID=Europe/Paris:20270111T100000', 'DTSTART;TZID=Europe/Paris:20270112T100000');
    expect(alone.ok && [alone.invitation.date, alone.invitation.repeat, alone.invitation.problems]).toEqual(['2027-01-12', null, [INVITATION_SERIES_TEXTS.oneOfSeries]]);
  });

  it.each([
    [['RRULE:FREQ=DAILY'], 'chaque jour'],
    [['RRULE:FREQ=WEEKLY;BYDAY=MO,WE'], 'plusieurs jours par semaine'],
    [['RRULE:FREQ=WEEKLY', 'RDATE;TZID=Europe/Paris:20270120T100000'], 'des dates ajoutées en plus de la règle'],
    [['RRULE:FREQ=WEEKLY', 'EXRULE:FREQ=MONTHLY'], 'une règle qui retire des séances'],
    [['RRULE:FREQ=WEEKLY', 'RRULE:FREQ=MONTHLY'], 'plusieurs règles à la fois'],
  ])('répétition que l’outil ne sait pas reprendre : refus, rien n’est repris (%s)', (lines, reason) => {
    const r = read('DTSTART;TZID=Europe/Paris:20270104T100000', ...lines);
    expect(r).toEqual({ ok: false, refusal: INVITATION_SERIES_TEXTS.refused(reason) });
  });

  it('plus de 60 séances : refus dit ; une exception hors de la série : ignorée, dite', () => {
    expect(read('DTSTART;TZID=Europe/Paris:20270104T100000', 'RRULE:FREQ=WEEKLY;COUNT=61')).toEqual({ ok: false, refusal: INVITATION_SERIES_TEXTS.tooMany(61) });
    expect(read('DTSTART;TZID=Europe/Paris:20270104T100000', 'RRULE:FREQ=WEEKLY;UNTIL=20290101')).toEqual({ ok: false, refusal: INVITATION_SERIES_TEXTS.tooMany(null) });
    const stray = read('DTSTART;TZID=Europe/Paris:20270104T100000', 'RRULE:FREQ=WEEKLY;COUNT=4', 'EXDATE;TZID=Europe/Paris:20270106T100000');
    expect(stray.ok && [stray.invitation.repeat?.skip, sansHeures(stray.invitation.problems)]).toEqual([[], [INVITATION_SERIES_TEXTS.unknownException('2027-01-06')]]);
  });

  it('écrite en UTC : jours du poste ; refusée si le jour change avec l’heure d’été (près de minuit)', () => {
    // 13 h UTC = 14 h ou 15 h à Paris : même jour toute l'année.
    const ok = readInvitation(event('DTSTART:20270104T130000Z', 'RRULE:FREQ=WEEKLY;COUNT=20', 'EXDATE:20270111T130000Z'), undefined, PARIS);
    expect(ok.ok && [ok.invitation.date, serie(ok.invitation.repeat)]).toEqual(['2027-01-04', { rhythm: 'weekly', end: { kind: 'count', count: 20 }, skip: ['2027-01-11'], moves: [] }]);
    // 22 h 30 UTC : lundi 23 h 30 l'hiver, mardi 0 h 30 l'été à Paris.
    expect(readInvitation(event('DTSTART:20270301T223000Z', 'RRULE:FREQ=WEEKLY;COUNT=8'), undefined, PARIS)).toEqual({ ok: false, refusal: INVITATION_SERIES_TEXTS.dayShift });
  });
});

describe('relecture R2 : invitations d’Outlook et cas limites', () => {
  const read = (...lines: string[]) => readInvitation(event(...lines), undefined, PARIS);

  it('fuseau au nom Windows inconnu du poste : la série est reprise au jour près, et c’est dit (jamais d’erreur muette)', () => {
    const r = read('DTSTART;TZID=Romance Standard Time:20270104T100000', 'RRULE:FREQ=WEEKLY;UNTIL=20270301T090000Z', 'EXDATE:20270118T090000Z');
    expect(serie(r.ok && r.invitation.repeat)).toEqual({ rhythm: 'weekly', end: { kind: 'until', until: '2027-03-01' }, skip: ['2027-01-18'], moves: [] });
    // R3 (D-481) : ses heures sont reprises telles qu'écrites, à l'heure du poste, et c'est dit aussi.
    expect(sansHeures(r.ok && r.invitation.problems)).toEqual([INVITATION_SERIES_TEXTS.unknownZone('Romance Standard Time'), INVITATION_SERIES_TEXTS.hoursUnknownZone('Romance Standard Time')]);
  });

  it('séance modifiée « avec toutes les suivantes » : refus dit ; deux modifications d’une même séance : la dernière, dite', () => {
    const text = (range: string, ...extra: string[]) =>
      cal('BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Point', 'DTSTART;TZID=Europe/Paris:20270105T100000', 'RRULE:FREQ=WEEKLY;COUNT=4', 'END:VEVENT', 'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Point', `RECURRENCE-ID;TZID=Europe/Paris${range}:20270112T100000`, 'DTSTART;TZID=Europe/Paris:20270113T100000', 'END:VEVENT', ...extra);
    expect(readInvitation(text(';RANGE=THISANDFUTURE'), undefined, PARIS)).toEqual({ ok: false, refusal: INVITATION_SERIES_TEXTS.refused(INVITATION_SERIES_TEXTS.thisAndFuture) });
    const twice = readInvitation(text('', 'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Point', 'RECURRENCE-ID;TZID=Europe/Paris:20270112T100000', 'DTSTART;TZID=Europe/Paris:20270114T100000', 'END:VEVENT'), undefined, PARIS);
    expect(twice.ok && twice.invitation.repeat?.moves).toEqual([{ date: '2027-01-12', to: '2027-01-14' }]);
    expect(twice.ok && sansHeures(twice.invitation.problems)).toEqual([INVITATION_SERIES_TEXTS.twoChanges('2027-01-12')]);
  });

  it('séance modifiée écrite dans un autre fuseau : son heure est convertie avant d’être comparée', () => {
    const text = cal(
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Point', 'DTSTART;TZID=Europe/Paris:20270105T100000', 'RRULE:FREQ=WEEKLY;COUNT=4', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Point', 'RECURRENCE-ID;TZID=Europe/Paris:20270112T100000', 'DTSTART;TZID=America/New_York:20270113T040000', 'END:VEVENT',
    );
    const r = readInvitation(text, undefined, PARIS);
    expect(r.ok && [r.invitation.repeat?.moves, sansHeures(r.invitation.problems)]).toEqual([[{ date: '2027-01-12', to: '2027-01-13' }], []]);
  });

  it('phrases de refus justes : 4e lundi qui est aussi le dernier ; dernier jour pour une première séance un 30', () => {
    expect(readRule('FREQ=MONTHLY;BYDAY=4MO', '2027-01-25')).toEqual({ ok: false, reason: expect.stringContaining('aussi le dernier') });
    expect(readRule('FREQ=MONTHLY;BYMONTHDAY=-1', '2027-04-30')).toEqual({ ok: false, reason: expect.stringContaining('première séance un 31') });
  });

  it('série sans fin exportée : les changements d’heure de la dernière année se répètent chaque année (RRULE du fuseau)', () => {
    const text = buildIcs({ calendarName: 'P', stamp: '2026-12-21T10:00:00.000Z', events: [{ uid: 'x@project-os', date: '2027-01-05', summary: 'S', description: '', categories: [], sequence: 0, lastModified: null, hours: { start: '10:00', end: '11:00', timeZone: 'Europe/Paris' }, repeat: { rule: 'FREQ=WEEKLY;BYDAY=TU', exceptDates: [], lastYear: 2029 } }] });
    const lines = unfoldIcs(text);
    expect(lines).toEqual(expect.arrayContaining(['RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU']));
    // Série finie : aucun changement d'heure répété.
    const finite = buildIcs({ calendarName: 'P', stamp: '2026-12-21T10:00:00.000Z', events: [{ uid: 'x@project-os', date: '2027-01-05', summary: 'S', description: '', categories: [], sequence: 0, lastModified: null, hours: { start: '10:00', end: '11:00', timeZone: 'Europe/Paris' }, repeat: { rule: 'FREQ=WEEKLY;BYDAY=TU;UNTIL=20270302T090000Z', exceptDates: [], lastYear: 2027 } }] });
    expect(finite).not.toContain('FREQ=YEARLY');
  });

  it('nouvelle dernière date d’une série déjà longue : seules les séances ajoutées comptent', () => {
    expect(untilProblem('2027-01-04', 'weekly', '2028-09-25', 2)).toContain('au plus 60');
    expect(untilProblem('2027-01-04', 'weekly', '2028-09-25', 2, '2028-10-02')).toBeNull();
    expect(untilProblem('2027-01-04', 'weekly', '2028-10-30', 2, '2028-10-02')).toBeNull();
  });
});
