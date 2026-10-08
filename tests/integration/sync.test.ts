/**
 * Point de synchronisation de l'équipe — squelette (chantier K, mission 2, UC-42 ; D2-4) : processus séparé construit
 * et lancé dans le test (comme `backup-interruptions.test.ts`), jeton exigé, essais limités, corps borné, HTTPS exigé
 * hors de la boucle locale ; module `sync` : rien pour un espace individuel, adresse contrôlée par `checkEndpoint`,
 * jeton dans le coffre du poste lié à l'adresse, essai de connexion par `boundedFetch`, jeton absent de l'espace et de
 * l'historique.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';

const TOKEN = 'jeton-du-point-de-test-0123456789abcdef';
let outDir: string;
let script: string;
const children: ChildProcess[] = [];

beforeAll(() => {
  outDir = mkdtempSync(join(tmpdir(), 'pos-sync-'));
  script = join(outDir, 'sync-server.cjs');
  buildSync({ entryPoints: [resolve('src/backend/sync-server/main.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: script, logLevel: 'error' });
});
afterAll(() => {
  for (const c of children) c.kill('SIGKILL');
  rmSync(outDir, { recursive: true, force: true });
});

/** Lance le point ; rend son port, ou le code de sortie et le message si le démarrage est refusé. */
function start(env: Record<string, string>): Promise<{ port: number | null; code: number | null; output: string }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [script], { env: { PATH: process.env.PATH ?? '', ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    children.push(child);
    let output = '';
    const onData = (d: Buffer) => {
      output += String(d);
      const m = /LISTENING (\d+)/.exec(output);
      if (m) done({ port: Number(m[1]), code: null, output });
    };
    child.stdout!.on('data', onData);
    child.stderr!.on('data', onData);
    child.on('exit', (code) => done({ port: null, code, output }));
  });
}

async function get(port: number, path: string, token?: string, body?: string): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: token ? { authorization: `Bearer ${token}` } : {},
    ...(body === undefined ? {} : { body }),
  });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

describe('processus du point de synchronisation (squelette)', () => {
  it('jeton exigé, protocole seul exposé, corps borné, essais limités ; aucune donnée métier', async () => {
    const { port } = await start({ POS_SYNC_TOKEN: TOKEN });
    expect(port).toBeGreaterThan(0);
    expect((await get(port!, '/v1/health')).status).toBe(401);
    const ok = await get(port!, '/v1/health', TOKEN);
    expect(ok.status).toBe(200);
    // Squelette sans autorité : état « conçu » ; protocole 2 annoncé (lot L2 du R-48).
    expect(ok.json).toMatchObject({ protocol: 'project-os-sync/2', state: 'designed' });
    expect(Object.keys(ok.json).sort()).toEqual(['protocol', 'state', 'time']);
    expect((await get(port!, '/api/items.list', TOKEN)).status).toBe(404);
    expect((await get(port!, '/v1/health', TOKEN, 'x')).status).toBe(405);
    expect((await get(port!, '/v1/health', TOKEN, 'x'.repeat(70 * 1024))).status).toBe(413);
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await get(port!, '/v1/health', 'mauvais-jeton-mauvais-jeton-000')).status);
    // Cinq essais refusés par fenêtre : la requête sans jeton du début compte déjà pour un.
    expect(statuses).toEqual([403, 403, 403, 403, 429, 429]);
    // Après trop d'échecs, même le bon jeton attend la fin de la fenêtre (adresse bloquée).
    expect((await get(port!, '/v1/health', TOKEN)).status).toBe(429);
  });

  it('démarrage refusé sans jeton, avec un jeton trop court, ou hors de la boucle locale sans HTTPS', async () => {
    const none = await start({});
    expect(none.code).toBe(2);
    expect(none.output).toMatch(/Jeton du point absent ou trop court/);
    expect((await start({ POS_SYNC_TOKEN: 'court' })).code).toBe(2);
    const lan = await start({ POS_SYNC_TOKEN: TOKEN, POS_SYNC_HOST: '0.0.0.0' });
    expect(lan.code).toBe(2);
    expect(lan.output).toMatch(/sans HTTPS refusée/);
    expect(lan.output).not.toContain(TOKEN);
  });
});

describe('module sync', () => {
  let env: TestEnv;
  afterEach(() => env?.cleanup());

  it('espace individuel : rien n’est activé ; espace d’équipe : adresse, jeton du poste, essai de connexion ; jeton jamais dans l’espace', async () => {
    env = testEnv();
    const app = env.makeApp();
    const dir = join(env.workspacesDir, 'ws');
    await app.call('workspace.create', { directory: dir, name: 'Équipe' });
    const individual = await app.call('sync.status');
    expect(individual).toMatchObject({ available: false, point: null, status: 'simulated', node: { state: 'individual', node: null } });
    await expect(app.call('sync.configure', { url: 'http://127.0.0.1:1', profile: 'poste' })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect((await app.call('sync.profiles')).map((p) => [p.key, p.status])).toEqual([
      ['poste', 'designed'],
      ['serveur-local', 'designed'],
      ['cloud', 'designed'],
    ]);

    await app.call('access.enableTeam', { confirm: true });
    // Hors de la boucle locale : HTTPS exigé (checkEndpoint) ; identifiant dans l'adresse refusé.
    await expect(app.call('sync.configure', { url: 'http://serveur.exemple', profile: 'serveur-local' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/HTTPS exigé hors de ce poste/) });
    await expect(app.call('sync.configure', { url: 'https://moi:secret@serveur.exemple', profile: 'cloud' })).rejects.toMatchObject({ code: 'VALIDATION' });
    const { port } = await start({ POS_SYNC_TOKEN: TOKEN });
    const configured = await app.call('sync.configure', { url: `http://127.0.0.1:${port}/`, profile: 'poste' });
    expect(configured).toMatchObject({ available: true, point: { url: `http://127.0.0.1:${port}`, profile: 'poste' }, token: 'absent' });
    expect((await app.call('sync.test')).message).toMatch(/Aucun jeton sur ce poste/);
    await app.call('sync.setToken', { token: 'mauvais-jeton-mauvais-jeton-000' });
    const refused = await app.call('sync.test');
    expect(refused).toMatchObject({ ok: false });
    expect(refused.message).toMatch(/refuse ce jeton/);
    const withToken = await app.call('sync.setToken', { token: TOKEN });
    expect(withToken.token).toBe('ok');
    const tested = await app.call('sync.test');
    expect(tested).toMatchObject({ ok: true, protocol: 'project-os-sync/2' });
    expect(Math.abs(tested.clockOffsetMs!)).toBeLessThan(5000);
    // Nouvelle adresse : le jeton lié à l'ancienne n'est jamais envoyé ailleurs.
    await app.call('sync.configure', { url: 'http://localhost:9', profile: 'poste' });
    expect((await app.call('sync.status')).token).toBe('other-address');
    expect((await app.call('sync.test')).message).toMatch(/autre adresse/);

    // Jeton absent de l'historique et du fichier de l'espace (que copient la sauvegarde et l'export).
    const history = JSON.stringify(await app.call('history.list', { limit: 500 }));
    expect(history).toContain('sync.point_configured');
    expect(history).not.toContain(TOKEN);
    app.currentSession!.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    expect(readFileSync(join(dir, 'workspace.sqlite')).includes(Buffer.from(TOKEN))).toBe(false);
    const forgotten = await app.call('sync.forget');
    expect(forgotten).toMatchObject({ point: null, token: 'absent' });
  });
});
