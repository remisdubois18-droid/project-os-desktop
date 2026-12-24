/** D-588 — messagerie du projet, règles pures : connexion par compte, pièces reçues, invités et réponses, minuit, annulation. */
import { describe, expect, it } from 'vitest';
import { cancellationIcs } from '../../src/core/connectors/invitation-ics';
import { guestReplies, invitedState, readInvitationReply } from '../../src/core/connectors/mail/invited';
import { mailLoginEndpoints, mailLoginProblems, mailLoginScopes, MAIL_LOGIN_SERVERS, type MailLogin } from '../../src/core/connectors/mail/login';
import { RECEIVED_FILE_MAX_BYTES, receivedFileName, receivedParts } from '../../src/core/connectors/mail/received';
import { invitationSpan } from '../../src/core/connectors/microsoft/invitation';
import { readableCalendar } from '../../src/core/connectors/send-choice';

const ms: MailLogin = { provider: 'microsoft', clientId: 'aaaa-bbbb', tenant: 'exemple.test', authority: null };
const google: MailLogin = { provider: 'google', clientId: 'aaaa.apps', tenant: null, authority: null };
const server = (host: string, security: 'tls' | 'none' = 'tls') => ({ host, port: 993, security });

describe('connexion par compte', () => {
  it('le jeton ne part que vers les serveurs du fournisseur, en liaison chiffrée', () => {
    for (const l of [ms, google]) {
      const s = MAIL_LOGIN_SERVERS[l.provider];
      expect(mailLoginProblems(l, [s.imap, s.smtp])).toEqual([]);
      for (const host of ['imap.exemple.test', `${s.imap.host}.exemple.test`, '127.0.0.1']) expect(mailLoginProblems(l, [server(host)])).toHaveLength(1);
      expect(mailLoginProblems(l, [server(s.imap.host, 'none')])).toHaveLength(1);
    }
    expect(mailLoginProblems(ms, [MAIL_LOGIN_SERVERS.google.imap])).toHaveLength(1);
    expect(mailLoginProblems({ ...ms, tenant: 'a/../b' }, [])).toHaveLength(1);
  });
  it('service de connexion simulé : sur ce poste seulement, avec des serveurs de ce poste', () => {
    const at = { ...ms, authority: 'http://127.0.0.1:9' };
    expect(mailLoginProblems(at, [server('127.0.0.1', 'none')])).toEqual([]);
    expect(mailLoginProblems(at, [server('outlook.office365.com')])).toHaveLength(1);
    expect(mailLoginProblems({ ...ms, authority: 'https://connexion.exemple.test' }, [server('127.0.0.1')])).not.toEqual([]);
  });
  it('droits au plus juste, adresses de la documentation', () => {
    expect(mailLoginScopes('microsoft', { imap: true, smtp: false })).toEqual(['https://outlook.office.com/IMAP.AccessAsUser.All', 'offline_access']);
    expect(mailLoginScopes('microsoft', { imap: false, smtp: true })).toEqual(['https://outlook.office.com/SMTP.Send', 'offline_access']);
    expect(mailLoginScopes('google', { imap: true, smtp: true })).toEqual(['https://mail.google.com/']);
    expect(mailLoginEndpoints(ms).token).toBe('https://login.microsoftonline.com/exemple.test/oauth2/v2.0/token');
    expect(mailLoginEndpoints(google).token).toBe('https://oauth2.googleapis.com/token');
  });
});

describe('pièces d’un message reçu', () => {
  it('nom sûr : ni chemin, ni sens de lecture inversé, ni nom réservé', () => {
    expect(receivedFileName('..\\..\\Bureau\\note.docx', 'x')).toBe('note.docx');
    expect(receivedFileName('/etc/passwd', 'x')).toBe('passwd');
    expect(receivedFileName('fac\u202efdp.exe', 'x')).toBe('facfdp.exe');
    expect(receivedFileName('CON.txt', 'x')).toBe('_CON.txt');
    expect(receivedFileName('../..', 'piece-1')).toBe('piece-1');
    expect(receivedFileName(`${'a'.repeat(300)}.pdf`, 'x')).toMatch(/^a{116}\.pdf$/);
  });
  it('programme, type inconnu et pièce trop grosse refusés ; image du texte et invitation laissées de côté', () => {
    const at = (part: string, filename: string, over = {}) => ({ part, type: 'application/octet-stream', encoding: 'base64', size: 100, disposition: 'attachment', dispositionParameters: { filename }, ...over });
    const parts = receivedParts({
      type: 'multipart/mixed',
      childNodes: [
        { part: '1', type: 'text/plain', size: 3 },
        { part: '2', type: 'image/png', disposition: 'inline', dispositionParameters: { filename: 'logo.png' } },
        { part: '3', type: 'text/calendar', parameters: { name: 'invite.ics' } },
        at('4', 'plan.pdf'),
        at('5', 'installer.exe'),
        at('6', 'sans-extension'),
        at('7', 'video.mp4', { size: RECEIVED_FILE_MAX_BYTES * 2 }),
      ],
    });
    expect(parts.map((p) => [p.part, p.refusal === null])).toEqual([['4', true], ['5', false], ['6', false], ['7', false]]);
  });
});

describe('invités et réponses', () => {
  const a = 'alice@exemple.test';
  const b = 'bruno@exemple.test';
  it('retiré d’un nouvel envoi : encore invité, à prévenir ; annulé : plus invité', () => {
    const t = (at: string, recipients: string[], cancel = false) => ({ at, recipients, cancel });
    expect(invitedState([t('1', [a, b]), t('2', [a.toUpperCase()])])).toEqual({ invited: [a.toUpperCase(), b], dropped: [b], uncertain: [] });
    expect(invitedState([t('1', [a, b]), t('2', [a]), t('3', [b], true)])).toEqual({ invited: [a], dropped: [], uncertain: [] });
    expect(invitedState([])).toEqual({ invited: [], dropped: [], uncertain: [] });
  });
  const reply = (who: string, status: string, over: { uid?: string; seq?: number; stamp?: string; method?: string } = {}) =>
    ['BEGIN:VCALENDAR', `METHOD:${over.method ?? 'REPLY'}`, 'BEGIN:VEVENT', `UID:${over.uid ?? 'u1'}`, `SEQUENCE:${over.seq ?? 5}`, `DTSTAMP:${over.stamp ?? '20261111T090000Z'}`, `ATTENDEE;CN="Alice";PARTSTAT=${status}`, ` :mailto:${who}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  it('lit une réponse, refuse le reste', () => {
    expect(readInvitationReply(reply(a, 'ACCEPTED'))).toMatchObject({ attendee: a, status: 'accepted', sequence: 5, stamp: '2026-11-11T09:00:00.000Z' });
    expect(readInvitationReply(reply(a, 'NEEDS-ACTION'))).toBeNull();
    expect(readInvitationReply(reply(a, 'ACCEPTED', { method: 'REQUEST' }))).toBeNull();
    expect(readInvitationReply('n’importe quoi')).toBeNull();
  });
  it('dernière réponse gardée ; autre événement et inconnu ignorés ; ancienne version et autre expéditeur signalés', () => {
    const got = guestReplies({
      uid: 'u1',
      sequence: 5,
      invited: [a, b, 'chloe@exemple.test'],
      mails: [
        { from: a, ics: reply(a, 'DECLINED', { stamp: '20261112T090000Z' }) },
        { from: a, ics: reply(a, 'ACCEPTED') },
        { from: 'autre@exemple.test', ics: reply(b, 'TENTATIVE', { seq: 4 }) },
        { from: 'chloe@exemple.test', ics: reply('chloe@exemple.test', 'ACCEPTED', { uid: 'u2' }) },
        { from: 'x@exemple.test', ics: reply('x@exemple.test', 'ACCEPTED') },
      ],
    });
    expect(got).toEqual([
      { address: a, status: 'declined', at: '2026-11-12T09:00:00.000Z', outdated: false, otherSender: false },
      { address: b, status: 'tentative', at: '2026-11-11T09:00:00.000Z', outdated: true, otherSender: true },
      { address: 'chloe@exemple.test', status: 'none', at: null, outdated: false, otherSender: false },
    ]);
  });
});

describe('heures et annulation', () => {
  it('une fin plus tôt que le début est celle du lendemain, aussi en fin d’année', () => {
    expect(invitationSpan('2026-12-31', '22:00', '01:00')).toEqual({ start: '2026-12-31T22:00', end: '2027-01-01T01:00', nextDay: true });
    expect(invitationSpan('2026-12-31', '14:00', '15:00').nextDay).toBe(false);
    expect(invitationSpan('2026-12-31', '14:00', '14:00')).toEqual({ start: '2026-12-31T14:00', end: '2026-12-31T14:00', nextDay: false });
  });
  it('METHOD:CANCEL : même identifiant ; « annulée » seulement quand tous les invités sont prévenus', () => {
    const at = { uid: 'u1', sequence: 6, stamp: '2026-11-11T09:00:00.000Z', organizer: 'p@exemple.test', attendees: ['alice@exemple.test'], subject: 'Comité', when: null };
    const whole = cancellationIcs({ ...at, whole: true });
    expect(whole).toContain('METHOD:CANCEL');
    expect(whole).toContain('UID:u1');
    expect(whole).toContain('SEQUENCE:6');
    expect(whole).toContain('STATUS:CANCELLED');
    expect(cancellationIcs({ ...at, whole: false })).not.toContain('STATUS:CANCELLED');
  });
});

describe('aperçu', () => {
  it('une annulation se lit en clair comme une invitation', () => {
    const text = 'BEGIN:VCALENDAR\r\nMETHOD:CANCEL\r\nEND:VCALENDAR\r\n';
    const message = `X: y\r\n\r\n--b\r\nContent-Type: text/calendar; charset=utf-8; method=CANCEL\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(text).toString('base64')}\r\n--b--`;
    expect(readableCalendar(message)).toContain('METHOD:CANCEL');
  });
});
