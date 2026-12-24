/**
 * Relecture de la version 2 (connecteurs-11, 13 et 14), règles pures : horaire et lieu d'une invitation repris de la réunion,
 * saisie gardée avec son fuseau, aperçu lu dans ce qui part, annulation d'issue inconnue, réunions qui se servent d'un compte.
 */
import { describe, expect, it } from 'vitest';
import { invitationIcs } from '../../src/core/connectors/invitation-ics';
import { calendarFacts, meetingPlace, meetingWhen, requestFacts, whenGap, whenHint, type InvitationWhen } from '../../src/core/connectors/invitation-when';
import { invitedState, openInvitations, type AccountSend } from '../../src/core/connectors/mail/invited';
import { invitationRequest } from '../../src/core/connectors/microsoft/invitation';
import type { ObjectTypeDef } from '../../src/core/contracts/method';

const PARIS = 'Europe/Paris';
const AILLEURS = { start: '18:00', end: '19:30', timeZone: 'America/New_York' };
const at = (hours: typeof AILLEURS | null, over: object = {}) => meetingWhen({ date: '2026-12-29', hours, stationZone: PARIS, ...over });

describe('horaire repris de la réunion', () => {
  it('heures et fuseau de la réunion ; sans heure, fuseau du poste et phrase vraie', () => {
    expect(at(AILLEURS)).toEqual({ when: { date: '2026-12-29', ...AILLEURS }, times: 'hours' });
    expect(at(null)).toEqual({ when: { date: '2026-12-29', start: '', end: '', timeZone: PARIS }, times: 'none' });
    const said = (m: ReturnType<typeof at>) => whenHint(m.when, m, PARIS);
    expect(said(at(null))).toBe('Heures de ce poste (Europe/Paris). La réunion n’a pas d’heure dans Project OS : saisissez-la.');
    expect(said(at({ ...AILLEURS, timeZone: PARIS }))).toBe('Heures de ce poste (Europe/Paris).');
    for (const m of [at(AILLEURS), at(null, { reading: 'reading' }), at(null, { reading: 'unreadable' }), at({ ...AILLEURS, timeZone: 'Lune/Base' })]) expect(said(m)).not.toContain('n’a pas d’heure');
    // Un fuseau inconnu de ce poste n'est jamais remplacé en silence : les heures sont à saisir.
    expect(at({ ...AILLEURS, timeZone: 'Lune/Base' }).when).toEqual({ date: '2026-12-29', start: '', end: '', timeZone: PARIS });
  });

  it('saisie gardée avec son fuseau ; l’écart avec la réunion est dit, deux fuseaux se comparent par l’instant', () => {
    const typed: InvitationWhen = { date: '2026-12-29', ...AILLEURS, start: '17:00' };
    expect(whenGap(null, at(AILLEURS))).toBeNull();
    expect(whenGap(typed, at(AILLEURS))).toBe('La réunion est prévue le 29/12/2026, 18 h 00 – 19 h 30 (fuseau America/New_York).');
    expect(whenGap({ date: '2026-12-29', start: '17:00', end: '18:30', timeZone: 'America/Chicago' }, at(AILLEURS))).toBeNull();
    expect(whenGap({ date: '2026-12-29', start: '18:00', end: '19:30', timeZone: PARIS }, at(AILLEURS))).toContain('America/New_York');
    expect(whenHint(typed, at({ start: '09:00', end: '10:00', timeZone: PARIS }), PARIS)).toBe('Heures dans le fuseau America/New_York, pas celui de ce poste (Europe/Paris).');
    // Journée entière : les heures saisies ne sont pas un écart, un autre jour en est un.
    expect(whenGap(typed, at(null))).toBeNull();
    expect(whenGap({ ...typed, date: '2026-12-30' }, at(null))).toBe('La réunion est prévue le 29/12/2026.');
  });
});

describe('lieu et aperçu', () => {
  const type = { fields: [{ key: 'lieu', label: 'Lieu', type: 'text' }] } as unknown as ObjectTypeDef;
  it('salle, lien, ou les deux ; un lien trop long est laissé de côté', () => {
    const link = 'https://visio.exemple.test/abc';
    expect(meetingPlace({ type, fields: { lieu: ' Salle 3 ' }, accessLink: null })).toBe('Salle 3');
    expect(meetingPlace({ type, fields: {}, accessLink: link })).toBe(link);
    expect(meetingPlace({ type, fields: { lieu: 'Salle 3' }, accessLink: link })).toBe(`Salle 3 — ${link}`);
    expect(meetingPlace({ type, fields: { lieu: `Visio ${link}` }, accessLink: link })).toBe(`Visio ${link}`);
    expect(meetingPlace({ type, fields: { lieu: 'Salle 3' }, accessLink: link + 'x'.repeat(500) })).toBe('Salle 3');
    expect(meetingPlace({ type: undefined, fields: undefined, accessLink: undefined })).toBe('');
  });

  it('jour, heures, fuseau et lieu lus dans ce qui part, pour les deux voies', () => {
    const p = { subject: 'Appel', body: '', start: '2026-12-29T18:00', end: '2026-12-29T19:30', timeZone: 'America/New_York', location: 'Salle 3, étage 2', attendees: ['ines@exemple.test'] };
    const expected = { when: 'Le 29/12/2026, 18 h 00 – 19 h 30 (fuseau America/New_York)', place: 'Salle 3, étage 2' };
    const ics = (over: object = {}) => invitationIcs({ ...p, uid: 'u', sequence: 1, stamp: '2026-12-20T09:00:00.000Z', organizer: 'projet@exemple.test', ...over });
    expect(calendarFacts(ics())).toEqual(expected);
    expect(requestFacts(invitationRequest(p, 't'))).toEqual(expected);
    expect(calendarFacts(ics({ end: '2026-12-30T01:00', timeZone: 'UTC', location: '' }))).toEqual({ when: 'Du 29/12/2026, 18 h 00 au 30/12/2026, 01 h 00 (fuseau UTC)', place: null });
    expect(requestFacts('illisible')).toBeNull();
  });
});

describe('annulation d’issue inconnue', () => {
  const [a, b] = ['alice@exemple.test', 'bruno@exemple.test'];
  const t = (recipients: string[], cancel: boolean, unknown = false) => ({ at: '', recipients, cancel, unknown });
  it('la personne reste, à part ; une annulation aboutie clôt, une invitation aboutie lève le doute', () => {
    const doubt = [t([a, b], false), t([a], true, true)];
    expect(invitedState(doubt)).toEqual({ invited: [a, b], dropped: [], uncertain: [a] });
    expect(invitedState([...doubt, t([a], true)])).toEqual({ invited: [b], dropped: [], uncertain: [] });
    expect(invitedState([...doubt, t([a, b], false)])).toEqual({ invited: [a, b], dropped: [], uncertain: [] });
    expect(invitedState([...doubt, t([a, b], false, true)]).uncertain).toEqual([a]);
    // Retirée du dernier envoi, puis annulation d'issue inconnue : jamais dite « pas encore prévenue ».
    expect(invitedState([t([a, b], false), t([b], false), t([a], true, true)])).toEqual({ invited: [a, b], dropped: [], uncertain: [a] });
    expect(invitedState([t([a], false), t([a], true), t([a], true, true)])).toEqual({ invited: [], dropped: [], uncertain: [] });
  });

  it('réunions qui se servent d’un compte : invitations en cours, issue inconnue comprise ; ni refus, ni message, ni annulées', () => {
    const s = (meetingId: string | null, over: Partial<AccountSend> = {}): AccountSend => ({ at: '', recipients: [a], outcome: 'sent', error: null, meetingId, kind: 'invitation', ...over });
    // Du plus récent au plus ancien, comme la trace du compte.
    expect(
      openInvitations([
        s('annulee', { cancel: true }),
        s('doute', { cancel: true, outcome: 'failed', error: 'Issue inconnue : liaison coupée' }),
        s('refusee', { outcome: 'failed', error: 'Destinataire refusé' }),
        s('message', { kind: 'mail' }),
        s('en-cours', { recipients: [a, b] }),
        s('doute'),
        s('annulee'),
        s(null),
      ]),
    ).toEqual([
      { meetingId: 'doute', invited: 1 },
      { meetingId: 'en-cours', invited: 2 },
    ]);
  });
});
