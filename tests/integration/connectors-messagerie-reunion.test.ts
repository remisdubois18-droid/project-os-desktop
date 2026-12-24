/**
 * Relecture de la version 2 (connecteurs-11, 12 et 14) — messagerie du projet par l'API réelle du backend, contre un serveur
 * simulé de ce poste : jour d'un message dans l'heure du poste, annulation d'issue inconnue renvoyable, retrait d'un compte.
 */
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore, vaultLockedError } from '../../src/backend/app/secrets';
import { unfoldIcs } from '../../src/core/connectors/ics';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';

/** Coffre applicatif du poste : verrouillé, il refuse toute lecture et tout effacement. */
class LockableStore extends MemorySecretStore {
  locked = false;
  override get(key: string) {
    if (this.locked) throw vaultLockedError();
    return super.get(key);
  }
  override delete(key: string) {
    if (this.locked) throw vaultLockedError();
    return super.delete(key);
  }
}

const TZ0 = process.env.TZ;
let mail: SimulatedMail;
let env: TestEnv;
let app: BackendApp;
let secrets: LockableStore;
let projectId: string;
let meetingId: string;
let box: { id: string; rev: number };

beforeAll(async () => {
  process.env.TZ = 'Europe/Paris';
  mail = await startSimulatedMail();
});
afterAll(async () => {
  await mail.close();
  if (TZ0 === undefined) delete process.env.TZ;
  else process.env.TZ = TZ0;
});
beforeEach(async () => {
  mail.inbox.length = 0;
  mail.received.length = 0;
  mail.fail = {};
  mail.mode = {};
  env = testEnv();
  secrets = new LockableStore();
  app = env.makeApp({ secrets });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Intranet', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-29' })).meeting.id;
  const server = { host: '127.0.0.1', security: 'none' as const, username: mail.user };
  box = await app.call('connectors.mailCreate', { projectId, label: 'Boîte du projet', imap: { ...server, port: mail.imapPort, mailbox: 'INBOX' }, smtp: { ...server, port: mail.smtpPort, from: 'projet@exemple.test' } });
  await app.call('connectors.mailSetSecret', { id: box.id, secret: mail.password });
});
afterEach(async () => {
  vi.useRealTimers();
  await app.call('workspace.close').catch(() => undefined);
  env.cleanup();
});

const go = async (input: Record<string, unknown>) => {
  const shown = await app.call('connectors.mailPreviewSend', input as never);
  return app.call('connectors.mailSend', { ...input, fingerprint: shown.fingerprint, consent: true } as never);
};
const ics = (i: number) => {
  const raw = mail.received[i]!.data;
  const at = raw.indexOf('Content-Type: text/calendar');
  return unfoldIcs(Buffer.from(raw.slice(raw.indexOf('\r\n\r\n', at) + 4).split('\r\n--')[0]!.replace(/\s+/g, ''), 'base64').toString('utf8'));
};
const value = (l: string[], name: string) => l.find((x) => x.startsWith(`${name}:`))!.slice(name.length + 1);
const invitation = { start: '2026-12-29T14:00', end: '2026-12-29T15:30', timeZone: 'Europe/Paris' };
const state = () => app.call('connectors.mailInvitation', { id: box.id, meetingId });

describe('proposition née d’un message', () => {
  it('reçu juste après minuit : le jour du poste, écrit JJ/MM/AAAA', async () => {
    mail.inbox.push({ uid: 1, headers: 'From: Paul <paul@exemple.test>\r\nDate: Thu, 24 Dec 2026 00:30:00 +0100\r\nMessage-ID: <1@exemple.test>\r\nContent-Type: text/plain; charset=utf-8\r\n', body: 'Bonjour\r\n' });
    const [m] = (await app.call('connectors.mailMessages', { id: box.id })).messages;
    await app.call('connectors.mailPropose', { id: box.id, key: m!.key, targetTypeKey: 'action' });
    const [p] = await app.call('proposals.list', { projectId });
    expect(p!.sourceExcerpt).toContain(' du 24/12/2026, objet « (sans objet) »');
  });
});

describe('annulation d’issue inconnue', () => {
  it('ni faite ni oubliée : la personne reste, l’annulation se renvoie avec une révision plus grande', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T09:00:10.000Z') });
    const base = { id: box.id, subject: 'Comité', body: 'Bonjour', meetingId };
    const both = ['alice@exemple.test', 'bruno@exemple.test'];
    await go({ ...base, to: both, invitation });
    await go({ ...base, to: ['bruno@exemple.test'], cancelInvitation: true });
    mail.mode.cutAfterData = true;
    await expect(go({ ...base, to: ['alice@exemple.test'], cancelInvitation: true })).rejects.toThrow(/Issue inconnue/);
    expect(await state()).toMatchObject({ invited: ['alice@exemple.test'], dropped: [], uncertain: ['alice@exemple.test'] });

    mail.mode = {};
    vi.setSystemTime(new Date('2026-12-20T09:02:00.000Z'));
    await go({ ...base, to: ['alice@exemple.test'], cancelInvitation: true });
    expect(await state()).toMatchObject({ invited: [], uncertain: [] });
    const sent = mail.received.map((_, i) => ics(i));
    expect(sent.map((l) => value(l, 'METHOD'))).toEqual(['REQUEST', 'CANCEL', 'CANCEL', 'CANCEL']);
    const seq = sent.map((l) => Number(value(l, 'SEQUENCE')));
    expect(seq).toEqual([...new Set(seq)].sort((x, y) => x - y));
    expect(new Set(sent.map((l) => value(l, 'UID'))).size).toBe(1);
    expect(sent[3]).toContain('STATUS:CANCELLED');
    await expect(go({ ...base, to: ['alice@exemple.test'], cancelInvitation: true })).rejects.toThrow(/rien à annuler/);
  });

  it('refusée par le serveur : rien n’est parti, l’invité reste sans doute possible', async () => {
    const base = { id: box.id, subject: 'Comité', body: 'Bonjour', meetingId, to: ['alice@exemple.test'] };
    await go({ ...base, invitation });
    mail.fail = { data: true };
    await expect(go({ ...base, cancelInvitation: true })).rejects.toThrow();
    expect(await state()).toMatchObject({ invited: ['alice@exemple.test'], uncertain: [] });
  });
});

describe('compte retiré', () => {
  it('coffre verrouillé : dit avant tout retrait ; ouvert, le mot de passe part avec le compte', async () => {
    const key = `connectors/mail-${box.id}`;
    secrets.locked = true;
    await expect(app.call('connectors.mailArchive', { id: box.id, rev: box.rev })).rejects.toMatchObject({ details: { vaultLocked: true } });
    secrets.locked = false;
    expect((await app.call('connectors.mailAccounts', {}))[0]!.archivedAt).toBeNull();
    expect(secrets.get(key)).not.toBeNull();
    expect((await app.call('connectors.mailArchive', { id: box.id, rev: box.rev })).archivedAt).not.toBeNull();
    expect(secrets.get(key)).toBeNull();
  });
  it('sans mot de passe sur ce poste : retiré, sans dire qu’un mot de passe a été effacé', async () => {
    secrets.delete(`connectors/mail-${box.id}`);
    expect((await app.call('connectors.mailArchive', { id: box.id, rev: box.rev })).archivedAt).not.toBeNull();
    const events = app.requireSession().db.all<{ data: string }>("SELECT data FROM events WHERE entity_kind = 'mail_account' AND action = 'archived'");
    expect(events).toHaveLength(1);
    expect(events[0]!.data).not.toContain('effacé');
  });
});
