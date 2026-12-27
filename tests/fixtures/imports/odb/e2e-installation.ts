/** Test host preparation only. The application and its mandatory inner reader are unchanged. */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, lstatSync, readlinkSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { runtimeForTest } from './runtime';
import { ODB_RUNTIME_SLOTS } from '../../../../src/backend/util/odb-isolation';

/** Host layout read to compute the outer launcher's mounts. `hostRoot` is `/` for a real run; tests inject a fake tree. */
export interface InstallationLauncherHost {
  /** Directory listed as the host root (`/` for a real run). */
  readonly hostRoot: string;
  /** Current repository, an absolute path under `hostRoot`, mounted read-write at the same path. */
  readonly repository: string;
  /** Prepared mirror whose top-level directories replace the host ones listed in `mirrored`. */
  readonly mirror: string;
  /** Top-level host paths (such as `/usr`) replaced by the mirror. */
  readonly mirrored: ReadonlySet<string>;
}

/**
 * Bubblewrap arguments of the outer test installation, computed only from the injected host tree.
 * Only existing directories are bound: Bubblewrap refuses an absent source (the former unconditional `/workspace`).
 */
export function installationLauncherArguments(host: InstallationLauncherHost): string[] {
  const source = (target: string) => join(host.hostRoot, target);
  const repository = source(host.repository);
  if (!existsSync(repository) || !lstatSync(repository).isDirectory()) throw new Error('The current repository is missing from the host root');
  // This outer namespace is an installation fixture, deliberately NOT the reader's security boundary.
  // A visible /test-host alias and shared network make the inner product barrier independently testable.
  const args = ['--unshare-user', '--die-with-parent', '--tmpfs', '/', '--ro-bind', host.hostRoot, '/test-host'];
  for (const name of readdirSync(host.hostRoot).sort()) {
    const path = '/' + name;
    if (['/proc', '/dev', '/tmp'].includes(path)) continue;
    if (host.mirrored.has(path)) args.push('--ro-bind', join(host.mirror, path), path);
    else if (lstatSync(source(path)).isSymbolicLink()) args.push('--symlink', readlinkSync(source(path)), path);
    else args.push('--ro-bind', source(path), path);
  }
  // The host /tmp belongs to root, an account this user namespace does not map: it would show up as a third-party owner and the
  // product rightly refuses to write below it. A fresh /tmp owned by the test account carries the host entries instead.
  if (existsSync(source('/tmp'))) {
    args.push('--perms', '1777', '--tmpfs', '/tmp');
    for (const name of readdirSync(source('/tmp')).sort()) args.push('--bind-try', join(source('/tmp'), name), '/tmp/' + name);
  }
  args.push('--proc', '/proc');
  if (existsSync(source('/dev'))) args.push('--dev-bind', source('/dev'), '/dev');
  // Last, so that this read-write mount covers the read-only binds above.
  args.push('--bind', repository, host.repository);
  return args;
}

export async function prepareE2eInstallation(root: string, unavailable = false): Promise<string> {
  // Preserve the host's visual font coverage only for desktop recipes, not every data-only ODB read.
  const runtime = await runtimeForTest(join(root, 'configuration'), 'desktop');
  const copies = join(root, 'installed'); mkdirSync(copies);
  const overrides = new Map<string, string>();
  for (const slot of ODB_RUNTIME_SLOTS) {
    // /system-libs is a sandbox alias; the real installation keeps native libraries in /usr/lib.
    const target = slot.slot === 'pythonExecutable' ? '/usr/bin/python3.13' : slot.target.startsWith('/system-libs/') ? '/usr/lib/x86_64-linux-gnu/' + slot.target.slice('/system-libs/'.length) : slot.target;
    if (['passwd', 'group', 'nsswitch', 'hosts', 'resolv'].includes(slot.slot)) continue;
    const mount = runtime.mounts.find((m) => m.slot === slot.slot)!;
    const copied = join(copies, slot.slot.replaceAll('/', '_').replaceAll(':', '_'));
    cpSync(mount.sourceRealPath, copied, { recursive: slot.kind === 'directory', dereference: false, verbatimSymlinks: true });
    overrides.set(target, copied);
  }
  // The profile checks root/current ownership. Copies deliberately belong to this synthetic user namespace.
  const bwrap = join(copies, 'bwrap'); cpSync('/usr/bin/bwrap', bwrap); overrides.set('/usr/bin/bwrap', bwrap);
  const loader = overrides.get('/lib64/ld-linux-x86-64.so.2')!;
  overrides.delete('/lib64/ld-linux-x86-64.so.2');
  overrides.set('/usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2', loader);
  overrides.set('/usr/lib64/ld-linux-x86-64.so.2', loader);
  const virtual = new Set<string>();
  for (const target of overrides.keys()) for (let parent = dirname(target); parent !== '/'; parent = dirname(parent)) virtual.add(parent);
  const mirror = join(root, 'mirror'); mkdirSync(mirror);
  const emit = (directory: string) => {
    const mirrored = join(mirror, directory); mkdirSync(mirrored, { recursive: true });
    const children = new Set(existsSync(directory) ? readdirSync(directory).map((n) => join(directory, n)) : []);
    for (const target of overrides.keys()) if (dirname(target) === directory) children.add(target);
    for (const target of virtual) if (dirname(target) === directory) children.add(target);
    for (const target of [...children].sort()) {
      if (unavailable && target === '/usr/bin/bwrap') continue;
      const source = overrides.get(target);
      if (source) symlinkSync(source, join(mirror, target));
      else if (virtual.has(target)) emit(target);
      else symlinkSync('/test-host' + target, join(mirror, target));
    }
  };
  const mirrored = new Set(readdirSync('/').map((name) => '/' + name).filter((path) => virtual.has(path)));
  for (const path of mirrored) emit(path);
  const args = installationLauncherArguments({ hostRoot: '/', repository: resolve('.'), mirror, mirrored });
  const realElectron = readFileSync(resolve('node_modules/electron/path.txt'), 'utf8').trim();
  const executable = resolve('node_modules/electron/dist', realElectron);
  const launcher = join(root, 'electron-with-test-installation.py');
  writeFileSync(launcher, '#!/usr/bin/python3\nimport os,sys\nargs=' + JSON.stringify(args) + '\nos.execv("/usr/bin/bwrap", ["/usr/bin/bwrap"] + args + ["--", ' + JSON.stringify(executable) + ', ' + JSON.stringify(resolve('dist/main/main.js')) + '] + sys.argv[1:])\n', { mode: 0o700 });
  return launcher;
}
