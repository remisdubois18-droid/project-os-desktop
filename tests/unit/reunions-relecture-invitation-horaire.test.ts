/**
 * Relecture des réunions, reunions-5 : ce qu'une invitation reprend de la réunion. Règle unique d'Outlook et de la messagerie du
 * projet (`invitationMeeting`, `invitationFields`, `typeInvitation`), données fictives.
 */
import { describe, expect, it } from 'vitest';
import { invitationFields, invitationHoursHint, invitationMeeting, invitationSpan, typeInvitation, type InvitationMeeting, type InvitationTyped } from '../../src/core/connectors/microsoft/invitation';

const PARIS = 'Europe/Paris';
const NEW_YORK = 'America/New_York';
const LINK = 'https://visio.exemple.test/salle/42';
const meeting = (over: Partial<InvitationMeeting> = {}): InvitationMeeting => ({ date: '2027-01-12', hours: { start: '10:00', end: '11:15', timeZone: PARIS }, place: '', accessLink: null, ...over });
const NONE: InvitationTyped = {};

describe('ce que l’invitation reprend de la réunion', () => {
  it('jour, heures et lien ; sans lieu, le lien est le lieu et n’est pas répété dans le texte', () => {
    expect(invitationFields(meeting({ accessLink: LINK }), NONE, PARIS)).toEqual({ date: '2027-01-12', start: '10:00', end: '11:15', timeZone: PARIS, location: LINK, body: '' });
  });

  it('avec un lieu, le lien part dans le texte', () => {
    expect(invitationFields(meeting({ place: 'Salle 2', accessLink: LINK }), NONE, PARIS)).toMatchObject({ location: 'Salle 2', body: `Lien pour rejoindre la réunion : ${LINK}` });
  });

  it('un lien trop long pour le champ « Lieu » (500 caractères) part dans le texte', () => {
    const long = `${LINK}?c=${'x'.repeat(500)}`;
    expect(invitationFields(meeting({ accessLink: long }), NONE, PARIS)).toMatchObject({ location: '', body: `Lien pour rejoindre la réunion : ${long}` });
  });

  it('le lien arrive encore quand la personne remplace le lieu ; le texte saisi, même vide, n’est pas complété', () => {
    const m = meeting({ accessLink: LINK });
    expect(invitationFields(m, { location: 'Salle 2' }, PARIS)).toMatchObject({ location: 'Salle 2', body: `Lien pour rejoindre la réunion : ${LINK}` });
    expect(invitationFields(m, { location: 'Salle 2', body: '' }, PARIS).body).toBe('');
  });

  it('fuseau de la réunion, pas celui du poste ; l’aide le nomme', () => {
    const m = meeting({ hours: { start: '10:00', end: '11:15', timeZone: NEW_YORK } });
    const f = invitationFields(m, NONE, PARIS);
    expect([f.start, f.end, f.timeZone]).toEqual(['10:00', '11:15', NEW_YORK]);
    expect(invitationHoursHint(m, f.timeZone, PARIS)).toBe('Heures du fuseau America/New_York, différent de celui de ce poste.');
    expect(invitationHoursHint(meeting(), PARIS, PARIS)).toBe('Heures de ce poste (Europe/Paris).');
  });

  it('sans heure : rien n’est inventé, fuseau du poste, et l’aide le dit ; heures pas encore lues ou illisibles : jamais « pas d’heure »', () => {
    const m = meeting({ hours: null });
    expect(invitationFields(m, NONE, PARIS)).toMatchObject({ date: '2027-01-12', start: '', end: '', timeZone: PARIS });
    expect(invitationHoursHint(m, PARIS, PARIS)).toBe('Heures de ce poste (Europe/Paris). La réunion n’a pas d’heure dans Project OS : saisissez-la.');
    expect(invitationHoursHint(meeting({ hours: 'reading' }), PARIS, PARIS)).toBe('Heures de ce poste (Europe/Paris). Lecture des heures de la réunion…');
    expect(invitationHoursHint(meeting({ hours: 'unreadable' }), PARIS, PARIS)).toBe('Heures de ce poste (Europe/Paris). L’horaire et le lien de la réunion n’ont pas pu être lus : saisissez-les.');
  });
});

describe('saisie de la personne et changements de la réunion', () => {
  it('la réunion change d’horaire : ce qui n’a pas été touché suit, le reste ne bouge pas', () => {
    const typed = typeInvitation(NONE, 'start', '10:30', PARIS);
    const moved = meeting({ date: '2027-01-19', hours: { start: '14:00', end: '15:00', timeZone: PARIS } });
    expect(invitationFields(moved, typed, PARIS)).toMatchObject({ date: '2027-01-19', start: '10:30', end: '15:00' });
    expect(invitationFields(moved, NONE, PARIS)).toMatchObject({ date: '2027-01-19', start: '14:00', end: '15:00' });
  });

  it('un champ vidé par la personne reste vide', () => {
    expect(invitationFields(meeting(), typeInvitation(NONE, 'end', '', PARIS), PARIS).end).toBe('');
  });

  it('heure saisie avant la lecture : elle garde son fuseau, la fin non touchée est ramenée dans ce fuseau', () => {
    const before = invitationFields(meeting({ hours: 'reading' }), NONE, PARIS);
    const typed = typeInvitation(NONE, 'start', '15:00', before.timeZone);
    const f = invitationFields(meeting({ hours: { start: '10:00', end: '11:15', timeZone: NEW_YORK } }), typed, PARIS);
    expect(f).toMatchObject({ date: '2027-01-12', start: '15:00', end: '17:15', timeZone: PARIS });
  });

  it('heures ramenées dans un autre fuseau : le jour du début suit, une fin après minuit est celle du lendemain', () => {
    const f = invitationFields(meeting({ hours: { start: '17:00', end: '19:00', timeZone: NEW_YORK } }), { timeZone: PARIS }, PARIS);
    expect(invitationSpan(f.date, f.start, f.end)).toEqual({ start: '2027-01-12T23:00', end: '2027-01-13T01:00', nextDay: true });
    const late = invitationFields(meeting({ hours: { start: '20:00', end: '21:00', timeZone: NEW_YORK } }), { timeZone: PARIS }, PARIS);
    expect(late).toMatchObject({ date: '2027-01-13', start: '02:00', end: '03:00' });
  });
});

describe('la réunion telle que l’écran la connaît', () => {
  const type = {
    key: 'reunion',
    fields: [
      { key: 'jour', label: 'Jour', type: 'date' },
      { key: 'endroit', label: 'Lieu', type: 'text' },
    ],
    roles: { date: 'jour' },
  } as never;
  const item = { fields: { jour: '2027-01-12', endroit: ' Salle 2 ' } };
  const hours = { start: '10:00', end: '11:15', timeZone: PARIS };

  it('la fiche d’abord ; puis la réunion lue, d’un seul tenant', () => {
    expect(invitationMeeting(type, item, { data: undefined, failed: false })).toEqual({ date: '2027-01-12', hours: 'reading', place: 'Salle 2', accessLink: null });
    const read = { meeting: { fields: { jour: '2027-01-19' } }, hours, accessLink: LINK } as never;
    expect(invitationMeeting(type, item, { data: read, failed: false })).toEqual({ date: '2027-01-19', hours, place: '', accessLink: LINK });
  });

  it('lecture en échec, ou fuseau inconnu de ce poste : dit, jamais pris pour une réunion sans heure', () => {
    expect(invitationMeeting(type, item, { data: undefined, failed: true }).hours).toBe('unreadable');
    const odd = { meeting: item, hours: { ...hours, timeZone: 'Nulle/Part' } } as never;
    expect(invitationMeeting(type, item, { data: odd, failed: false }).hours).toBe('unreadable');
    expect(invitationMeeting(type, item, { data: { meeting: item } as never, failed: false }).hours).toBeNull();
  });
});
