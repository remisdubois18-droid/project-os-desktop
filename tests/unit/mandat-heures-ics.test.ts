/**
 * Mandat D-288, tranche heures (L2bis-A4) — agenda exporté avec les heures de la réunion : mise en forme `DTSTART`/`DTEND`
 * avec fuseau (règle unique, essayée à l'heure d'été et d'hiver), `VTIMEZONE` lu dans la base des fuseaux du poste, journée
 * entière inchangée, `SEQUENCE` montée à chaque déplacement sous le même `UID`, échappement, relecture.
 */
import { describe, expect, it } from 'vitest';
import { planCalendar, type CalendarInput, type CalendarLinkBase } from '../../src/core/connectors/calendar';
import { buildIcs, icsZonedProperty, parseIcs, unfoldIcs, vtimezoneLines, zoneOffsetMinutes, zoneTransitions, type CalendarEvent } from '../../src/core/connectors/ics';
import { MEETING_HOURS_ORDER_REFUSAL, meetingHoursLabel, meetingHoursOfRow, meetingHoursSchema, type MeetingHours } from '../../src/core/contracts/api/meetings';
import { canonicalJson } from '../../src/core/domain/canonical';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';

const STAMP = '2026-12-11T08:00:00.000Z';
const PARIS = 'Europe/Paris';

const event = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  uid: 'r1@project-os',
  date: '2026-07-15',
  summary: 'R-1 — Comité de pilotage',
  description: 'Projet : Refonte',
  categories: ['Réunion'],
  sequence: 0,
  lastModified: null,
  ...over,
});
const ics = (events: CalendarEvent[]) => buildIcs({ calendarName: 'Projet', events, stamp: STAMP });

describe('mise en forme d’un début ou d’une fin à heures (règle unique)', () => {
  it('heure locale du fuseau, sans conversion, été comme hiver ; UTC en Z', () => {
    expect(icsZonedProperty('DTSTART', '2026-07-15', '14:00', PARIS)).toBe('DTSTART;TZID=Europe/Paris:20260715T140000');
    expect(icsZonedProperty('DTEND', '2026-01-15', '09:30', PARIS)).toBe('DTEND;TZID=Europe/Paris:20260115T093000');
    expect(icsZonedProperty('DTSTART', '2026-07-15', '14:00', 'UTC')).toBe('DTSTART:20260715T140000Z');
  });

  it('décalages lus dans la base des fuseaux : Paris +1 h en hiver, +2 h en été ; New York −5 h et −4 h', () => {
    expect(zoneOffsetMinutes(PARIS, Date.UTC(2026, 0, 15, 12))).toBe(60);
    expect(zoneOffsetMinutes(PARIS, Date.UTC(2026, 6, 15, 12))).toBe(120);
    expect(zoneOffsetMinutes('America/New_York', Date.UTC(2026, 0, 15, 12))).toBe(-300);
    expect(zoneOffsetMinutes('America/New_York', Date.UTC(2026, 6, 15, 12))).toBe(-240);
  });

  it('changements d’heure de 2026 à Paris : 29 mars à 1 h UTC, 25 octobre à 1 h UTC', () => {
    expect(zoneTransitions(PARIS, Date.UTC(2026, 0, 1), Date.UTC(2027, 0, 1))).toEqual([
      { at: Date.UTC(2026, 2, 29, 1), from: 60, to: 120 },
      { at: Date.UTC(2026, 9, 25, 1), from: 120, to: 60 },
    ]);
  });

  it('VTIMEZONE de Paris : heure d’hiver au 1er janvier, heure d’été le 29 mars à 2 h, retour le 25 octobre à 3 h', () => {
    expect(vtimezoneLines(PARIS, [2026])).toEqual([
      'BEGIN:VTIMEZONE',
      'TZID:Europe/Paris',
      'BEGIN:STANDARD',
      'DTSTART:20260101T000000',
      'TZOFFSETFROM:+0100',
      'TZOFFSETTO:+0100',
      'END:STANDARD',
      'BEGIN:DAYLIGHT',
      'DTSTART:20260329T020000',
      'TZOFFSETFROM:+0100',
      'TZOFFSETTO:+0200',
      'END:DAYLIGHT',
      'BEGIN:STANDARD',
      'DTSTART:20261025T030000',
      'TZOFFSETFROM:+0200',
      'TZOFFSETTO:+0100',
      'END:STANDARD',
      'END:VTIMEZONE',
    ]);
  });

  it('fuseau sans heure d’été (Tokyo) : une seule observance ; hémisphère sud (Sydney) : été en janvier', () => {
    expect(vtimezoneLines('Asia/Tokyo', [2026])).toEqual(['BEGIN:VTIMEZONE', 'TZID:Asia/Tokyo', 'BEGIN:STANDARD', 'DTSTART:20260101T000000', 'TZOFFSETFROM:+0900', 'TZOFFSETTO:+0900', 'END:STANDARD', 'END:VTIMEZONE']);
    const sydney = vtimezoneLines('Australia/Sydney', [2026]);
    expect(sydney.slice(2, 7)).toEqual(['BEGIN:DAYLIGHT', 'DTSTART:20260101T000000', 'TZOFFSETFROM:+1100', 'TZOFFSETTO:+1100', 'END:DAYLIGHT']);
    expect(sydney).toEqual(expect.arrayContaining(['DTSTART:20260405T030000', 'DTSTART:20261004T020000']));
  });
});

describe('fichier ICS avec heures', () => {
  it('réunion à heures : DTSTART et DTEND avec TZID, VTIMEZONE avant les événements, créneau occupé', () => {
    const lines = unfoldIcs(ics([event({ hours: { start: '14:00', end: '15:30', timeZone: PARIS } })]));
    expect(lines).toEqual(expect.arrayContaining(['DTSTART;TZID=Europe/Paris:20260715T140000', 'DTEND;TZID=Europe/Paris:20260715T153000', 'TRANSP:OPAQUE', 'TZID:Europe/Paris']));
    expect(lines.indexOf('BEGIN:VTIMEZONE')).toBeGreaterThan(-1);
    expect(lines.indexOf('BEGIN:VTIMEZONE')).toBeLessThan(lines.indexOf('BEGIN:VEVENT'));
    expect(lines.filter((l) => l === 'BEGIN:VTIMEZONE')).toHaveLength(1);
    expect(lines.some((l) => l.startsWith('DTSTART;VALUE=DATE'))).toBe(false);
  });

  it('heure d’hiver : même mise en forme locale, VTIMEZONE de l’année de l’événement', () => {
    const lines = unfoldIcs(ics([event({ date: '2027-01-12', hours: { start: '09:00', end: '10:00', timeZone: PARIS } })]));
    expect(lines).toEqual(expect.arrayContaining(['DTSTART;TZID=Europe/Paris:20270112T090000', 'DTEND;TZID=Europe/Paris:20270112T100000', 'DTSTART:20270101T000000', 'DTSTART:20270328T020000']));
  });

  it('journée entière inchangée : VALUE=DATE, lendemain exclusif, transparent, aucun VTIMEZONE', () => {
    const lines = unfoldIcs(ics([event()]));
    expect(lines).toEqual(expect.arrayContaining(['DTSTART;VALUE=DATE:20260715', 'DTEND;VALUE=DATE:20260716', 'TRANSP:TRANSPARENT']));
    expect(lines).not.toContain('BEGIN:VTIMEZONE');
  });

  it('fuseau UTC : valeurs en Z, sans VTIMEZONE', () => {
    const lines = unfoldIcs(ics([event({ hours: { start: '08:00', end: '09:00', timeZone: 'UTC' } })]));
    expect(lines).toEqual(expect.arrayContaining(['DTSTART:20260715T080000Z', 'DTEND:20260715T090000Z']));
    expect(lines).not.toContain('BEGIN:VTIMEZONE');
  });

  it('relecture : heure, fin et fuseau retrouvés ; titre échappé ; deux fuseaux, deux VTIMEZONE', () => {
    const text = ics([
      event({ summary: 'R-1 — Copil; budget, planning \\ risques', hours: { start: '14:00', end: '15:30', timeZone: PARIS } }),
      event({ uid: 'r2@project-os', hours: { start: '10:00', end: '11:00', timeZone: 'America/New_York' } }),
    ]);
    const parsed = parseIcs(text);
    expect(parsed.problems).toEqual([]);
    expect(parsed.events[0]).toMatchObject({ summary: 'R-1 — Copil; budget, planning \\ risques', date: '2026-07-15', time: '14:00', timeZone: PARIS, endDate: '2026-07-15', endTime: '15:30', endTimeZone: PARIS });
    expect(parsed.events[1]).toMatchObject({ time: '10:00', timeZone: 'America/New_York' });
    expect(unfoldIcs(text)).toContain('SUMMARY:R-1 — Copil\\; budget\\, planning \\\\ risques');
    expect(unfoldIcs(text).filter((l) => l === 'BEGIN:VTIMEZONE')).toHaveLength(2);
  });
});

describe('heures dans le contrat', () => {
  it('fin avant ou égale au début refusée, en le disant ; format HH:MM', () => {
    expect(meetingHoursSchema.safeParse({ start: '14:00', end: '15:00', timeZone: PARIS }).success).toBe(true);
    for (const end of ['13:59', '14:00']) {
      const r = meetingHoursSchema.safeParse({ start: '14:00', end, timeZone: PARIS });
      expect(r.success).toBe(false);
      expect(r.error!.issues[0]!.message).toBe(MEETING_HOURS_ORDER_REFUSAL);
    }
    expect(meetingHoursSchema.safeParse({ start: '24:00', end: '24:30' }).success).toBe(false);
    expect(meetingHoursSchema.safeParse({ start: '9:00', end: '10:00' }).success).toBe(false);
  });

  it('libellé lisible ; fuseau nommé seulement s’il diffère de celui du poste ; ligne incomplète = journée entière', () => {
    const h: MeetingHours = { start: '14:00', end: '15:30', timeZone: PARIS };
    expect(meetingHoursLabel(h, PARIS)).toBe('14 h 00 – 15 h 30');
    expect(meetingHoursLabel(h, 'America/New_York')).toBe('14 h 00 – 15 h 30 (fuseau Europe/Paris)');
    expect(meetingHoursLabel(null)).toBe('Journée entière');
    expect(meetingHoursOfRow({ start_time: '14:00', end_time: null, time_zone: PARIS })).toBeNull();
    expect(meetingHoursOfRow({ start_time: '14:00', end_time: '15:30', time_zone: PARIS })).toEqual(h);
  });
});

/* ------------------------------------------------------------------ Plan de l'agenda */

const def = {
  phases: [],
  objectTypes: [
    { key: 'reunion', label: 'Réunion', traits: ['meeting'], workflow: 'reunion', fields: [{ key: 'date_reunion', label: 'Date', type: 'date' }], roles: { date: 'date_reunion' } },
    { key: 'action', label: 'Action', traits: ['action'], workflow: 'reunion', fields: [{ key: 'echeance', label: 'Échéance', type: 'date' }], roles: { due: 'echeance' } },
  ],
  workflows: [{ key: 'reunion', initial: 'prevue', states: [{ key: 'prevue', label: 'Prévue', category: 'todo' }], transitions: [] }],
} as unknown as MethodDefinition;

const item = (id: string, typeKey: string, fields: Record<string, string>): Item =>
  ({ id, ref: id.toUpperCase(), title: 'Comité', typeKey, state: 'prevue', fields, deletedAt: null, updatedAt: '2026-12-01T10:00:00.000Z' }) as unknown as Item;

function plan(items: Item[], hours: [string, MeetingHours][], previous = new Map<string, CalendarLinkBase>()) {
  const input: CalendarInput = {
    def,
    projectId: 'p1',
    projectName: 'Refonte',
    config: { direction: 'outgoing', calendarName: 'Projet', include: { actions: true, milestones: false, meetings: true } } as CalendarInput['config'],
    items,
    phases: [],
    previous,
    meetingHours: new Map(hours),
  };
  return planCalendar(input);
}

describe('plan de l’agenda avec heures', () => {
  it('réunion déplacée deux fois (jour, puis heures) : même UID, SEQUENCE 0, 1, 2 ; lignes de l’analyse avec l’horaire', () => {
    const h1: MeetingHours = { start: '14:00', end: '15:00', timeZone: PARIS };
    const p0 = plan([item('r1', 'reunion', { date_reunion: '2026-10-20' })], [['r1', h1]]);
    expect(p0.events).toEqual([expect.objectContaining({ uid: 'r1@project-os', sequence: 0, hours: h1, date: '2026-10-20' })]);
    expect(p0.events[0]!.description).toContain('Date : 20/10/2026, 14 h 00 – 15 h 00 (Europe/Paris)');
    expect(p0.rows[0]).toMatchObject({ status: 'create', changes: [{ label: 'Date', result: '20/10/2026, 14 h 00 – 15 h 00 (Europe/Paris)' }] });
    const p1 = plan([item('r1', 'reunion', { date_reunion: '2026-10-22' })], [['r1', h1]], p0.links);
    expect(p1.events[0]).toMatchObject({ uid: 'r1@project-os', sequence: 1, date: '2026-10-22' });
    const h2: MeetingHours = { start: '16:00', end: '17:30', timeZone: PARIS };
    const p2 = plan([item('r1', 'reunion', { date_reunion: '2026-10-22' })], [['r1', h2]], p1.links);
    expect(p2.events[0]).toMatchObject({ uid: 'r1@project-os', sequence: 2, hours: h2 });
    expect(p2.rows[0]).toMatchObject({ status: 'update', changes: [{ label: 'Date', base: '22/10/2026, 14 h 00 – 15 h 00 (Europe/Paris)', result: '22/10/2026, 16 h 00 – 17 h 30 (Europe/Paris)' }] });
    const p3 = plan([item('r1', 'reunion', { date_reunion: '2026-10-22' })], [['r1', h2]], p2.links);
    expect(p3.events[0]!.sequence).toBe(2);
    expect(p3.rows[0]!.status).toBe('unchanged');
  });

  it('heures retirées : journée entière, SEQUENCE montée ; une échéance ignore les heures ; fuseau inconnu : journée entière', () => {
    const h: MeetingHours = { start: '14:00', end: '15:00', timeZone: PARIS };
    const p0 = plan([item('r1', 'reunion', { date_reunion: '2026-10-20' })], [['r1', h]]);
    const p1 = plan([item('r1', 'reunion', { date_reunion: '2026-10-20' })], [], p0.links);
    expect(p1.events[0]).toMatchObject({ sequence: 1 });
    expect(p1.events[0]!.hours).toBeUndefined();
    const a = plan([item('a1', 'action', { echeance: '2026-10-20' })], [['a1', h]]);
    expect(a.events[0]!.hours).toBeUndefined();
    const unknown = plan([item('r1', 'reunion', { date_reunion: '2026-10-20' })], [['r1', { ...h, timeZone: 'Inconnu/Nulle_Part' }]]);
    expect(unknown.events[0]!.hours).toBeUndefined();
  });

  it('journée entière : empreinte inchangée par cette tranche (aucun export existant ne voit sa SEQUENCE monter)', () => {
    const p = plan([item('r1', 'reunion', { date_reunion: '2026-10-20' })], []);
    const e = p.events[0]!;
    expect(p.links.get('r1@project-os')!.hash).toBe(canonicalJson({ date: e.date, summary: e.summary, description: e.description, categories: e.categories }));
  });
});
