/**
 * Chantier R3 (audit du 18/12/2026, D-481) — calcul pur :
 * - horizon d'une série « jusqu'à la fermeture du projet » : date de fin prévue du projet, jamais moins de trois mois devant ;
 *   tranches d'au plus 60 séances ;
 * - heures d'une invitation qui se répète : début, fin, fuseau (connu, flottant, inconnu, heure universelle et changement d'heure),
 *   séances modifiées à d'autres heures, invitation sans heure (journée entière), cas que l'outil ne sait pas reprendre (dits).
 */
import { describe, expect, it } from 'vitest';
import { readInvitation } from '../../src/core/meetings/invitation';
import { INVITATION_SERIES_TEXTS as T } from '../../src/core/meetings/invitation-series';
import { endlessHorizon, endlessUntil, PROJECT_PLANNED_END_FIELD, projectPlannedEnd, seriesDates, SERIES_MAX_SESSIONS, trancheOf } from '../../src/core/meetings/recurrence';

const PARIS = 'Europe/Paris';

describe('horizon d’une série jusqu’à la fermeture du projet', () => {
  it('date de fin prévue lue dans la fiche du projet ; vide ou illisible : aucune', () => {
    expect(PROJECT_PLANNED_END_FIELD).toBe('date_fin');
    expect(projectPlannedEnd({ fields: { date_fin: '2027-09-30' } })).toBe('2027-09-30');
    expect(projectPlannedEnd({ fields: { date_fin: null } })).toBeNull();
    expect(projectPlannedEnd({ fields: { date_fin: '30/09/2027' } })).toBeNull();
    expect(projectPlannedEnd({ fields: {} })).toBeNull();
  });

  it('au moins la date de fin prévue, jamais moins de trois mois devant (vide, proche, lointaine, dépassée)', () => {
    expect(endlessHorizon('2027-01-04', null)).toBe('2027-04-06');
    expect(endlessHorizon('2027-01-04', '2027-02-01')).toBe('2027-04-06');
    expect(endlessHorizon('2027-01-04', '2027-09-30')).toBe('2027-09-30');
    expect(endlessHorizon('2027-10-04', '2027-09-30')).toBe('2028-01-04');
    expect(endlessUntil('2027-01-04', 'weekly', '2027-01-04', '2027-09-30')).toBe('2027-09-27');
    expect(endlessUntil('2027-01-04', 'monthly_day', '2027-01-04', null)).toBe('2027-04-04');
  });

  it('tranche d’au plus 60 séances : la suivante repartira de sa dernière date', () => {
    const all = seriesDates('2027-01-04', 'weekly', '2031-12-31', 1000);
    const t = trancheOf(all, '2031-12-31');
    expect(t.dates).toHaveLength(SERIES_MAX_SESSIONS);
    expect(t.until).toBe(t.dates.at(-1));
    expect(trancheOf(all.slice(0, 10), '2027-03-10')).toEqual({ dates: all.slice(0, 10), until: '2027-03-10' });
  });
});

const cal = (...lines: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...lines, 'END:VCALENDAR', ''].join('\r\n');
const event = (...lines: string[]) => cal('BEGIN:VEVENT', 'UID:s@partenaire.example.invalid', 'SUMMARY:Comité', ...lines, 'END:VEVENT');
const read = (text: string) => {
  const r = readInvitation(text, undefined, { timeZone: PARIS });
  if (!r.ok) throw new Error(r.refusal);
  return r.invitation;
};

describe('heures d’une invitation qui se répète', () => {
  it('fuseau écrit et connu : heures de début et de fin, dans ce fuseau ; plus dans la description', () => {
    const inv = read(event('DTSTART;TZID=Europe/Paris:20270105T100000', 'DTEND;TZID=Europe/Paris:20270105T113000', 'RRULE:FREQ=WEEKLY;COUNT=30'));
    expect(inv.repeat?.hours).toEqual({ start: '10:00', end: '11:30', timeZone: PARIS, sessions: [] });
    expect(inv.problems).toEqual([]);
  });

  it('autre fuseau : gardé tel quel (l’heure reste celle de ce fuseau, même au changement d’heure)', () => {
    const inv = read(event('DTSTART;TZID=America/New_York:20270105T090000', 'DTEND;TZID=America/New_York:20270105T100000', 'RRULE:FREQ=WEEKLY;COUNT=20'));
    expect(inv.repeat?.hours).toMatchObject({ start: '09:00', end: '10:00', timeZone: 'America/New_York' });
  });

  it('fin écrite dans un autre fuseau que le début : ramenée au fuseau du début', () => {
    const inv = read(event('DTSTART;TZID=Europe/Paris:20270105T100000', 'DTEND:20270105T100000Z', 'RRULE:FREQ=WEEKLY;COUNT=4'));
    expect(inv.repeat?.hours).toMatchObject({ start: '10:00', end: '11:00', timeZone: PARIS });
  });

  it('heure flottante : fuseau du poste', () => {
    const inv = read(event('DTSTART:20270105T100000', 'DTEND:20270105T110000', 'RRULE:FREQ=WEEKLY;COUNT=4'));
    expect(inv.repeat?.hours).toMatchObject({ start: '10:00', end: '11:00', timeZone: PARIS });
  });

  it('heure universelle, même heure du poste pour toutes les séances : heure du poste', () => {
    const inv = read(event('DTSTART:20270105T090000Z', 'DTEND:20270105T100000Z', 'RRULE:FREQ=WEEKLY;COUNT=6'));
    expect(inv.repeat?.hours).toMatchObject({ start: '10:00', end: '11:00', timeZone: PARIS });
    expect(inv.problems).toEqual([]);
  });

  it('heure universelle et changement d’heure entre deux séances : heure universelle gardée (exacte), et c’est dit', () => {
    const inv = read(event('DTSTART:20270105T090000Z', 'DTEND:20270105T100000Z', 'RRULE:FREQ=WEEKLY;COUNT=20'));
    expect(inv.repeat?.hours).toMatchObject({ start: '09:00', end: '10:00', timeZone: 'UTC' });
    expect(inv.problems).toEqual([T.hoursUtc('09:00')]);
  });

  it('heure universelle un autre jour qu’à l’heure du poste, et qui change avec l’heure d’été : non reprise, dit justement', () => {
    const inv = read(event('DTSTART:20270104T233000Z', 'DTEND:20270105T000000Z', 'RRULE:FREQ=WEEKLY;COUNT=20'));
    expect(inv.repeat?.hours).toBeNull();
    expect(inv.problems).toEqual([T.hoursUtcOtherDay]);
  });

  it('sans heure : journée entière, acceptée', () => {
    const inv = read(event('DTSTART;VALUE=DATE:20270105', 'DTEND;VALUE=DATE:20270106', 'RRULE:FREQ=WEEKLY;COUNT=4'));
    expect(inv.repeat).toMatchObject({ rhythm: 'weekly', hours: null });
    expect(inv.problems).toEqual([]);
  });

  it('sans heure de fin : début repris, fin demandée ; fin un autre jour : heures non reprises ; dit chaque fois', () => {
    const noEnd = read(event('DTSTART;TZID=Europe/Paris:20270105T100000', 'RRULE:FREQ=WEEKLY;COUNT=4'));
    expect(noEnd.repeat?.hours).toMatchObject({ start: '10:00', end: null });
    expect(noEnd.problems).toEqual([T.hoursNoEnd]);
    const night = read(event('DTSTART;TZID=Europe/Paris:20270105T230000', 'DTEND;TZID=Europe/Paris:20270106T010000', 'RRULE:FREQ=WEEKLY;COUNT=4'));
    expect(night.repeat?.hours).toBeNull();
    expect(night.problems).toEqual([T.hoursOtherDay]);
  });

  it('fuseau au nom Windows inconnu du poste : heures reprises telles qu’écrites, à l’heure du poste, et dit', () => {
    const inv = read(event('DTSTART;TZID=Romance Standard Time:20270105T100000', 'DTEND;TZID=Romance Standard Time:20270105T110000', 'RRULE:FREQ=WEEKLY;COUNT=4'));
    expect(inv.repeat?.hours).toMatchObject({ start: '10:00', end: '11:00', timeZone: PARIS });
    expect(inv.problems).toContain(T.hoursUnknownZone('Romance Standard Time'));
  });

  it('séance modifiée seule : ses heures propres ; journée entière ; même heure qu’ailleurs ou annulée : rien de propre', () => {
    const text = cal(
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Comité', 'DTSTART;TZID=Europe/Paris:20270105T100000', 'DTEND;TZID=Europe/Paris:20270105T110000', 'RRULE:FREQ=WEEKLY;COUNT=6', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Comité', 'RECURRENCE-ID;TZID=Europe/Paris:20270112T100000', 'DTSTART;TZID=Europe/Paris:20270112T140000', 'DTEND;TZID=Europe/Paris:20270112T153000', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Comité', 'RECURRENCE-ID;TZID=Europe/Paris:20270119T100000', 'DTSTART;TZID=Europe/Paris:20270120T100000', 'DTEND;TZID=Europe/Paris:20270120T110000', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Comité', 'RECURRENCE-ID;TZID=Europe/Paris:20270126T100000', 'DTSTART;VALUE=DATE:20270126', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Comité', 'RECURRENCE-ID;TZID=Europe/Paris:20270202T100000', 'STATUS:CANCELLED', 'DTSTART;TZID=Europe/Paris:20270202T160000', 'DTEND;TZID=Europe/Paris:20270202T170000', 'END:VEVENT',
    );
    const inv = read(text);
    expect(inv.repeat?.hours?.sessions).toEqual([
      { date: '2027-01-12', hours: { start: '14:00', end: '15:30', timeZone: PARIS } },
      { date: '2027-01-26', hours: null },
    ]);
    expect(inv.repeat?.moves).toEqual([{ date: '2027-01-19', to: '2027-01-20' }]);
    expect(inv.repeat?.skip).toEqual(['2027-02-02']);
    // Plus de phrase « reportez cette heure » : l'heure est reprise.
    expect(inv.problems.filter((p) => p.includes('reportez'))).toEqual([]);
  });

  it('séance modifiée en heure universelle, série à l’heure du poste : convertie avant d’être comparée', () => {
    const text = cal(
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Comité', 'DTSTART:20270105T090000Z', 'DTEND:20270105T100000Z', 'RRULE:FREQ=WEEKLY;COUNT=4', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Comité', 'RECURRENCE-ID:20270112T090000Z', 'DTSTART:20270112T090000Z', 'DTEND:20270112T100000Z', 'END:VEVENT',
      'BEGIN:VEVENT', 'UID:s@x.invalid', 'SUMMARY:Comité', 'RECURRENCE-ID:20270119T090000Z', 'DTSTART:20270119T130000Z', 'DTEND:20270119T140000Z', 'END:VEVENT',
    );
    const inv = read(text);
    expect(inv.repeat?.hours).toEqual({ start: '10:00', end: '11:00', timeZone: PARIS, sessions: [{ date: '2027-01-19', hours: { start: '14:00', end: '15:00', timeZone: PARIS } }] });
  });

  it('invitation d’une seule réunion : inchangée (heure dans la description, comme avant)', () => {
    const inv = read(event('DTSTART;TZID=Europe/Paris:20270105T100000', 'DTEND;TZID=Europe/Paris:20270105T110000'));
    expect(inv.repeat).toBeNull();
    expect(inv.time).toBe('10:00');
  });
});
