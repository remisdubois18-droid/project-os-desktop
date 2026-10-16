/**
 * Relecture croisée du 2026-10-16, dimension retraits, constat « État du point abandonné par le poste » (mineur) : le
 * poste ferme la connexion de `GET /v1/snapshot` (jonction ou réalignement, délai de 300 s dépassé sur un point lent)
 * avant que l'autorité ait fini l'archive. Le serveur posait `res.once('close', …)` **après** la fabrication : `close`
 * avait déjà eu lieu, le flux de lecture n'était jamais détruit, et le temporaire `.etat-*.zip` (copie des données de
 * l'équipe) restait dans le dossier du point, descripteur ouvert, sans aucune trace, jusqu'au redémarrage du point.
 *
 * Correctif : départ du poste relevé dès la demande ; état prêt pour un poste parti → temporaire retiré aussitôt, départ
 * consigné sur la sortie d'erreur du point ; un temporaire qui ne peut être retiré est nommé. Au démarrage, les
 * temporaires abandonnés retirés (point arrêté entre fabrication et envoi, SEC-F-3) sont comptés dans une trace.
 *
 * Point réel (`PointAuthority`, `createSyncServer`) ; fabrication de l'état retenue par une barrière jusqu'au départ du
 * poste (constaté sur la réponse du serveur), sans aucune attente au hasard.
 */
import { existsSync, mkdirSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import type { Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { openPointWorkspace, PointAuthority, type SnapshotFile } from '../../src/backend/sync-server/authority';
import { createSyncServer } from '../../src/backend/sync-server/server';
import { testEnv, type TestEnv } from '../helpers/backend';

const BOOT = 'jeton-d-amorcage-du-point-0123456789-abcdef';
let env: TestEnv | null = null;
let server: Server | null = null;
const authorities: PointAuthority[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  if (server) {
    server.closeAllConnections?.();
    await new Promise<void>((r) => server!.close(() => r()));
  }
  server = null;
  for (const a of authorities.splice(0)) a.close();
  env?.cleanup();
  env = null;
});

/** Espace d'équipe (Camille), point réel en écoute ; réponses `GET /v1/snapshot` relevées pour constater le départ. */
async function setup() {
  env = testEnv();
  const root = env.root;
  const a = env.makeApp({ settingsDir: join(root, 'reglages-a'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille', secrets: new MemorySecretStore() });
  await a.call('workspace.create', { directory: join(root, 'espaces', 'A'), name: 'Équipe' });
  await a.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const camilleId = (await a.call('access.enableTeam', { confirm: true })).currentAccount!.id;
  const archive = join(root, 'etat-initial.zip');
  await a.call('backup.create', { destination: archive });
  const p = env.makeApp({ settingsDir: join(root, 'reglages-p'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Point', secrets: new MemorySecretStore() });
  const pointDir = join(root, 'point');
  await openPointWorkspace(p, pointDir, archive);
  const authority = new PointAuthority(p, pointDir);
  authorities.push(authority);
  server = createSyncServer({ token: BOOT, host: '127.0.0.1', authority });
  const snapshotReplies: ServerResponse[] = [];
  const original = server.listeners('request')[0] as (req: unknown, res: unknown) => void;
  server.removeAllListeners('request');
  server.on('request', (req, res) => {
    if ((req.url ?? '').startsWith('/v1/snapshot')) snapshotReplies.push(res);
    original(req, res);
  });
  await new Promise<void>((r) => server!.listen(0, '127.0.0.1', () => r()));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await a.call('sync.configure', { url, profile: 'poste' });
  const token = (await a.call('sync.issueAccountToken', { accountId: camilleId, bootstrapToken: BOOT })).token;
  return { a, p, authority, pointDir, url, token, snapshotReplies };
}

const temporaries = (dir: string) => readdirSync(dir).filter((n) => n.startsWith('.etat-'));
const pointTraces = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((c) => String(c[0])).filter((m) => m.startsWith('[point]'));

/** Attend qu'une condition soit vraie (au plus `ms`), sans rien supposer de la durée d'un retrait. */
async function until(check: () => boolean, ms = 2_000): Promise<boolean> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return true;
    await new Promise((r) => setTimeout(r, 10));
  }
  return check();
}

describe('état du point abandonné par le poste : temporaire retiré, départ consigné', () => {
  for (const reduced of [true, false]) {
    it(`poste parti avant la fin de la fabrication (${reduced ? 'état réduit' : 'état complet'}) : temporaire retiré aussitôt, trace sur la sortie d’erreur ; demande suivante servie`, async () => {
      const s = await setup();
      const errors = vi.spyOn(console, 'error');
      // Fabrication retenue après l'écriture du temporaire, jusqu'au départ du poste.
      const snapshot = s.authority.snapshot.bind(s.authority);
      let release!: () => void;
      const gate = new Promise<void>((r) => (release = r));
      let made!: (f: SnapshotFile) => void;
      const built = new Promise<SnapshotFile>((r) => (made = r));
      s.authority.snapshot = async (account, opts) => {
        const snap = await snapshot(account, opts);
        made(snap);
        await gate;
        return snap;
      };
      const controller = new AbortController();
      const asked = fetch(`${s.url}/v1/snapshot${reduced ? '?reduced=1' : ''}`, { headers: { authorization: `Bearer ${s.token}` }, signal: controller.signal }).then(
        (r) => r.status,
        () => 'abandonné' as const,
      );
      const file = (await built).file;
      expect(temporaries(s.pointDir)).toEqual([file.slice(s.pointDir.length + 1)]);
      // Le poste part ; le serveur le constate sur la réponse (`close`), puis l'état devient prêt.
      const reply = s.snapshotReplies[0]!;
      const closed = new Promise<void>((r) => reply.once('close', () => r()));
      controller.abort();
      expect(await asked).toBe('abandonné');
      await closed;
      release();
      expect(await until(() => !existsSync(file))).toBe(true);
      expect(temporaries(s.pointDir)).toEqual([]);
      expect(pointTraces(errors)).toEqual(['[point] État initial abandonné par le poste avant l’envoi (connexion fermée) : temporaire retiré.']);
      // Demande suivante (sans barrière) : servie entière, temporaire retiré après l'envoi.
      s.authority.snapshot = snapshot;
      const again = await fetch(`${s.url}/v1/snapshot${reduced ? '?reduced=1' : ''}`, { headers: { authorization: `Bearer ${s.token}` } });
      expect(again.status).toBe(200);
      expect((await again.arrayBuffer()).byteLength).toBe(Number(again.headers.get('content-length')));
      expect(await until(() => temporaries(s.pointDir).length === 0)).toBe(true);
    }, 60_000);
  }

  it('poste parti et temporaire qui ne peut être retiré : la trace le dit non retiré, jamais « retiré »', async () => {
    // Relecture du correctif (2026-10-16) : la seconde trace disait « temporaire retiré » même après un échec du retrait.
    const s = await setup();
    const errors = vi.spyOn(console, 'error');
    const snapshot = s.authority.snapshot.bind(s.authority);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let made!: (f: SnapshotFile) => void;
    const built = new Promise<SnapshotFile>((r) => (made = r));
    s.authority.snapshot = async (account, opts) => {
      const snap = await snapshot(account, opts);
      made(snap);
      await gate;
      return snap;
    };
    const controller = new AbortController();
    const asked = fetch(`${s.url}/v1/snapshot`, { headers: { authorization: `Bearer ${s.token}` }, signal: controller.signal }).then(
      (r) => r.status,
      () => 'abandonné' as const,
    );
    const file = (await built).file;
    // Temporaire remplacé par un dossier non vide du même nom : son retrait (`unlink`) échoue.
    unlinkSync(file);
    mkdirSync(file);
    writeFileSync(join(file, 'garde'), 'x');
    const reply = s.snapshotReplies[0]!;
    const closed = new Promise<void>((r) => reply.once('close', () => r()));
    controller.abort();
    expect(await asked).toBe('abandonné');
    await closed;
    release();
    expect(await until(() => pointTraces(errors).length >= 2)).toBe(true);
    const traces = pointTraces(errors);
    expect(traces[0]).toMatch(/^\[point\] Temporaire de l’état initial non retiré \(E[A-Z]+\) : .*supprimez-le\.$/);
    expect(traces[1]).toBe('[point] État initial abandonné par le poste avant l’envoi (connexion fermée) : temporaire non retiré (voir la trace précédente).');
    expect(existsSync(file)).toBe(true);
    unlinkSync(join(file, 'garde'));
    rmdirSync(file);
  }, 60_000);

  it('démarrage du point : temporaires d’état abandonnés retirés et comptés dans une trace (jamais muets)', async () => {
    const s = await setup();
    const errors = vi.spyOn(console, 'error');
    writeFileSync(join(s.pointDir, '.etat-abandonne-1.zip'), 'PK');
    writeFileSync(join(s.pointDir, '.etat-abandonne-2.zip'), 'PK');
    authorities.push(new PointAuthority(s.p, s.pointDir));
    expect(temporaries(s.pointDir)).toEqual([]);
    expect(pointTraces(errors)).toEqual(['[point] 2 temporaire(s) d’état initial abandonné(s) retiré(s) au démarrage (copies des données de l’équipe jamais servies).']);
    // Rien à retirer : aucune trace.
    errors.mockClear();
    authorities.push(new PointAuthority(s.p, s.pointDir));
    expect(pointTraces(errors)).toEqual([]);
  }, 60_000);
});
