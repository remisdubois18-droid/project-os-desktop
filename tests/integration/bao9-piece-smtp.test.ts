/**
 * BAO-9, étape 2 (UC-32, UC-39) — compte rendu publié **joint** à un message de la messagerie du projet (SMTP), par
 * l'API réelle du backend, contre le serveur SMTP simulé (`tests/helpers/simulated/mail-server.ts`). Aucun compte réel.
 *
 * Affirmé :
 * - seule une version **publiée** se joint (refus net sinon, à l'aperçu comme à l'envoi) ;
 * - le message reçu par le serveur est égal, **octet pour octet**, au `message` de l'aperçu, pièce comprise
 *   (`multipart/mixed`) ; la pièce est le fichier de `meetings.exportMinutes` ;
 * - l'accord couvre la pièce et la dernière version publiée (compte rendu republié, autre version, autre format, pièce
 *   retirée : refus) ;
 * - la réunion doit appartenir au projet du compte de messagerie : refus **avant toute lecture** de la réunion ;
 * - la réunion et le compte rendu sont lus avec les droits du compte qui envoie (appel imbriqué) ;
 * - une pièce au-delà de `M365_ATTACHMENT_MAX_BYTES` est refusée (même limite que Microsoft 365) ;
 * - le dossier de travail privé est effacé dans tous les cas (succès, refus, erreur du serveur) ;
 * - limite écrite : la garde « déjà envoyé » ne connaît pas la pièce (même texte, mêmes destinataires, même minute,
 *   autre pièce : refusé) ;
 * - sans pièce, rien ne change (texte seul, même empreinte qu'avant l'étape 2) ;
 * - le Journal garde le nom, la version, le format et l'empreinte de la pièce, jamais son contenu ni le texte ; les
 *   résumés des événements ne changent pas.
 */
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { checksumOf } from '../../src/backend/util/hash';
import { M365_ATTACHMENT_MAX_BYTES } from '../../src/core/contracts/api/connectors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';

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

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const workFolders = () => readdirSync(tmpdir()).filter((f) => f.startsWith('pos-m365-cr-'));
type Loose = (m: string, p?: unknown) => Promise<never>;
const loose = () => app.call.bind(app) as unknown as Loose;

/** Publie une version du compte rendu ; `text` remplace le texte de la première section (correction). */
async function publish(id = meetingId, text?: string, reason?: string) {
  const draft = await app.call('meetings.generateMinutes', { meetingId: id });
  if (text !== undefined) {
    await app.call('meetings.saveMinutesDraft', { meetingId: id, rev: draft.rev, sections: draft.sections.map((s, i) => ({ key: s.key, body: i === 0 ? text : s.body })) });
  }
  return app.call('meetings.publishMinutes', { meetingId: id, ...(reason ? { reason } : {}) });
}

async function mailbox(project: string, label = 'Boîte du projet'): Promise<string> {
  const box = await app.call('connectors.mailCreate', {
    projectId: project,
    label,
    imap: { host: '127.0.0.1', port: sim.imapPort, security: 'none', username: sim.user, mailbox: 'INBOX' },
    smtp: { host: '127.0.0.1', port: sim.smtpPort, security: 'none', username: sim.user, from: 'projet@exemple.test' },
  });
  await app.call('connectors.mailSetSecret', { id: box.id, secret: sim.password });
  return box.id;
}

beforeEach(async () => {
  sim.received.length = 0;
  sim.smtpLog.length = 0;
  sim.fail = {};
  sim.mode = {};
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité de pilotage', date: '2026-11-17' })).meeting.id;
  boxId = await mailbox(projectId);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  env.cleanup();
});

const mail = (over: Record<string, unknown> = {}) => ({ id: boxId, to: ['alice@exemple.test', 'bruno@exemple.test'], subject: 'Compte rendu — Comité de pilotage', body: 'Bonjour,\nvoici le compte rendu.', ...over });
const withPiece = (minutes: { version: number; format: 'docx' | 'html' }, over: Record<string, unknown> = {}) => mail({ meetingId, minutes, ...over });
const preview = (input: unknown) => loose()('connectors.mailPreviewSend', input) as Promise<{ message: string; size: number; fingerprint: string; attachment?: { fileName: string; format: string; version: number; latestVersion: number; size: number; sha256: string } | null }>;
const send = (input: Record<string, unknown>, fingerprint: string) => loose()('connectors.mailSend', { ...input, fingerprint, consent: true }) as Promise<{ outcome: string; size: number; recipients: string[] }>;

/** Parties d'un message `multipart/mixed` : en-têtes du message, texte, pièce. */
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

describe('BAO-9 étape 2 — messagerie du projet (SMTP) : compte rendu publié joint', () => {
  it('sans version publiée : refus net à l’aperçu comme à l’envoi, rien ne part, aucun dossier de travail', async () => {
    const refused = { code: 'VALIDATION', message: expect.stringMatching(/Publiez le compte rendu avant de l’envoyer.*Rien n’a été envoyé/) };
    await expect(preview(withPiece({ version: 1, format: 'docx' }))).rejects.toMatchObject(refused);
    await expect(send(withPiece({ version: 1, format: 'docx' }), 'x')).rejects.toMatchObject(refused);
    // Un brouillon ne se joint pas : seule une version publiée.
    await app.call('meetings.generateMinutes', { meetingId });
    await expect(preview(withPiece({ version: 1, format: 'docx' }))).rejects.toMatchObject(refused);
    expect(sim.received).toHaveLength(0);
    expect(sim.smtpLog).toHaveLength(0);
    expect(workFolders()).toEqual([]);
  });

  it('version publiée en Word : le serveur reçoit, octet pour octet, le message de l’aperçu ; pièce identique à l’export ; trace et Journal sans contenu', async () => {
    await publish();
    // Horloge figée : l'export Word porte l'heure de l'export (demande D8) ; l'aperçu et l'envoi ont ici la même.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T10:00:20.000Z') });
    const input = withPiece({ version: 1, format: 'docx' });
    const shown = await preview(input);
    expect(shown.attachment).toMatchObject({ fileName: expect.stringMatching(/^CR-.+-v1\.docx$/), format: 'docx', version: 1, latestVersion: 1 });
    expect(shown.attachment!.size).toBeGreaterThan(500);
    expect(shown.attachment!.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(shown.size).toBe(Buffer.byteLength(shown.message, 'utf8'));
    expect(sim.received).toHaveLength(0);
    expect(workFolders()).toEqual([]);

    const sent = await send(input, shown.fingerprint);
    expect(sent).toMatchObject({ outcome: 'sent', recipients: ['alice@exemple.test', 'bruno@exemple.test'], size: shown.size });
    // Égalité octet pour octet, pièce comprise.
    expect(sim.received).toHaveLength(1);
    expect(sim.received[0]!.data).toBe(shown.message);
    expect(sim.received[0]!.to).toEqual(['alice@exemple.test', 'bruno@exemple.test']);
    const m = parts(sim.received[0]!.data);
    expect(m.head).toMatch(/^From: projet@exemple\.test\r$/m);
    expect(m.head).toMatch(/^MIME-Version: 1\.0\r$/m);
    expect(m.end.trim()).toBe('--');
    expect(m.text.headers).toMatch(/Content-Type: text\/plain; charset=utf-8/);
    expect(m.text.body.toString('utf8')).toBe('Bonjour,\r\nvoici le compte rendu.');
    expect(m.piece.headers).toMatch(/Content-Type: application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document/);
    expect(m.piece.headers).toContain(`Content-Disposition: attachment; filename="${shown.attachment!.fileName}"`);
    expect(m.piece.body.subarray(0, 2).toString('latin1')).toBe('PK');
    expect(m.piece.body.length).toBe(shown.attachment!.size);
    expect(sha(m.piece.body)).toBe(shown.attachment!.sha256);
    // Même fichier que l'export existant du compte rendu (aucune seconde fabrication).
    mkdirSync(join(env.root, 'sorties'));
    const exported = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx', targetPath: join(env.root, 'sorties', 'cr.docx') });
    expect(exported.fileName).toBe(shown.attachment!.fileName);
    expect(sha(readFileSync(exported.written!.path))).toBe(shown.attachment!.sha256);

    // Journal : la pièce (nom, version, format, empreinte) est dans `data` ; le résumé « envoyé » est celui d'avant.
    const events = (await app.call('history.list', {})) as unknown as { action: string; entityKind: string; data: Record<string, unknown> }[];
    const event = events.find((e) => e.entityKind === 'mail_account' && e.action === 'sent')!;
    expect(event.data.summary).toBe('Message « Compte rendu — Comité de pilotage » envoyé à alice@exemple.test, bruno@exemple.test par 127.0.0.1 (accord explicite ; texte non conservé)');
    expect(event.data.attachment).toEqual({ fileName: shown.attachment!.fileName, version: 1, format: 'docx', sha256: shown.attachment!.sha256 });
    expect(event.data.meetingId).toBe(meetingId);
    const history = JSON.stringify(events);
    expect(history).not.toContain('voici le compte rendu');
    // Ni le texte ni la pièce ne sont gardés dans l'espace.
    const base64 = m.piece.body.toString('base64');
    for (const f of readdirSync(join(env.workspacesDir, 'ws'), { recursive: true, withFileTypes: true })) {
      if (!f.isFile()) continue;
      const text = readFileSync(join(f.parentPath, f.name)).toString('latin1');
      expect(text.includes(base64.slice(0, 200))).toBe(false);
    }
    expect(workFolders()).toEqual([]);
    // Un accord ne sert qu'une fois, pièce jointe ou non.
    await expect(send(input, shown.fingerprint)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/un accord ne sert qu’une fois/) });
    expect(sim.received).toHaveLength(1);
    expect(workFolders()).toEqual([]);
  });

  it('page web (HTML) : même circuit, pièce en text/html, égalité octet pour octet', async () => {
    await publish();
    const input = withPiece({ version: 1, format: 'html' });
    const shown = await preview(input);
    expect(shown.attachment).toMatchObject({ fileName: expect.stringMatching(/^CR-.+-v1\.html$/), format: 'html', version: 1 });
    await send(input, shown.fingerprint);
    expect(sim.received[0]!.data).toBe(shown.message);
    const m = parts(sim.received[0]!.data);
    expect(m.piece.headers).toMatch(/Content-Type: text\/html; charset=utf-8/);
    expect(m.piece.body.toString('utf8')).toContain('Comité de pilotage');
    expect(sha(m.piece.body)).toBe(shown.attachment!.sha256);
  });

  it('sans pièce demandée : texte seul et même empreinte qu’avant l’étape 2 ; aucune pièce dans l’aperçu ni au Journal', async () => {
    await publish();
    const shown = await preview(mail());
    expect(shown.attachment ?? null).toBeNull();
    expect(shown.message).not.toMatch(/multipart/);
    // Empreinte d'avant l'étape 2 : compte (identifiant, révision), serveur d'envoi, message — rien d'autre.
    const [box] = await app.call('connectors.mailAccounts', { projectId });
    const smtp = { host: '127.0.0.1', port: sim.smtpPort, security: 'none', username: sim.user, from: 'projet@exemple.test' };
    expect([checksumOf({ account: [box!.id, box!.rev], smtp, message: shown.message }), checksumOf({ account: [box!.id, box!.rev], smtp: { ...smtp, allowInsecure: false }, message: shown.message })]).toContain(shown.fingerprint);
    await send(mail(), shown.fingerprint);
    expect(sim.received[0]!.data).toBe(shown.message);
    const events = (await app.call('history.list', {})) as unknown as { action: string; data: Record<string, unknown> }[];
    const event = events.find((e) => e.action === 'sent')!;
    expect(event.data.attachment).toBeUndefined();
    expect(event.data.meetingId).toBeUndefined();
  });

  it('compte rendu republié entre l’aperçu et l’envoi : l’accord ne vaut plus, rien ne part', async () => {
    await publish();
    const input = withPiece({ version: 1, format: 'docx' });
    const shown = await preview(input);
    await publish(meetingId, 'Texte corrigé après relecture.', 'Correction d’une décision');
    await expect(send(input, shown.fingerprint)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/revoyez l’aperçu.*Rien n’a été envoyé/) });
    expect(sim.received).toHaveLength(0);
    // Le nouvel aperçu dit qu'une version plus récente existe ; l'accord est autre.
    const again = await preview(input);
    expect(again.attachment).toMatchObject({ version: 1, latestVersion: 2 });
    expect(again.fingerprint).not.toBe(shown.fingerprint);
    expect(workFolders()).toEqual([]);
  });

  it('l’accord porte sur la pièce : autre version, autre format ou pièce retirée à l’envoi → refus', async () => {
    await publish();
    await publish(meetingId, 'Seconde version.', 'Correction');
    const shown = await preview(withPiece({ version: 2, format: 'docx' }));
    const changed = { code: 'CONFLICT', message: expect.stringMatching(/revoyez l’aperçu/) };
    await expect(send(withPiece({ version: 1, format: 'docx' }), shown.fingerprint)).rejects.toMatchObject(changed);
    await expect(send(withPiece({ version: 2, format: 'html' }), shown.fingerprint)).rejects.toMatchObject(changed);
    await expect(send(mail(), shown.fingerprint)).rejects.toMatchObject(changed);
    // Et dans l'autre sens : l'accord d'un texte seul ne fait pas partir une pièce.
    const plain = await preview(mail());
    await expect(send(withPiece({ version: 2, format: 'docx' }), plain.fingerprint)).rejects.toMatchObject(changed);
    expect(sim.received).toHaveLength(0);
    expect(workFolders()).toEqual([]);
  });

  it('version non publiée, ou pièce demandée sans réunion : refus nets', async () => {
    await publish();
    await expect(preview(withPiece({ version: 2, format: 'docx' }))).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/version 2.*n’est pas publiée.*Rien n’a été envoyé/) });
    await expect(preview(mail({ minutes: { version: 1, format: 'docx' } }))).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/réunion.*Rien n’a été envoyé/) });
    // Format hors de la liste commune (Word, page web) : refusé par le contrat.
    await expect(preview(withPiece({ version: 1, format: 'pdf' as 'docx' }))).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(sim.received).toHaveLength(0);
    expect(workFolders()).toEqual([]);
  });

  it('adresse invalide : refus avant toute lecture de la réunion et toute fabrication de la pièce', async () => {
    await publish();
    const spy = vi.spyOn(app, 'call');
    await expect(preview(withPiece({ version: 1, format: 'docx' }, { to: ['pas-une-adresse'] }))).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Adresse invalide/) });
    expect(spy.mock.calls.filter((c) => c[0] === 'meetings.get' || c[0] === 'meetings.exportMinutes')).toHaveLength(0);
  });

  it('réunion d’un autre projet que celui du compte de messagerie : refus avant toute lecture', async () => {
    const projectB = (await app.call('projects.create', { name: 'Projet B', methodKey: 'builtin.simple' })).id;
    const meetingB = (await app.call('meetings.schedule', { projectId: projectB, title: 'Comité du projet B', date: '2026-11-17' })).meeting.id;
    await publish(meetingB);
    await publish();
    const spy = vi.spyOn(app, 'call');
    const wrong = { code: 'VALIDATION', message: expect.stringMatching(/n’appartient pas au projet de ce compte de messagerie.*Rien n’a été envoyé/) };
    const input = withPiece({ version: 1, format: 'docx' }, { meetingId: meetingB });
    await expect(preview(input)).rejects.toMatchObject(wrong);
    await expect(send(input, 'x')).rejects.toMatchObject(wrong);
    // Même refus, sans pièce demandée : une réunion d'un autre projet n'est jamais acceptée.
    await expect(preview(mail({ meetingId: meetingB }))).rejects.toMatchObject(wrong);
    // Réunion inconnue : même phrase (rien n'est dit de l'existence d'une réunion ailleurs).
    await expect(preview(withPiece({ version: 1, format: 'docx' }, { meetingId: '00000000-0000-4000-8000-000000000000' }))).rejects.toMatchObject(wrong);
    // Aucune lecture de la réunion, aucune fabrication du fichier.
    expect(spy.mock.calls.filter((c) => c[0] === 'meetings.get' || c[0] === 'meetings.exportMinutes')).toHaveLength(0);
    expect(sim.received).toHaveLength(0);
    expect(workFolders()).toEqual([]);
    // La réunion du projet du compte, elle, se joint.
    expect((await preview(withPiece({ version: 1, format: 'docx' }))).attachment).toMatchObject({ version: 1 });
  });

  it('pièce au-delà de la taille permise (même limite que Microsoft 365) : refus net avant tout envoi', async () => {
    await publish();
    const real = app.call.bind(app) as (m: string, p?: unknown) => Promise<unknown>;
    const spy = vi.spyOn(app, 'call').mockImplementation((async (m: string, p?: { targetPath?: string }) => {
      const r = await real(m, p);
      if (m === 'meetings.exportMinutes' && p?.targetPath) appendFileSync((r as { written: { path: string } }).written.path, Buffer.alloc(M365_ATTACHMENT_MAX_BYTES));
      return r;
    }) as never);
    const input = withPiece({ version: 1, format: 'html' });
    const refused = { code: 'VALIDATION', message: expect.stringMatching(/au-delà de 2 Mo.*Rien n’a été envoyé/) };
    await expect(preview(input)).rejects.toMatchObject(refused);
    await expect(send(input, 'x')).rejects.toMatchObject(refused);
    expect(spy.mock.calls.filter((c) => c[0] === 'meetings.exportMinutes')).toHaveLength(2);
    spy.mockRestore();
    expect(sim.received).toHaveLength(0);
    expect(workFolders()).toEqual([]);
  });

  it('pièce à la limite exacte : acceptée, et le serveur la reçoit entière, égale à l’aperçu', async () => {
    await publish();
    const input = withPiece({ version: 1, format: 'html' });
    const plain = (await preview(input)).attachment!.size;
    const real = app.call.bind(app) as (m: string, p?: unknown) => Promise<unknown>;
    const spy = vi.spyOn(app, 'call').mockImplementation((async (m: string, p?: { targetPath?: string }) => {
      const r = await real(m, p);
      if (m === 'meetings.exportMinutes' && p?.targetPath) appendFileSync((r as { written: { path: string } }).written.path, Buffer.alloc(M365_ATTACHMENT_MAX_BYTES - plain, 0x20));
      return r;
    }) as never);
    const shown = await preview(input);
    expect(shown.attachment!.size).toBe(M365_ATTACHMENT_MAX_BYTES);
    await send(input, shown.fingerprint);
    spy.mockRestore();
    expect(sim.received).toHaveLength(1);
    expect(sim.received[0]!.data).toBe(shown.message);
    expect(parts(sim.received[0]!.data).piece.body.length).toBe(M365_ATTACHMENT_MAX_BYTES);
    expect(workFolders()).toEqual([]);
  }, 60_000);

  it('serveur qui refuse le message : échec tracé sans la pièce, dossier de travail effacé, l’accord resservira', async () => {
    await publish();
    const input = withPiece({ version: 1, format: 'html' }); // page web : export reproductible (Word : demande D8)
    const shown = await preview(input);
    sim.fail = { data: true };
    await expect(send(input, shown.fingerprint)).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(sim.received).toHaveLength(0);
    expect(workFolders()).toEqual([]);
    const traces = await app.call('connectors.mailSends', { id: boxId });
    expect(traces).toHaveLength(1);
    expect(traces[0]).toMatchObject({ outcome: 'failed' });
    const events = (await app.call('history.list', {})) as unknown as { action: string; data: Record<string, unknown> }[];
    expect(events.find((e) => e.action === 'send_failed')!.data.summary).toMatch(/^Envoi « Compte rendu — Comité de pilotage » à 2 destinataires : échec \(/);
    // Refus explicite du serveur : rien n'est parti, le même accord sert (dans la minute de l'aperçu).
    sim.fail = {};
    const again = await preview(input);
    if (again.fingerprint === shown.fingerprint) {
      await send(input, shown.fingerprint);
      expect(sim.received[0]!.data).toBe(shown.message);
    }
    expect(workFolders()).toEqual([]);
  });

  it('limite écrite — garde « déjà envoyé » : même texte, mêmes destinataires, même minute, autre pièce → refusé', async () => {
    await publish();
    // Horloge figée en milieu de minute : les deux envois tombent dans la même minute.
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T10:00:20.000Z') });
    try {
      const word = withPiece({ version: 1, format: 'docx' });
      const first = await preview(word);
      await send(word, first.fingerprint);
      expect(sim.received).toHaveLength(1);
      // Autre pièce (page web) : l'aperçu donne un autre accord, mais la garde ne voit que le texte, l'objet, les
      // destinataires et la minute.
      const web = withPiece({ version: 1, format: 'html' });
      const second = await preview(web);
      expect(second.fingerprint).not.toBe(first.fingerprint);
      await expect(send(web, second.fingerprint)).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/vient d’être envoyé.*un accord ne sert qu’une fois.*Rien n’a été envoyé/) });
      // Et le même texte sans pièce, dans la minute : refusé de même.
      const plain = await preview(mail());
      await expect(send(mail(), plain.fingerprint)).rejects.toMatchObject({ code: 'CONFLICT' });
      expect(sim.received).toHaveLength(1);
      // À la minute suivante, l'autre pièce part.
      vi.setSystemTime(new Date('2026-11-20T10:01:05.000Z'));
      const later = await preview(web);
      await send(web, later.fingerprint);
      expect(sim.received).toHaveLength(2);
      expect(sim.received[1]!.data).toBe(later.message);
    } finally {
      vi.useRealTimers();
    }
    expect(workFolders()).toEqual([]);
  });
});

describe('BAO-9 étape 2 — délai entre l’aperçu et l’envoi (demande D8 : export Word non reproductible)', () => {
  /** Aperçu, puis envoi sept secondes plus tard, dans la même minute (horloge figée puis avancée). */
  async function sendAfterDelay(format: 'docx' | 'html') {
    await publish();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T10:00:20.000Z') });
    try {
      const input = withPiece({ version: 1, format });
      const shown = await preview(input);
      vi.setSystemTime(new Date('2026-11-20T10:00:27.000Z'));
      await send(input, shown.fingerprint);
      expect(sim.received).toHaveLength(1);
      expect(sim.received[0]!.data).toBe(shown.message);
    } finally {
      vi.useRealTimers();
    }
  }

  it('page web : envoi sept secondes après l’aperçu, dans la même minute → part, égal à l’aperçu', async () => {
    await sendAfterDelay('html');
  });

  // Défaut constaté hors des fichiers de BAO-9 (`meetings/minutes-export.ts`, `docxBytes` : entrées du paquet datées de
  // l'instant de l'export, par tranche de deux secondes) : deux exports Word de la même version publiée diffèrent, donc
  // l'empreinte change et l'envoi est refusé (« revoyez l’aperçu »), par SMTP comme par Microsoft 365. Rien ne part
  // (refus prudent). Essai attendu en échec tant que la demande D8 n'est pas appliquée ; à ce moment il deviendra
  // rouge : retirer alors `.fails`.
  it.fails('document Word : envoi sept secondes après l’aperçu, dans la même minute → devrait partir (D8)', async () => {
    await sendAfterDelay('docx');
  });

  it('document Word, aujourd’hui : le refus est net, rien ne part, aucun dossier de travail ne reste', async () => {
    await publish();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-20T10:00:20.000Z') });
    try {
      const input = withPiece({ version: 1, format: 'docx' });
      const shown = await preview(input);
      vi.setSystemTime(new Date('2026-11-20T10:00:27.000Z'));
      const outcome = await send(input, shown.fingerprint).then(
        () => 'sent',
        (e: { code?: string; message?: string }) => `${e.code} ${e.message}`,
      );
      // Soit l'export est devenu reproductible (D8 appliquée) et le message part, égal à l'aperçu ; soit le refus est net.
      if (outcome === 'sent') expect(sim.received[0]!.data).toBe(shown.message);
      else {
        expect(outcome).toMatch(/^CONFLICT .*revoyez l’aperçu\. Rien n’a été envoyé\./);
        expect(sim.received).toHaveLength(0);
      }
    } finally {
      vi.useRealTimers();
    }
    expect(workFolders()).toEqual([]);
  });
});

describe('BAO-9 étape 2 — pièce jointe par SMTP et droits du compte', () => {
  it('en équipe : la réunion et le compte rendu sont lus avec les droits du compte qui envoie', async () => {
    await publish();
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!.id;
    // Compte qui administre (envoi de nature « admin ») sans droit de lecture : il envoie un texte, pas le compte rendu.
    const sender = await app.call('access.createAccount', { name: 'Envoi seul' });
    const role = await app.call('access.createRole', { name: 'Administration sans lecture (essai)', permissions: [{ grant: { kind: 'nature', nature: 'admin' }, scope: { kind: 'workspace' } }] });
    await app.call('access.assign', { accountId: sender.id, roleId: role.id, scope: { kind: 'workspace' } });
    await app.call('access.selectAccount', { accountId: sender.id });
    const plain = await preview(mail());
    expect(plain.attachment ?? null).toBeNull();
    const input = withPiece({ version: 1, format: 'html' }); // page web : export reproductible (Word : demande D8)
    await expect(preview(input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(send(input, 'x')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(sim.received).toHaveLength(0);
    expect(workFolders()).toEqual([]);
    // L'Administrateur, qui lit la réunion, joint et envoie.
    await app.call('access.selectAccount', { accountId: owner });
    const shown = await preview(input);
    await send(input, shown.fingerprint);
    expect(sim.received).toHaveLength(1);
    expect(sim.received[0]!.data).toBe(shown.message);
    expect(workFolders()).toEqual([]);
  }, 60_000);
});
