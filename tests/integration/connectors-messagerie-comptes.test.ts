/**
 * D-588 — messagerie du projet, suites, par l'API réelle du backend contre des serveurs simulés de ce poste : connexion par
 * compte (Microsoft et Google), dossier lu, pièces reçues, annulation d'une invitation, retrait d'un invité, réponses. Aucun
 * compte réel. La boîte n'est jamais modifiée : contrôlé après chaque essai sur les commandes reçues.
 */
import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { unfoldIcs } from '../../src/core/connectors/ics';
import { rawGet, startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';
import { testEnv, type TestEnv } from '../helpers/backend';
import { octetsDe } from '../helpers/lire-fichier';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';

let sim: SimulatedMail;
let idp: SimulatedM365;
let env: TestEnv;
let app: BackendApp;
let secrets: MemorySecretStore;
let projectId: string;
let meetingId: string;

beforeAll(async () => {
  sim = await startSimulatedMail();
  idp = await startSimulatedM365();
});
afterAll(async () => {
  await sim.close();
  await idp.close();
});

beforeEach(async () => {
  idp.reset();
  sim.inbox.length = 0;
  sim.folders = {};
  sim.tokens.clear();
  sim.received.length = 0;
  sim.imapLog.length = 0;
  sim.smtpLog.length = 0;
  sim.fail = {};
  sim.mode = {};
  env = testEnv();
  secrets = new MemorySecretStore();
  app = env.makeApp({ secrets });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-11-17' })).meeting.id;
});
afterEach(async () => {
  vi.useRealTimers();
  // Lecture seule : aucune commande qui ouvre la boîte en écriture ou la change.
  for (const l of sim.imapLog) expect(l).not.toMatch(/^\S+ (SELECT|STORE|UID STORE|COPY|UID COPY|MOVE|UID MOVE|APPEND|EXPUNGE|UID EXPUNGE|CLOSE|DELETE|CREATE|RENAME) ?/i);
  for (const l of sim.imapLog) expect(l).not.toMatch(/BODY\[/i);
  await app.call('workspace.close').catch(() => undefined);
  env.cleanup();
});

const servers = () => ({
  imap: { host: '127.0.0.1', port: sim.imapPort, security: 'none' as const, username: sim.user, mailbox: 'INBOX' },
  smtp: { host: '127.0.0.1', port: sim.smtpPort, security: 'none' as const, username: sim.user, from: 'projet@exemple.test' },
});
const account = async (id: string) => (await app.call('connectors.mailAccounts')).find((a) => a.id === id)!;

async function boxWithPassword() {
  const box = await app.call('connectors.mailCreate', { projectId, label: 'Boîte du projet', ...servers() });
  await app.call('connectors.mailSetSecret', { id: box.id, secret: sim.password });
  return account(box.id);
}
const boxWithLogin = (over: object = {}) => app.call('connectors.mailCreate', { projectId, label: 'Boîte du projet', ...servers(), login: { provider: 'microsoft', clientId: idp.clientId, tenant: idp.tenant, authority: idp.authority }, ...over });

async function settled(id: string) {
  for (let i = 0; i < 300; i++) {
    const a = await account(id);
    if (a.login!.state !== 'pending') return a;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('attente dépassée');
}
async function connected() {
  const box = await boxWithLogin();
  const p = await app.call('connectors.mailConnect', { id: box.id });
  expect(p.login!.state).toBe('pending');
  expect((await idp.approve(p.login!.pending!.authorizationUrl)).status).toBe(200);
  const a = await settled(box.id);
  expect(a.login).toMatchObject({ state: 'connected', lastError: null });
  for (const t of idp.issued) sim.tokens.add(t);
  sim.mode.xoauth2 = true;
  return a;
}
const filesUnder = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? filesUnder(join(dir, f)) : [join(dir, f)]));
function expectNowhere(tokens: readonly string[], ...answers: unknown[]) {
  expect(tokens.length).toBeGreaterThan(0);
  const texts = [...answers.map((x) => JSON.stringify(x)), ...filesUnder(env.root).map((f) => readFileSync(f).toString('latin1'))];
  for (const t of tokens) for (const x of texts) expect(x.includes(t)).toBe(false);
}
const mail = (uid: number, subject: string, over: object = {}) => ({ uid, headers: `From: Alice <alice@exemple.test>\r\nSubject: ${subject}\r\nMessage-ID: <m${uid}-${subject.length}@exemple.test>\r\nContent-Type: text/plain; charset=utf-8\r\n`, body: 'Bonjour\r\n', ...over });

describe('connexion par compte', () => {
  it('Microsoft : droits demandés, lecture et envoi par jeton ; aucun jeton dans l’espace, le Journal ni les réponses', async () => {
    const a = await connected();
    expect(a.hasSecret).toBe(true);
    const asked = idp.idpLog.find((l) => l.path.endsWith('/authorize'))!.params.scope!.split(' ');
    expect(asked).toEqual(['https://outlook.office.com/IMAP.AccessAsUser.All', 'https://outlook.office.com/SMTP.Send', 'offline_access']);
    sim.inbox.push(mail(1, 'Question'));
    const list = await app.call('connectors.mailMessages', { id: a.id });
    expect(list.messages.map((m) => m.subject)).toEqual(['Question']);
    const input = { id: a.id, to: ['bruno@exemple.test'], subject: 'Point', body: 'Bonjour' };
    const shown = await app.call('connectors.mailPreviewSend', input);
    expect((await app.call('connectors.mailSend', { ...input, fingerprint: shown.fingerprint, consent: true })).outcome).toBe('sent');
    expect(sim.received).toHaveLength(1);
    expect(sim.smtpLog).toContain('AUTH XOAUTH2');
    const events = app.requireSession().db.all('SELECT * FROM events');
    expectNowhere(idp.issued, a, list, events, await app.call('connectors.mailTest', { id: a.id }));
  });

  it('jeton expiré : renouvelé une fois, puis l’accord retiré demande de se reconnecter', async () => {
    idp.options.expiresIn = 60;
    const a = await connected();
    const before = idp.issued.length;
    idp.options.expiresIn = 3600;
    // Le jeton renouvelé n'est pas connu du serveur de courrier : refus dit sans citer le jeton.
    await expect(app.call('connectors.mailMessages', { id: a.id })).rejects.toThrow(/refusé par le serveur IMAP/);
    expect(idp.issued.length).toBe(before + 2);
    for (const t of idp.issued) sim.tokens.add(t);
    await app.call('connectors.mailMessages', { id: a.id });
    expect(idp.issued.length).toBe(before + 2);
  });

  it('accord retiré chez le fournisseur : jetons effacés, message clair', async () => {
    idp.options.expiresIn = 60;
    const a = await connected();
    idp.options.tokenError = { status: 400, body: { error: 'invalid_grant' } };
    await expect(app.call('connectors.mailMessages', { id: a.id })).rejects.toThrow(/n’est pas connectée/);
    expect((await account(a.id)).login).toMatchObject({ state: 'disconnected', lastError: expect.stringContaining('reconnectez-vous') as string });
  });

  it('refus de la personne, déconnexion, retrait : rien ne reste au coffre', async () => {
    const box = await boxWithLogin();
    const p = await app.call('connectors.mailConnect', { id: box.id });
    await idp.approve(p.login!.pending!.authorizationUrl, { deny: true });
    expect((await settled(box.id)).login!.state).toBe('disconnected');
    const a = await connected();
    expect(secrets.get(`connectors/mail-${a.id}`)).not.toBeNull();
    expect((await app.call('connectors.mailDisconnect', { id: a.id })).login!.state).toBe('disconnected');
    expect(secrets.get(`connectors/mail-${a.id}`)).toBeNull();
    await expect(app.call('connectors.mailMessages', { id: a.id })).rejects.toThrow(/n’est pas connectée/);
    await expect(app.call('connectors.mailSetSecret', { id: a.id, secret: 'motdepasse' })).rejects.toThrow(/aucun mot de passe/);
  });

  it('un serveur étranger au fournisseur est refusé : le jeton ne peut pas y partir', async () => {
    await expect(boxWithLogin({ login: { provider: 'microsoft', clientId: idp.clientId, tenant: idp.tenant } })).rejects.toMatchObject({ details: [{ message: expect.stringContaining('les serveurs sont') as string }] });
    // Ligne modifiée ailleurs : contrôlée de nouveau avant l'usage.
    const a = await connected();
    const row = app.requireSession().db;
    row.run('UPDATE connector_mail_accounts SET login = ? WHERE id = ?', JSON.stringify({ provider: 'microsoft', clientId: idp.clientId, tenant: idp.tenant, authority: null }), a.id);
    sim.imapLog.length = 0;
    await expect(app.call('connectors.mailMessages', { id: a.id })).rejects.toThrow(/les serveurs sont/);
    expect(sim.imapLog).toEqual([]);
  });

  it('serveur SMTP sans XOAUTH2 : refus nommé, rien ne part', async () => {
    const a = await connected();
    sim.mode.xoauth2 = false;
    const input = { id: a.id, to: ['bruno@exemple.test'], subject: 'Point', body: 'Bonjour' };
    const shown = await app.call('connectors.mailPreviewSend', input);
    const r = await app.call('connectors.mailSend', { ...input, fingerprint: shown.fingerprint, consent: true }).catch((e: Error) => e.message);
    expect(JSON.stringify(r)).toMatch(/ne propose pas la connexion par compte/);
    expect(sim.received).toEqual([]);
  });

  it('Google : retour sur 127.0.0.1, secret d’application au coffre et envoyé au seul service de jetons', async () => {
    const appSecret = 'code~ESSAI.simule'; // forme qu'aucune règle générale ne reconnaît comme une clé
    const token = `ya29.${randomBytes(12).toString('hex')}`;
    const forms: URLSearchParams[] = [];
    let asked: URL | null = null;
    let refusal: string | null = null;
    const server: Server = createServer((req, res) => {
      const u = new URL(req.url ?? '/', 'http://x');
      if (u.pathname === '/o/oauth2/v2/auth') {
        asked = u;
        const back = new URL(u.searchParams.get('redirect_uri')!);
        back.searchParams.set('code', 'code-essai');
        back.searchParams.set('state', u.searchParams.get('state')!);
        return void res.writeHead(302, { location: back.toString() }).end();
      }
      let body = '';
      req.on('data', (c: Buffer) => (body += c.toString()));
      req.on('end', () => {
        if (u.pathname === '/token') forms.push(new URLSearchParams(body));
        if (refusal) return void res.writeHead(401, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'invalid_client', error_description: refusal }));
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ token_type: 'Bearer', access_token: token, refresh_token: `${token}-r`, expires_in: 3600, scope: 'https://mail.google.com/' }));
      });
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      const box = await boxWithLogin({ login: { provider: 'google', clientId: 'essai.apps', authority: `http://127.0.0.1:${(server.address() as AddressInfo).port}` } });
      const p = await app.call('connectors.mailConnect', { id: box.id, appSecret });
      const first = await rawGet(p.login!.pending!.authorizationUrl);
      const back = new URL(first.location);
      expect(back.hostname).toBe('127.0.0.1');
      await rawGet(back.toString(), back.host);
      const a = await settled(box.id);
      expect(a.login).toMatchObject({ state: 'connected', provider: 'google', tenant: null });
      expect((asked as URL | null)!.searchParams.get('scope')).toBe('https://mail.google.com/');
      expect((asked as URL | null)!.toString()).not.toContain(appSecret);
      expect(forms[0]!.get('client_secret')).toBe(appSecret);
      sim.tokens.add(token);
      sim.mode.xoauth2 = true;
      const listed = await app.call('connectors.mailMessages', { id: box.id });
      expectNowhere([token, appSecret], a, listed);
      // D-651 : gardé avec son service et son application ; enregistré pour une autre application, il ne part pas, et la personne le sait.
      const key = `connectors/mail-${box.id}-app`;
      const kept = JSON.parse(secrets.get(key)!) as { origin: string; username: string };
      expect(kept).toMatchObject({ origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, username: 'essai.apps' });
      secrets.set(key, JSON.stringify({ ...kept, username: 'autre.apps' }));
      await expect(app.call('connectors.mailConnect', { id: box.id })).rejects.toThrow(/saisi pour une autre adresse ou un autre identifiant/);
      expect(forms).toHaveLength(1);
      // Se déconnecter reste possible : les jetons quittent le poste.
      await app.call('connectors.mailDisconnect', { id: box.id });
      expect((await account(box.id)).login!.state).toBe('disconnected');
      // Le service répète le secret dans son refus : l'écran ne le montre pas.
      refusal = `Bad client secret ${appSecret}`;
      const again = await app.call('connectors.mailConnect', { id: box.id, appSecret });
      const second = new URL((await rawGet(again.login!.pending!.authorizationUrl)).location);
      await rawGet(second.toString(), second.host);
      await vi.waitFor(async () => expect((await account(box.id)).login!.lastError).toMatch(/Bad client secret/));
      expect(forms).toHaveLength(2);
      expectNowhere([appSecret], await account(box.id));
    } finally {
      await new Promise((r) => server.close(r));
    }
  });
});

describe('dossier lu', () => {
  it('liste, changement après ouverture en lecture seule ; mêmes numéros dans deux dossiers : deux messages', async () => {
    const a = await boxWithPassword();
    sim.inbox.push(mail(1, 'Reçu dans la boîte'));
    sim.folders['Projets/Intranet'] = [mail(1, 'Reçu dans le dossier')];
    const folders = await app.call('connectors.mailFolders', { id: a.id });
    expect(folders).toEqual(expect.arrayContaining([{ path: 'INBOX', selectable: true }, { path: 'Archives', selectable: false }, { path: 'Projets/Intranet', selectable: true }]));
    const first = (await app.call('connectors.mailMessages', { id: a.id })).messages[0]!;
    await app.call('connectors.mailPropose', { id: a.id, key: first.key, targetTypeKey: 'action' });
    await expect(app.call('connectors.mailSetFolder', { id: a.id, rev: a.rev, mailbox: 'Inconnu' })).rejects.toThrow(/refusé par le serveur IMAP/);
    const b = await app.call('connectors.mailSetFolder', { id: a.id, rev: a.rev, mailbox: 'Projets/Intranet' });
    expect(b.imap!.mailbox).toBe('Projets/Intranet');
    const list = await app.call('connectors.mailMessages', { id: a.id });
    expect(list.messages[0]).toMatchObject({ subject: 'Reçu dans le dossier', proposalId: null });
    expect(list.messages[0]!.key).not.toBe(first.key);
    await expect(app.call('connectors.mailFiles', { id: a.id, key: first.key })).rejects.toThrow(/relisez la liste/);
    await expect(app.call('connectors.mailSetFolder', { id: a.id, rev: a.rev, mailbox: 'INBOX' })).rejects.toMatchObject({ code: 'CONFLICT' });
    // De retour au premier dossier : le message déjà proposé reste reconnu.
    await app.call('connectors.mailSetFolder', { id: a.id, rev: b.rev, mailbox: 'INBOX' });
    const back = (await app.call('connectors.mailMessages', { id: a.id })).messages[0]!;
    expect(back.key).toBe(first.key);
    expect(back.proposalId).not.toBeNull();
  });
});

describe('pièces reçues', () => {
  const att = (name: string, size: number) => `("APPLICATION" "OCTET-STREAM" ("NAME" "${name}") NIL NIL "BASE64" ${size} NIL ("ATTACHMENT" ("FILENAME" "${name}")) NIL)`;
  it('listées sans téléchargement ; reprise marquée « venue d’Internet », une seule fois ; programme refusé', async () => {
    const a = await boxWithPassword();
    // Plus d'un morceau de lecture (512 Kio).
    const content = randomBytes(700_000);
    const b64 = content.toString('base64').replace(/(.{76})/g, '$1\r\n');
    sim.inbox.push(mail(4, 'Pièces', { structure: `(("TEXT" "PLAIN" NIL NIL NIL "7BIT" 7 1 NIL NIL NIL)${att('plan.pdf', b64.length)}${att('installer.exe', 10)} "MIXED" ("BOUNDARY" "x") NIL NIL)`, parts: { '2': b64, '3': 'TVo=' } }));
    const key = (await app.call('connectors.mailMessages', { id: a.id })).messages[0]!.key;
    sim.imapLog.length = 0;
    const files = await app.call('connectors.mailFiles', { id: a.id, key });
    expect(files.map((f) => [f.part, f.fileName, f.refusal === null, f.documentId])).toEqual([['2', 'plan.pdf', true, null], ['3', 'installer.exe', false, null]]);
    expect(sim.imapLog.join('\n')).not.toMatch(/BODY\.PEEK\[2\]/i);
    const p = { id: a.id, key, part: '2', typeKey: 'document', title: 'Plan reçu' };
    const made = await app.call('connectors.mailFileImport', p);
    const versions = app.requireSession().db.all<{ sha256: string }>('SELECT sha256 FROM document_versions WHERE document_id = ?', made.documentId);
    expect(versions).toHaveLength(1);
    expect(filesUnder(join(env.workspacesDir, 'ws')).some((f) => octetsDe(f).equals(content))).toBe(true);
    expect(app.requireSession().db.all('SELECT * FROM document_origin_marks')).toHaveLength(1);
    expect((await app.call('connectors.mailFiles', { id: a.id, key }))[0]!.documentId).toBe(made.documentId);
    await expect(app.call('connectors.mailFileImport', p)).rejects.toThrow(/déjà dans les documents/);
    await expect(app.call('connectors.mailFileImport', { ...p, part: '3' })).rejects.toThrow(/Rien n’a été ajouté/);
    await expect(app.call('connectors.mailFileImport', { ...p, part: '9' })).rejects.toThrow(/n’est plus dans le message/);
  });
});

describe('invitation : annulation, retrait, réponses', () => {
  const invitation = { start: '2026-11-17T22:00', end: '2026-11-18T01:00', timeZone: 'Europe/Paris' };
  const go = async (input: Record<string, unknown>) => {
    const shown = await app.call('connectors.mailPreviewSend', input as never);
    return app.call('connectors.mailSend', { ...input, fingerprint: shown.fingerprint, consent: true } as never);
  };
  const ics = (i: number) => {
    const raw = sim.received[i]!.data;
    const at = raw.indexOf('Content-Type: text/calendar');
    return unfoldIcs(Buffer.from(raw.slice(raw.indexOf('\r\n\r\n', at) + 4).split('\r\n--')[0]!.replace(/\s+/g, ''), 'base64').toString('utf8'));
  };
  const line = (l: string[], name: string) => l.find((x) => x.startsWith(`${name}:`))!.slice(name.length + 1);

  it('même identifiant, révision plus grande, même dans la même minute ; un invité retiré est prévenu ; puis tous', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-10T09:00:10.000Z') });
    const a = await boxWithPassword();
    const base = { id: a.id, subject: 'Comité de pilotage', body: 'Bonsoir', meetingId };
    await go({ ...base, to: ['alice@exemple.test', 'bruno@exemple.test'], invitation });
    await go({ ...base, to: ['alice@exemple.test'], invitation });
    expect(await app.call('connectors.mailInvitation', { id: a.id, meetingId })).toMatchObject({ invited: ['alice@exemple.test', 'bruno@exemple.test'], dropped: ['bruno@exemple.test'] });
    await go({ ...base, to: ['bruno@exemple.test'], cancelInvitation: true });
    expect(await app.call('connectors.mailInvitation', { id: a.id, meetingId })).toMatchObject({ invited: ['alice@exemple.test'], dropped: [] });
    await go({ ...base, to: ['alice@exemple.test'], cancelInvitation: true });
    expect((await app.call('connectors.mailInvitation', { id: a.id, meetingId })).invited).toEqual([]);

    const sent = [0, 1, 2, 3].map(ics);
    expect(new Set(sent.map((l) => line(l, 'UID'))).size).toBe(1);
    const seq = sent.map((l) => Number(line(l, 'SEQUENCE')));
    expect(seq).toEqual([...seq].sort((x, y) => x - y));
    expect(new Set(seq).size).toBe(4);
    expect(sent.map((l) => line(l, 'METHOD'))).toEqual(['REQUEST', 'REQUEST', 'CANCEL', 'CANCEL']);
    expect(sent[0]).toContain('DTEND;TZID=Europe/Paris:20261118T010000');
    expect(sent[2]!.filter((l) => l.startsWith('ATTENDEE')).join()).not.toContain('alice');
    expect(sent[2]).not.toContain('STATUS:CANCELLED');
    expect(sent[3]).toContain('STATUS:CANCELLED');
    expect(sim.received[2]!.to).toEqual(['bruno@exemple.test']);
    expect(sim.received[2]!.data).toContain('method=CANCEL');
    const traces = await app.call('connectors.mailSends', { id: a.id });
    expect(traces.filter((t) => t.cancel)).toHaveLength(2);
  });

  it('annulation refusée : personne non invitée, sans réunion, avec une invitation ; l’accord d’un message ne vaut pas annulation', async () => {
    const a = await boxWithPassword();
    const base = { id: a.id, subject: 'Comité', body: 'Bonsoir', meetingId, to: ['alice@exemple.test'] };
    await expect(go({ ...base, cancelInvitation: true })).rejects.toThrow(/rien à annuler/);
    await go({ ...base, invitation });
    await expect(go({ ...base, to: ['zoe@exemple.test'], cancelInvitation: true })).rejects.toThrow(/zoe@exemple.test/);
    await expect(go({ ...base, meetingId: undefined, cancelInvitation: true })).rejects.toThrow(/réunion/);
    await expect(go({ ...base, invitation, cancelInvitation: true })).rejects.toThrow(/part seule/);
    const plain = await app.call('connectors.mailPreviewSend', base);
    await expect(app.call('connectors.mailSend', { ...base, cancelInvitation: true, fingerprint: plain.fingerprint, consent: true })).rejects.toThrow();
    expect(sim.received).toHaveLength(1);
  });

  it('réponses lues dans la boîte, rien d’écrit', async () => {
    const a = await boxWithPassword();
    await expect(app.call('connectors.mailReplies', { id: a.id, meetingId })).rejects.toThrow(/Aucune invitation/);
    await go({ id: a.id, subject: 'Comité', body: 'Bonsoir', meetingId, to: ['alice@exemple.test', 'bruno@exemple.test'], invitation });
    const sent = ics(0);
    const reply = ['BEGIN:VCALENDAR', 'METHOD:REPLY', 'BEGIN:VEVENT', `UID:${line(sent, 'UID')}`, `SEQUENCE:${line(sent, 'SEQUENCE')}`, 'DTSTAMP:20261111T090000Z', 'ATTENDEE;PARTSTAT=ACCEPTED:mailto:alice@exemple.test', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const b64 = Buffer.from(reply).toString('base64');
    sim.inbox.push(mail(1, 'Ordinaire'), mail(2, 'Accepté', { structure: `(("TEXT" "PLAIN" NIL NIL NIL "7BIT" 7 1 NIL NIL NIL)("TEXT" "CALENDAR" ("METHOD" "REPLY" "CHARSET" "utf-8") NIL NIL "BASE64" ${b64.length} 1 NIL NIL NIL) "ALTERNATIVE" ("BOUNDARY" "x") NIL NIL)`, parts: { '2': b64 } }));
    const db = app.requireSession().db;
    const count = () => db.get<{ n: number }>('SELECT count(*) AS n FROM events')!.n;
    const before = count();
    const r = await app.call('connectors.mailReplies', { id: a.id, meetingId });
    expect(r.replies).toEqual([
      { address: 'alice@exemple.test', status: 'accepted', at: '2026-11-11T09:00:00.000Z', outdated: false, otherSender: false },
      { address: 'bruno@exemple.test', status: 'none', at: null, outdated: false, otherSender: false },
    ]);
    expect(count()).toBe(before);
  });
});
