/**
 * SEC-01 / CH-79 — durcissement local à la création (SEC-D-5, pan POSIX) : racine d'espace et `files/` en
 * 0o700, manifeste en 0o600 et écrit par `writeFileAtomic` (fsync avant publication, SEC-D-9) ; réglages du
 * poste en 0o600 (SEC-D-8). Sous Windows, `mode` est ignoré sans erreur : les options réellement passées aux
 * appels sont donc vérifiées sur toute plateforme, et les droits du système de fichiers seulement sous POSIX.
 */
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppSettingsStore } from '../../src/backend/app/settings';
import { TEMP_SUFFIX } from '../../src/backend/util/files';
import { MANIFEST_FILE } from '../../src/backend/workspace/layout';
import { testEnv, type TestEnv } from '../helpers/backend';

/**
 * Appels `fs` capturés (options réellement passées) ; `opened` : ouvertures successives [fd, chemin] — un numéro de
 * descripteur est réutilisé après fermeture (synchronisation du dossier), l'historique attribue donc chaque `fsync`.
 */
const calls = vi.hoisted(() => ({
  mkdir: [] as [string, unknown][],
  write: [] as [string, unknown, unknown][],
  chmod: [] as [string, unknown][],
  fsync: [] as [number][],
  opened: [] as [number, string][],
  openMode: new Map<string, unknown>(),
}));

vi.mock('node:fs', async (orig) => {
  const m = await orig<typeof import('node:fs')>();
  const wrap = {
    ...m,
    openSync: ((p: Parameters<typeof m.openSync>[0], flags?: Parameters<typeof m.openSync>[1], mode?: Parameters<typeof m.openSync>[2]) => {
      const fd = (m.openSync as (path: unknown, f?: unknown, mo?: unknown) => number)(p, flags, mode);
      calls.opened.push([fd, String(p)]);
      calls.openMode.set(String(p), mode);
      return fd;
    }) as typeof m.openSync,
    mkdirSync: ((p: Parameters<typeof m.mkdirSync>[0], o?: Parameters<typeof m.mkdirSync>[1]) => {
      calls.mkdir.push([String(p), o]);
      return m.mkdirSync(p, o);
    }) as typeof m.mkdirSync,
    writeFileSync: ((p: Parameters<typeof m.writeFileSync>[0], d: Parameters<typeof m.writeFileSync>[1], o?: Parameters<typeof m.writeFileSync>[2]) => {
      calls.write.push([String(p), d, o]);
      return m.writeFileSync(p, d, o as never);
    }) as typeof m.writeFileSync,
    chmodSync: ((p: Parameters<typeof m.chmodSync>[0], mode: Parameters<typeof m.chmodSync>[1]) => {
      calls.chmod.push([String(p), mode]);
      return m.chmodSync(p, mode);
    }) as typeof m.chmodSync,
    fsyncSync: ((fd: number) => {
      calls.fsync.push([fd]);
      return m.fsyncSync(fd);
    }) as typeof m.fsyncSync,
  };
  return { ...wrap, default: { ...wrap } };
});

let env: TestEnv;
const dirs: string[] = [];

beforeEach(() => {
  env = testEnv();
  calls.mkdir.length = 0;
  calls.write.length = 0;
  calls.chmod.length = 0;
  calls.fsync.length = 0;
  calls.opened.length = 0;
  calls.openMode.clear();
});

afterEach(() => {
  env?.cleanup();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const POSIX = process.platform !== 'win32';

describe('création d’espace : droits POSIX et durabilité du manifeste (SEC-D-5, SEC-D-9)', () => {
  it('racine et files/ créés en 0o700 ; manifeste fsync puis publié en 0o600', async () => {
    const dir = join(env.workspacesDir, 'espace');
    const files = join(dir, 'files');
    const manifest = join(dir, MANIFEST_FILE);
    const app = env.makeApp();
    await app.call('workspace.create', { directory: dir, name: 'Espace' });

    const mkdirOf = (p: string) => calls.mkdir.find(([target]) => target === p)?.[1];
    expect(mkdirOf(dir)).toMatchObject({ mode: 0o700 });
    expect(mkdirOf(files)).toMatchObject({ mode: 0o700 });
    expect(calls.chmod).toContainEqual([manifest, 0o600]);
    // SEC-D-9 : le manifeste est synchronisé sur le disque avant publication (writeFileAtomic).
    const fd = calls.opened.find(([, p]) => p.startsWith(`${manifest}.`) && p.endsWith(TEMP_SUFFIX))?.[0];
    expect(fd, 'le manifeste est passé par le temporaire fsync').toBeDefined();
    expect(calls.fsync).toContainEqual([fd]);

    if (!POSIX) return;
    expect(statSync(dir).mode & 0o777).toBe(0o700);
    expect(statSync(files).mode & 0o777).toBe(0o700);
    expect(statSync(manifest).mode & 0o777).toBe(0o600);
  });
});

describe('réglages du poste : écriture privée (SEC-D-8)', () => {
  it('settings.json : dossier 0o700, temporaire créé en 0o600, synchronisé sur le disque puis renommé (revue zone 1 m-5)', () => {
    const root = mkdtempSync(join(tmpdir(), 'pos-settings-'));
    dirs.push(root);
    const dir = join(root, 'reglages');
    new AppSettingsStore(dir).update((s) => {
      s.lastWorkspace = '/espaces/un';
    });
    const file = join(dir, 'settings.json');
    const tmp = `${file}.tmp-${process.pid}`;
    expect(calls.openMode.get(tmp)).toBe(0o600);
    const fd = calls.opened.find(([, p]) => p === tmp)?.[0];
    expect(fd, 'le temporaire est ouvert par l’écriture durable').toBeDefined();
    expect(calls.fsync).toContainEqual([fd]);
    expect(calls.chmod).toContainEqual([tmp, 0o600]);
    const dirMkdir = calls.mkdir.find(([p]) => p === dir)?.[1];
    expect(dirMkdir).toMatchObject({ mode: 0o700 });
    expect(JSON.parse(readFileSync(file, 'utf8')).lastWorkspace).toBe('/espaces/un');
    if (!POSIX) return;
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(statSync(dir).mode & 0o777).toBe(0o700);
  });
});
