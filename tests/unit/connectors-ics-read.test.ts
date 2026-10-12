/**
 * Chantier M, mission 4 (b) — lecture d'un agenda iCalendar (`parseIcs`), base de l'import `.ics` et de CalDAV.
 */
import { describe, expect, it } from 'vitest';
import { icsTable } from '../../src/core/imports/ics';
import { buildIcs, parseIcs, unescapeText } from '../../src/core/connectors/ics';

const cal = (...body: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Essai//FR', ...body, 'END:VCALENDAR'].join('\r\n') + '\r\n';

describe('lecture iCalendar (parseIcs)', () => {
  it('aller-retour avec l’écriture de Project OS : identifiants, dates, texte échappé et replié, catégories', () => {
    const summary = 'Comité ; budget, 2027 \\ « suivi » — une ligne assez longue pour être repliée plusieurs fois par l’écriture ICS';
    const text = buildIcs({
      calendarName: 'Refonte, intranet',
      stamp: '2026-10-01T08:00:00Z',
      events: [
        { uid: 'a1@project-os', date: '2026-10-05', summary, description: 'Ligne 1\nLigne 2', categories: ['Jalon', 'Phase; 2'], sequence: 3, lastModified: '2026-09-30T10:11:12Z' },
        { uid: 'b2@project-os', date: '2026-12-31', summary: 'Fin d’année', description: '', categories: [], sequence: 0, lastModified: null },
      ],
    });
    const r = parseIcs(text);
    expect(r.problems).toEqual([]);
    expect(r.calendarName).toBe('Refonte, intranet');
    expect(r.events).toHaveLength(2);
    expect(r.events[0]).toMatchObject({ uid: 'a1@project-os', date: '2026-10-05', time: null, timeZone: null, endDate: '2026-10-06', summary, description: 'Ligne 1\nLigne 2', categories: ['Jalon', 'Phase; 2'], sequence: 3, lastModified: '2026-09-30T10:11:12.000Z', recurring: false });
    expect(r.events[1]).toMatchObject({ uid: 'b2@project-os', date: '2026-12-31', endDate: '2027-01-01', description: '', categories: [] });
  });

  it('dates avec heure : UTC, fuseau nommé (non converti), heure flottante ; composants imbriqués ignorés', () => {
    const r = parseIcs(
      cal(
        'BEGIN:VTIMEZONE', 'TZID:Europe/Paris', 'BEGIN:STANDARD', 'DTSTART:19701025T030000', 'END:STANDARD', 'END:VTIMEZONE',
        'BEGIN:VEVENT', 'UID:x', 'DTSTART:20261001T233000Z', 'SUMMARY:UTC', 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'DESCRIPTION:alarme', 'END:VALARM', 'END:VEVENT',
        'BEGIN:VEVENT', 'UID:y', 'DTSTART;TZID="Europe/Paris":20261002T090000', 'DTEND;TZID=Europe/Paris:20261002T103000', 'SUMMARY:Paris', 'STATUS:confirmed', 'END:VEVENT',
        'BEGIN:VEVENT', 'UID:z', 'DTSTART:20261003T140000', 'SUMMARY:Flottante', 'END:VEVENT',
      ),
    );
    expect(r.problems).toEqual([]);
    expect(r.events.map((e) => [e.uid, e.date, e.time, e.timeZone])).toEqual([
      ['x', '2026-10-01', '23:30', 'UTC'],
      ['y', '2026-10-02', '09:00', 'Europe/Paris'],
      ['z', '2026-10-03', '14:00', null],
    ]);
    expect(r.events[0]!.description).toBe(''); // la description de l'alarme n'est pas celle de l'événement
    expect(r.events[1]).toMatchObject({ endDate: '2026-10-02', status: 'CONFIRMED' });
  });

  it('LF seul, repli par tabulation, marque d’ordre des octets, SUMMARY avec « : » et paramètres entre guillemets', () => {
    const text = '﻿BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:u1\nDTSTART;VALUE=DATE:20261010\nSUMMARY;LANGUAGE=fr:Point : budget\n\t et risques\nEND:VEVENT\nEND:VCALENDAR\n';
    const r = parseIcs(text);
    expect(r.problems).toEqual([]);
    expect(r.events[0]).toMatchObject({ uid: 'u1', date: '2026-10-10', summary: 'Point : budget et risques' });
  });

  it('refus nommés : sans UID, date illisible, date impossible, doublon, récurrence, fichier sans agenda ou incomplet', () => {
    const r = parseIcs(
      cal(
        'BEGIN:VEVENT', 'DTSTART:20261001', 'SUMMARY:Sans UID', 'END:VEVENT',
        'BEGIN:VEVENT', 'UID:d1', 'DTSTART:2026-10-01', 'END:VEVENT',
        'BEGIN:VEVENT', 'UID:d2', 'DTSTART;VALUE=DATE:20260231', 'END:VEVENT',
        'BEGIN:VEVENT', 'UID:ok', 'DTSTART;VALUE=DATE:20261101', 'RRULE:FREQ=WEEKLY', 'END:VEVENT',
        'BEGIN:VEVENT', 'UID:ok', 'DTSTART;VALUE=DATE:20261102', 'END:VEVENT',
        'ligne sans deux-points',
      ),
    );
    expect(r.events.map((e) => [e.uid, e.date, e.recurring])).toEqual([['ok', '2026-11-01', true]]);
    expect(r.problems.join('\n')).toMatch(/sans identifiant \(UID\)/);
    expect(r.problems.join('\n')).toMatch(/« d1 » : date de début absente ou illisible/);
    expect(r.problems.join('\n')).toMatch(/« d2 » : date de début absente ou illisible/);
    expect(r.problems.join('\n')).toMatch(/première occurrence/);
    expect(r.problems.join('\n')).toMatch(/« ok » en double/);
    expect(r.problems.join('\n')).toMatch(/illisible, ignorée/);
    expect(parseIcs('bonjour').problems[0]).toMatch(/BEGIN:VCALENDAR absent/);
    expect(parseIcs('BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:a\r\n').problems.join('\n')).toMatch(/incomplet/);
  });

  it('conserve les secondes et la fin horodatée sans la confondre avec une fin de journée entière', () => {
    const text = cal('BEGIN:VEVENT', 'UID:precis', 'DTSTART:20261020T003045Z', 'DTEND;TZID=Europe/Paris:20261020T123017', 'END:VEVENT');
    const parsed = parseIcs(text);
    expect(parsed.problems).toEqual([]);
    expect(parsed.events[0]).toMatchObject({ time: '00:30:45', timeZone: 'UTC', endDate: '2026-10-20', endTime: '12:30:17', endTimeZone: 'Europe/Paris' });
    const read = icsTable(text);
    const row = Object.fromEntries(read.table.headers.map((key, index) => [key, read.table.rows[0]!.cells[index]]));
    expect(row).toMatchObject({ 'Heure': '00:30:45', 'Fin exclusive (journée entière)': '', 'Fin (date-heure)': '2026-10-20', 'Heure de fin': '12:30:17', 'Fuseau de fin': 'Europe/Paris' });
    const allDay = icsTable(cal('BEGIN:VEVENT', 'UID:jour', 'DTSTART;VALUE=DATE:20261020', 'DTEND;VALUE=DATE:20261021', 'END:VEVENT'));
    expect(allDay.table.rows[0]!.cells.slice(6)).toEqual(['2026-10-21', '', '', '', '', '']);
  });

  it.each(['DTSTART:20261020T003099Z', 'DTSTART;VALUE=DATE:20261020T003000', 'DTSTART;VALUE=DATE-TIME:20261020', 'DTSTART;TZID=Europe/Paris:20261020T003000Z'])(
    'signale une date/heure invalide sans la tronquer : %s', (start) => {
      const parsed = icsTable(cal('BEGIN:VEVENT', 'UID:invalide', start, 'END:VEVENT'));
      expect(parsed.problems.join(' ')).toContain('illisible');
      expect(parsed.table.rows).toHaveLength(0);
    },
  );

  it('refuse de perdre une durée qui détermine la fin', () => {
    const read = icsTable(cal('BEGIN:VEVENT', 'UID:duree', 'DTSTART:20261020T120000', 'DURATION:PT1H30M', 'END:VEVENT'));
    expect(read.problems.join(' ')).toContain('DURATION non prise en charge');
  });

  it('déséchappement : barre oblique, point-virgule, virgule, retour à la ligne', () => {
    expect(unescapeText('a\\\\b\\;c\\,d\\ne\\Nf')).toBe('a\\b;c,d\ne\nf');
  });
});
