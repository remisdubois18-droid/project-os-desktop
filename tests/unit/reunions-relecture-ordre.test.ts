/** Relecture des réunions : prochaine réunion et rappels (reunions-4), réunion précédente (reunions-11), au même ordre partout. */
import { describe, expect, it } from 'vitest';
import type { MeetingHours } from '../../src/core/contracts/api/meetings';
import type { Item } from '../../src/core/contracts/entities';
import { buildCommunicationContext } from '../../src/core/communications';
import { dashboardPrintDocument } from '../../src/core/documents/dashboard-print';
import { computeCockpit } from '../../src/core/domain/cockpit';
import { buildPreparation, previousMeeting } from '../../src/core/meetings/preparation';
import { simpleMethod } from '../../src/core/methods/builtin';
import { computeReminders } from '../../src/core/reminders/compute';
import { buildReportFrozen } from '../../src/core/reports';

const TODAY = '2026-12-24';
/** Fuseau du poste qui lance l'essai : l'instant et les heures parlent de la même horloge. */
const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const at = (time: string, day = TODAY) => new Date(`${day}T${time}:00`);
const h = (start: string, end: string): MeetingHours => ({ start, end, timeZone: ZONE });

const reunion = (ref: string, date: string, over: Partial<Item> = {}): Item => ({
  id: ref,
  projectId: 'p',
  typeKey: 'reunion',
  ref,
  title: `Atelier ${ref}`,
  state: 'planifiee',
  fields: { date_reunion: date },
  origin: { kind: 'manual' },
  createdAt: `2026-12-01T10:00:${ref.slice(2).padStart(2, '0')}.000Z`,
  createdBy: '',
  updatedAt: '',
  updatedBy: '',
  rev: 1,
  deletedAt: null,
  phase: null,
  ...over,
});
const next = (items: Item[], hours: [string, MeetingHours][], now?: Date, today = TODAY) => computeCockpit(simpleMethod, items, today, undefined, { hours: new Map(hours), now }).nextMeeting;

describe('reunions-4 : la prochaine réunion', () => {
  const demain = [reunion('R-1', '2026-12-25'), reunion('R-2', '2026-12-25')];

  it('même jour : l’heure de début décide, et elle accompagne la réunion', () => {
    const n = next(demain, [
      ['R-1', h('16:00', '17:00')],
      ['R-2', h('09:00', '10:00')],
    ]);
    expect(n).toMatchObject({ ref: 'R-2', hours: { start: '09:00', end: '10:00' } });
  });

  it('même heure : la référence, dans l’ordre des nombres ; sans heure, la journée entière passe devant', () => {
    const items = [reunion('R-10', '2026-12-25'), reunion('R-9', '2026-12-25'), reunion('R-11', '2026-12-25')];
    expect(
      next(items, [
        ['R-10', h('09:00', '10:00')],
        ['R-9', h('09:00', '12:00')],
        ['R-11', h('08:00', '09:00')],
      ])!.ref,
    ).toBe('R-11');
    expect(
      next(items, [
        ['R-10', h('09:00', '10:00')],
        ['R-9', h('09:00', '12:00')],
      ])!.ref,
    ).toBe('R-11');
    expect(
      next(items.slice(0, 2), [
        ['R-10', h('09:00', '10:00')],
        ['R-9', h('09:00', '12:00')],
      ])!.ref,
    ).toBe('R-9');
  });

  it('une réunion d’aujourd’hui déjà finie n’est plus la prochaine ; en cours ou sans heure, elle le reste', () => {
    const items = [reunion('R-1', TODAY), ...[reunion('R-2', '2026-12-25')]];
    const hours: [string, MeetingHours][] = [['R-1', h('08:00', '08:30')]];
    expect(next(items, hours, at('13:14'))!.ref).toBe('R-2');
    expect(next(items, hours, at('08:29'))!.ref).toBe('R-1');
    expect(next(items, [], at('23:59'))!.ref).toBe('R-1');
    expect(next([items[0]!], hours, at('13:14'))).toBeNull();
  });

  it('autre jour que celui de l’instant (rapport daté du passé) : filtre par jour seul', () => {
    const items = [reunion('R-1', '2026-12-20'), reunion('R-2', '2026-12-21')];
    expect(next(items, [['R-1', h('08:00', '08:30')]], at('13:14'), '2026-12-20')!.ref).toBe('R-1');
  });

  it('sans heures données : réponse d’avant, sans champ de plus', () => {
    expect(computeCockpit(simpleMethod, demain, TODAY).nextMeeting).toEqual({
      id: 'R-1',
      ref: 'R-1',
      title: 'Atelier R-1',
      typeLabel: 'Réunion',
      stateLabel: 'Planifiée',
      date: '2026-12-25',
      assignee: null,
    });
  });

  it('l’heure est écrite dans les communications et dans l’export du tableau de bord', () => {
    const cockpit = computeCockpit(simpleMethod, demain, TODAY, undefined, {
      hours: new Map([
        ['R-1', h('16:00', '17:00')],
        ['R-2', h('09:00', '10:30')],
      ]),
    });
    const c = buildCommunicationContext({ projectName: 'P', today: TODAY, cockpit });
    expect(c.prochaine_reunion).toEqual({ kind: 'text', value: 'Atelier R-2 (le 25/12/2026, 09 h 00 – 10 h 30)' });
    const doc = dashboardPrintDocument({
      projectName: 'P',
      projectCode: null,
      today: TODAY,
      projectActive: true,
      def: simpleMethod,
      cockpit,
      items: demain,
      cards: [{ kind: 'builtin', key: 'prochaine-reunion' }] as never,
      omitted: [],
      footer: '',
    });
    expect(JSON.stringify(doc)).toContain('25/12/2026, 09 h 00 – 10 h 30');
  });

  it('réunion d’un autre fuseau : son fuseau est écrit, pour ne pas annoncer une heure fausse', () => {
    const timeZone = ZONE === 'America/New_York' ? 'Europe/Paris' : 'America/New_York';
    const cockpit = computeCockpit(simpleMethod, demain, TODAY, undefined, {
      hours: new Map([
        ['R-2', { start: '09:00', end: '10:30', timeZone }],
        ['R-1', h('16:00', '17:00')],
      ]),
    });
    expect(buildCommunicationContext({ projectName: 'P', today: TODAY, cockpit }).prochaine_reunion).toEqual({
      kind: 'text',
      value: `Atelier R-2 (le 25/12/2026, 09 h 00 – 10 h 30 (fuseau ${timeZone}))`,
    });
  });

  it('point d’avancement : même réunion, valeurs figées de même forme qu’avant', () => {
    const base = { reportDate: TODAY, phase: null, risks: null, baselineGaps: null };
    const meetings = {
      hours: new Map([
        ['R-1', h('16:00', '17:00')],
        ['R-2', h('09:00', '10:00')],
      ]),
      now: at('12:00'),
    };
    const f = buildReportFrozen(simpleMethod, demain, { ...base, meetings });
    expect(f.nextMeeting).toEqual({ id: 'R-2', ref: 'R-2', title: 'Atelier R-2', typeLabel: 'Réunion', stateLabel: 'Planifiée', date: '2026-12-25' });
    expect(buildReportFrozen(simpleMethod, demain, base).nextMeeting!.ref).toBe('R-1');
  });
});

describe('reunions-4 : les rappels du jour', () => {
  it('réunions par heure de début, avec leur heure ; les autres lignes ne changent pas', () => {
    const items = [reunion('R-1', TODAY), reunion('R-2', TODAY), reunion('R-3', TODAY)];
    const project = { id: 'p', name: 'Projet', definition: simpleMethod, items };
    const lines = (meetingHours?: Map<string, MeetingHours>) =>
      computeReminders([{ ...project, ...(meetingHours ? { meetingHours } : {}) }], TODAY, null).groups.find((g) => g.key === 'meetings')!.lines;
    const timed = lines(
      new Map([
        ['R-1', h('18:00', '19:00')],
        ['R-2', h('07:00', '08:00')],
      ]),
    );
    expect(timed.map((l) => [l.ref, l.hours?.start])).toEqual([
      ['R-3', undefined],
      ['R-2', '07:00'],
      ['R-1', '18:00'],
    ]);
    expect(lines().map((l) => [l.ref, 'hours' in l])).toEqual([
      ['R-1', false],
      ['R-2', false],
      ['R-3', false],
    ]);
  });
});

describe('reunions-11 : la réunion précédente', () => {
  const soir = reunion('R-1', TODAY);
  const matin = reunion('R-2', TODAY);
  const items = [soir, matin];
  const hours = new Map([
    ['R-1', h('16:00', '17:00')],
    ['R-2', h('09:00', '10:00')],
  ]);

  it('même jour : l’heure de début décide, pas l’ordre de création', () => {
    expect(previousMeeting(simpleMethod, soir, items, hours)?.ref).toBe('R-2');
    expect(previousMeeting(simpleMethod, matin, items, hours)).toBeNull();
  });

  it('même heure ou sans heure : l’ordre de création ; la plus proche avant est retenue', () => {
    expect(previousMeeting(simpleMethod, matin, items)?.ref).toBe('R-1');
    const midi = reunion('R-3', TODAY);
    const all = new Map([...hours, ['R-3', h('12:00', '13:00')] as const]);
    expect(previousMeeting(simpleMethod, soir, [...items, midi], all)?.ref).toBe('R-3');
  });

  it('le dossier de préparation suit la même règle', () => {
    const base = { method: simpleMethod, items, pendingProposals: [], links: [], agendaItemIds: [], today: TODAY, meetingHours: hours };
    expect(buildPreparation({ ...base, meeting: soir }).previousMeeting?.ref).toBe('R-2');
    expect(buildPreparation({ ...base, meeting: matin }).previousMeeting).toBeNull();
  });
});
