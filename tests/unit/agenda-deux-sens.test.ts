/** D-586 : moteur de l'agenda dans les deux sens (comparaison à trois points, fuseaux, texte iCalendar). Calcul pur. */
import { describe, expect, it } from 'vitest';
import { IcsUnreadable, editResource, newResource, occurrenceOf, readResource } from '../../src/core/connectors/agenda/ics-resource';
import { dayWhen, lastDay, meetingWhen, momentsOf, whenKey, zonedInstant, type AgendaWhen } from '../../src/core/connectors/agenda/moments';
import { agendaTotals, baseOf, choicesProblem, conflictKey, editedDraft, fieldsToWrite, linksToCheck, newDraft, nextBase, equalFields, planAgenda, type AgendaLink, type AgendaObject, type AgendaPlanInput } from '../../src/core/connectors/agenda/plan';
import type { AgendaEvent } from '../../src/core/connectors/agenda/port';

const PARIS = 'Europe/Paris';
const KEY = 'r1@project-os';
const at = (date: string, start: string, end: string): AgendaWhen => ({ date, start, end, timeZone: PARIS });
const meeting = (over: Partial<AgendaObject> = {}): AgendaObject => ({ key: KEY, kind: 'meeting', itemId: 'r1', phaseKey: null, ref: 'REU-1', title: 'Point projet', when: at('2026-11-10', '09:00', '10:00'), place: 'Salle A', done: false, ...over });
const action = (over: Partial<AgendaObject> = {}): AgendaObject => ({ key: 'a1@project-os', kind: 'action', itemId: 'a1', phaseKey: null, ref: 'ACT-1', title: 'Relire', when: { date: '2026-11-12' }, place: null, done: false, ...over });
const event = (o: AgendaObject, over: Partial<AgendaEvent> = {}): AgendaEvent => ({ id: `/e/${o.key}`, uid: o.key, etag: '"1"', ownKey: o.key, title: o.title, description: '', location: o.place ?? '', ...momentsOf(o.when), cancelled: false, private: false, recurring: false, ...over });
const foreign = (over: Partial<AgendaEvent> = {}): AgendaEvent => event(meeting({ title: 'Comité' }), { id: '/e/x', uid: 'x', ownKey: null, ...over });
const link = (o: AgendaObject, over: Partial<AgendaLink> = {}): AgendaLink => ({ key: o.key, itemId: o.itemId, eventId: `/e/${o.key}`, foreign: false, state: 'followed', base: baseOf(o), ...over });
const run = (over: Partial<AgendaPlanInput>) =>
  planAgenda({ projectName: 'P', objects: [], gone: [], links: [], events: [], fetched: new Map(), include: { actions: true, meetings: true, milestones: true }, proposeNew: true, from: '2026-11-01', to: '2026-12-01', stationZone: PARIS, writable: true, ...over });

describe('comparaison à trois points', () => {
  const o = meeting();
  it('rien changé : aucune ligne ; un seul côté changé : l’autre reçoit', () => {
    expect(run({ objects: [o], links: [link(o)], events: [event(o)] })).toMatchObject({ rows: [], unchanged: 1 });
    const inAgenda = run({ objects: [o], links: [link(o)], events: [event(o, { location: 'Salle B' })] }).rows[0]!;
    expect(inAgenda).toMatchObject({ kind: 'linked', decision: 'apply', changes: [{ field: 'place', direction: 'to_project', project: 'Salle A', agenda: 'Salle B' }] });
    const moved = meeting({ when: at('2026-11-11', '09:00', '10:00') });
    expect(run({ objects: [moved], links: [link(o)], events: [event(o)] }).rows[0]!.changes).toMatchObject([{ field: 'when', direction: 'to_agenda' }]);
  });

  it('même champ changé des deux côtés : conflit, jamais tranché d’office ; champs différents : chacun son sens', () => {
    const mine = meeting({ title: 'Point projet nord', when: at('2026-11-11', '09:00', '10:00') });
    const row = run({ objects: [mine], links: [link(o)], events: [event(o, { title: 'Point projet sud', location: 'Salle B' })] }).rows[0]!;
    expect(row.changes.map((c) => [c.field, c.direction])).toEqual([['title', 'conflict'], ['when', 'to_agenda'], ['place', 'to_project']]);
    expect(fieldsToWrite(row, {})).toEqual({ toProject: ['place'], toAgenda: ['when'], open: ['title'] });
    expect(agendaTotals([row], {})).toMatchObject({ toProject: 1, toAgenda: 1, open: 1 });
    expect(fieldsToWrite(row, { conflicts: { [conflictKey(row.id, 'title')]: 'agenda' } }).toProject).toEqual(['title', 'place']);
    // Une valeur changée dans l'agenda peut être refusée : celle de Project OS y repart. L'inverse n'est pas proposé.
    expect(fieldsToWrite(row, { conflicts: { [conflictKey(row.id, 'place')]: 'project' } })).toMatchObject({ toProject: [], toAgenda: ['when', 'place'] });
    expect(choicesProblem([row], { conflicts: { [conflictKey(row.id, 'when')]: 'agenda' } })).toMatch(/ne correspond plus/);
    expect(choicesProblem([row], { rows: { [row.id]: 'remove' } })).toMatch(/ne correspond plus/);
  });

  it('même changement des deux côtés : seul le dernier état est à jour ; sans dernier état, un écart est un conflit', () => {
    const both = meeting({ title: 'Nouveau' });
    expect(run({ objects: [both], links: [link(o)], events: [event(o, { title: 'Nouveau' })] }).rows[0]).toMatchObject({ kind: 'same', decision: 'link' });
    expect(run({ objects: [o], events: [event(o, { title: 'Autre' })] }).rows[0]!.changes[0]).toMatchObject({ direction: 'conflict', base: null });
    // Un écart laissé sans choix ne devient jamais un changement d'un seul côté.
    expect(nextBase(null, o, ['place'], ['title'])).toBeNull();
    expect(nextBase(baseOf(o), both, ['place'], ['title'])!.title).toBe('Point projet');
  });

  it('même instant écrit dans un autre fuseau : aucun changement', () => {
    const e = event(o, { start: { dateTime: '2026-11-10T08:00', timeZone: 'UTC' }, end: { dateTime: '2026-11-10T09:00', timeZone: 'UTC' } });
    expect(run({ objects: [o], links: [link(o)], events: [e] })).toMatchObject({ rows: [], unchanged: 1 });
  });

  it('événement supprimé : signalé, rien d’office ; déplacé hors de la période : un changement', () => {
    expect(linksToCheck({ links: [link(o)], events: [], objects: [o], gone: [], from: '2026-11-01', to: '2026-12-01', include: { actions: true, meetings: true, milestones: true } })).toEqual(['/e/r1@project-os']);
    const gone = run({ objects: [o], links: [link(o)], fetched: new Map([['/e/r1@project-os', null]]) }).rows[0]!;
    expect(gone).toMatchObject({ kind: 'missing_in_agenda', decision: 'skip', allowed: ['skip', 'recreate', 'unfollow'] });
    const far = event(o, { ...momentsOf(at('2027-02-01', '09:00', '10:00')) });
    expect(run({ objects: [o], links: [link(o)], fetched: new Map([[far.id, far]]) }).rows[0]!.changes[0]).toMatchObject({ field: 'when', direction: 'to_project' });
  });

  it('événement de nuit : jamais repris ni rapproché quand la réunion a ses heures', () => {
    const night = (day: string, next: string) => ({ start: { dateTime: `${day}T22:00`, timeZone: 'Europe/Paris' }, end: { dateTime: `${next}T02:00`, timeZone: 'Europe/Paris' } });
    for (const e of [night('2026-11-12', '2026-11-13'), night('2026-11-10', '2026-11-11')]) {
      const row = run({ objects: [o], links: [link(o)], events: [event(o, e)] }).rows[0]!;
      expect(row).toMatchObject({ decision: 'skip', allowed: ['skip'], changes: [{ field: 'when', direction: 'none', options: [] }] });
      expect(row.notes.join(' ')).toMatch(/passe minuit/);
    }
    expect(equalFields(o, event(o, night('2026-11-10', '2026-11-11')), 'Europe/Paris')).not.toContain('when');
    expect(run({ objects: [o], events: [foreign({ title: 'Point projet', ...night('2026-11-10', '2026-11-11') })] }).rows.map((r) => r.kind).sort()).toEqual(['new_in_agenda', 'new_in_project']);
  });

  it('élément effacé : son événement n’est pas relu hors de la période', () => {
    const erased = [{ key: KEY, kind: 'action' as const, itemId: null, ref: null, title: '', erased: true, reason: 'Effacé.' }];
    expect(linksToCheck({ links: [{ ...link(o), base: null }], events: [], objects: [], gone: erased, from: '2026-11-01', to: '2026-12-01', include: { actions: true, meetings: true, milestones: true } })).toEqual([]);
  });

  it('objet supprimé du projet : retrait proposé, jamais d’office ; événement né ailleurs : jamais retiré', () => {
    const gone = [{ key: KEY, kind: 'meeting' as const, itemId: 'r1', ref: 'REU-1', title: 'Point projet', reason: 'Supprimé.' }];
    expect(run({ gone, links: [link(o)], events: [event(o)] }).rows[0]).toMatchObject({ kind: 'gone_in_project', decision: 'skip', allowed: ['skip', 'remove', 'unfollow'] });
    expect(run({ gone, links: [link(o, { foreign: true })], events: [event(o, { ownKey: null })] }).rows[0]!.allowed).toEqual(['skip', 'unfollow']);
  });

  it('nouvel événement : proposé, jamais retenu ; privé : « Occupé », ni titre ni lieu', () => {
    const [plain, hidden] = run({ events: [foreign(), foreign({ id: '/e/p', uid: 'p', private: true, title: '', location: '' })] }).rows;
    expect(plain).toMatchObject({ kind: 'new_in_agenda', title: 'Comité', decision: 'skip', allowed: ['skip', 'create'] });
    expect(hidden).toMatchObject({ title: 'Occupé', place: '', private: true, decision: 'skip' });
    expect(run({ events: [foreign()], proposeNew: false }).rows).toEqual([]);
    expect(run({ events: [event(o, { ownKey: 'autre@project-os' })] })).toMatchObject({ rows: [], otherProjects: 1 });
  });

  it('série, événement né ailleurs, agenda en lecture seule : jamais écrits d’office', () => {
    const mine = meeting({ title: 'Changé' });
    const series = run({ objects: [mine], links: [link(o)], events: [event(o, { recurring: true })] }).rows[0]!;
    expect(series).toMatchObject({ decision: 'skip', allowed: ['skip'], changes: [{ field: 'title', direction: 'none', options: [] }] });
    expect(series.notes.join(' ')).toMatch(/série/);
    expect(run({ objects: [mine], links: [link(o)], events: [event(o, { ownKey: null })] }).rows[0]).toMatchObject({ decision: 'skip', allowed: ['apply', 'skip'] });
    // Lien né dans l'agenda : la prudence reste, même si l'événement porte une clé.
    expect(run({ objects: [mine], links: [{ ...link(o), foreign: true }], events: [event(o)] }).rows[0]).toMatchObject({ decision: 'skip', allowed: ['apply', 'skip'] });
    expect(run({ objects: [mine], links: [link(o)], events: [event(o)], writable: false }).rows[0]!).toMatchObject({ allowed: ['skip'], changes: [{ direction: 'none' }] });
    expect(run({ objects: [o], writable: false }).rows).toEqual([]);
  });

  it('réunion déjà dans l’agenda sous le même titre et la même heure : relier, sans doublon', () => {
    const { rows } = run({ objects: [o], events: [foreign({ title: 'point projet' })] });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'same', decision: 'link' });
  });

  it('jalon : la date se reprend, pas le titre', () => {
    const j = action({ key: 'p-1@project-os', kind: 'milestone', itemId: null, ref: null, title: 'Jalon : lancement' });
    const row = run({ objects: [j], links: [link(j)], events: [event(j, { title: 'Renommé', ...momentsOf({ date: '2026-11-20' }) })] }).rows[0]!;
    expect(row.changes.map((c) => c.field)).toEqual(['when']);
  });

  it('hors période, terminé, ou genre écarté : pas envoyé', () => {
    expect(run({ objects: [action({ when: { date: '2026-12-01' } }), action({ key: 'b@project-os', done: true })] }).rows).toEqual([]);
    expect(run({ objects: [action()], include: { actions: false, meetings: true, milestones: true } }).rows).toEqual([]);
    expect(run({ objects: [action()] }).rows[0]).toMatchObject({ kind: 'new_in_project', decision: 'send' });
  });
});

describe('dates et fuseaux', () => {
  it('heure d’été et d’hiver', () => {
    expect(new Date(zonedInstant('2027-03-27', '09:00', PARIS)).toISOString()).toBe('2027-03-27T08:00:00.000Z');
    expect(new Date(zonedInstant('2027-03-28', '09:00', PARIS)).toISOString()).toBe('2027-03-28T07:00:00.000Z');
    // 2 h 30 n'existe pas le 28 mars ; existe deux fois le 31 octobre (la seconde est retenue).
    expect(new Date(zonedInstant('2027-03-28', '02:30', PARIS)).toISOString()).toBe('2027-03-28T01:30:00.000Z');
    expect(new Date(zonedInstant('2027-10-31', '02:30', PARIS)).toISOString()).toBe('2027-10-31T01:30:00.000Z');
  });
  it('journée entière : fin exclusive ; une échéance prend le dernier jour', () => {
    const e = { start: { date: '2026-11-10' }, end: { date: '2026-11-13' } };
    expect(lastDay(e)).toBe('2026-11-12');
    expect(dayWhen(e, PARIS)).toEqual({ date: '2026-11-12' });
    expect(momentsOf({ date: '2026-12-31' }).end).toEqual({ date: '2027-01-01' });
  });
  it('événement qui passe minuit : pas d’heures de réunion ; à cheval seulement en temps universel : si', () => {
    const over = { start: { dateTime: '2026-11-10T23:00', timeZone: PARIS }, end: { dateTime: '2026-11-11T01:00', timeZone: PARIS } };
    expect(meetingWhen(over, [PARIS])).toBeNull();
    const utc = { start: { dateTime: '2026-11-10T23:30', timeZone: 'UTC' }, end: { dateTime: '2026-11-11T00:30', timeZone: 'UTC' } };
    expect(whenKey(meetingWhen(utc, [PARIS]))).toBe(whenKey(at('2026-11-11', '00:30', '01:30')));
  });
  it('échéance déplacée : l’heure et la durée posées dans l’agenda sont gardées', () => {
    const e = event(action(), { start: { dateTime: '2026-11-12T14:00', timeZone: PARIS }, end: { dateTime: '2026-11-12T15:00', timeZone: PARIS } });
    expect(editedDraft(action({ when: { date: '2026-11-16' } }), e, ['when'], PARIS)).toMatchObject({ start: { dateTime: '2026-11-16T14:00' }, end: { dateTime: '2026-11-16T15:00' } });
  });
});

describe('texte iCalendar', () => {
  const read = (text: string) => readResource({ text, id: '/r.ics', etag: '"1"', stationZone: PARIS });
  it('écrit puis relu à l’identique, heures et journée entière', () => {
    for (const o of [meeting({ title: 'Été ; virgule, « guillemets »', place: 'Salle\\1' }), action()]) {
      const [e] = read(newResource(newDraft(o, 'Projet'), '2026-11-01T00:00:00.000Z'));
      expect(e).toMatchObject({ ownKey: o.key, title: o.title, location: o.place ?? '', ...momentsOf(o.when), recurring: false, private: false });
    }
  });
  it('modifié sans perdre invités, rappel ni propriété inconnue', () => {
    const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT', 'UID:x', 'SEQUENCE:3', 'DTSTART;TZID=Europe/Paris:20261110T090000', 'DTEND;TZID=Europe/Paris:20261110T100000', 'SUMMARY:Avant', 'ATTENDEE;CN=Alex:mailto:alex@exemple.test', 'X-SALLE:12', 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', 'DESCRIPTION:Rappel', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
    const [e] = read(text);
    const next = editResource(text, e!, { ownKey: 'x', title: 'Après', description: e!.description, location: e!.location, start: e!.start, end: e!.end }, '2026-11-01T00:00:00.000Z');
    for (const kept of ['ATTENDEE;CN=Alex:mailto:alex@exemple.test', 'X-SALLE:12', 'TRIGGER:-PT15M', 'DESCRIPTION:Rappel', 'DTSTART;TZID=Europe/Paris:20261110T090000', 'SEQUENCE:4', 'SUMMARY:Après']) expect(next).toContain(kept);
    expect(next).not.toContain('Avant');
  });
  it('privé : rendu sans titre ni lieu ; série : occurrence retrouvée ; fuseau inconnu : refusé', () => {
    const base = (extra: string[], tz = 'Romance Standard Time') => ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:x', `DTSTART;TZID=${tz}:20261110T090000`, `DTEND;TZID=${tz}:20261110T100000`, 'SUMMARY:Secret', 'LOCATION:Ici', ...extra, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    expect(read(base(['CLASS:PRIVATE']))[0]).toMatchObject({ private: true, title: '', location: '', start: { timeZone: PARIS } });
    const text = base(['RECURRENCE-ID;TZID=Europe/Paris:20261110T090000']);
    const events = read(text);
    expect(events[0]).toMatchObject({ recurring: true, etag: '"1"' });
    expect(occurrenceOf(text, events[0]!.id, events)).toEqual(events[0]);
    expect(() => read(base([], 'Planète/Inconnue'))).toThrow(IcsUnreadable);
  });
});
