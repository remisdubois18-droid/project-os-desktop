import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { spawn } from 'node:child_process';
import { describe, expect, it, vi } from 'vitest';
import { PosError } from '../../src/core/contracts/errors';
import { runExternal } from '../../src/backend/util/external-process';
import {
  buildOdbIsolationPlan, ODB_RUNTIME_SLOTS,
  type OdbIsolationRequest, type OdbRuntimeSlot,
} from '../../src/backend/util/odb-isolation';

function request(): OdbIsolationRequest {
  return {
    operation: 'tables', sourcePath: '/private/operation/input/source.odb',
    requestPath: '/private/operation/input/request.json',
    bridgePath: '/application/bridge/project_os_odb.py',
    workDirectory: '/private/operation/work',
    runtime: {
      platform: 'linux', architecture: 'x64', profile: 'debian13-amd64-base25.2-v1',
      bwrapPath: '/usr/bin/bwrap', bwrapVersion: '0.12.0', runtimeFingerprint: 'a'.repeat(64),
      mounts: ODB_RUNTIME_SLOTS.map(({ slot, kind, target }) => ({ slot, kind, sourceRealPath: '/runtime' + target })),
    },
  };
}
function changeMount(p: OdbIsolationRequest, slot: OdbRuntimeSlot, patch: Record<string, unknown>): unknown {
  return { ...p, runtime: { ...p.runtime,
    mounts: p.runtime.mounts.map((mount) => mount.slot === slot ? { ...mount, ...patch } : mount),
  } };
}
function refused(value: unknown): void {
  try {
    buildOdbIsolationPlan(value as OdbIsolationRequest);
    expect.fail('Le plan incohérent aurait dû être refusé.');
  } catch (error) {
    expect(error).toBeInstanceOf(PosError);
    expect(error).toMatchObject({ code: 'UNSUPPORTED', details: { reason: 'SANDBOX_UNAVAILABLE' } });
    expect((error as Error).message).not.toMatch(/\/private|\/runtime|\/application|\/home|secret/);
  }
}
function options(args: readonly string[], option: string, count: number): string[][] {
  const found: string[][] = [];
  for (let i = 0; i < args.length; i++) if (args[i] === option) found.push(args.slice(i + 1, i + 1 + count));
  return found;
}

describe('plan pur ODB Linux fermé', () => {
  it('monte seulement les slots RO et le résultat privé RW, sans racine ni dossier hôte RW', () => {
    const p = request();
    const plan = buildOdbIsolationPlan(p);
    expect(ODB_RUNTIME_SLOTS).toHaveLength(203);
    expect(ODB_RUNTIME_SLOTS.filter((slot) => slot.slot.startsWith('native:'))).toHaveLength(176);
    expect(new Set(ODB_RUNTIME_SLOTS.map((slot) => slot.target)).size).toBe(203);
    const readOnly = options(plan.args, '--ro-bind', 2);
    expect(readOnly).toHaveLength(206);
    expect(readOnly).toContainEqual([p.sourcePath, '/input/source.odb']);
    expect(readOnly).toContainEqual([p.requestPath, '/input/request.json']);
    expect(readOnly).toContainEqual([p.bridgePath, '/bridge/project_os_odb.py']);
    expect(options(plan.args, '--bind', 2)).toEqual([[p.workDirectory + '/result.json', '/work/result.json']]);
    for (const [source, target] of readOnly) {
      expect(source).not.toBe(p.workDirectory);
      expect(target).not.toMatch(/^\/(?:home|workspace|run)(?:\/|$)/);
      expect(['/', '/usr', '/usr/bin', '/usr/lib/x86_64-linux-gnu', '/usr/share/java', '/usr/lib/python3/dist-packages']).not.toContain(target);
    }
    expect(options(plan.args, '--remount-ro', 1)).toEqual([['/']]);
    expect(plan.executable).toBe('/usr/bin/bwrap');
    expect(plan.cwd).toBe(p.workDirectory);
  });

  it('impose les namespaces, tmpfs et limites du runner sans mode permissif', () => {
    const plan = buildOdbIsolationPlan(request());
    for (const flag of ['--unshare-user', '--unshare-net', '--unshare-pid', '--unshare-ipc', '--unshare-uts',
      '--die-with-parent', '--new-session', '--disable-userns']) expect(plan.args).toContain(flag);
    expect(options(plan.args, '--cap-drop', 1)).toEqual([['ALL']]);
    expect(options(plan.args, '--proc', 1)).toEqual([['/proc']]);
    expect(options(plan.args, '--dev', 1)).toEqual([['/dev']]);
    const tmpfs = options(plan.args, '--tmpfs', 1).map(([target]) => {
      const at = plan.args.indexOf(target!, plan.args.indexOf('--tmpfs'));
      return [target, plan.args[at - 2]];
    });
    expect(tmpfs).toEqual([['/', String(16 * 1024 ** 2)], ['/dev/shm', String(32 * 1024 ** 2)],
      ['/tmp', String(128 * 1024 ** 2)], ['/work', String(128 * 1024 ** 2)]]);
    expect(plan.args.some((arg) => /--.*-try$|^--share-net$|^--not-a-security-boundary$/.test(arg))).toBe(false);
    expect(plan).toMatchObject({ timeoutMs: 30_000, maxStdoutBytes: 16_384, maxStderrBytes: 16_384, stopOnOutputLimit: true });
    expect(plan).not.toHaveProperty('memoryLimit'); // RLIMIT_AS appartient au pont, par processus.
  });

  it('reconstruit un environnement fermé et lance Python isolé sans shell', () => {
    const plan = buildOdbIsolationPlan(request());
    expect(plan.env).toEqual({});
    expect(plan.args.filter((arg) => arg === '--clearenv')).toHaveLength(1);
    const env = Object.fromEntries(options(plan.args, '--setenv', 2));
    expect(Object.keys(env).sort()).toEqual(['LANG', 'LD_LIBRARY_PATH', 'PATH', 'SAL_DISABLE_OPENCL',
      'SAL_USE_VCLPLUGIN', 'UNO_PATH', 'XDG_CACHE_HOME', 'XDG_CONFIG_HOME', '_JAVA_OPTIONS'].sort());
    expect(env).toMatchObject({ LANG: 'C.UTF-8', UNO_PATH: '/usr/lib/libreoffice/program',
      XDG_CONFIG_HOME: '/work/config', XDG_CACHE_HOME: '/work/cache', SAL_USE_VCLPLUGIN: 'svp' });
    expect(env['_JAVA_OPTIONS']).toBe('-Xmx256m -XX:CompressedClassSpaceSize=64m -XX:ReservedCodeCacheSize=64m -Xss512k -Duser.home=/work/java-home -Dhsqldb.method_class_names=');
    expect(plan.args.slice(plan.args.indexOf('--') + 1)).toEqual(['/usr/bin/python3', '-I', '-S', '-B',
      '/bridge/project_os_odb.py', '/input/request.json', '/work/result.json']);
  });

  it('reste déterministe, sans muter les entrées ni hériter des options du poste', () => {
    const p = request();
    const before = structuredClone(p);
    const expected = buildOdbIsolationPlan(p);
    try {
      vi.stubEnv('PYTHONPATH', '/private/secret');
      vi.stubEnv('LD_PRELOAD', '/private/secret.so');
      vi.stubEnv('_JAVA_OPTIONS', '-Dhsqldb.method_class_names=all');
      expect(buildOdbIsolationPlan(p)).toEqual(expected);
    } finally { vi.unstubAllEnvs(); }
    expect(p).toEqual(before);
    const reordered = { ...p, runtime: { ...p.runtime, mounts: [...p.runtime.mounts].reverse() } };
    expect(buildOdbIsolationPlan(reordered)).toEqual(expected);
    expect(Object.isFrozen(ODB_RUNTIME_SLOTS)).toBe(true);
    expect(ODB_RUNTIME_SLOTS.every(Object.isFrozen)).toBe(true);
  });

  it('transmet espaces et métacaractères comme chemins littéraux, pas comme arguments libres', () => {
    const p = { ...request(), sourcePath: '/private/entrée $(touch impossible);%PATH%/source.odb' };
    const plan = buildOdbIsolationPlan(p);
    expect(options(plan.args, '--ro-bind', 2)).toContainEqual([p.sourcePath, '/input/source.odb']);
    expect(plan.args.slice(plan.args.indexOf('--') + 1)).not.toContain(p.sourcePath);
  });

  it.each(['probe', 'tables', 'export-table'] as const)('exige une source même pour %s', (operation) => {
    const p = { ...request(), operation };
    expect(buildOdbIsolationPlan(p).args).toContain('/input/source.odb');
    const { sourcePath: _omitted, ...withoutSource } = p;
    refused(withoutSource);
  });

  it('permet les seuls recouvrements RO recensés, pas un recouvrement arbitraire', () => {
    const p = request();
    const insideOffice = changeMount(p, 'unoilJar', { sourceRealPath: '/runtime/usr/lib/libreoffice/program/classes/unoil.jar' });
    expect(() => buildOdbIsolationPlan(insideOffice as OdbIsolationRequest)).not.toThrow();
    const reversed = insideOffice as OdbIsolationRequest;
    expect(() => buildOdbIsolationPlan({ ...reversed, runtime: { ...reversed.runtime, mounts: [...reversed.runtime.mounts].reverse() } })).not.toThrow();
    refused(changeMount(p, 'hsqldbJar', { sourceRealPath: '/runtime/usr/lib/libreoffice/program/classes/hsqldb.jar' }));
    refused(changeMount(p, 'unoilJar', { sourceRealPath: '/runtime/usr/lib/libreoffice' }));
    refused(changeMount(p, 'officeShare', { sourceRealPath: '/runtime/usr/lib/libreoffice' }));
  });

  it('confie au runner existant un seul lancement et son arrêt de groupe (port fictif, pas preuve de namespace OS)', async () => {
    vi.useFakeTimers();
    const stdout = new PassThrough();
    const stderr = new PassThrough();
    const child = Object.assign(new EventEmitter(), { pid: 424242, stdout, stderr, kill: vi.fn() });
    const launch = vi.fn(() => child);
    const kill = vi.spyOn(process, 'kill').mockReturnValue(true);
    try {
      const plan = buildOdbIsolationPlan(request());
      const pending = runExternal(plan, { platform: 'linux', env: { LD_PRELOAD: '/hostile.so' }, spawn: launch as unknown as typeof spawn });
      expect(launch).toHaveBeenCalledTimes(1);
      expect(launch).toHaveBeenCalledWith('/usr/bin/bwrap', plan.args, expect.objectContaining({
        cwd: request().workDirectory, env: {}, detached: true, stdio: ['ignore', 'pipe', 'pipe'],
      }));
      await vi.advanceTimersByTimeAsync(29_999);
      expect(kill).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(kill).toHaveBeenCalledExactlyOnceWith(-424242, 'SIGKILL');
      child.emit('close', null);
      expect(await pending).toMatchObject({ timedOut: true, code: null, outputExceeded: false });
      expect(child.kill).not.toHaveBeenCalled();
    } finally {
      stdout.destroy(); stderr.destroy(); kill.mockRestore(); vi.useRealTimers();
    }
  });
});

describe('refus structurels sans lancement ni divulgation de chemins', () => {
  const cases: [string, (p: OdbIsolationRequest) => unknown][] = [
    ['Windows', (p) => ({ ...p, runtime: { ...p.runtime, platform: 'win32' } })],
    ['architecture inconnue', (p) => ({ ...p, runtime: { ...p.runtime, architecture: 'arm64' } })],
    ['profil inconnu', (p) => ({ ...p, runtime: { ...p.runtime, profile: 'any-linux' } })],
    ['bwrap non qualifié', (p) => ({ ...p, runtime: { ...p.runtime, bwrapVersion: '0.11.0' } })],
    ['empreinte invalide', (p) => ({ ...p, runtime: { ...p.runtime, runtimeFingerprint: 'none' } })],
    ['commande libre', (p) => ({ ...p, operation: 'shell' })],
    ['environnement libre', (p) => ({ ...p, env: { HOME: '/home/personne' } })],
    ['arguments libres', (p) => ({ ...p, args: ['--share-net'] })],
    ['désactivation du confinement', (p) => ({ ...p, runtime: { ...p.runtime, sandbox: false } })],
    ['slot absent', (p) => ({ ...p, runtime: { ...p.runtime, mounts: p.runtime.mounts.slice(1) } })],
    ['slot doublé', (p) => ({ ...p, runtime: { ...p.runtime, mounts: [...p.runtime.mounts.slice(1), p.runtime.mounts[1]] } })],
    ['slot inconnu', (p) => changeMount(p, 'office', { slot: 'host' })],
    ['destination libre', (p) => changeMount(p, 'office', { target: '/' })],
    ['genre de montage erroné', (p) => changeMount(p, 'pythonExecutable', { kind: 'directory' })],
    ['source dans work', (p) => ({ ...p, sourcePath: p.workDirectory + '/source.odb' })],
    ['requête dans work', (p) => ({ ...p, requestPath: p.workDirectory + '/request.json' })],
    ['pont dans work', (p) => ({ ...p, bridgePath: p.workDirectory + '/bridge.py' })],
    ['runtime dans work', (p) => changeMount(p, 'office', { sourceRealPath: p.workDirectory + '/office' })],
    ['work dans runtime', (p) => ({ ...p, workDirectory: '/runtime/usr/lib/libreoffice/private' })],
    ['source alias requête', (p) => ({ ...p, sourcePath: p.requestPath })],
    ['source sous runtime RO', (p) => ({ ...p, sourcePath: '/runtime/usr/lib/libreoffice/input.odb' })],
    ['bwrap alias résultat', (p) => ({ ...p, runtime: { ...p.runtime, bwrapPath: p.workDirectory + '/result.json' } })],
    ['objet absent', () => null],
    ['montage nul', (p) => ({ ...p, runtime: { ...p.runtime, mounts: [null, ...p.runtime.mounts.slice(1)] } })],
  ];
  it.each(cases)('%s', (_label, change) => refused(change(request())));

  it.each(['/', '/home', '/workspace', '/usr', '/usr/bin', '/usr/lib/x86_64-linux-gnu',
    '/usr/share/java', '/usr/lib/python3/dist-packages', '/run', '/etc'])('refuse une source runtime globale %s', (sourceRealPath) => {
    refused(changeMount(request(), 'office', { sourceRealPath }));
  });
  it.each(['relative/source.odb', '//private/source.odb', '/private/../secret', '/private/source.odb/',
    '/private/./source.odb', '/private/secret\nfile', '/private/a\0b', '/private/a\\b', 'C:\\source.odb'])('refuse le chemin ambigu %j', (sourcePath) => {
    refused({ ...request(), sourcePath });
  });
});
