/**
 * Retrait des données propres au poste face à un fichier verrouillé (relance LK5, LIV-20260930-1040-K) : verrou
 * passager repris (Q6 suppression, Q7 renommage), verrou persistant au point (E3b) et dans `sync.join` depuis un point
 * ancien dont l'état contient l'audio (E3c, Q4) : message exact, rien de créé, espace précédent rouvert (LK5-2),
 * nouvel essai réussi sans audio. Le verrou est simulé (`EBUSY`, comme un antivirus sous Windows) : le comportement
 * réel sous Windows n'est pas vérifié ici.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/** Verrous simulés : nombre d'échecs `EBUSY` à produire pour les chemins qui correspondent. */
const locks = { rm: 0, rmMatch: /$^/, rename: 0, renameMatch: /$^/, renameCode: 'EBUSY' };
const busy = (path: string, code = 'EBUSY') => Object.assign(new Error(`${code}: resource busy or locked, '${path}'`), { code, path });
vi.mock('node:fs', async (orig) => {
  const m = await orig<typeof import('node:fs')>();
  // Verrou posé sur le chemin, quel que soit l'appel qui le retire : `rmSync`, ou les primitives de `removeTreeSync`
  // (`rmdirSync`, `unlinkSync`) qu'emploie `rmWithRetry` depuis le constat B2 (fichiers en lecture seule sous Windows).
  const lock = (p: unknown) => {
    if (locks.rm > 0 && locks.rmMatch.test(String(p))) {
      locks.rm -= 1;
      throw busy(String(p));
    }
  };
  const rm = (p: Parameters<typeof m.rmSync>[0], o?: Parameters<typeof m.rmSync>[1]) => (lock(p), m.rmSync(p, o));
  const rmdir = (p: Parameters<typeof m.rmdirSync>[0], o?: Parameters<typeof m.rmdirSync>[1]) => (lock(p), m.rmdirSync(p, o));
  const unlink = (p: Parameters<typeof m.unlinkSync>[0]) => (lock(p), m.unlinkSync(p));
  const faulty = { rmSync: rm, rmdirSync: rmdir, unlinkSync: unlink };
  return { ...m, ...faulty, default: { ...m, ...faulty } };
});
vi.mock('node:fs/promises', async (orig) => {
  const m = await orig<typeof import('node:fs/promises')>();
  const rename = async (a: string, b: string) => {
    if (locks.rename > 0 && locks.renameMatch.test(String(a))) {
      locks.rename -= 1;
      throw busy(String(a), locks.renameCode);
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
const { testEnv } = await import('../helpers/backend');
type TestEnv = ReturnType<typeof testEnv>;

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
const KEY = 'sk-cle-SIMULEE-QXZW-0032';
let root: string;
let env: TestEnv;
const servers: Server[] = [];
let assistant: Awaited<ReturnType<typeof startSimulatedAssistantServer>>;
beforeAll(async () => {
  assistant = await startSimulatedAssistantServer({ key: KEY });
});
afterAll(() => assistant.close());
afterEach(async () => {
  Object.assign(locks, { rm: 0, rmMatch: /$^/, rename: 0, renameMatch: /$^/, renameCode: 'EBUSY' });
  for (const s of servers.splice(0)) {
    s.closeAllConnections?.();
    await new Promise<void>((r) => s.close(() => r()));
  }
  env.cleanup();
});

/** Point « ancien » : aucune donnée déclarée propre au poste par l'enregistrement (son état contient l'audio). */
const OLD_MODULES = BACKEND_MODULES.map((m) => (m.id === 'recordings' ? { ...m, replication: {} } : m));

function app(name: string, modules?: typeof BACKEND_MODULES): App {
  // Revue MC12-K-7 : application créée par `env.makeApp` (recette Windows).
  return env.makeApp({
    settingsDir: join(root, `reglages-${name}`),
    defaultWorkspacesDir: join(root, 'espaces'),
    defaultUserName: name,
    secrets: new MemorySecretStore(),
    ...(modules ? { modules } : {}),
  });
}

const needle = Buffer.alloc(4096, 7);
function audioBytesIn(dir: string): boolean {
  if (!existsSync(dir)) return false;
  const walk = (d: string): boolean => readdirSync(d, { withFileTypes: true }).some((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.isFile() && readFileSync(join(d, e.name)).includes(needle)));
  return walk(dir);
}

/** A (Camille) : espace d'équipe avec un enregistrement audio transcrit ; archive d'état initial ; jeton de Lou. */
async function origin() {
  env = testEnv();
    root = env.root;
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
  const camille = (await a.call('access.enableTeam', { confirm: true })).currentAccount!;
  const lou = await a.call('access.createAccount', { name: 'Lou' });
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  return { a, archive, louId: lou.id, camilleId: camille.id };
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
  it('E3b : premier démarrage du point refusé avec un message exact ; pas d’`espace` (la préparation restée est signalée) ; redémarrage réussi', async () => {
    const { archive } = await origin();
    const pointDir = join(root, 'point');
    Object.assign(locks, { rm: 1000, rmMatch: /[\\/]files[\\/]recordings$/ });
    const error = await openPointWorkspace(app('Point'), pointDir, archive).then(() => null, (e: unknown) => e);
    expect(error).toMatchObject({ code: 'UNSUPPORTED', message: expect.stringMatching(/verrouillé par un autre programme .*Rien n'a été créé dans le dossier choisi ; réessayez/) });
    expect(existsSync(join(pointDir, 'espace'))).toBe(false);
    // Le verrou empêche aussi le retrait de la préparation : elle reste, et le message la nomme par son chemin.
    const prep = preparationDirOf(join(pointDir, 'espace'));
    expect((error as { message: string }).message).toContain(`Une copie préparée de l’état reste dans ${prep} (retrait impossible)`);
    expect(existsSync(prep)).toBe(true);
    locks.rm = 0;
    const p = app('Point-2');
    await openPointWorkspace(p, pointDir, archive);
    await p.call('workspace.close');
    expect(existsSync(prep)).toBe(false);
    expect(audioBytesIn(pointDir)).toBe(false);
  });

  it('E3c : `sync.join` depuis un point ancien (audio dans son état) avec un verrou : rien de créé, espace précédent rouvert ; nouvel essai sans audio', async () => {
    const { a, archive, camilleId } = await origin();
    const p = app('Point-ancien', OLD_MODULES);
    await openPointWorkspace(p, join(root, 'point'), archive);
    expect(audioBytesIn(join(root, 'point'))).toBe(true);
    const url = await listen(p, join(root, 'point'));
    await a.call('sync.configure', { url, profile: 'poste' });
    // Compte administrateur : la reprise non paramétrée sert l'état complet (audit 2026-10-09 : la réduction suit
    // désormais la portée réelle — un compte restreint serait réduit aussi sans le paramètre, scénario autre).
    const token = (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token;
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

describe('relance LK6 (LK6-2, LK6-b1, LK6-b3, LK6-b4)', () => {
  it('Q7b, Q7c : renommage refusé 7 fois (`EPERM`, usuel sous Windows) puis permis : point démarré', async () => {
    const { archive } = await origin();
    Object.assign(locks, { rename: 7, renameMatch: /preparation-pos$/, renameCode: 'EPERM' });
    const p = app('Point');
    await openPointWorkspace(p, join(root, 'point'), archive);
    expect(locks.rename).toBe(0);
  });

  it('S5, S6 (E3d) : verrou sur `files/recordings` puis sur la préparation : deux messages exacts, espace précédent rouvert, puis succès', async () => {
    const { a, archive, camilleId } = await origin();
    const p = app('Point-ancien', OLD_MODULES);
    await openPointWorkspace(p, join(root, 'point'), archive);
    const url = await listen(p, join(root, 'point'));
    await a.call('sync.configure', { url, profile: 'poste' });
    // Compte administrateur : la reprise non paramétrée sert l'état complet (même raison qu'E3c ci-dessus).
    const token = (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token;
    const b = app('Poste-de-Lou');
    const previous = join(root, 'espaces', 'B-perso');
    await b.call('workspace.create', { directory: previous, name: 'Personnel' });
    const target = join(root, 'espaces', 'B');
    // 1er essai : `files/recordings` et la préparation verrouillés (la préparation reste).
    Object.assign(locks, { rm: 1000, rmMatch: /(files[\\/]recordings|preparation-pos)$/ });
    await expect(b.call('sync.join', { url, profile: 'poste', token, directory: target })).rejects.toMatchObject({ message: expect.stringMatching(/^Retrait des données propres au poste impossible .*L’espace ouvert auparavant a été rouvert/) });
    // 2e essai : la préparation interrompue ne peut pas être nettoyée.
    await expect(b.call('sync.join', { url, profile: 'poste', token, directory: target })).rejects.toMatchObject({ message: expect.stringMatching(/^Nettoyage d’une préparation interrompue impossible .*rouvert/) });
    expect(b.requireSession().info.directory).toBe(previous);
    locks.rm = 0;
    await b.call('sync.join', { url, profile: 'poste', token, directory: target });
    expect(existsSync(preparationDirOf(target))).toBe(false);
  });

  it('LK6-b1 (R1) : ouverture de l’espace rejoint en échec : espace précédent rouvert, emplacement de l’espace rejoint dit', async () => {
    const { a, archive, louId } = await origin();
    const p = app('Point');
    await openPointWorkspace(p, join(root, 'point'), archive);
    const url = await listen(p, join(root, 'point'));
    await a.call('sync.configure', { url, profile: 'poste' });
    const token = (await a.call('sync.issueAccountToken', { accountId: louId, bootstrapToken: BOOT })).token;
    const b = app('Poste-de-Lou');
    const previous = join(root, 'espaces', 'B-perso');
    await b.call('workspace.create', { directory: previous, name: 'Personnel' });
    const target = join(root, 'espaces', 'B');
    const call = b.call.bind(b);
    (b as { call: typeof b.call }).call = ((m: string, params?: { directory?: string }) =>
      m === 'workspace.open' && params?.directory === target ? Promise.reject(new Error('verrou simulé')) : (call as (m: string, p?: unknown) => Promise<unknown>)(m, params)) as typeof b.call;
    await expect(call('sync.join', { url, profile: 'poste', token, directory: target })).rejects.toMatchObject({ message: expect.stringMatching(/L’espace rejoint a été créé dans .* mais n’a pas pu être ouvert\. L’espace ouvert auparavant a été rouvert\./) });
    expect(b.requireSession().info.directory).toBe(previous);
  });

  it('LK6-b4 (R5) : dossier choisi vide et renommage verrouillé : le dossier vide est rendu ; étape nommée', async () => {
    const { archive } = await origin();
    const pointDir = join(root, 'point');
    mkdirSync(join(pointDir, 'espace'), { recursive: true });
    Object.assign(locks, { rename: 1000, renameMatch: /preparation-pos$/ });
    const { restoreWithoutStationData } = await import('../../src/backend/modules/sync/station');
    await expect(restoreWithoutStationData(app('Point'), archive, join(pointDir, 'espace'), BACKEND_MODULES)).rejects.toMatchObject({ message: expect.stringMatching(/^Renommage de l’espace préparé impossible/) });
    expect(existsSync(join(pointDir, 'espace'))).toBe(true);
  });
});
