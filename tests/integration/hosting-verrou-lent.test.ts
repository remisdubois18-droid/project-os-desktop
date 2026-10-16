/**
 * Point lancé sur ce poste, démarrage lent (recette Windows 38973630195, essai MC11-O-7 de `hosting.test.ts` en échec :
 * « expected 'running' to be 'failed' »). Le nonce du verrou du point était relu à l'annonce de l'écoute par
 * `heldPointLock`, qui rend nul un verrou dont le battement date de plus de `STALE_MS` : sous Windows, un point qui met
 * plus de 15 s à démarrer sans rafraîchir son verrou (travail synchrone du démarrage — déduit des durées du journal,
 * non mesuré) laissait le nonce non retenu ; après un arrêt brutal, un pid réattribué faisait paraître le point en
 * marche. Correctif : le nonce est lu dans le verrou écrit par CE processus (`ownPointLock`, même pid), quel que soit
 * son âge. Ici, la péremption au démarrage est imitée : `heldPointLock` rend nul pendant la création du point
 * seulement (le reste du module garde son comportement réel).
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { testEnv, type TestEnv } from '../helpers/backend';

const slow = vi.hoisted(() => ({ start: false, ownBlind: false }));
vi.mock('../../src/backend/point-admin/lock', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/backend/point-admin/lock')>();
  return {
    ...real,
    heldPointLock: (...args: Parameters<typeof real.heldPointLock>) => (slow.start ? null : real.heldPointLock(...args)),
    // `ownBlind` : la lecture du verrou de notre processus échoue (verrou illisible à cet instant) — chacun des deux
    // chemins du correctif (nonce retenu au démarrage, relu à l'arrêt inattendu) est ainsi éprouvé seul.
    ownPointLock: (...args: Parameters<typeof real.ownPointLock>) => (slow.ownBlind ? null : real.ownPointLock(...args)),
  };
});

const { stopAllLocalPoints } = await import('../../src/backend/modules/hosting');

let build: string;
let env: TestEnv | null = null;

beforeAll(() => {
  build = mkdtempSync(join(tmpdir(), 'pos-point-build-'));
  execFileSync(process.execPath, ['scripts/build-point.mjs', join(build, 'point')], { stdio: 'pipe' });
  process.env.POS_POINT_ENTRY = join(build, 'point', 'point.js');
}, 120_000);

afterAll(() => {
  delete process.env.POS_POINT_ENTRY;
  rmSync(build, { recursive: true, force: true });
});

afterEach(async () => {
  slow.start = false;
  slow.ownBlind = false;
  await stopAllLocalPoints();
  env?.cleanup();
  env = null;
});

async function scenario(path: 'les deux' | 'démarrage seul' | 'arrêt seul') {
  env = testEnv();
  const root = env.root;
  const a = env.makeApp({ secrets: new MemorySecretStore(), settingsDir: join(root, 'reglages-Camille'), defaultWorkspacesDir: join(root, 'espaces'), defaultUserName: 'Camille' });
  await a.call('workspace.create', { directory: join(root, 'espaces', 'Camille'), name: 'Équipe' });
  await a.call('access.enableTeam', { confirm: true });
  const dir = join(root, 'point');
  slow.start = true;
  slow.ownBlind = path === 'arrêt seul';
  await a.call('hosting.createLocal', { directory: dir });
  slow.start = false;
  slow.ownBlind = path === 'démarrage seul';
  const lockPath = join(dir, 'point-admin.lock');
  const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as { pid: number; nonce: string; startedAt: string };
  process.kill(lock.pid, 'SIGKILL');
  let observed = (await a.call('hosting.localStatus')).state;
  for (let i = 0; i < 300 && observed === 'running'; i++) {
    await new Promise((r) => setTimeout(r, 100));
    observed = (await a.call('hosting.localStatus')).state;
  }
  expect(observed).not.toBe('running');
  const foreign = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 120000)'], { stdio: 'ignore' });
  const exited = new Promise((r) => foreign.on('exit', r));
  try {
    writeFileSync(lockPath, JSON.stringify({ ...lock, pid: foreign.pid }));
    expect((await a.call('hosting.localStatus')).state).toBe('failed');
    const t0 = Date.now();
    await a.call('hosting.stopLocal');
    expect(Date.now() - t0).toBeLessThan(2_000);
    expect(foreign.exitCode).toBeNull();
  } finally {
    foreign.kill('SIGKILL');
    await exited;
  }
}

describe('point lancé sur ce poste : démarrage lent (verrou jugé périmé à l’annonce de l’écoute)', () => {
  it('arrêt brutal puis pid réattribué : notre verrou mort n’est jamais « en marche », même après un démarrage lent', () => scenario('les deux'), 120_000);
  it('nonce retenu au démarrage seulement (verrou illisible à l’arrêt) : jamais « en marche »', () => scenario('démarrage seul'), 120_000);
  it('nonce relu à l’arrêt inattendu seulement (verrou illisible au démarrage) : jamais « en marche »', () => scenario('arrêt seul'), 120_000);
});
