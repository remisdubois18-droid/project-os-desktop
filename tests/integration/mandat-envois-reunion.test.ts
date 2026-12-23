/**
 * Mandat D-288, tranche envois (L2bis-E7) — la trace d'un envoi par la messagerie du projet garde la réunion
 * (`MailSendTrace.meetingId`), réussi ou en échec, avec ou sans compte rendu joint ; `null` sans réunion. API réelle du
 * backend, serveur SMTP simulé (`tests/helpers/simulated/mail-server.ts`). Aucun compte réel.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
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
afterEach(() => env.cleanup());

async function send(over: Record<string, unknown>) {
  const input = { id: boxId, to: ['claire@exemple.test', 'marie.martin@exemple.test'], subject: 'Compte rendu — Comité de pilotage', body: 'Bonjour.', ...over };
  const p = await app.call('connectors.mailPreviewSend', input as never);
  return app.call('connectors.mailSend', { ...(input as object), fingerprint: p.fingerprint, consent: true } as never);
}

describe('envois de la réunion : la trace SMTP garde la réunion', () => {
  it('compte rendu publié joint : trace rattachée à la réunion, pièce nommée avec la version', async () => {
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });
    const trace = await send({ meetingId, minutes: { version: 1, format: 'html' } });
    expect(trace).toMatchObject({ meetingId, outcome: 'sent', recipients: ['claire@exemple.test', 'marie.martin@exemple.test'], attachment: { fileName: 'CR-R-1-v1.html' } });
    const [listed] = await app.call('connectors.mailSends', { id: boxId });
    expect(listed!.meetingId).toBe(meetingId);
  });

  it('sans pièce mais pour la réunion : rattachée ; sans réunion : `null`', async () => {
    const a = await send({ meetingId, subject: 'Rappel — Comité' });
    expect(a.meetingId).toBe(meetingId);
    const b = await send({ subject: 'Autre sujet' });
    expect(b.meetingId).toBeNull();
  });

  it('envoi en échec (destinataire refusé) : la trace en échec garde aussi la réunion', async () => {
    sim.fail = { rcpt: 'marie.martin@exemple.test' };
    await expect(send({ meetingId })).rejects.toMatchObject({ code: 'CONFLICT' });
    const [failed] = await app.call('connectors.mailSends', { id: boxId });
    expect(failed).toMatchObject({ outcome: 'failed', meetingId, recipients: ['claire@exemple.test', 'marie.martin@exemple.test'] });
  });

  it('l’accord couvre la réunion rattachée : aperçu sans réunion, envoi pour la réunion, refusé', async () => {
    const input = { id: boxId, to: ['claire@exemple.test'], subject: 'Rappel', body: 'Bonjour.' };
    const p = await app.call('connectors.mailPreviewSend', input);
    await expect(app.call('connectors.mailSend', { ...input, meetingId, fingerprint: p.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.received).toHaveLength(0);
  });

  it('le Journal de l’envoi nomme la réunion, même sans pièce', async () => {
    await send({ meetingId, subject: 'Rappel — Comité' });
    const events = (await app.call('history.list', {})) as unknown as { action: string; data: Record<string, unknown> }[];
    expect(events.find((x) => x.action === 'sent')!.data.meetingId).toBe(meetingId);
  });

  it('réunion d’un autre projet : refus avant tout envoi, aucune trace', async () => {
    const other = (await app.call('projects.create', { name: 'Autre', methodKey: 'builtin.simple' })).id;
    const foreign = (await app.call('meetings.schedule', { projectId: other, title: 'Ailleurs', date: '2026-11-18' })).meeting.id;
    await expect(send({ meetingId: foreign })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(await app.call('connectors.mailSends', { id: boxId })).toEqual([]);
    expect(sim.received).toHaveLength(0);
  });
});
