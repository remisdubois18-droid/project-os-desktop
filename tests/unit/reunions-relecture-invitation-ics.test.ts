/**
 * Relecture des réunions, reunions-9 : les deux heures d'une invitation `.ics`, ramenées au fuseau du poste (`readInvitation`).
 * Une fin absente, un autre jour ou avant le début n'est jamais inventée. Données fictives.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseIcs } from '../../src/core/connectors/ics';
import { INVITATION_HOURS_NOTES, readInvitation } from '../../src/core/meetings/invitation';

const fixture = (name: string) => readFileSync(join(__dirname, '..', 'fixtures', 'mandat-ti-invitation', name), 'utf8');
const ics = (...lines: string[]) => ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:h', 'SUMMARY:Point', ...lines, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
const read = (text: string, timeZone = 'Europe/Paris') => {
  const r = readInvitation(text, undefined, { timeZone });
  if (!r.ok) throw new Error(r.refusal);
  return r.invitation;
};
const hours = (text: string, timeZone?: string) => {
  const { hours: h, hoursNote } = read(text, timeZone);
  return h ? [h.date, h.start, h.end, hoursNote] : [null, hoursNote];
};

describe('les deux heures, au fuseau du poste', () => {
  it('invitation en temps universel (UTC) : 14:00Z – 15:00Z', () => {
    const text = ics('DTSTART:20270107T140000Z', 'DTEND:20270107T150000Z');
    expect(hours(text)).toEqual(['2027-01-07', '15:00', '16:00', null]);
    expect(hours(text, 'UTC')).toEqual(['2027-01-07', '14:00', '15:00', null]);
  });

  it('fuseau nommé (Outlook ou IANA) ramené au poste ; heure sans fuseau : celle du poste', () => {
    expect(hours(fixture('teams.ics'))).toEqual(['2027-01-12', '14:00', '15:30', null]);
    expect(hours(fixture('teams.ics'), 'America/New_York')).toEqual(['2027-01-12', '08:00', '09:30', null]);
    expect(hours(ics('DTSTART;TZID=America/New_York:20270112T200000', 'DTEND;TZID=America/New_York:20270112T210000'))).toEqual(['2027-01-13', '02:00', '03:00', null]);
    expect(hours(ics('DTSTART:20270112T140000', 'DTEND:20270112T150000'))).toEqual(['2027-01-12', '14:00', '15:00', null]);
  });

  it('durée (DURATION) au lieu d’une fin ; elle reste signalée aux autres lecteurs d’agenda', () => {
    const text = ics('DTSTART:20270107T140000Z', 'DURATION:PT1H30M');
    expect(hours(text)).toEqual(['2027-01-07', '15:00', '16:30', null]);
    expect(parseIcs(text).events[0]!.duration).toBe('PT1H30M');
    expect(parseIcs(text).problems.join(' ')).toContain('durée DURATION non prise en charge');
  });
});

describe('une heure manque : dite, jamais inventée', () => {
  it.each([
    ['fin absente', [], INVITATION_HOURS_NOTES.noEnd],
    ['fin illisible', ['DTEND:bientôt'], INVITATION_HOURS_NOTES.noEnd],
    ['fin sans heure', ['DTEND;VALUE=DATE:20270108'], INVITATION_HOURS_NOTES.noEnd],
    ['fin dans un fuseau inconnu', ['DTEND;TZID=Fuseau maison:20270107T160000'], INVITATION_HOURS_NOTES.noEnd],
    ['durée illisible', ['DURATION:une heure'], INVITATION_HOURS_NOTES.noEnd],
    ['fin avant le début', ['DTEND:20270107T130000Z'], INVITATION_HOURS_NOTES.notAfter],
    ['fin égale au début', ['DURATION:PT0M'], INVITATION_HOURS_NOTES.notAfter],
    ['fin un autre jour', ['DTEND:20270108T100000Z'], INVITATION_HOURS_NOTES.otherDay],
    ['fin à minuit au poste', ['DTEND:20270107T230000Z'], INVITATION_HOURS_NOTES.otherDay],
    ['durée de plus d’un jour', ['DURATION:P1DT1H'], INVITATION_HOURS_NOTES.otherDay],
  ])('%s : le début seul est repris', (_, end, note) => {
    expect(hours(ics('DTSTART:20270107T140000Z', ...end))).toEqual(['2027-01-07', '15:00', null, note]);
  });

  it('même jour chez le partenaire, à cheval sur deux jours au poste : la fin n’est pas reprise', () => {
    expect(hours(ics('DTSTART;TZID=America/New_York:20270112T170000', 'DTEND;TZID=America/New_York:20270112T190000'))).toEqual(['2027-01-12', '23:00', null, INVITATION_HOURS_NOTES.otherDay]);
  });

  it('fuseau de début inconnu : aucune heure ; journée entière : aucune heure, rien à dire', () => {
    expect(hours(ics('DTSTART;TZID=Fuseau maison:20270107T140000', 'DTEND;TZID=Fuseau maison:20270107T150000'))).toEqual([null, INVITATION_HOURS_NOTES.unknownZone]);
    expect(hours(ics('DTSTART;VALUE=DATE:20270107', 'DTEND;VALUE=DATE:20270108'))).toEqual([null, null]);
  });

  it('chaque phrase tient en 25 mots', () => {
    for (const note of Object.values(INVITATION_HOURS_NOTES)) expect(note.split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length).toBeLessThanOrEqual(25);
  });
});
