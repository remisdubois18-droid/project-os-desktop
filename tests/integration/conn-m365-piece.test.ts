/**
 * Chantier CONN-M365-2 — compte rendu publié **joint** au courriel Microsoft 365 (réponse du propriétaire du
 * 2026-11-18, D-255 : « Joindre le document » ; UC-32), par l'API réelle du backend, contre le faux serveur Graph.
 *
 * Vérifie : seule une version publiée se joint (refus net sinon) ; l'aperçu nomme la pièce (nom, format, version,
 * taille, empreinte) ; le message est un `multipart/mixed` dont la pièce est, octet pour octet, le fichier de
 * `meetings.exportMinutes` ; l'accord couvre le message entier, pièce comprise (compte rendu republié entre l'aperçu et
 * l'envoi : refus) ; la trace garde le nom et l'empreinte de la pièce, jamais son contenu ; refus au-delà de la taille
 * permise ; un Responsable du projet A n'envoie pas le compte rendu d'une réunion du projet B ; aucun fichier de
 * travail ne reste sur le poste.
 */
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { M365_ATTACHMENT_MAX_BYTES, type M365Account } from '../../src/core/contracts/api/connectors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedM365, type SimulatedM365 } from '../fixtures/conn-m365/simulated-m365';

let sim: SimulatedM365;
let env: TestEnv;
let app: BackendApp;
let projectId: string;
let meetingId: string;
let account: M365Account;

beforeAll(async () => {
  sim = await startSimulatedM365();
});
afterAll(() => sim.close());

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const workFolders = () => readdirSync(tmpdir()).filter((f) => f.startsWith('pos-m365-cr-'));

async function connected(label = 'Compte de Camille'): Promise<M365Account> {
  const a = await app.call('connectors.m365Create', { label, clientId: sim.clientId, tenant: sim.tenant, uses: { invitation: true, mail: true }, authority: sim.authority, graph: sim.graph });
  const pending = await app.call('connectors.m365Connect', { id: a.id });
  expect((await sim.approve(pending.pending!.authorizationUrl)).status).toBe(200);
  for (let i = 0; i < 200; i++) {
    const now = (await app.call('connectors.m365Accounts')).find((x) => x.id === a.id)!;
    if (now.state !== 'pending') return now;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('attente dépassée');
}

/** Publie une version du compte rendu ; `text` remplace le texte de la première section (correction). */
async function publish(id = meetingId, text?: string, reason?: string) {
  const draft = await app.call('meetings.generateMinutes', { meetingId: id });
  if (text !== undefined) {
    await app.call('meetings.saveMinutesDraft', { meetingId: id, rev: draft.rev, sections: draft.sections.map((s, i) => ({ key: s.key, body: i === 0 ? text : s.body })) });
  }
  return app.call('meetings.publishMinutes', { meetingId: id, ...(reason ? { reason } : {}) });
}

beforeEach(async () => {
  sim.reset();
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-11-17' })).meeting.id;
  account = await connected();
});
afterEach(() => env.cleanup());

const mail = (over: Record<string, unknown> = {}) => ({ id: account.id, projectId, meetingId, to: ['alice@exemple.test', 'bruno@exemple.test'], subject: 'Compte rendu — Comité de pilotage', body: 'Bonjour,\nvoici le compte rendu.', ...over });

/** Parties d'un message `multipart/mixed` reçu par le faux serveur : en-têtes du message, texte, pièce. */
function parts(message: string) {
  const boundary = /^Content-Type: multipart\/mixed; boundary="([^"]+)"\r$/m.exec(message)?.[1];
  if (!boundary) throw new Error('message sans multipart/mixed');
  const [head, text, piece, end] = message.split(`--${boundary}`);
  const split = (p: string) => {
    const at = p.indexOf('\r\n\r\n');
    return { headers: p.slice(0, at).trim(), body: Buffer.from(p.slice(at + 4).replace(/\s+/g, ''), 'base64') };
  };
  return { head: head!, text: split(text!), piece: split(piece!), end: end! };
}

describe('Microsoft 365 : compte rendu publié joint au courriel', () => {
  it('sans version publiée : refus net à l’aperçu comme à l’envoi, rien ne part', async () => {
    const before = sim.graphLog.length;
    const refused = { code: 'VALIDATION', message: expect.stringMatching(/Publiez le compte rendu avant de l’envoyer.*Rien n’a été envoyé/) };
    await expect(app.call('connectors.m365MailPreview', mail({ minutes: { version: 1, format: 'docx' } }))).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365MailSend', { ...mail({ minutes: { version: 1, format: 'docx' } }), fingerprint: 'x', consent: true })).rejects.toMatchObject(refused);
    // Un brouillon ne se joint pas : seule une version publiée.
    await app.call('meetings.generateMinutes', { meetingId });
    await expect(app.call('connectors.m365MailPreview', mail({ minutes: { version: 1, format: 'docx' } }))).rejects.toMatchObject(refused);
    expect(sim.graphLog).toHaveLength(before);
    expect(sim.mails).toHaveLength(0);
    expect(workFolders()).toEqual([]);
  });

  it('version publiée en Word : aperçu qui nomme la pièce ; message exact envoyé ; pièce identique à l’export ; trace sans contenu', async () => {
    await publish();
    const input = mail({ minutes: { version: 1, format: 'docx' } });
    const preview = await app.call('connectors.m365MailPreview', input);
    expect(preview.attachment).toMatchObject({ fileName: expect.stringMatching(/^CR-.+-v1\.docx$/), format: 'docx', version: 1, latestVersion: 1 });
    expect(preview.attachment!.size).toBeGreaterThan(500);
    expect(preview.attachment!.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(preview.size).toBe(Buffer.byteLength(preview.message, 'utf8'));
    expect(sim.mails).toHaveLength(0);
    const sent = await app.call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    // Le message reçu par Graph est exactement celui de l'aperçu.
    expect(sim.mails).toEqual([preview.message]);
    const m = parts(sim.mails[0]!);
    expect(m.head).toMatch(/^To: alice@exemple\.test, bruno@exemple\.test\r$/m);
    expect(m.head).toMatch(/^MIME-Version: 1\.0\r$/m);
    expect(m.end.trim()).toBe('--');
    expect(m.text.headers).toMatch(/Content-Type: text\/plain; charset=utf-8/);
    expect(m.text.body.toString('utf8')).toBe('Bonjour,\r\nvoici le compte rendu.');
    expect(m.piece.headers).toMatch(/Content-Type: application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/);
    expect(m.piece.headers).toContain(`Content-Disposition: attachment; filename="${preview.attachment!.fileName}"`);
    expect(m.piece.headers).toMatch(/Content-Transfer-Encoding: base64/);
    // Contenu encodé en base64 : lignes de 76 caractères au plus (RFC 2045), les lignes pleines en font 76 ; toute
    // ligne du message, en-têtes compris : 998 caractères au plus (RFC 5322).
    const lines = sim.mails[0]!.split('\r\n');
    const encoded = lines.filter((l) => l.length >= 60 && /^[A-Za-z0-9+/]+=*$/.test(l));
    expect(encoded.length).toBeGreaterThan(10);
    expect(Math.max(...encoded.map((l) => l.length))).toBe(76);
    expect(lines.every((l) => l.length <= 998)).toBe(true);
    expect(m.piece.body.subarray(0, 2).toString('latin1')).toBe('PK');
    expect(m.piece.body.length).toBe(preview.attachment!.size);
    expect(sha(m.piece.body)).toBe(preview.attachment!.sha256);
    // Même fichier que l'export existant du compte rendu (aucune seconde fabrication).
    mkdirSync(join(env.root, 'sorties'));
    const exported = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx', targetPath: join(env.root, 'sorties', 'cr.docx') });
    expect(exported.fileName).toBe(preview.attachment!.fileName);
    expect(sha(readFileSync(exported.written!.path))).toBe(preview.attachment!.sha256);
    // Trace : nom, taille et empreinte de la pièce ; jamais le texte ni le contenu.
    expect(sent).toMatchObject({ outcome: 'sent', kind: 'mail', meetingId, recipients: ['alice@exemple.test', 'bruno@exemple.test'], attachment: { fileName: preview.attachment!.fileName, sha256: preview.attachment!.sha256, size: preview.attachment!.size } });
    expect((await app.call('connectors.m365Sends', { projectId }))[0]).toMatchObject({ attachment: { fileName: preview.attachment!.fileName } });
    const history = JSON.stringify(await app.call('history.list', {}));
    expect(history).toContain(preview.attachment!.fileName);
    expect(history).not.toContain('voici le compte rendu');
    const base64 = m.piece.body.toString('base64');
    for (const f of readdirSync(join(env.workspacesDir, 'ws'), { recursive: true, withFileTypes: true })) {
      if (!f.isFile()) continue;
      const text = readFileSync(join(f.parentPath, f.name)).toString('latin1');
      expect(text.includes(base64.slice(0, 200))).toBe(false);
    }
    expect(workFolders()).toEqual([]);
    // Un accord ne sert qu'une fois, pièce jointe ou non.
    await expect(app.call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/un accord ne sert qu’une fois/) });
    expect(sim.mails).toHaveLength(1);
  });

  it('page web (HTML) : même circuit, pièce en text/html', async () => {
    await publish();
    const input = mail({ minutes: { version: 1, format: 'html' } });
    const preview = await app.call('connectors.m365MailPreview', input);
    expect(preview.attachment).toMatchObject({ fileName: expect.stringMatching(/^CR-.+-v1\.html$/), format: 'html', version: 1 });
    await app.call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    const m = parts(sim.mails[0]!);
    expect(m.piece.headers).toMatch(/Content-Type: text\/html; charset=utf-8/);
    expect(m.piece.body.toString('utf8')).toContain('Comité de pilotage');
    expect(sha(m.piece.body)).toBe(preview.attachment!.sha256);
  });

  it('sans pièce demandée : message en texte seul comme avant, aucune pièce dans l’aperçu ni dans la trace', async () => {
    await publish();
    const preview = await app.call('connectors.m365MailPreview', mail());
    expect(preview.attachment).toBeNull();
    expect(preview.message).not.toMatch(/multipart/);
    const sent = await app.call('connectors.m365MailSend', { ...mail(), fingerprint: preview.fingerprint, consent: true });
    expect(sent.attachment).toBeNull();
  });

  it('compte rendu republié entre l’aperçu et l’envoi : l’accord ne vaut plus, rien ne part', async () => {
    await publish();
    const input = mail({ minutes: { version: 1, format: 'docx' } });
    const preview = await app.call('connectors.m365MailPreview', input);
    await publish(meetingId, 'Texte corrigé après relecture.', 'Correction d’une décision');
    await expect(app.call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/revoyez l’aperçu.*Rien n’a été envoyé/) });
    expect(sim.mails).toHaveLength(0);
    // Le nouvel aperçu dit qu'une version plus récente existe ; la version 2 se joint avec un nouvel accord.
    const again = await app.call('connectors.m365MailPreview', input);
    expect(again.attachment).toMatchObject({ version: 1, latestVersion: 2 });
    expect(again.fingerprint).not.toBe(preview.fingerprint);
    const v2 = await app.call('connectors.m365MailPreview', mail({ minutes: { version: 2, format: 'docx' } }));
    expect(v2.attachment).toMatchObject({ version: 2, latestVersion: 2, fileName: expect.stringMatching(/-v2\.docx$/) });
    expect(v2.attachment!.sha256).not.toBe(preview.attachment!.sha256);
  });

  it('l’accord porte sur la pièce : autre version, autre format ou pièce retirée à l’envoi → refus', async () => {
    await publish();
    await publish(meetingId, 'Seconde version.', 'Correction');
    const input = mail({ minutes: { version: 2, format: 'docx' } });
    const preview = await app.call('connectors.m365MailPreview', input);
    const changed = { code: 'CONFLICT', message: expect.stringMatching(/revoyez l’aperçu/) };
    await expect(app.call('connectors.m365MailSend', { ...mail({ minutes: { version: 1, format: 'docx' } }), fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject(changed);
    await expect(app.call('connectors.m365MailSend', { ...mail({ minutes: { version: 2, format: 'html' } }), fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject(changed);
    await expect(app.call('connectors.m365MailSend', { ...mail(), fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject(changed);
    expect(sim.mails).toHaveLength(0);
  });

  it('version non publiée, ou pièce demandée sans réunion : refus nets', async () => {
    await publish();
    await expect(app.call('connectors.m365MailPreview', mail({ minutes: { version: 2, format: 'docx' } }))).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/version 2.*n’est pas publiée.*Rien n’a été envoyé/) });
    const { meetingId: _none, ...without } = mail({ minutes: { version: 1, format: 'docx' } }) as Record<string, unknown>;
    await expect((app.call as unknown as (m: string, p: unknown) => Promise<unknown>)('connectors.m365MailPreview', without)).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/réunion.*Rien n’a été envoyé/) });
    expect(sim.mails).toHaveLength(0);
  });

  it('pièce au-delà de la taille permise : refus net avant tout envoi', async () => {
    await publish();
    // Un compte rendu réel n'atteint pas cette taille : l'export est grossi après coup, dans le dossier de travail,
    // comme le ferait un document très long (l'appel imbriqué du service passe par cette même `app.call`).
    const real = app.call.bind(app) as (m: string, p?: unknown) => Promise<unknown>;
    const spy = vi.spyOn(app, 'call').mockImplementation((async (m: string, p?: { targetPath?: string }) => {
      const r = await real(m, p);
      if (m === 'meetings.exportMinutes' && p?.targetPath) appendFileSync((r as { written: { path: string } }).written.path, Buffer.alloc(M365_ATTACHMENT_MAX_BYTES));
      return r;
    }) as never);
    const before = sim.graphLog.length;
    const input = mail({ minutes: { version: 1, format: 'html' } });
    const refused = { code: 'VALIDATION', message: expect.stringMatching(/au-delà de 2 Mo.*Rien n’a été envoyé/) };
    await expect(app.call('connectors.m365MailPreview', input)).rejects.toMatchObject(refused);
    await expect(app.call('connectors.m365MailSend', { ...input, fingerprint: 'x', consent: true })).rejects.toMatchObject(refused);
    expect(spy.mock.calls.filter((c) => c[0] === 'meetings.exportMinutes')).toHaveLength(2);
    spy.mockRestore();
    expect(sim.graphLog).toHaveLength(before);
    expect(sim.mails).toHaveLength(0);
    expect(workFolders()).toEqual([]);
    // Juste sous la limite : accepté (la limite est celle du fichier joint, pas du message encodé).
    expect((await app.call('connectors.m365MailPreview', input)).attachment!.size).toBeLessThan(M365_ATTACHMENT_MAX_BYTES);
  });

  it('borne à 2 Mo : la pièce est encodée deux fois, la requête remise à Graph reste sous 4 Mo pour une pièce à la limite', async () => {
    // La pièce est encodée en base64 dans le message, puis le message entier l'est encore pour `me/sendMail` : la
    // requête pèse environ 1,8 fois la pièce. 4 Mo est l'ordre de grandeur visé par la relance 1 ; aucune limite de
    // Microsoft n'est confirmée sur un compte réel (limite écrite au guide).
    expect(M365_ATTACHMENT_MAX_BYTES).toBe(2 * 1024 * 1024);
    await publish();
    const input = mail({ minutes: { version: 1, format: 'html' } });
    const plain = (await app.call('connectors.m365MailPreview', input)).attachment!.size;
    const real = app.call.bind(app) as (m: string, p?: unknown) => Promise<unknown>;
    const spy = vi.spyOn(app, 'call').mockImplementation((async (m: string, p?: { targetPath?: string }) => {
      const r = await real(m, p);
      if (m === 'meetings.exportMinutes' && p?.targetPath) appendFileSync((r as { written: { path: string } }).written.path, Buffer.alloc(M365_ATTACHMENT_MAX_BYTES - plain));
      return r;
    }) as never);
    const preview = await app.call('connectors.m365MailPreview', input);
    expect(preview.attachment!.size).toBe(M365_ATTACHMENT_MAX_BYTES);
    const sent = await app.call('connectors.m365MailSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    spy.mockRestore();
    expect(sent.outcome).toBe('sent');
    const request = sim.graphLog.filter((l) => l.method === 'POST' && /sendMail/.test(l.path)).at(-1)!;
    const bytes = Buffer.byteLength(request.body, 'utf8');
    expect(bytes).toBeGreaterThan(M365_ATTACHMENT_MAX_BYTES);
    expect(bytes).toBeLessThan(4 * 1024 * 1024);
    expect(workFolders()).toEqual([]);
  });
});

describe('Microsoft 365 : compte rendu joint et droits', () => {
  it('un Responsable du projet A n’envoie pas le compte rendu d’une réunion du projet B', async () => {
    const projectB = (await app.call('projects.create', { name: 'Projet B', methodKey: 'builtin.simple' })).id;
    const meetingB = (await app.call('meetings.schedule', { projectId: projectB, title: 'Comité du projet B', date: '2026-11-17' })).meeting.id;
    await publish(meetingB);
    await publish();
    await app.call('access.enableTeam', { confirm: true });
    const lead = await app.call('access.createAccount', { name: 'Responsable de A' });
    const role = await app.call('access.createRole', { name: 'Rôle responsable', fromPreset: 'responsable-projet' });
    await app.call('access.assign', { accountId: lead.id, roleId: role.id, scope: { kind: 'project', projectId } });
    await app.call('access.selectAccount', { accountId: lead.id });
    const mine = await connected('Compte du responsable');
    const base = { id: mine.id, to: ['alice@exemple.test'], subject: 'Compte rendu', body: 'Texte', minutes: { version: 1, format: 'docx' as const } };
    const before = sim.graphLog.length;
    // Réunion du projet B annoncée dans le projet A : contrôle du service.
    const wrongProject = { code: 'VALIDATION', message: expect.stringMatching(/n’appartient pas à ce projet.*Rien n’a été envoyé/) };
    await expect(app.call('connectors.m365MailPreview', { ...base, projectId, meetingId: meetingB })).rejects.toMatchObject(wrongProject);
    await expect(app.call('connectors.m365MailSend', { ...base, projectId, meetingId: meetingB, fingerprint: 'x', consent: true })).rejects.toMatchObject(wrongProject);
    // Réunion du projet B dans le projet B : refus des droits.
    await expect(app.call('connectors.m365MailPreview', { ...base, projectId: projectB, meetingId: meetingB })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(app.call('connectors.m365MailSend', { ...base, projectId: projectB, meetingId: meetingB, fingerprint: 'x', consent: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(sim.graphLog).toHaveLength(before);
    expect(sim.mails).toHaveLength(0);
    expect(workFolders()).toEqual([]);
    // Dans son projet, il joint et envoie.
    const ok = await app.call('connectors.m365MailPreview', { ...base, projectId, meetingId });
    expect(await app.call('connectors.m365MailSend', { ...base, projectId, meetingId, fingerprint: ok.fingerprint, consent: true })).toMatchObject({ outcome: 'sent', attachment: { fileName: ok.attachment!.fileName } });
    expect(sim.mails).toHaveLength(1);
  });
});
