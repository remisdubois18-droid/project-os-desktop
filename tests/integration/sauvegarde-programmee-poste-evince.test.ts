/**
 * Sauvegarde programmée d'un poste dont l'espace a été repris ailleurs (même famille que V-09, vérification des corrections de
 * l'audit du 21/12/2026) : il n'en écrit plus, et n'inscrit pas d'échec. Avant : une archive à chaque échéance, dite en échec
 * (l'inscription au journal est refusée), donc retentée et jamais limitée au nombre choisi.
 */
import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { VaultManager } from '../../src/backend/app/vault';
import * as archive from '../../src/backend/modules/backup/archive';
import { MISSED_AFTER_MS, runScheduleTick, TAKEN_OVER_MESSAGE } from '../../src/backend/modules/backup/schedule';
import { LOCK_LOST_MESSAGE } from '../../src/backend/workspace/session';
import { testEnv, type TestEnv } from '../helpers/backend';

const DAILY = { kind: 'daily', time: '12:00' } as const;
let env: TestEnv;
afterEach(() => {
  vi.restoreAllMocks();
  env?.cleanup();
});

async function setup() {
  env = testEnv();
  const vault = new VaultManager({ settingsDir: env.settingsDir, osStore: new MemorySecretStore(true) });
  const clock = { t: new Date(2026, 9, 5, 13, 0, 0).getTime() };
  const app: BackendApp = env.makeApp({ vault, clock: () => new Date(clock.t), desktop: true });
  const dir = join(env.workspacesDir, 'ws');
  const password = randomBytes(12).toString('hex');
  await app.call('workspace.create', { directory: dir, name: 'Espace de test', password, rememberOnStation: true });
  const dest = join(env.root, 'cle-usb');
  mkdirSync(dest, { recursive: true });
  await app.call('backup.scheduleSet', { destination: dest, rhythm: DAILY, keep: 1, password });
  clock.t = new Date(2026, 9, 6, 12, 0, 0).getTime() + MISSED_AFTER_MS;
  return { app, clock, dest, dir };
}

/** Le jeton du verrou est remplacé par celui d'un autre poste, comme une reprise confirmée. */
function reprisAilleurs(dir: string): void {
  const lock = join(dir, '.project-os.lock');
  const [token] = readdirSync(lock);
  const info = JSON.parse(readFileSync(join(lock, token!), 'utf8')) as object;
  const nonce = '01234567-89ab-cdef-0123-456789abcdef';
  renameSync(join(lock, token!), join(lock, `${nonce}.json`));
  writeFileSync(join(lock, `${nonce}.json`), JSON.stringify({ ...info, nonce, host: 'poste-bureau-2' }));
}

describe('sauvegarde programmée d’un poste évincé', () => {
  it('échéance due après la reprise : aucune archive, aucun échec inscrit ; le bandeau et « Sauvegarder maintenant » disent pourquoi', async () => {
    const c = await setup();
    reprisAilleurs(c.dir);
    expect(await runScheduleTick(c.app)).toBe('idle');
    expect(readdirSync(c.dest)).toEqual([]);
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ lastError: null, lastAttemptAt: null });
    expect((await c.app.call('backup.freshness')).missed).toMatchObject({ automatic: false, blockedMessage: TAKEN_OVER_MESSAGE });
    await expect(c.app.call('backup.scheduleRunNow')).rejects.toMatchObject({ code: 'WORKSPACE_LOCKED', message: LOCK_LOST_MESSAGE });
    expect(readdirSync(c.dest)).toEqual([]);
  });

  it('reprise pendant la sauvegarde : l’archive écrite compte comme réussie et le nombre choisi est tenu', async () => {
    const c = await setup();
    expect(await runScheduleTick(c.app)).toBe('ran');
    const [premiere] = readdirSync(c.dest);
    c.clock.t += 24 * 60 * 60_000;
    const vrai = archive.createArchive;
    vi.spyOn(archive, 'createArchive').mockImplementation(async (...args) => {
      const info = await vrai(...args);
      reprisAilleurs(c.dir);
      return info;
    });
    expect(await runScheduleTick(c.app)).toBe('ran');
    const restantes = readdirSync(c.dest);
    expect(restantes).toHaveLength(1);
    expect(restantes).not.toContain(premiere);
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ lastError: null });
  });

  it('reprise pendant une sauvegarde qui échoue : aucun échec inscrit, elle reste due', async () => {
    const c = await setup();
    vi.spyOn(archive, 'createArchive').mockImplementation(async () => {
      reprisAilleurs(c.dir);
      throw new Error('disque plein (essai)');
    });
    await runScheduleTick(c.app);
    expect(await c.app.call('backup.scheduleGet')).toMatchObject({ lastError: null, lastAttemptAt: null });
  });
});
