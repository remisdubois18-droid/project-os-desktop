/** D-1256 : une réunion d'un autre fuseau se dit à l'heure d'ici, au bon jour. */
import { describe, expect, it } from 'vitest';
import type { MeetingSummary } from '../../src/core/contracts/api/meetings';
import { hoursHere, hoursWithHere, meetingHere, startWithHere } from '../../src/core/meetings/here';

const PARIS = 'Europe/Paris';
const at = (start: string, end: string, timeZone: string) => ({ start, end, timeZone });
const meeting = (date: string | null, hours: ReturnType<typeof at> | null) => ({ item: { id: 'm' }, date, hours }) as unknown as MeetingSummary;

describe('heure d’ici', () => {
  it('même fuseau, sans heures ou fuseau inconnu : rien de plus', () => {
    expect(hoursHere('2026-12-31', at('08:00', '09:00', PARIS), PARIS)).toBeNull();
    expect(hoursHere('2026-12-31', null, PARIS)).toBeNull();
    expect(hoursHere('2026-12-31', at('08:00', '09:00', 'Nulle/Part'), PARIS)).toBeNull();
    // Autre fuseau, même heure : « 09 h 00 (09 h 00 ici) » n'apprendrait rien.
    expect(hoursHere('2026-12-31', at('08:00', '09:00', 'Europe/Brussels'), PARIS)).toBeNull();
    expect(startWithHere('2026-12-31', at('08:00', '09:00', 'Europe/Brussels'), PARIS)).toBe('08 h 00 (fuseau Europe/Brussels)');
    const m = meeting('2026-12-31', at('08:00', '09:00', PARIS));
    expect(meetingHere(m, PARIS)).toBe(m);
    expect(meetingHere(meeting(null, at('08:00', '09:00', 'Asia/Tokyo')), PARIS).away).toBeUndefined();
  });
  it('le jour change avec le fuseau, et il est dit', () => {
    expect(hoursHere('2026-12-31', at('08:00', '09:00', 'Australia/Sydney'), PARIS)).toEqual({ date: '2026-12-30', start: '22:00', end: '23:00', endDate: '2026-12-30' });
    expect(hoursWithHere('2026-12-31', at('08:00', '09:00', 'Australia/Sydney'), PARIS)).toBe('08 h 00 – 09 h 00 (fuseau Australia/Sydney), soit 22 h 00 – 23 h 00 ici, le 30/12/2026');
    expect(hoursWithHere('2026-07-01', at('10:00', '11:30', 'Europe/London'), PARIS)).toBe('10 h 00 – 11 h 30 (fuseau Europe/London), soit 11 h 00 – 12 h 30 ici');
    expect(hoursWithHere(null, at('10:00', '11:00', 'Europe/London'), PARIS)).toBe('10 h 00 – 11 h 00 (fuseau Europe/London)');
  });
  it('devant un titre, à côté de la date de là-bas : les deux heures', () => {
    expect(startWithHere('2026-12-31', at('08:00', '09:00', 'Australia/Sydney'), PARIS)).toBe('08 h 00 (22 h 00 ici, le 30/12/2026)');
    expect(startWithHere('2026-07-01', at('10:00', '11:30', 'Europe/London'), PARIS)).toBe('10 h 00 (11 h 00 ici)');
    expect(startWithHere('2026-07-01', at('10:00', '11:30', PARIS), PARIS)).toBe('10 h 00');
    expect(startWithHere(null, at('10:00', '11:30', 'Europe/London'), PARIS)).toBe('10 h 00 (fuseau Europe/London)');
  });
  it('« Ma journée » la range à son jour d’ici ; une fin après minuit reste dite', () => {
    expect(meetingHere(meeting('2026-12-31', at('08:00', '09:00', 'Australia/Sydney')), PARIS)).toMatchObject({
      date: '2026-12-30',
      hours: { start: '22:00', end: '23:00', timeZone: PARIS },
      away: { start: '22 h 00 (08 h 00, fuseau Australia/Sydney)' },
    });
    const late = meetingHere(meeting('2026-12-30', at('17:30', '19:00', 'America/New_York')), PARIS);
    expect(late).toMatchObject({ date: '2026-12-30', hours: { start: '23:30', end: '24:00' }, away: { whole: '23 h 30 – 01 h 00 (17 h 30 – 19 h 00, fuseau America/New_York)' } });
  });
});
