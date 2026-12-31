/**
 * Chantier M, mission 4 (b) — connecteur de messagerie **IMAP/SMTP** contre des serveurs simulés locaux (aucun compte
 * réel ; R-26 : jamais « vérifié » sans compte réel). Preuve de l'état « testé sur serveur simulé » de `imap-smtp`.
 * Vérifie : création contrôlée, mot de passe dans le coffre (jamais dans l'espace), test sans lecture ni envoi, lecture
 * seule (EXAMINE, BODY.PEEK ; aucune commande qui modifie la boîte), décodage des en-têtes et du début du texte,
 * message → proposition à valider (une seule fois), envoi avec aperçu exact et accord, trace sans le texte, échecs.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { startSimulatedMail, type SimulatedMail } from '../helpers/simulated/mail-server';
import { testEnv, type TestEnv } from '../helpers/backend';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { MAIL_TEXT_CUT, MAIL_TEXT_MISSING } from '../../src/core/documents/dropped';
import { createServer, type AddressInfo } from 'node:net';
import { IMAP_MAX_RESPONSE_BYTES, MAIL_MAX_BYTES, imapClientOptions, imapList, imapProbe, smtpProbe } from '../../src/backend/modules/connectors/mail-wire';

let mail: SimulatedMail;
let env: TestEnv;
let app: BackendApp;
let wsDir: string;
let projectId: string;
/** Horloge de l'application fixée par un essai (MC14-M-2) ; sinon l'heure réelle. */
let clockAt: string | undefined;

const MESSAGES = [
  {
    uid: 11,
    headers: 'From: Alice <alice@exemple.test>\r\nSubject: Relance du prestataire\r\nDate: Mon, 28 Sep 2026 09:00:00 +0200\r\nMessage-ID: <a1@exemple.test>\r\nContent-Type: text/plain; charset=utf-8',
    body: 'Merci de relancer le prestataire avant vendredi.\r\n',
  },
  {
    uid: 12,
    headers:
      'From: =?UTF-8?B?QsOpYXRyaWNl?= <beatrice@exemple.test>\r\nSubject: =?UTF-8?Q?D=C3=A9cision_du_comit=C3=A9?=\r\nDate: Tue, 29 Sep 2026 10:00:00 +0200\r\nMessage-ID: <b2@exemple.test>\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable',
    body: 'Le comit=C3=A9 retient l=E2=80=99option B pour le budget r=C3=A9vis=C3=A9.=\r\n Fin.\r\n',
  },
  {
    uid: 13,
    headers: 'From: Chloé <chloe@exemple.test>\r\nSubject: Planning\r\nDate: Wed, 30 Sep 2026 11:00:00 +0200\r\nMessage-ID: <c3@exemple.test>\r\nContent-Type: multipart/alternative; boundary="xyz"',
    body: '--xyz\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<p>HTML</p>\r\n--xyz\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' + Buffer.from('Réunion de lancement le 12 octobre.', 'utf8').toString('base64') + '\r\n--xyz--\r\n',
  },
];

beforeAll(async () => {
  mail = await startSimulatedMail();
});
afterAll(() => mail.close());

beforeEach(async () => {
  mail.inbox.splice(0, mail.inbox.length, ...MESSAGES.map((m) => ({ ...m })));
  mail.imapLog.length = 0;
  mail.smtpLog.length = 0;
  mail.received.length = 0;
  mail.fail = {};
  mail.mode = {};
  env = testEnv();
  clockAt = undefined;
  app = env.makeApp({ clock: () => new Date(clockAt ?? Date.now()) });
  wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
const TZ0 = process.env.TZ;
afterEach(() => {
  env.cleanup();
  // Fuseau remis tel quel : supprimé s'il n'était pas défini (sinon la chaîne « undefined » vaut GMT, MC16-M-5).
  if (TZ0 === undefined) delete process.env.TZ;
  else process.env.TZ = TZ0;
});

async function account(opts: { secret?: string | false } = {}) {
  let a = await app.call('connectors.mailCreate', {
    projectId,
    label: 'Boîte du projet',
    imap: { host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user, mailbox: 'INBOX' },
    smtp: { host: '127.0.0.1', port: mail.smtpPort, security: 'none', username: mail.user, from: 'alice@exemple.test' },
  });
  if (opts.secret !== false) a = await app.call('connectors.mailSetSecret', { id: a.id, secret: opts.secret ?? mail.password });
  return a;
}
const MODIFYING = /^\S+ (UID )?(STORE|COPY|MOVE|EXPUNGE|APPEND|DELETE|SELECT|CREATE|RENAME|CLOSE|UNSELECT)\b/i;

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });
}

describe('messagerie IMAP/SMTP', () => {
  it('catalogue : IMAP/SMTP testé sur serveur simulé ; création contrôlée ; test sans lecture ni envoi', async () => {
    const cat = await app.call('connectors.catalog');
    expect(cat.find((c) => c.id === 'imap-smtp')).toMatchObject({ statusLabel: 'à essayer avec votre compte', activatable: true });
    await expect(
      app.call('connectors.mailCreate', { projectId, label: 'X', imap: { host: 'mail.exemple.test', port: 143, security: 'none', username: 'a', mailbox: 'INBOX' } }),
    ).rejects.toMatchObject({ code: 'VALIDATION', details: expect.arrayContaining([expect.objectContaining({ message: expect.stringMatching(/liaison en clair vers un autre poste/) })]) });
    const noSecret = await account({ secret: false });
    expect(noSecret).toMatchObject({ hasSecret: false, imap: { mailbox: 'INBOX', security: 'none' }, smtp: { from: 'alice@exemple.test' } });
    expect((await app.call('connectors.mailTest', { id: noSecret.id })).error).toMatch(/Aucun mot de passe/);
    const a = await app.call('connectors.mailSetSecret', { id: noSecret.id, secret: mail.password });
    expect(a.hasSecret).toBe(true);
    const t = await app.call('connectors.mailTest', { id: a.id });
    expect(t).toMatchObject({ ok: true, error: null });
    expect(t.steps.map((x) => x.label)).toEqual(['IMAP', 'SMTP']);
    expect(t.steps[0]!.detail).toMatch(/lecture seule \(3 messages\)/);
    expect(mail.imapLog.some((l) => /FETCH/i.test(l))).toBe(false);
    expect(mail.smtpLog.some((l) => /^(MAIL|RCPT|DATA)/i.test(l))).toBe(false);
    expect(mail.received).toHaveLength(0);
    await app.call('workspace.close');
    for (const f of filesUnder(wsDir)) expect(readFileSync(f).includes(Buffer.from(mail.password)), f).toBe(false);
  });

  it('mot de passe refusé : cause lisible, jamais le mot de passe dans le message', async () => {
    const a = await account({ secret: 'faux-mot-de-passe-XYZ' });
    const t = await app.call('connectors.mailTest', { id: a.id });
    expect(t.ok).toBe(false);
    expect(t.error).toMatch(/Identification : refusé par le serveur IMAP/);
    expect(t.error).not.toContain('faux-mot-de-passe-XYZ');
    await expect(app.call('connectors.mailMessages', { id: a.id })).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('lecture seule : EXAMINE et BODY.PEEK, en-têtes et début du texte décodés, du plus récent au plus ancien', async () => {
    const a = await account();
    const l = await app.call('connectors.mailMessages', { id: a.id });
    expect(l.mailbox).toBe('INBOX');
    expect(l.messages.map((m) => [m.key, m.from, m.subject, m.date])).toEqual([
      ['7/13', 'Chloé <chloe@exemple.test>', 'Planning', '2026-09-30T09:00:00.000Z'],
      ['7/12', 'Béatrice <beatrice@exemple.test>', 'Décision du comité', '2026-09-29T08:00:00.000Z'],
      ['7/11', 'Alice <alice@exemple.test>', 'Relance du prestataire', '2026-09-28T07:00:00.000Z'],
    ]);
    expect(l.messages[0]!.snippet).toBe('Réunion de lancement le 12 octobre.');
    expect(l.messages[1]!.snippet).toBe('Le comité retient l’option B pour le budget révisé. Fin.');
    expect(l.messages[2]!.snippet).toBe('Merci de relancer le prestataire avant vendredi.');
    expect(l.messages.every((m) => m.proposalId === null)).toBe(true);
    // Boîte ouverte en lecture seule ; le nom est envoyé entre guillemets ou en atome selon le client (imapflow, Q-23).
    expect(mail.imapLog.some((l) => /^\S+ EXAMINE "?INBOX"?$/.test(l))).toBe(true);
    expect(mail.imapLog.filter((l) => /FETCH/i.test(l)).every((l) => /BODY\.PEEK\[HEADER\.FIELDS/.test(l) && /BODY\.PEEK\[TEXT\]/.test(l) && !/BODY\[/.test(l))).toBe(true);
    expect(mail.imapLog.filter((l) => MODIFYING.test(l))).toEqual([]);
    expect(await app.call('connectors.mailMessages', { id: a.id, limit: 1 })).toMatchObject({ messages: [{ key: '7/13' }] });
  });

  it('message → proposition à valider (une seule fois) ; validation humaine → action créée', async () => {
    const a = await account();
    const r = await app.call('connectors.mailPropose', { id: a.id, key: '7/11', targetTypeKey: 'action' });
    const pending = await app.call('proposals.list', { projectId, status: ['pending'] });
    const p = pending.find((x) => x.id === r.proposalId)!;
    expect(p).toMatchObject({ sourceKind: 'mail', targetTypeKey: 'action', payload: { title: 'Relance du prestataire' } });
    expect(p.sourceExcerpt).toMatch(/Message de Alice <alice@exemple\.test> du 28\/09\/2026, objet « Relance du prestataire » — « Merci de relancer le prestataire avant vendredi\. »/);
    expect((await app.call('items.list', { projectId })).length).toBe(0); // aucun objet sans validation
    await expect(app.call('connectors.mailPropose', { id: a.id, key: '7/11', targetTypeKey: 'action' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await app.call('connectors.mailMessages', { id: a.id })).messages.find((m) => m.key === '7/11')!.proposalId).toBe(r.proposalId);
    await expect(app.call('connectors.mailPropose', { id: a.id, key: '7/99', targetTypeKey: 'action' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(app.call('connectors.mailPropose', { id: a.id, key: '7/12', targetTypeKey: 'inexistant' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await app.call('proposals.accept', { id: r.proposalId });
    expect((await app.call('items.list', { projectId })).map((i) => i.title)).toEqual(['Relance du prestataire']);
    expect(mail.imapLog.filter((l) => MODIFYING.test(l))).toEqual([]);
  });

  const descriptionField = async () => (await app.call('projects.get', { id: projectId })).method.definition.objectTypes.find((t) => t.key === 'action')!.roles!.description!;

  it('D-1398 : texte du courriel repris dans la description, décodé, sans que rien ne soit téléchargé des pièces ni modifié dans la boîte', async () => {
    const field = await descriptionField();
    const a = await account();
    const proposed = async (key: string, withText?: boolean) => {
      const r = await app.call('connectors.mailPropose', { id: a.id, key, targetTypeKey: 'action', ...(withText === undefined ? {} : { withText }) });
      return (await app.call('proposals.list', { projectId, status: ['pending'] })).find((x) => x.id === r.proposalId)!.payload;
    };
    const quoted = await proposed('7/12', true);
    expect(quoted).toMatchObject({ title: 'Décision du comité', fields: { [field]: 'Courriel de Béatrice <beatrice@exemple.test>, envoyé le 29/09/2026\nObjet : Décision du comité\n\nLe comité retient l’option B pour le budget révisé. Fin.' } });
    // Sans la case : le titre seul, comme avant.
    expect((await proposed('7/11')).fields).not.toHaveProperty(field);
    expect((await proposed('7/13', true)).fields[field]).toContain('Réunion ');
    expect(mail.imapLog.filter((l) => MODIFYING.test(l))).toEqual([]);
    expect(mail.imapLog.filter((l) => /BODY\.PEEK\[\]/.test(l))).toHaveLength(2);
  });

  it('D-1398 : message sans texte, ou lien caché sous un autre texte : la proposition reste lisible', async () => {
    mail.inbox.push(
      { uid: 20, headers: 'From: alice@exemple.test\r\nSubject: Vide\r\nContent-Type: text/plain; charset=utf-8', body: '  \r\n' },
      { uid: 21, headers: 'From: alice@exemple.test\r\nSubject: Lien\r\nContent-Type: text/plain; charset=utf-8', body: 'Voir [https://sur.exemple](https://autre.exemple)\r\n' },
      { uid: 22, headers: 'From: alice@exemple.test\r\nSubject: Long\r\nContent-Type: text/plain; charset=utf-8', body: `${'mot '.repeat(150_000)}\r\n` },
    );
    const field = await descriptionField();
    const a = await account();
    const text = async (key: string) => {
      const r = await app.call('connectors.mailPropose', { id: a.id, key, targetTypeKey: 'action', withText: true });
      return (await app.call('proposals.list', { projectId, status: ['pending'] })).find((x) => x.id === r.proposalId)!.payload.fields?.[field] as string | undefined;
    };
    expect(await text('7/20')).toBeUndefined();
    expect(await text('7/21')).toContain('Voir [https://sur.exemple] (https://autre.exemple)');
    const long = (await text('7/22'))!;
    expect(long.endsWith(MAIL_TEXT_CUT)).toBe(true);
    expect(long.length).toBeLessThan(21_000);
  });

  it('D-1398 : texte incomplet ou introuvable dans le début du message : c’est dit, sans montrer le contenu d’une image', async () => {
    const image = 'iVBORw0KGgo'.repeat(60_000);
    const page = (body: string) => ({ headers: 'From: alice@exemple.test\r\nSubject: Page\r\nContent-Type: text/html; charset=utf-8', body });
    const mixed = (...parts: string[]) => ({ headers: 'From: alice@exemple.test\r\nSubject: Mixte\r\nContent-Type: multipart/mixed; boundary="b"', body: `${parts.map((p) => `--b\r\n${p}\r\n`).join('')}--b--\r\n` });
    const note = (body: string) => `Content-Type: text/plain; charset=utf-8\r\n\r\n${body}`;
    const file = (body: string) => `Content-Type: application/pdf\r\nContent-Disposition: attachment; filename="plan.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n${body}`;
    mail.inbox.push(
      { uid: 30, ...page(`<p>Avant l’image.</p><img alt="a<b" src="data:image/png;base64,${image}"><p>Après.</p>`) },
      { uid: 31, ...mixed(file(image), note('Texte après la pièce.')) },
      { uid: 32, ...mixed(note('Début.'), file('QUJD'), note('Suite.')) },
      { uid: 33, ...mixed(note('Tout est là.'), file(image)) },
      { uid: 34, ...mixed(note('Tout est là.'), file('QUJD'), note(' \r\n')) },
    );
    const field = await descriptionField();
    const a = await account();
    const text = async (key: string) => {
      const r = await app.call('connectors.mailPropose', { id: a.id, key, targetTypeKey: 'action', withText: true });
      return String((await app.call('proposals.list', { projectId, status: ['pending'] })).find((x) => x.id === r.proposalId)!.payload.fields?.[field]).split('\n\n').slice(1);
    };
    expect(await text('7/30')).toEqual(['Avant l’image.', MAIL_TEXT_CUT]);
    expect(await text('7/31')).toEqual([]);
    expect((await app.call('proposals.list', { projectId, status: ['pending'] })).map((x) => x.payload.fields?.[field])).toContain(MAIL_TEXT_MISSING);
    expect(await text('7/32')).toEqual(['Début.', MAIL_TEXT_CUT]);
    expect(await text('7/33')).toEqual(['Tout est là.']);
    expect(await text('7/34')).toEqual(['Tout est là.']);
  });

  it('D-1398 : deux demandes en même temps pour le même message : une seule proposition', async () => {
    const a = await account();
    const ask = () => app.call('connectors.mailPropose', { id: a.id, key: '7/11', targetTypeKey: 'action', withText: true }).then(() => 'faite', (e: { code: string }) => e.code);
    expect((await Promise.all([ask(), ask()])).sort()).toEqual(['CONFLICT', 'faite']);
    expect(await app.call('proposals.list', { projectId, status: ['pending'] })).toHaveLength(1);
  });

  it('envoi : aperçu exact, empreinte exigée, message reçu tel quel ; trace sans le texte', async () => {
    const a = await account();
    const input = { id: a.id, to: ['bob@exemple.test', 'chloe@exemple.test'], subject: 'Compte rendu du comité', body: 'Bonjour,\n.\n.point en début de ligne\nDécisions : option B.\n' };
    const preview = await app.call('connectors.mailPreviewSend', input);
    expect(preview).toMatchObject({ destination: `127.0.0.1:${mail.smtpPort}`, from: 'alice@exemple.test', to: input.to, subject: input.subject });
    expect(preview.message.startsWith(`From: alice@exemple.test\r\nTo: bob@exemple.test, chloe@exemple.test\r\nSubject: =?UTF-8?B?${Buffer.from('Compte rendu du comité', 'utf8').toString('base64')}?=\r\n`)).toBe(true);
    expect(mail.received).toHaveLength(0);
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: 'faux', consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(app.call('connectors.mailSend', { ...input, body: 'autre', fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(mail.received).toHaveLength(0);
    const trace = await app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    expect(trace).toMatchObject({ outcome: 'sent', recipients: input.to, subject: input.subject, error: null });
    expect(mail.received).toHaveLength(1);
    expect(mail.received[0]).toMatchObject({ from: 'alice@exemple.test', to: input.to });
    expect(mail.received[0]!.data).toBe(preview.message);
    const b64 = preview.message.split('\r\n\r\n')[1]!.replace(/\r\n/g, '');
    expect(Buffer.from(b64, 'base64').toString('utf8')).toBe(input.body.replace(/\n/g, '\r\n'));
    await app.call('workspace.close');
    // Le texte envoyé n'est pas conservé dans l'espace (seulement son empreinte).
    for (const f of filesUnder(wsDir)) expect(readFileSync(f).includes(Buffer.from('option B')), f).toBe(false);
  });

  it('envoi refusé par le serveur (destinataire) : échec tracé, rien de remis ; adresse invalide refusée avant tout envoi', async () => {
    const a = await account();
    await expect(app.call('connectors.mailPreviewSend', { id: a.id, to: ['pas-une-adresse'], subject: 'X', body: 'Y' })).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('connectors.mailPreviewSend', { id: a.id, to: ['bob@exemple.test>\r\nRCPT TO:<x@y.fr'], subject: 'X', body: 'Y' })).rejects.toMatchObject({ code: 'VALIDATION' });
    mail.fail = { rcpt: 'inconnu@exemple.test' };
    const input = { id: a.id, to: ['inconnu@exemple.test'], subject: 'Essai', body: 'Texte.' };
    const preview = await app.call('connectors.mailPreviewSend', input);
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/Destinataire « inconnu@exemple\.test » : refusé par le serveur SMTP \(550/) });
    expect(mail.received).toHaveLength(0);
    const sends = await app.call('connectors.mailSends', { id: a.id });
    expect(sends[0]).toMatchObject({ outcome: 'failed', recipients: ['inconnu@exemple.test'] });
    const archived = await app.call('connectors.mailArchive', { id: a.id, rev: (await app.call('connectors.mailAccounts', { projectId }))[0]!.rev });
    expect(archived).toMatchObject({ hasSecret: false });
    await expect(app.call('connectors.mailMessages', { id: a.id })).rejects.toMatchObject({ code: 'IMMUTABLE' });
  });
});

describe('garde-fous de la messagerie (MC11-M-1 à MC11-M-3)', () => {
  const create = (imap: { port: number; security: 'tls' | 'starttls' | 'none'; mailbox?: string }, smtp?: { security: 'tls' | 'starttls' | 'none'; username?: string }) =>
    app.call('connectors.mailCreate', {
      projectId,
      label: 'Boîte',
      imap: { host: '127.0.0.1', port: imap.port, security: imap.security, username: mail.user, mailbox: imap.mailbox ?? 'INBOX' },
      ...(smtp ? { smtp: { host: '127.0.0.1', port: mail.smtpPort, security: smtp.security, username: smtp.username ?? mail.user, from: 'alice@exemple.test' } } : {}),
    });

  it('TLS directe : certificat non reconnu refusé, rien envoyé (aucun LOGIN reçu)', async () => {
    const a = await app.call('connectors.mailSetSecret', { id: (await create({ port: mail.imapsPort, security: 'tls' })).id, secret: mail.password });
    const t = await app.call('connectors.mailTest', { id: a.id });
    expect(t.ok).toBe(false);
    expect(t.error).toMatch(/certificat du serveur non reconnu \([A-Z_]+\) : rien n’a été envoyé/);
    expect(mail.imapLog.some((l) => /LOGIN/i.test(l))).toBe(false);
  });

  it('IMAP STARTTLS : certificat non reconnu refusé ; jamais de LOGIN, ni en clair ni chiffré', async () => {
    const a = await app.call('connectors.mailSetSecret', { id: (await create({ port: mail.imapPort, security: 'starttls' })).id, secret: mail.password });
    const t = await app.call('connectors.mailTest', { id: a.id });
    expect(t.error).toMatch(/certificat du serveur non reconnu/);
    expect(mail.imapLog.some((l) => /STARTTLS/i.test(l))).toBe(true);
    expect(mail.imapLog.some((l) => /LOGIN/i.test(l))).toBe(false);
  });

  it('SMTP STARTTLS : non annoncé → refus sans identification ; annoncé avec un certificat non reconnu → refus', async () => {
    const a = await app.call('connectors.mailSetSecret', { id: (await create({ port: mail.imapPort, security: 'none' }, { security: 'starttls' })).id, secret: mail.password });
    mail.mode = { smtpStarttlsAnnounced: false };
    const t = await app.call('connectors.mailTest', { id: a.id });
    expect(t.steps.at(-1)).toMatchObject({ label: 'SMTP', ok: false, detail: expect.stringMatching(/ne propose pas STARTTLS/) });
    expect(mail.smtpLog.some((l) => /^AUTH/i.test(l))).toBe(false);
    mail.mode = { smtpStarttlsAnnounced: true };
    mail.smtpLog.length = 0;
    const t2 = await app.call('connectors.mailTest', { id: a.id });
    expect(t2.steps.at(-1)).toMatchObject({ label: 'SMTP', ok: false, detail: expect.stringMatching(/certificat du serveur non reconnu/) });
    expect(mail.smtpLog.some((l) => /^AUTH/i.test(l))).toBe(false);
    mail.mode = {};
  });

  it('serveur qui reprend la ligne d’identification : ni le mot de passe ni sa forme base64 dans les messages, la trace ou l’espace', async () => {
    mail.mode = { echoSecret: true };
    const bad = await app.call('connectors.mailSetSecret', { id: (await create({ port: mail.imapPort, security: 'none' })).id, secret: 'MotDePasseFaux-Écho-42' });
    const t = await app.call('connectors.mailTest', { id: bad.id });
    expect(t.error).toMatch(/Identification : refusé par le serveur IMAP/);
    expect(t.error).not.toContain('MotDePasseFaux');
    // SMTP : identifiant différent, refus qui reprend la ligne AUTH PLAIN (base64 de \0identifiant\0mot de passe).
    const a = await app.call('connectors.mailSetSecret', { id: (await create({ port: mail.imapPort, security: 'none' }, { security: 'none', username: 'autre@exemple.test' })).id, secret: mail.password });
    const plain = Buffer.from(`\0autre@exemple.test\0${mail.password}`, 'utf8').toString('base64');
    const t2 = await app.call('connectors.mailTest', { id: a.id });
    expect(t2.steps.at(-1)!.detail).toMatch(/Identification : refusé par le serveur SMTP \(535\)/);
    expect(JSON.stringify(t2)).not.toContain(plain);
    const input = { id: a.id, to: ['bob@exemple.test'], subject: 'Essai', body: 'Texte.' };
    const preview = await app.call('connectors.mailPreviewSend', input);
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT' });
    const sends = await app.call('connectors.mailSends', { id: a.id });
    expect(sends[0]!.outcome).toBe('failed');
    expect(JSON.stringify(sends)).not.toContain(plain);
    mail.mode = {};
    await app.call('workspace.close');
    for (const f of filesUnder(wsDir)) {
      const b = readFileSync(f);
      expect(b.includes(Buffer.from(plain)), f).toBe(false);
      expect(b.includes(Buffer.from(mail.password)), f).toBe(false);
      expect(b.includes(Buffer.from('MotDePasseFaux')), f).toBe(false);
    }
  });

  it('serveur qui cite le mot de passe à une autre étape : message nettoyé (test et lecture)', async () => {
    const a = await account();
    mail.mode = { echoSecretOnExamine: true };
    const t = await app.call('connectors.mailTest', { id: a.id });
    expect(t.error).toMatch(/Ouverture de la boîte « INBOX » : refusé par le serveur IMAP/);
    expect(t.error).not.toContain(mail.password);
    await expect(app.call('connectors.mailMessages', { id: a.id })).rejects.toSatisfy((e: Error) => !e.message.includes(mail.password));
    mail.mode = {};
  });

  it('Q-23 (imapflow) : retour à la ligne dans le mot de passe, l’identifiant ou la boîte refusé avant tout appel ; aucune connexion', async () => {
    const server = { host: '127.0.0.1', port: mail.imapPort, security: 'none' as const, username: mail.user };
    const before = mail.imapLog.length;
    await expect(imapList(server, 'a\r\nA9 DELETE INBOX', 'INBOX', 5)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(imapProbe({ ...server, username: 'x\r\nA9 DELETE INBOX' }, mail.password, 'INBOX')).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(imapList(server, mail.password, 'INBOX\r\nA9 DELETE INBOX', 5)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(mail.imapLog.length).toBe(before);
  });

  it('Q-23 (imapflow) : aucun journal de la bibliothèque ; aucun secret écrit sur la sortie, même quand le serveur cite le mot de passe', async () => {
    const written: string[] = [];
    const keep = (out: NodeJS.WriteStream) => {
      const orig = out.write.bind(out);
      return vi.spyOn(out, 'write').mockImplementation(((chunk: unknown, ...rest: unknown[]) => {
        written.push(String(chunk));
        return (orig as (...a: unknown[]) => boolean)(chunk, ...rest);
      }) as typeof out.write);
    };
    const spies = [keep(process.stdout), keep(process.stderr), ...(['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => vi.spyOn(console, k).mockImplementation((...a: unknown[]) => void written.push(a.map(String).join(' '))))];
    try {
      const server = { host: '127.0.0.1', port: mail.imapPort, security: 'none' as const, username: mail.user };
      await imapList(server, mail.password, 'INBOX', 5);
      mail.mode = { echoSecretOnExamine: true };
      await expect(imapProbe(server, mail.password, 'INBOX')).rejects.toSatisfy((e: Error) => !e.message.includes(mail.password));
      mail.mode = { echoSecret: true };
      await expect(imapProbe(server, 'faux-mot-de-passe-xyz', 'INBOX')).rejects.toMatchObject({ message: 'Identification : refusé par le serveur IMAP.' });
    } finally {
      mail.mode = {};
      for (const sp of spies) sp.mockRestore();
    }
    expect(written.filter((w) => /imap|LOGIN|EXAMINE|FETCH/i.test(w))).toEqual([]);
    expect(written.join('\n')).not.toContain(mail.password);
    expect(written.join('\n')).not.toContain('faux-mot-de-passe-xyz');
  });

  it('MC86-M-2, M-3 : options du client IMAP : aucun journal de la bibliothèque, identité vide, bornes, certificats vérifiés', () => {
    const o = imapClientOptions({ host: 'imap.exemple.test', port: 993, security: 'tls', username: 'u' }, 'p');
    expect(o.logger).toBe(false);
    expect(o.clientInfo).toEqual({ name: '', version: '', vendor: '', 'support-url': '', os: '', 'os-version': '' });
    expect(o).toMatchObject({ disableAutoIdle: true, disableCompression: true, disableAutoEnable: true, tls: { rejectUnauthorized: true, servername: 'imap.exemple.test' } });
    expect(o.maxLiteralSize).toBeLessThanOrEqual(IMAP_MAX_RESPONSE_BYTES);
    expect(o.maxResponseSize).toBeLessThan(MAIL_MAX_BYTES);
    // Adresse IP : pas de nom SNI.
    expect(imapClientOptions({ host: '127.0.0.1', port: 993, security: 'tls', username: 'u' }, 'p').tls).toEqual({ rejectUnauthorized: true });
  });

  it('MC86-M-3 : serveur qui annonce ID : `ID NIL`, ni nom ni version de la bibliothèque, même avant STARTTLS', async () => {
    mail.mode = { announceId: true };
    try {
      await imapList({ host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user }, mail.password, 'INBOX', 5);
    } finally {
      mail.mode = {};
    }
    const ids = mail.imapLog.filter((l) => /^\S+ ID\b/i.test(l));
    expect(ids.length).toBeGreaterThan(0);
    expect(ids.every((l) => /^\S+ ID NIL$/i.test(l))).toBe(true);
  });

  it('MC86-M-4, M-5 : STARTTLS exigé mais non annoncé : refus en français, aucune commande après CAPABILITY', async () => {
    mail.mode = { noStarttls: true };
    const before = mail.imapLog.length;
    try {
      await expect(imapProbe({ host: '127.0.0.1', port: mail.imapPort, security: 'starttls', username: mail.user }, mail.password, 'INBOX')).rejects.toMatchObject({
        code: 'CONFLICT',
        message: expect.stringMatching(/le serveur ne propose pas STARTTLS .*rien n’a été envoyé/),
      });
    } finally {
      mail.mode = {};
    }
    const sent = mail.imapLog.slice(before);
    expect(sent.every((l) => /^\S+ (CAPABILITY|LOGOUT)$/i.test(l))).toBe(true);
    expect(sent.some((l) => /LOGIN/i.test(l))).toBe(false);
  });

  it('MC86-M-5 : serveur muet : délai dépassé, message en français, rien de plus', async () => {
    const mute = createServer(() => undefined);
    await new Promise<void>((r) => mute.listen(0, '127.0.0.1', r));
    const port = (mute.address() as AddressInfo).port;
    const t0 = Date.now();
    try {
      await expect(imapProbe({ host: '127.0.0.1', port, security: 'none', username: mail.user }, mail.password, 'INBOX', 300)).rejects.toMatchObject({
        message: expect.stringMatching(/^Serveur IMAP « 127\.0\.0\.1 » : délai dépassé\. Le serveur n’a rien répondu, ce port attend sans doute une liaison TLS directe : choisissez « TLS » dans « Sécurité IMAP » en recréant le compte\. Rien n’a été modifié\.$/),
      });
    } finally {
      mute.close();
    }
    expect(Date.now() - t0).toBeLessThan(5000);
  });

  /** Serveur d'un port en clair, qui répond `reply` à chaque ligne reçue. */
  async function plainServer<T>(hello: string, reply: (line: string) => string, use: (port: number) => Promise<T>): Promise<T> {
    const server = createServer((sock) => {
      sock.on('error', () => undefined);
      sock.on('data', (d) => d.toString('latin1').split('\r\n').filter(Boolean).forEach((l) => sock.write(reply(l))));
      sock.write(hello);
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      return await use((server.address() as AddressInfo).port);
    } finally {
      server.close();
    }
  }
  const refusal = (p: Promise<unknown>): Promise<string> => p.then(() => 'aucun refus', (e: Error) => e.message);

  it('D-1270 : l’autre réglage de sécurité est proposé (TLS directe vers un port STARTTLS, et l’inverse)', async () => {
    const tls = { host: '127.0.0.1', security: 'tls' as const, username: mail.user };
    expect(await refusal(imapProbe({ ...tls, port: mail.imapPort }, mail.password, 'INBOX', 3000))).toMatch(/Ce port n’attend pas une liaison TLS directe : choisissez « STARTTLS » dans « Sécurité IMAP »/);
    expect(await refusal(smtpProbe({ ...tls, port: mail.smtpPort }, mail.password))).toMatch(/Ce port n’attend pas une liaison TLS directe : choisissez « STARTTLS » dans « Sécurité SMTP »/);
    const starttls = { ...tls, security: 'starttls' as const, port: mail.imapsPort };
    expect(await refusal(imapProbe(starttls, mail.password, 'INBOX', 400))).toMatch(/délai dépassé\. Le serveur n’a rien répondu, .* choisissez « TLS » dans « Sécurité IMAP »/);
    // Serveur injoignable : aucun réglage n'est mis en cause.
    const closed = await plainServer('', () => '', async (port) => port);
    expect(await refusal(imapProbe({ ...tls, port: closed }, mail.password, 'INBOX', 3000))).toMatch(/injoignable \(ECONNREFUSED\)\. Rien n’a été modifié\.$/);
  });

  it('D-1270 : identification refusée sur une liaison en clair : la liaison chiffrée est nommée, le texte du serveur jamais repris', async () => {
    const plain = { host: '127.0.0.1', security: 'none' as const, username: mail.user };
    const imap = (code: string) => (l: string) => {
      const [tag, cmd] = l.split(' ');
      return cmd === 'CAPABILITY' ? `* CAPABILITY IMAP4rev1\r\n${tag} OK fait\r\n` : cmd === 'LOGIN' ? `${tag} NO [${code}] texte du serveur\r\n` : `${tag} OK fait\r\n`;
    };
    const login = (code: string) => plainServer('* OK prêt\r\n', imap(code), (port) => refusal(imapProbe({ ...plain, port }, mail.password, 'INBOX', 3000)));
    expect(await login('PRIVACYREQUIRED')).toBe('Identification : refusé par le serveur IMAP. Ce serveur demande une liaison chiffrée : choisissez « STARTTLS » ou « TLS » dans « Sécurité IMAP » en recréant le compte.');
    expect(await login('AUTHENTICATIONFAILED')).toBe('Identification : refusé par le serveur IMAP.');
    expect(await login('ALERT')).toMatch(/^Identification : refusé par le serveur IMAP\. Si le mot de passe est juste, ce serveur demande peut-être une liaison chiffrée/);
    const smtp = (code: number, starttls: boolean) =>
      plainServer('220 prêt\r\n', (l) => (l.startsWith('EHLO') ? `250${starttls ? '-essai\r\n250 STARTTLS' : ' essai'}\r\n` : `${code} texte du serveur\r\n`), (port) => refusal(smtpProbe({ ...plain, port }, mail.password)));
    expect(await smtp(538, true)).toBe('Identification : refusé par le serveur SMTP (538). Ce serveur demande une liaison chiffrée : choisissez « STARTTLS » ou « TLS » dans « Sécurité SMTP » en recréant le compte. Rien n’a été envoyé.');
    // Mot de passe refusé : la liaison n'y est pour rien, même si le serveur propose STARTTLS.
    for (const starttls of [false, true]) expect(await smtp(535, starttls)).toMatch(/\(535\)\. Identifiant ou mot de passe refusé : [^:]*\. Rien n’a été envoyé\.$/);
  });

  it('MC86-M-1 : réponses moyennes dont le total dépasse 8 Mio : arrêt pendant l’échange, liaison fermée', async () => {
    const saved = mail.inbox;
    mail.inbox = Array.from({ length: 20 }, (_, i) => ({ uid: 100 + i, headers: 'Subject: x', body: 'x' }));
    mail.fetchWritten = 0;
    mail.mode = { manyFetch: 900 * 1024 };
    try {
      await expect(imapList({ host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user }, mail.password, 'INBOX', 50)).rejects.toMatchObject({ message: expect.stringMatching(/trop volumineuse/) });
      await new Promise((r) => setTimeout(r, 200));
      // 20 × 900 Kio = 17,6 Mio proposés : l'écriture s'arrête peu après 8 Mio, quand le client ferme la liaison.
      expect(mail.fetchWritten).toBeLessThan(14);
    } finally {
      mail.mode = {};
      mail.inbox = saved;
    }
  });

  for (const mode of ['floodExamine', 'floodSearch'] as const) {
    it(`MC88-M-2 : réponses non étiquetées en masse pendant ${mode === 'floodExamine' ? 'EXAMINE' : 'UID SEARCH'} : arrêt pendant l’étape, liaison fermée`, async () => {
      mail.floodWritten = 0;
      mail.mode = { [mode]: true };
      const t0 = Date.now();
      try {
        await expect(imapList({ host: '127.0.0.1', port: mail.imapPort, security: 'none', username: mail.user }, mail.password, 'INBOX', 5)).rejects.toMatchObject({ message: expect.stringMatching(/trop volumineuse/) });
        await new Promise((r) => setTimeout(r, 200));
        // 40 Mio proposés : l'écriture s'arrête peu après 8 Mio, quand le client ferme la liaison.
        expect(mail.floodWritten).toBeLessThan(16 * 1024 * 1024);
      } finally {
        mail.mode = {};
      }
      expect(Date.now() - t0).toBeLessThan(10_000);
    });
  }

  it('MC88-M-7 : serveur qui répond puis ferme la liaison : « liaison fermée par le serveur », jamais « injoignable »', async () => {
    const rude = createServer((sock) => sock.end('* OK bonjour\r\n'));
    await new Promise<void>((r) => rude.listen(0, '127.0.0.1', r));
    const port = (rude.address() as AddressInfo).port;
    try {
      const e = await imapProbe({ host: '127.0.0.1', port, security: 'none', username: mail.user }, mail.password, 'INBOX').catch((x: Error) => x);
      expect(e).toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/liaison fermée par le serveur/) });
      expect((e as Error).message).not.toMatch(/injoignable/);
    } finally {
      rude.close();
    }
  });

  it('MC86-M-7 : contrôles du serveur rejoués à l’appel : liaison en clair vers un autre poste refusée, aucune connexion', async () => {
    await expect(imapProbe({ host: 'imap.exemple.test', port: 143, security: 'none', username: mail.user }, mail.password, 'INBOX')).rejects.toMatchObject({
      code: 'VALIDATION',
      message: expect.stringMatching(/liaison en clair vers un autre poste/),
    });
  });

  it('nom de boîte avec retour à la ligne refusé à la création (injection)', async () => {
    await expect(create({ port: mail.imapPort, security: 'none', mailbox: 'INBOX\r\nA9 DELETE INBOX' })).rejects.toMatchObject({ code: 'VALIDATION' });
  });

  it('réponse du serveur trop volumineuse : lecture arrêtée, message clair', async () => {
    const a = await account();
    mail.mode = { hugeFetch: true };
    await expect(app.call('connectors.mailMessages', { id: a.id })).rejects.toMatchObject({ message: expect.stringMatching(/trop volumineuse/) });
    mail.mode = {};
  });

  it('D-1269 : message avec pièce jointe : son texte est dans l’extrait ; objet et expéditeur accentués sans codage lisibles', async () => {
    const parts = (...p: string[]) => `${p.map((x) => `--ext\r\n${x}\r\n`).join('')}--ext--\r\n`;
    const inner = `Content-Type: multipart/alternative; boundary="int"\r\n\r\n--int\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nLe devis est joint, r=C3=A9ponse avant vendredi.\r\n--int\r\nContent-Type: text/html\r\n\r\n<p>HTML</p>\r\n--int--`;
    const file = `Content-Type: application/pdf; name="devis.pdf"\r\nContent-Disposition: attachment\r\nContent-Transfer-Encoding: base64\r\n\r\n${'QUJD'.repeat(8000)}`;
    const head = (from: string, subject: string) => `From: ${from} <a@exemple.test>\r\nSubject: ${subject}\r\nDate: Thu, 01 Oct 2026 09:00:00 +0200\r\nContent-Type: multipart/mixed; boundary="ext"`;
    mail.inbox.push({ uid: 14, headers: head('Zoé', 'Devis révisé'), body: parts(inner, file) }, { uid: 15, latin1: true, headers: head('Zoé', 'Devis révisé'), body: parts(inner, file) });
    const a = await account();
    const l = await app.call('connectors.mailMessages', { id: a.id, limit: 2 });
    expect(l.messages.map((m) => [m.from, m.subject])).toEqual([['Zoé <a@exemple.test>', 'Devis révisé'], ['Zoé <a@exemple.test>', 'Devis révisé']]);
    expect(l.messages.map((m) => m.snippet)).toEqual(Array(2).fill('Le devis est joint, réponse avant vendredi.'));
  });

  it('message HTML : réduit à du texte, aucune balise dans l’extrait', async () => {
    mail.inbox.push({ uid: 14, headers: 'From: Dan <dan@exemple.test>\r\nSubject: HTML\r\nDate: Wed, 30 Sep 2026 12:00:00 +0200\r\nContent-Type: text/html; charset=utf-8', body: '<p>Bonjour <b>équipe</b></p><img src="https://traceur.test/x.png"><script>alert(1)</script>' });
    const a = await account();
    const m = (await app.call('connectors.mailMessages', { id: a.id })).messages.find((x) => x.subject === 'HTML')!;
    expect(m.snippet).not.toMatch(/[<>]/);
    expect(m.snippet).toMatch(/^Bonjour équipe/);
  });

  it('MC12-M-2 : deux envois simultanés du même accord → un seul message, l’autre refusé', async () => {
    const a = await account();
    const input = { id: a.id, to: ['bob@exemple.test'], subject: 'Simultané', body: 'Un seul envoi.' };
    const preview = await app.call('connectors.mailPreviewSend', input);
    const r = await Promise.allSettled([
      app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true }),
      app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true }),
    ]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((r.find((x) => x.status === 'rejected') as PromiseRejectedResult).reason).toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/ne sert qu’une fois/) });
    expect(mail.received).toHaveLength(1);
  });

  it('MC13-M-1 : coupure après la fin du message → issue inconnue, accord consommé ; refus du destinataire → accord libéré', async () => {
    const a = await account();
    const input = { id: a.id, to: ['bob@exemple.test'], subject: 'Coupure', body: 'Texte.' };
    const preview = await app.call('connectors.mailPreviewSend', input);
    mail.mode = { cutAfterData: true };
    const e = await app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true }).catch((x: Error) => x);
    expect((e as Error).message).toMatch(/^Issue inconnue : le texte du message a été confié à la liaison/);
    expect((e as Error).message).not.toMatch(/\.\)/);
    expect((e as Error).message).not.toMatch(/Rien n’a été (modifié|envoyé)/);
    expect(mail.received).toHaveLength(1);
    const sends = await app.call('connectors.mailSends', { id: a.id });
    expect(sends[0]).toMatchObject({ outcome: 'failed', error: expect.stringMatching(/^Issue inconnue/) });
    mail.mode = {};
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/^Accord déjà consommé/) });
    expect(mail.received).toHaveLength(1);
    // Refus explicite au destinataire : rien n'est remis, l'accord est libéré et peut resservir.
    const input2 = { id: a.id, to: ['inconnu@exemple.test'], subject: 'Refus', body: 'Texte.' };
    const p2 = await app.call('connectors.mailPreviewSend', input2);
    mail.fail = { rcpt: 'inconnu@exemple.test' };
    await expect(app.call('connectors.mailSend', { ...input2, fingerprint: p2.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(/Rien n’a été envoyé/) });
    mail.fail = {};
    await app.call('connectors.mailSend', { ...input2, fingerprint: p2.fingerprint, consent: true });
    expect(mail.received).toHaveLength(2);
    // Refus explicite à la fin du texte (554) : rien n'est remis, issue connue, l'accord est libéré.
    const input3 = { id: a.id, to: ['bob@exemple.test'], subject: 'Refus final', body: 'Texte.' };
    const p3 = await app.call('connectors.mailPreviewSend', input3);
    mail.fail = { data: true };
    const e3 = await app.call('connectors.mailSend', { ...input3, fingerprint: p3.fingerprint, consent: true }).catch((x: Error) => x);
    expect((e3 as Error).message).toMatch(/Fin du message : refusé par le serveur SMTP \(554[\s\S]*Rien n’a été envoyé/);
    mail.fail = {};
    await app.call('connectors.mailSend', { ...input3, fingerprint: p3.fingerprint, consent: true });
    expect(mail.received).toHaveLength(3);
  });

  it('MC14-M-1 et M-2 : réponse illisible après le texte → issue inconnue, accord consommé ; refus du rejeu daté ; nouvel accord la minute suivante', async () => {
    clockAt = '2026-10-01T10:15:20.000Z';
    // Heure du poste, comme le reste de l'écran (MC15-M-4) : poste réglé sur Paris (UTC+2 le 1er octobre).
    process.env.TZ = 'Europe/Paris';
    const a = await account();
    const input = { id: a.id, to: ['bob@exemple.test'], subject: 'Illisible', body: 'Texte.' };
    const preview = await app.call('connectors.mailPreviewSend', input);
    // Le serveur remet le message puis répond `bonjour` (code 0) : ce n'est pas un refus 4yz/5yz.
    mail.mode = { replyAfterData: 'bonjour' };
    const e = await app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true }).catch((x: Error) => x);
    expect((e as Error).message).toMatch(/^Issue inconnue : [\s\S]*réponse inattendue du serveur SMTP \(0 « bonjour »\)/);
    expect((e as Error).message).not.toMatch(/Rien n’a été (modifié|envoyé)|refusé par le serveur/);
    expect(mail.received).toHaveLength(1);
    expect((await app.call('connectors.mailSends', { id: a.id }))[0]).toMatchObject({ outcome: 'failed', error: expect.stringMatching(/^Issue inconnue/) });
    mail.mode = {};
    // Rejeu du même accord : refusé, avec la raison exacte et la durée réelle (minute suivante de l'aperçu).
    const consumed = /^Accord déjà consommé : cet envoi a déjà été tenté et son issue est inconnue[\s\S]*revoyez l’aperçu à partir de 12:16, heure du poste \(avant, l’envoi serait encore refusé\)[\s\S]*Rien n’a été envoyé\.$/;
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(consumed) });
    // Nouvel aperçu dans la même minute : même accord, même refus.
    clockAt = '2026-10-01T10:15:55.000Z';
    const again = await app.call('connectors.mailPreviewSend', input);
    expect(again.fingerprint).toBe(preview.fingerprint);
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: again.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(consumed) });
    expect(mail.received).toHaveLength(1);
    // À l'heure annoncée : nouvel aperçu, nouvel accord, envoyé.
    clockAt = '2026-10-01T10:16:00.000Z';
    const next = await app.call('connectors.mailPreviewSend', input);
    expect(next.fingerprint).not.toBe(preview.fingerprint);
    await app.call('connectors.mailSend', { ...input, fingerprint: next.fingerprint, consent: true });
    expect(mail.received).toHaveLength(2);
    // Une réponse 2yz autre que 250 n'est pas non plus un refus : issue inconnue, accord consommé.
    const input2 = { id: a.id, to: ['bob@exemple.test'], subject: 'Code 251', body: 'Texte.' };
    const p2 = await app.call('connectors.mailPreviewSend', input2);
    mail.mode = { replyAfterData: '251 accepté autrement' };
    await expect(app.call('connectors.mailSend', { ...input2, fingerprint: p2.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(/^Issue inconnue/) });
    mail.mode = {};
    await expect(app.call('connectors.mailSend', { ...input2, fingerprint: p2.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(/^Accord déjà consommé/) });
    expect(mail.received).toHaveLength(3);
  });

  it('MC15-M-1 : code de réponse lu strictement (illisible, mal formé, codes mêlés, 354) → issue inconnue, accord consommé, ligne citée telle quelle', async () => {
    const a = await account();
    const cases: [string, RegExp][] = [
      ['4e2 bonjour', /\(0 « 4e2 bonjour »\)/],
      ['5e2', /\(0 « 5e2 »\)/],
      ['450bonjour', /\(0 « 450bonjour »\)/],
      ['4501 x', /\(0 « 4501 x »\)/],
      ['250-OK\r\n550 non', /\(0 « 550 non »\)/],
      ['550-a\r\nbonjour\r\n550 b', /\(0 « bonjour »\)/],
      ['499 x', /\(0 « 499 x »\)/],
      ['590 x', /\(0 « 590 x »\)/],
      ['600 x', /\(0 « 600 x »\)/],
      ['199 x', /\(0 « 199 x »\)/],
      // Citation gardée entière, même si le serveur y écrit « Rien n’a été envoyé » (MC16-M-2).
      ['bonjour Rien n’a été envoyé.', /\(0 « bonjour Rien n’a été envoyé\. »\)/],
      ['354 encore', /\(354 « encore »\)/],
    ];
    for (const [i, [reply, quoted]] of cases.entries()) {
      const input = { id: a.id, to: ['bob@exemple.test'], subject: `Mal formé ${i}`, body: 'Texte.' };
      const p = await app.call('connectors.mailPreviewSend', input);
      mail.mode = { replyAfterData: reply };
      const e = await app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true }).catch((x: Error) => x);
      expect((e as Error).message, reply).toMatch(/^Issue inconnue : [\s\S]*réponse inattendue du serveur SMTP/);
      expect((e as Error).message, reply).toMatch(quoted);
      expect((e as Error).message.replace(/« [^»]*»/g, ''), reply).not.toMatch(/refusé|Rien n’a été/);
      mail.mode = {};
      await expect(app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true }), reply).rejects.toMatchObject({ message: expect.stringMatching(/^Accord déjà consommé/) });
      expect(mail.received, reply).toHaveLength(i + 1);
    }
    // Un vrai refus multiligne au code constant reste un refus : accord libéré.
    const input = { id: a.id, to: ['bob@exemple.test'], subject: 'Refus multiligne', body: 'Texte.' };
    const p = await app.call('connectors.mailPreviewSend', input);
    mail.mode = { replyAfterData: '550-5.7.1 premier\r\n550 5.7.1 second' };
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(/refusé par le serveur SMTP \(550 « 5\.7\.1 premier »\)\. Rien n’a été envoyé\./) });
    mail.mode = {};
    await app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true });
  });

  it('MC16-M-6 : `250` seul, et `250-OK` puis `250`, après le texte → envoyé', async () => {
    const a = await account();
    for (const [i, reply] of ['250', '250-OK\r\n250'].entries()) {
      const input = { id: a.id, to: ['bob@exemple.test'], subject: `Fin courte ${i}`, body: 'Texte.' };
      const p = await app.call('connectors.mailPreviewSend', input);
      mail.mode = { replyAfterData: reply };
      await expect(app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true }), reply).resolves.toMatchObject({ outcome: 'sent' });
    }
    expect(mail.received).toHaveLength(2);
  });

  it('MC16-M-1 : mot de passe renvoyé par le serveur près de la borne de citation → aucun fragment dans le message, la trace ni l’historique', async () => {
    const a = await account();
    const pw = mail.password;
    const b64 = Buffer.from(`\0${mail.user}\0${pw}`, 'utf8').toString('base64');
    const pad = 'x'.repeat(155);
    // Le mot de passe (ou sa forme AUTH PLAIN) commence à la 156e position de la ligne citée : la borne de 160 en garderait 5.
    const cases: { mode: SimulatedMail['mode']; expect: RegExp }[] = [
      { mode: { replyAfterData: `${pad}${pw}` }, expect: /^Issue inconnue/ },
      { mode: { replyAfterData: `550 ${pad}${pw}` }, expect: /refusé par le serveur SMTP \(550/ },
      { mode: { replyAfterData: `550 ${pad}${b64}` }, expect: /refusé par le serveur SMTP \(550/ },
      { mode: { replyMailFrom: `${pad}${pw}` }, expect: /^Expéditeur : refusé par le serveur SMTP \(0/ },
      { mode: { replyMailFrom: `550 ${pad}${pw}` }, expect: /^Expéditeur : refusé par le serveur SMTP \(550/ },
    ];
    const fragments = (secret: string) => Array.from({ length: secret.length - 4 }, (_, i) => secret.slice(i, i + 5));
    for (const [i, c] of cases.entries()) {
      const input = { id: a.id, to: ['bob@exemple.test'], subject: `Écho ${i}`, body: 'Texte.' };
      const p = await app.call('connectors.mailPreviewSend', input);
      mail.mode = c.mode;
      const e = await app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true }).catch((x: Error) => x);
      mail.mode = {};
      expect((e as Error).message, String(i)).toMatch(c.expect);
      expect((e as Error).message, String(i)).toContain('xxxx');
      const visible = JSON.stringify([(e as Error).message, await app.call('connectors.mailSends', { id: a.id }), (await app.call('history.list', { limit: 1000 })).filter((x) => x.action.startsWith('send'))]);
      for (const f of [...fragments(pw), ...fragments(b64)]) expect(visible.includes(f), `${i} : « ${f} »`).toBe(false);
    }
  });

  it('MC17-M-1 : refus IMAP qui reprend le mot de passe près de la borne de 200 caractères → aucun fragment (test et lecture)', async () => {
    const a = await account();
    const pw = mail.password;
    const fragments = Array.from({ length: pw.length - 4 }, (_, i) => pw.slice(i, i + 5));
    for (const at of [192, 194, 195, 196, 197, 198, 199]) {
      // Le mot de passe commence à la position `at` (1 = premier caractère) du texte cité.
      mail.mode = { echoSecretOnExamine: 'x'.repeat(at - 1) };
      const t = await app.call('connectors.mailTest', { id: a.id });
      const e = await app.call('connectors.mailMessages', { id: a.id }).catch((x: Error) => x);
      mail.mode = {};
      expect(t.error, String(at)).toMatch(/Ouverture de la boîte « INBOX » : refusé par le serveur IMAP \(« x{20}/);
      const visible = JSON.stringify([t, (e as Error).message, (await app.call('history.list', { limit: 1000 })).filter((x) => !x.action.startsWith('secret'))]);
      for (const f of fragments) expect(visible.includes(f), `${at} : « ${f} »`).toBe(false);
    }
  });

  it('MC17-M-2 : mot de passe de moins de 4 caractères refusé au réglage ; mot de passe coupé par le serveur sur deux lignes masqué', async () => {
    const created = await create({ port: mail.imapPort, security: 'none' });
    await expect(app.call('connectors.mailSetSecret', { id: created.id, secret: 'Qz7' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/^Mot de passe trop court : 4 caractères au moins/) });
    await expect(app.call('connectors.mailSetSecret', { id: created.id, secret: 'Qz7W' })).resolves.toBeTruthy();
    const a = await account();
    const pw = mail.password;
    const b64 = Buffer.from(`\0${mail.user}\0${pw}`, 'utf8').toString('base64');
    const fragments = [pw, b64].flatMap((s) => Array.from({ length: s.length - 4 }, (_, i) => s.slice(i, i + 5)));
    const head = pw.slice(0, 5);
    const tail = pw.slice(5);
    const cases: SimulatedMail['mode'][] = [
      { replyAfterData: `550-${'x'.repeat(150)}${head}\r\n550 ${tail} refus` },
      { replyAfterData: `250-${'x'.repeat(150)}${head}\r\n${tail} illisible` },
      { replyAfterData: `550-a\r\n250-${'x'.repeat(150)}${head}\r\n250 ${tail}` },
      { replyMailFrom: `550-${'x'.repeat(150)}${head}\r\n550 ${tail} refus` },
      // Forme AUTH PLAIN coupée sur deux lignes (MC18-M-4, MU6).
      { replyAfterData: `550-${'x'.repeat(150)}${b64.slice(0, 5)}\r\n550 ${b64.slice(5)} refus` },
      // Tête du mot de passe en fin de ligne illisible, la suite jamais lue (MC18-M-3) : 2 à 5 caractères.
      ...[2, 3, 4, 5].map((k) => ({ replyAfterData: `${'x'.repeat(150)}${pw.slice(0, k)}\r\n250 ${pw.slice(k)}` })),
      ...[2, 3, 4, 5].map((k) => ({ replyMailFrom: `${'x'.repeat(150)}${pw.slice(0, k)}\r\n550 ${pw.slice(k)}` })),
      // Tête suivie d'une espace (MC19-M-6).
      ...[2, 3, 4, 5].map((k) => ({ replyAfterData: `${'x'.repeat(150)}${pw.slice(0, k)} \r\n250 ${pw.slice(k)}` })),
      // Queue du mot de passe en début de ligne illisible, la tête sur une ligne bien formée déjà lue (MC19-M-3).
      ...[2, 3, 4, 5].map((k) => ({ replyAfterData: `250-zz\r\n${pw.slice(-k)} illisible` })),
      ...[2, 3, 4, 5].map((k) => ({ replyMailFrom: `550-zz\r\n ${pw.slice(-k)} illisible` })),
    ];
    for (const [i, mode] of cases.entries()) {
      const input = { id: a.id, to: ['bob@exemple.test'], subject: `Coupé ${i}`, body: 'Texte.' };
      const p = await app.call('connectors.mailPreviewSend', input);
      mail.mode = mode;
      const e = await app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true }).catch((x: Error) => x);
      mail.mode = {};
      expect((e as Error).message, String(i)).toContain('••••');
      const visible = JSON.stringify([(e as Error).message, await app.call('connectors.mailSends', { id: a.id }), (await app.call('history.list', { limit: 1000 })).filter((x) => x.action.startsWith('send'))]);
      for (const f of fragments) expect(visible.includes(f), `${i} : « ${f} »`).toBe(false);
      // Aucune tête du mot de passe (2 caractères ou plus) collée aux « x » de la ligne citée.
      expect(visible, String(i)).not.toContain(`x${pw.slice(0, 2)}`);
      // Aucune queue du mot de passe (2 caractères ou plus) en tête de la citation.
      expect(visible, String(i)).not.toMatch(new RegExp(`« ?${pw.slice(-2).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} illisible`));
    }
  });

  it('MC18-M-4 : mot de passe court déjà enregistré dans le coffre → jamais utilisé (test, lecture, envoi)', async () => {
    const store = new MemorySecretStore();
    env.cleanup();
    env = testEnv();
    app = env.makeApp({ secrets: store });
    wsDir = join(env.workspacesDir, 'ws');
    await app.call('workspace.create', { directory: wsDir, name: 'WS' });
    projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
    const a = await account();
    // Ancien enregistrement d'un mot de passe de 3 caractères (avant MC17-M-2), écrit directement dans le coffre.
    const keys = store.keys().filter((k) => k.includes(a.id));
    expect(keys).toHaveLength(1);
    const bound = JSON.parse(store.get(keys[0]!)!) as { secret: string };
    store.set(keys[0]!, JSON.stringify({ ...bound, secret: 'Qz7' }));
    const short = /Mot de passe trop court : 4 caractères au moins/;
    expect((await app.call('connectors.mailTest', { id: a.id })).error).toMatch(short);
    await expect(app.call('connectors.mailMessages', { id: a.id })).rejects.toMatchObject({ message: expect.stringMatching(short) });
    const input = { id: a.id, to: ['bob@exemple.test'], subject: 'Court', body: 'Texte.' };
    const p = await app.call('connectors.mailPreviewSend', input);
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(short) });
    expect(mail.imapLog.some((l) => /LOGIN/i.test(l))).toBe(false);
    expect(mail.smtpLog.some((l) => /^AUTH/i.test(l))).toBe(false);
    expect(mail.received).toHaveLength(0);
  });

  it('MC15-M-3 : après un redémarrage dans la même minute, la trace en base refuse le rejeu avec le même texte', async () => {
    clockAt = '2026-10-01T10:15:20.000Z';
    process.env.TZ = 'Europe/Paris';
    const a = await account();
    const unknown = { id: a.id, to: ['bob@exemple.test'], subject: 'Avant redémarrage', body: 'Texte.' };
    const sent = { id: a.id, to: ['bob@exemple.test'], subject: 'Envoyé avant redémarrage', body: 'Texte.' };
    const pu = await app.call('connectors.mailPreviewSend', unknown);
    const ps = await app.call('connectors.mailPreviewSend', sent);
    mail.mode = { cutAfterData: true };
    await expect(app.call('connectors.mailSend', { ...unknown, fingerprint: pu.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(/^Issue inconnue/) });
    mail.mode = {};
    await app.call('connectors.mailSend', { ...sent, fingerprint: ps.fingerprint, consent: true });
    // Nouveau processus : modules rechargés (réservation en mémoire vide), même réglages et même espace de travail.
    app.dispose();
    vi.resetModules();
    const fresh = (await import('../helpers/backend')).testEnv();
    const app2 = fresh.makeApp({ settingsDir: env.settingsDir, defaultWorkspacesDir: env.workspacesDir, clock: () => new Date(clockAt ?? Date.now()) });
    try {
      await app2.call('workspace.open', { directory: wsDir });
      clockAt = '2026-10-01T10:15:50.000Z';
      // L'accord donné avant le redémarrage ne vaut plus ; l'aperçu refait dans la même minute redonne la même empreinte.
      await expect(app2.call('connectors.mailSend', { ...sent, fingerprint: ps.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(/^Cet aperçu n’est plus valable/) });
      expect((await app2.call('connectors.mailPreviewSend', unknown)).fingerprint).toBe(pu.fingerprint);
      expect((await app2.call('connectors.mailPreviewSend', sent)).fingerprint).toBe(ps.fingerprint);
      await expect(app2.call('connectors.mailSend', { ...unknown, fingerprint: pu.fingerprint, consent: true })).rejects.toMatchObject({
        message: expect.stringMatching(/^Accord déjà consommé : cet envoi a déjà été tenté et son issue est inconnue[\s\S]*à partir de 12:16, heure du poste \(avant/),
      });
      await expect(app2.call('connectors.mailSend', { ...sent, fingerprint: ps.fingerprint, consent: true })).rejects.toMatchObject({
        message: expect.stringMatching(/^Ce message vient d’être envoyé : un accord ne sert qu’une fois[\s\S]*à partir de 12:16, heure du poste\. Rien n’a été envoyé\.$/),
      });
      expect(mail.received).toHaveLength(2);
    } finally {
      fresh.cleanup();
    }
  });

  it('MC12-M-1 : envoi réel vers un serveur SMTP qui n’annonce pas STARTTLS → refus, ni identification ni message', async () => {
    const a = await app.call('connectors.mailSetSecret', { id: (await create({ port: mail.imapPort, security: 'none' }, { security: 'starttls' })).id, secret: mail.password });
    mail.mode = { smtpStarttlsAnnounced: false };
    const input = { id: a.id, to: ['bob@exemple.test'], subject: 'Chiffré', body: 'Texte.' };
    const preview = await app.call('connectors.mailPreviewSend', input);
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ message: expect.stringMatching(/ne propose pas STARTTLS : rien n’a été envoyé/) });
    expect(mail.smtpLog.some((l) => /^(AUTH|MAIL|RCPT|DATA)/i.test(l))).toBe(false);
    expect(mail.received).toHaveLength(0);
    mail.mode = {};
  });

  it('accord obligatoire ; un accord ne sert qu’une fois (même empreinte rejouée → refus, un seul message)', async () => {
    const a = await account();
    const input = { id: a.id, to: ['bob@exemple.test'], subject: 'Compte rendu', body: 'Texte du compte rendu.' };
    const preview = await app.call('connectors.mailPreviewSend', input);
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: false } as never)).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(mail.received).toHaveLength(0);
    await app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true });
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: preview.fingerprint, consent: true })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringMatching(/ne sert qu’une fois/) });
    expect(mail.received).toHaveLength(1);
  });
});
