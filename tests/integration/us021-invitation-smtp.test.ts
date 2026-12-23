/**
 * Audit du 2026-12-11, constat INT-04, US-021, D-353 — invitation iCalendar envoyée par la messagerie du projet (SMTP),
 * par l'API réelle du backend, contre le serveur SMTP simulé (`tests/helpers/simulated/mail-server.ts`). Aucun compte réel.
 *
 * Affirmé :
 * - le message porte le texte puis l'invitation (`multipart/alternative`, `text/calendar; method=REQUEST`) ; le serveur
 *   reçoit, octet pour octet, le message de l'aperçu ;
 * - l'invitation nomme l'organisateur (l'expéditeur), chaque invité, le début et la fin dans le fuseau donné (avec son
 *   `VTIMEZONE`), l'objet, le lieu et le texte ;
 * - identifiant de l'événement stable pour un compte et une réunion, révision croissante d'un envoi au suivant ;
 * - l'accord couvre les heures : une heure changée après l'aperçu fait refuser l'envoi ;
 * - refus avant tout envoi : invitation avec compte rendu joint, fin avant le début, fuseau inconnu, invité en double ;
 * - la trace dit « invitation » ; un message ordinaire reste « mail ».
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { unfoldIcs } from '../../src/core/connectors/ics';
import { readableCalendar, readableMessage } from '../../src/core/connectors/send-choice';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';
import { debutDeMinute } from '../helpers/minute';

let sim: SimulatedMail;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let meetingId: string;
let boxId: string;

beforeAll(async () => {
  sim = await startSimulatedMail();
});
afterAll(() => sim.close());

type Loose = (m: string, p?: unknown) => Promise<never>;
const loose = () => app.call.bind(app) as unknown as Loose;

beforeEach(async () => {
  sim.received.length = 0;
  sim.smtpLog.length = 0;
  sim.fail = {};
  sim.mode = {};
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore(), clock: debutDeMinute() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-11-17' })).meeting.id;
  const box = await app.call('connectors.mailCreate', {
    projectId,
    label: 'Boîte du projet',
    imap: { host: '127.0.0.1', port: sim.imapPort, security: 'none', username: sim.user, mailbox: 'INBOX' },
    smtp: { host: '127.0.0.1', port: sim.smtpPort, security: 'none', username: sim.user, from: 'projet@exemple.test' },
  });
  await app.call('connectors.mailSetSecret', { id: box.id, secret: sim.password });
  boxId = box.id;
});
afterEach(() => {
  vi.useRealTimers();
  env.cleanup();
});

const invite = (over: Record<string, unknown> = {}, inv: Record<string, unknown> = {}) => ({
  id: boxId,
  to: ['alice@exemple.test', 'bruno@exemple.test'],
  subject: 'Comité de pilotage',
  body: 'Ordre du jour : budget, planning.',
  meetingId,
  invitation: { start: '2026-11-17T14:00', end: '2026-11-17T15:30', timeZone: 'Europe/Paris', location: 'Salle 2, structure', ...inv },
  ...over,
});
const preview = (input: unknown) => loose()('connectors.mailPreviewSend', input) as Promise<{ message: string; size: number; fingerprint: string; to: string[] }>;
const send = (input: Record<string, unknown>, fingerprint: string) => loose()('connectors.mailSend', { ...input, fingerprint, consent: true }) as Promise<{ outcome: string; kind?: string; meetingId?: string | null }>;

/** Parties d'un message `multipart/alternative` : en-têtes du message, texte, invitation (décodés). */
function parts(message: string) {
  const boundary = /^Content-Type: multipart\/alternative; boundary="([^"]+)"\r$/m.exec(message)?.[1];
  if (!boundary) throw new Error('message sans multipart/alternative');
  const [head, text, calendar, end] = message.split(`--${boundary}`);
  const split = (p: string) => {
    const at = p.indexOf('\r\n\r\n');
    return { headers: p.slice(0, at).trim(), body: Buffer.from(p.slice(at + 4).replace(/\s+/g, ''), 'base64').toString('utf8') };
  };
  return { head: head!, text: split(text!), calendar: split(calendar!), end: end! };
}

describe('US-021 — invitation par la messagerie du projet (SMTP)', () => {
  it('le serveur reçoit le message de l’aperçu : texte puis invitation iCalendar complète ; trace « invitation »', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T09:00:10.000Z') });
    const input = invite();
    const shown = await preview(input);
    expect(sim.received).toHaveLength(0);
    const sent = await send(input, shown.fingerprint);
    expect(sent).toMatchObject({ outcome: 'sent', kind: 'invitation', meetingId });
    expect(sim.received).toHaveLength(1);
    expect(sim.received[0]!.data).toBe(shown.message);
    expect(sim.received[0]!.to).toEqual(['alice@exemple.test', 'bruno@exemple.test']);

    const m = parts(shown.message);
    expect(m.head).toMatch(/^From: projet@exemple\.test\r$/m);
    expect(m.end.trim()).toBe('--');
    expect(m.text.headers).toBe('Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64');
    expect(m.text.body).toBe('Ordre du jour : budget, planning.');
    expect(m.calendar.headers).toBe('Content-Type: text/calendar; charset=utf-8; method=REQUEST\r\nContent-Transfer-Encoding: base64');
    const ics = unfoldIcs(m.calendar.body);
    expect(ics).toContain('METHOD:REQUEST');
    expect(ics).toContain('BEGIN:VTIMEZONE');
    expect(ics).toContain('TZID:Europe/Paris');
    expect(ics).toContain('DTSTART;TZID=Europe/Paris:20261117T140000');
    expect(ics).toContain('DTEND;TZID=Europe/Paris:20261117T153000');
    expect(ics).toContain('SUMMARY:Comité de pilotage');
    expect(ics).toContain('LOCATION:Salle 2\\, structure');
    expect(ics).toContain('DESCRIPTION:Ordre du jour : budget\\, planning.');
    expect(ics).toContain('ORGANIZER:mailto:projet@exemple.test');
    expect(ics).toContain('ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:alice@exemple.test');
    expect(ics).toContain('ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:bruno@exemple.test');
    expect(ics.filter((l) => l.startsWith('UID:'))).toHaveLength(1);
    expect(ics[ics.length - 1]).toBe('END:VCALENDAR');
    // Aperçu lisible : texte et invitation en clair, sans les composants de fuseau.
    expect(readableMessage(shown.message).body).toBe('Ordre du jour : budget, planning.');
    const clear = readableCalendar(shown.message)!.split('\n');
    expect(clear).toEqual(ics.filter((_l, i) => i < ics.indexOf('BEGIN:VTIMEZONE') || i > ics.indexOf('END:VTIMEZONE')));

    const traces = await app.call('connectors.mailSends', { id: boxId });
    expect(traces).toHaveLength(1);
    expect(traces[0]).toMatchObject({ kind: 'invitation', meetingId, subject: 'Comité de pilotage', outcome: 'sent' });
  });

  it('même réunion renvoyée plus tard : même identifiant d’événement, révision plus grande', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T09:00:10.000Z') });
    const first = await preview(invite());
    await send(invite(), first.fingerprint);
    vi.setSystemTime(new Date('2026-11-12T16:30:00.000Z'));
    const second = await preview(invite({}, { start: '2026-11-17T14:30', end: '2026-11-17T16:00' }));
    await send(invite({}, { start: '2026-11-17T14:30', end: '2026-11-17T16:00' }), second.fingerprint);
    const read = (msg: string) => unfoldIcs(parts(msg).calendar.body);
    const [a, b] = [read(sim.received[0]!.data), read(sim.received[1]!.data)];
    const uid = (l: string[]) => l.find((x) => x.startsWith('UID:'));
    const seq = (l: string[]) => Number(l.find((x) => x.startsWith('SEQUENCE:'))!.slice(9));
    expect(uid(a)).toBe(uid(b));
    expect(seq(b)).toBeGreaterThan(seq(a));
    expect(b).toContain('DTSTART;TZID=Europe/Paris:20261117T143000');
  });

  it('l’accord couvre les heures : une heure changée après l’aperçu fait refuser l’envoi, rien ne part', async () => {
    const shown = await preview(invite());
    await expect(send(invite({}, { end: '2026-11-17T16:00' }), shown.fingerprint)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.received).toHaveLength(0);
  });

  it.each([
    ['avec un compte rendu joint', () => invite({ minutes: { version: 1, format: 'docx' } }), /ne porte pas de compte rendu/],
    ['fin avant le début', () => invite({}, { end: '2026-11-17T13:00' }), /La fin doit être après le début/],
    ['fuseau inconnu', () => invite({}, { timeZone: 'Europe/Atlantide' }), /Fuseau horaire inconnu/],
    ['invité en double', () => invite({ to: ['alice@exemple.test', 'Alice@exemple.test'] }), /Un invité figure deux fois/],
    ['heure illisible', () => invite({}, { start: '2026-11-17T25:00' }), /Date ou heure invalide/],
  ])('refus avant tout envoi : %s', async (_label, make, message) => {
    // Entrée construite dans l'essai : le compte et la réunion n'existent qu'après `beforeEach`.
    const input = make();
    await expect(preview(input)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(message) });
    await expect(send(input as Record<string, unknown>, 'x')).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(sim.received).toHaveLength(0);
    expect(sim.smtpLog).toHaveLength(0);
  });

  it('un message ordinaire reste un texte seul, trace « mail »', async () => {
    const input = { id: boxId, to: ['alice@exemple.test'], subject: 'Bonjour', body: 'Texte.' };
    const shown = await preview(input);
    expect(shown.message).toMatch(/^Content-Type: text\/plain; charset=utf-8\r$/m);
    expect(shown.message).not.toMatch(/text\/calendar/);
    expect(readableCalendar(shown.message)).toBeNull();
    const sent = await send(input, shown.fingerprint);
    expect(sent.kind).toBe('mail');
  });
});
