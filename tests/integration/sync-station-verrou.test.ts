/**
 * Retrait des données propres au poste face à un fichier verrouillé (relance LK5, LIV-20260930-1040-K) : verrou
 * passager repris (Q6 suppression, Q7 renommage), verrou persistant au point (E3b) et dans `sync.join` depuis un point
 * ancien dont l'état contient l'audio (E3c, Q4) : message exact, rien de créé, espace précédent rouvert (LK5-2),
 * nouvel essai réussi sans audio. Le verrou est simulé (`EBUSY`, comme un antivirus sous Windows) : le comportement
 * réel sous Windows n'est pas vérifié ici.
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/** Verrous simulés : nombre d'échecs `EBUSY` à produire pour les chemins qui correspondent. */
const locks = { rm: 0, rmMatch: /$^/, rename: 0, renameMatch: /$^/ };
const busy = (path: string) => Object.assign(new Error(`EBUSY: resource busy or locked, '${path}'`), { code: 'EBUSY', path });
vi.mock('node:fs', async (orig) => {
  const m = await orig<typeof import('node:fs')>();
  const rm = (p: Parameters<typeof m.rmSync>[0], o?: Parameters<typeof m.rmSync>[1]) => {
    if (locks.rm > 0 && locks.rmMatch.test(String(p))) {
      locks.rm -= 1;
      throw busy(String(p));
    }
    return m.rmSync(p, o);
  };
  return { ...m, rmSync: rm, default: { ...m, rmSync: rm } };
});
vi.mock('node:fs/promises', async (orig) => {
  const m = await orig<typeof import('node:fs/promises')>();
  const rename = async (a: string, b: string) => {
    if (locks.rename > 0 && locks.renameMatch.test(String(a))) {
      locks.rename -= 1;
      throw busy(String(a));
    }
    return m.rename(a, b);
  };
  return { ...m, rename, default: { ...m, rename } };
});

const { BackendApp } = await import('../../src/backend/app/backend-app');
const { MemorySecretStore } = await import('../../src/backend/app/secrets');
const { BACKEND_MODULES } = await import('../../src/backend/modules/registry');
const { preparationDirOf } = await import('../../src/backend/modules/sync/station');
const { openPointWorkspace, PointAuthority } = await import('../../src/backend/sync-server/authority');
const { createSyncServer } = await import('../../src/backend/sync-server/server');
const { startSimulatedAssistantServer } = await import('../helpers/simulated/assistant-server');
type App = InstanceType<typeof BackendApp>;

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const KEY = 'sk-cle-SIMULEE-QXZW-0032';
let root: string;
const apps: App[] = [];
const servers: Server[] = [];
let assistant: Awaited<ReturnType<typeof startSimulatedAssistantServer>>;
beforeAll(async () => {
  assistant = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => assistant.close());
afterEach(async () => {
  Object.assign(locks, { rm: 0, rmMatch: /$^/, rename: 0, renameMatch: /$^/ });
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  for (const a of apps.splice(0)) a.dispose();
  rmSync(root, { recursive: true, force: true });
});

/** Point « ancien » : aucune donnée déclarée propre au poste par l'enregistrement (son état contient l'audio). */
const OLD_MODULES = BACKEND_MODULES.map((m) => (m.id === 'recordings' ? { ...m, replication: {} } : m));

function app(name: string, modules?: typeof BACKEND_MODULES): App {
  const a = new BackendApp({
    settingsDir: join(root, `reglages-${name}`),
    appName: 'Project OS',
    appVersion: '0.0.0-test',
    platform: process.platform,
    desktop: false,
    defaultWorkspacesDir: join(root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    ...(modules ? { modules } : {}),
  });
  apps.push(a);
  return a;
}

const needle = Buffer.alloc(4096, 7);
function audioBytesIn(dir: string): boolean {
  if (!existsSync(dir)) return false;
  const walk = (d: string): boolean => readdirSync(d, { withFileTypes: true }).some((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.isFile() && readFileSync(join(d, e.name)).includes(needle)));
  return walk(dir);
}

/** A (Camille) : espace d'équipe avec un enregistrement audio transcrit ; archive d'état initial ; jeton de Lou. */
async function origin() {
  root = mkdtempSync(join(tmpdir(), 'pos-verrou-'));
  const a = app('Camille');
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  const projectId = (await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' })).id;
  const meetingId = (await a.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-10-01' })).meeting.id;
  mkdirSync(join(root, 'sources'));
  const audio = join(root, 'sources', 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), needle]));
  await a.call('recordings.setNotice', { notice: { purpose: 'Compte rendu', controller: 'Direction', recipients: 'Comité', contact: 'projet@exemple.invalid', other: '' } });
  await a.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
  const rec = await a.call('recordings.importAudio', { meetingId, sourcePath: audio });
  let c = await a.call('providers.create', { providerId: 'transcription-external', baseUrl: assistant.base.openai, model: 'modele-simule-a' });
  c = await a.call('providers.setKey', { id: c.id, key: KEY });
  await a.call('providers.test', { id: c.id });
  c = await a.call('providers.get', { id: c.id });
  await a.call('providers.enable', { id: c.id, rev: c.rev, consent: true });
  const pv = await a.call('recordings.previewSend', { recordingId: rec.id, configId: c.id });
  await a.call('recordings.transcribe', { recordingId: rec.id, configId: c.id, fingerprint: pv.fingerprint, consent: true });
  await a.call('access.enableTeam', { confirm: true });
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  return { a, archive, louId: lou.id };
}

async function listen(p: App, dir: string): Promise<string> {
  const server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority: new PointAuthority(p, dir) });
  server.keepAliveTimeout = 120_000;
  servers.push(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('verrou passager : reprises (Q6, Q7)', () => {
  it('suppression de `files/recordings` refusée 3 fois puis permise : point démarré, sans audio', async () => {
    const { archive } = await origin();
    const pointDir = join(root, 'point');
    Object.assign(locks, { rm: 3, rmMatch: /[\\/]files[\\/]recordings$/ });
    const p = app('Point');
    await openPointWorkspace(p, pointDir, archive);
    expect(locks.rm).toBe(0);
    await p.call('workspace.close');
    expect(audioBytesIn(pointDir)).toBe(false);
  });

  it('renommage de la préparation refusé 3 fois puis permis : point démarré, sans audio', async () => {
    const { archive } = await origin();
    const pointDir = join(root, 'point');
    Object.assign(locks, { rename: 3, renameMatch: /preparation-pos$/ });
    const p = app('Point');
    await openPointWorkspace(p, pointDir, archive);
    expect(locks.rename).toBe(0);
    expect(existsSync(join(pointDir, 'espace'))).toBe(true);
    await p.call('workspace.close');
    expect(audioBytesIn(pointDir)).toBe(false);
  });
});

describe('verrou persistant : message exact, rien de créé (E3b, E3c, Q4, LK5-2)', () => {
  it('E3b : premier démarrage du point refusé avec un message exact ; ni `espace` ni préparation ; redémarrage réussi', async () => {
    const { archive } = await origin();
    const pointDir = join(root, 'point');
    Object.assign(locks, { rm: 1000, rmMatch: /[\\/]files[\\/]recordings$/ });
    await expect(openPointWorkspace(app('Point'), pointDir, archive)).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/verrouillé par un autre programme .*Rien n'a été créé ; réessayez/) });
    expect(existsSync(join(pointDir, 'espace'))).toBe(false);
    locks.rm = 0;
    const p = app('Point-2');
    await openPointWorkspace(p, pointDir, archive);
    await p.call('workspace.close');
    expect(audioBytesIn(pointDir)).toBe(false);
  });

  it('E3c : `sync.join` depuis un point ancien (audio dans son état) avec un verrou : rien de créé, espace précédent rouvert ; nouvel essai sans audio', async () => {
    const { a, archive, louId } = await origin();
    const p = app('Point-ancien', OLD_MODULES);
    await openPointWorkspace(p, join(root, 'point'), archive);
    expect(audioBytesIn(join(root, 'point'))).toBe(true);
    const url = await listen(p, join(root, 'point'));
    await a.call('sync.configure', { url, profile: 'poste' });
    const token = (await a.call('sync.issueAccountToken', { accountId: louId, bootstrapToken: BOOT })).token;
    // B a un espace ouvert avant de rejoindre.
    const b = app('Poste-de-Lou');
    const previous = join(root, 'espaces', 'B-perso');
    await b.call('workspace.create', { directory: previous, name: 'Personnel' });
    const target = join(root, 'espaces', 'B');
    Object.assign(locks, { rm: 1000, rmMatch: /[\\/]files[\\/]recordings$/ });
    await expect(b.call('sync.join', { url, profile: 'poste', token, directory: target })).rejects.toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/verrouillé par un autre programme/) });
    expect(existsSync(target)).toBe(false);
    expect(b.requireSession().info.directory).toBe(previous);
    locks.rm = 0;
    expect(existsSync(preparationDirOf(target)) && audioBytesIn(preparationDirOf(target))).toBe(false);
    await b.call('sync.join', { url, profile: 'poste', token, directory: target });
    await b.call('workspace.close');
    expect(audioBytesIn(target)).toBe(false);
  });
});
