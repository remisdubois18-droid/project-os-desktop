/**
 * Mandat D-288, tranche envois (L2bis-A7) — messagerie **d'envoi seul** (relais SMTP de l'organisation, sans boîte IMAP),
 * par l'API réelle du backend, contre le relais simulé `tests/helpers/simulated/mandat-envois-relais.ts`. Aucun compte réel.
 *
 * Affirmé :
 * - un compte se crée sans IMAP (réglage « envoi seul ») ; il exige alors un serveur d'envoi ; sa fiche le dit (`imap: null`) ;
 * - le test ne joint que le relais ; la lecture de messages est refusée avec une phrase nommée ;
 * - `AUTH LOGIN` seul : l'envoi passe, le mot de passe ne figure ni dans la trace, ni dans le Journal, ni dans une erreur ;
 * - `AUTH PLAIN` reste choisi quand il est annoncé ; aucun mécanisme connu : refus nommé ;
 * - refus nommés : identification refusée, relais refusé, certificat non reconnu, coupure ; rien n'est remis ;
 * - un relais ouvert à ce poste (sans identifiant) envoie sans mot de passe au coffre.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getCACertificates, setDefaultCACertificates } from 'node:tls';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { testEnv, type TestEnv } from '../helpers/backend';
import { startSimulatedRelay, type SimulatedRelay } from '../helpers/simulated/mandat-envois-relais';
import { debutDeMinute } from '../helpers/minute';

let relay: SimulatedRelay;
let env: TestEnv;
let app: BackendApp;
let projectId: string;

type Loose = (m: string, p?: unknown) => Promise<never>;
const loose = () => app.call.bind(app) as unknown as Loose;

beforeAll(async () => {
  relay = await startSimulatedRelay();
});
afterAll(() => relay.close());

beforeEach(async () => {
  relay.mechanisms = ['LOGIN'];
  relay.open = false;
  relay.relayDenied = [];
  relay.cutOnAuth = false;
  relay.starttls = false;
  relay.echoAuthOnMail = false;
  relay.unknown = [];
  relay.log.length = 0;
  relay.authLines.length = 0;
  relay.received.length = 0;
  env = testEnv();
  app = env.makeApp({ secrets: new MemorySecretStore(), clock: debutDeMinute() });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' })).id;
});
afterEach(() => env.cleanup());

async function sendOnly(over: Record<string, unknown> = {}, secret: string | null = relay.password): Promise<{ id: string; imap: unknown; smtp: unknown; hasSecret: boolean }> {
  const box = (await loose()('connectors.mailCreate', {
    projectId,
    label: 'Relais de la structure',
    smtp: { host: '127.0.0.1', port: relay.port, security: 'none', username: relay.user, from: 'projet@exemple.test', ...over },
  })) as { id: string; imap: unknown; smtp: unknown; hasSecret: boolean };
  if (secret !== null) await app.call('connectors.mailSetSecret', { id: box.id, secret });
  return box;
}

async function sendVia(id: string, to = ['claire@exemple.test']) {
  const input = { id, to, subject: 'Compte rendu — Comité', body: 'Bonjour,\nvoici le compte rendu.' };
  const p = await app.call('connectors.mailPreviewSend', input);
  return app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true });
}

const journal = async () => JSON.stringify(await app.call('history.list', {}));

describe('envoi seul : création, test, lecture refusée', () => {
  it('crée un compte sans IMAP ; la fiche le dit ; sans serveur d’envoi, refus', async () => {
    const box = await sendOnly();
    expect(box.imap).toBeNull();
    expect(box.smtp).toMatchObject({ host: '127.0.0.1', port: relay.port, from: 'projet@exemple.test' });
    const listed = await app.call('connectors.mailAccounts', { projectId });
    expect(listed[0]).toMatchObject({ imap: null, hasSecret: true });
    await expect(loose()('connectors.mailCreate', { projectId, label: 'Vide' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/envoi seul.*serveur d’envoi/i) });
  });

  it('le test ne joint que le relais (AUTH LOGIN) ; la lecture des messages est refusée, nommée', async () => {
    const box = await sendOnly();
    const t = await app.call('connectors.mailTest', { id: box.id });
    expect(t.ok).toBe(true);
    expect(t.steps.map((s) => s.label)).toEqual(['SMTP']);
    expect(relay.log).toContain('AUTH LOGIN');
    await expect(app.call('connectors.mailMessages', { id: box.id })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/envoi seul/) });
    await expect(app.call('connectors.mailPropose', { id: box.id, key: '1/1', targetTypeKey: 'action' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/envoi seul/) });
  });
});

describe('identification AUTH LOGIN et AUTH PLAIN', () => {
  it('AUTH LOGIN seul : message remis ; mot de passe absent de la trace, du Journal et du résultat', async () => {
    const box = await sendOnly();
    const trace = await sendVia(box.id);
    expect(trace.outcome).toBe('sent');
    expect(relay.received).toHaveLength(1);
    expect(relay.log).toContain('AUTH LOGIN');
    expect(relay.log.some((l) => l.startsWith('AUTH PLAIN'))).toBe(false);
    // Le nom et le mot de passe ont circulé en base64, comme le veut AUTH LOGIN.
    expect(relay.authLines).toContain(Buffer.from(relay.password).toString('base64'));
    const b64 = Buffer.from(relay.password).toString('base64');
    for (const text of [JSON.stringify(trace), JSON.stringify(await app.call('connectors.mailSends', { id: box.id })), await journal()]) {
      expect(text).not.toContain(relay.password);
      expect(text).not.toContain(b64);
    }
  });

  it('AUTH PLAIN annoncé (avec LOGIN) : PLAIN choisi, comme avant', async () => {
    relay.mechanisms = ['PLAIN', 'LOGIN'];
    const box = await sendOnly();
    await sendVia(box.id);
    expect(relay.log).toContain('AUTH PLAIN ***');
    expect(relay.log).not.toContain('AUTH LOGIN');
  });

  it('aucun mécanisme connu annoncé : refus nommé, rien n’est remis', async () => {
    relay.mechanisms = ['CRAM-MD5', 'XOAUTH2'];
    const box = await sendOnly();
    await expect(sendVia(box.id)).rejects.toMatchObject({ message: expect.stringMatching(/ni AUTH PLAIN ni AUTH LOGIN.*CRAM-MD5.*Rien n’a été envoyé/) });
    expect(relay.received).toHaveLength(0);
  });

  it('relais ouvert à ce poste, sans identifiant : envoi sans mot de passe au coffre', async () => {
    relay.open = true;
    const box = await sendOnly({ username: '' }, null);
    const accounts = await app.call('connectors.mailAccounts', { projectId });
    expect(accounts[0]!.hasSecret).toBe(false);
    const trace = await sendVia(box.id);
    expect(trace.outcome).toBe('sent');
    expect(relay.log.some((l) => l.startsWith('AUTH'))).toBe(false);
  });
});

describe('STARTTLS (port 587) : AUTH LOGIN annoncé seulement après le passage en TLS', () => {
  // Le certificat d'essai devient une autorité reconnue le temps de ces essais (LISEZMOI du dossier `tls`), puis plus.
  const defaults = getCACertificates('default');
  beforeAll(() => setDefaultCACertificates([...defaults, readFileSync(join(__dirname, '..', 'fixtures', 'connectors', 'tls', 'serveur-essai.crt'), 'utf8')]));
  afterAll(() => setDefaultCACertificates(defaults));

  it('test et envoi : EHLO relu après TLS, identification AUTH LOGIN chiffrée, message remis ; rien d’identifiant en clair', async () => {
    relay.starttls = true;
    const box = await sendOnly({ security: 'starttls' });
    const t = await app.call('connectors.mailTest', { id: box.id });
    expect(t).toMatchObject({ ok: true, steps: [{ label: 'SMTP', ok: true }] });
    const trace = await sendVia(box.id);
    expect(trace.outcome).toBe('sent');
    expect(relay.received).toHaveLength(1);
    // Ordre : STARTTLS d'abord, puis AUTH LOGIN (jamais en clair : le relais l'aurait refusé en 538).
    const log = relay.log.join('\n');
    expect(log.indexOf('STARTTLS')).toBeGreaterThanOrEqual(0);
    expect(log.indexOf('AUTH LOGIN')).toBeGreaterThan(log.indexOf('STARTTLS'));
  });
});

describe('refus nommés', () => {
  it('identification refusée : cause nommée, aucun secret, trace en échec', async () => {
    const box = await sendOnly({}, 'mauvais-mot-de-passe-77');
    const e = (await sendVia(box.id).catch((x: Error) => x)) as Error;
    expect(e.message).toMatch(/Identification : refusé par le serveur SMTP \(535\)\. Identifiant ou mot de passe refusé/);
    expect(e.message).not.toContain('mauvais-mot-de-passe-77');
    expect(e.message).not.toContain(Buffer.from('mauvais-mot-de-passe-77').toString('base64'));
    expect(relay.received).toHaveLength(0);
    const [trace] = await app.call('connectors.mailSends', { id: box.id });
    expect(trace).toMatchObject({ outcome: 'failed' });
  });

  it('relais refusé pour un destinataire : cause nommée, rien n’est remis à personne', async () => {
    relay.relayDenied = ['externe@autre.test'];
    const box = await sendOnly();
    await expect(sendVia(box.id, ['claire@exemple.test', 'externe@autre.test'])).rejects.toMatchObject({
      message: expect.stringMatching(/Destinataire « externe@autre\.test » : relais refusé par le serveur SMTP \(550 « 5\.7\.1 Relaying denied »\)\..*Rien n’a été envoyé/),
    });
    expect(relay.received).toHaveLength(0);
  });

  it('adresse qui contient « relais » refusée pour une autre cause : pas nommée « relais refusé »', async () => {
    relay.unknown = ['relais@exemple.test'];
    const box = await sendOnly();
    const e = (await sendVia(box.id, ['relais@exemple.test']).catch((x: Error) => x)) as Error;
    expect(e.message).toMatch(/Destinataire « relais@exemple\.test » : refusé par le serveur SMTP \(550 « 5\.1\.1 boîte inconnue »\)/);
    expect(e.message).not.toMatch(/relais refusé/);
  });

  it('serveur qui recite la ligne AUTH LOGIN (mot de passe en base64) : masquée dans l’erreur, la trace et le Journal', async () => {
    relay.echoAuthOnMail = true;
    const box = await sendOnly();
    const b64 = Buffer.from(relay.password).toString('base64');
    const e = (await sendVia(box.id).catch((x: Error) => x)) as Error;
    expect(e.message).toMatch(/^Expéditeur : refusé par le serveur SMTP \(550/);
    expect(e.message).not.toContain(b64);
    expect(JSON.stringify(await app.call('connectors.mailSends', { id: box.id }))).not.toContain(b64);
    expect(await journal()).not.toContain(b64);
    expect(relay.received).toHaveLength(0);
  });

  it('certificat du relais non reconnu (TLS directe) : refus nommé au test comme à l’envoi', async () => {
    const box = await sendOnly({ port: relay.tlsPort, security: 'tls' });
    const t = await app.call('connectors.mailTest', { id: box.id });
    expect(t.steps).toEqual([{ label: 'SMTP', ok: false, detail: expect.stringMatching(/certificat du serveur non reconnu/) }]);
    await expect(sendVia(box.id)).rejects.toMatchObject({ message: expect.stringMatching(/certificat du serveur non reconnu/) });
    expect(relay.received).toHaveLength(0);
  });

  it('coupure pendant l’identification : refus lisible, rien n’est remis, l’accord n’est pas consommé', async () => {
    relay.cutOnAuth = true;
    const box = await sendOnly();
    const input = { id: box.id, to: ['claire@exemple.test'], subject: 'Coupure', body: 'Texte.' };
    const p = await app.call('connectors.mailPreviewSend', input);
    const e = (await app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true }).catch((x: Error) => x)) as Error;
    expect(e.message).not.toMatch(/^Issue inconnue/);
    expect(e.message).toMatch(/Serveur SMTP « 127\.0\.0\.1 »/);
    expect(relay.received).toHaveLength(0);
    relay.cutOnAuth = false;
    await expect(app.call('connectors.mailSend', { ...input, fingerprint: p.fingerprint, consent: true })).resolves.toMatchObject({ outcome: 'sent' });
  });
});
