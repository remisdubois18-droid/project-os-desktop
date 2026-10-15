/**
 * Profil Bubblewrap du lecteur ONE (revue du 2026-10-14, zone 4 ; décision 11A du propriétaire, 2026-10-15).
 * Plan pur vérifié partout ; confinement réel éprouvé là où Bubblewrap est installé, avec des témoins du système
 * (`cat`, `tee`, liés à la seule libc) montés à la place du lecteur : le profil est le même, seul le dernier argument
 * change. Aucun appel au réseau ; les fichiers témoins sont fictifs et créés dans un dossier temporaire.
 */
import { chmodSync, copyFileSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runExternal } from '../../src/backend/util/external-process';
import { buildOneIsolationPlan, isSandboxExecFailure, isSandboxSetupFailure, locateOneSandbox, ONE_SANDBOX_LIBRARIES, oneSandboxMissingMessage, type OneSandboxRuntime } from '../../src/backend/util/one-isolation';

const bounds = { timeoutMs: 5_000, maxStdoutBytes: 64 * 1024, maxStderrBytes: 16 * 1024 };
const runtime: OneSandboxRuntime = {
  bwrapPath: '/usr/bin/bwrap', loaderRealPath: '/usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2',
  libraries: ONE_SANDBOX_LIBRARIES.map((name) => ({ name, sourceRealPath: `/usr/lib/x86_64-linux-gnu/${name}` })),
};

describe('profil ONE : plan pur', () => {
  it('Bubblewrap seul exécuté, espaces de noms séparés, aucune capacité, racine en lecture seule, environnement vidé', () => {
    const plan = buildOneIsolationPlan(runtime, '/tmp/project-os-one-x/project-os-one', '--capabilities', bounds);
    expect(plan.executable).toBe('/usr/bin/bwrap');
    expect(plan.env).toEqual({});
    for (const flag of ['--unshare-user', '--unshare-net', '--unshare-pid', '--unshare-ipc', '--unshare-uts', '--die-with-parent', '--new-session', '--disable-userns', '--clearenv']) expect(plan.args).toContain(flag);
    expect(plan.args.join(' ')).toContain('--cap-drop ALL');
    expect(plan.args.join(' ')).toContain('--tmpfs / ');
    expect(plan.args.join(' ')).toContain('--remount-ro / ');
    // Seuls des montages en lecture seule, à des destinations fixes ; ni /proc, ni /dev, ni dossier de l'utilisateur.
    // Ligne de commande entière figée (revue indépendante du 2026-10-15) : aucune option ni aucun montage ajouté en silence.
    expect(plan.args).toEqual([
      '--unshare-user', '--unshare-net', '--unshare-pid', '--unshare-ipc', '--unshare-uts',
      '--die-with-parent', '--new-session', '--cap-drop', 'ALL', '--disable-userns',
      '--tmpfs', '/',
      '--ro-bind', '/usr/lib/x86_64-linux-gnu/ld-linux-x86-64.so.2', '/lib64/ld-linux-x86-64.so.2',
      '--ro-bind', '/usr/lib/x86_64-linux-gnu/libc.so.6', '/one/lib/libc.so.6',
      '--ro-bind', '/usr/lib/x86_64-linux-gnu/libgcc_s.so.1', '/one/lib/libgcc_s.so.1',
      '--ro-bind', '/tmp/project-os-one-x/project-os-one', '/one/project-os-one',
      '--remount-ro', '/', '--clearenv',
      '--setenv', 'LANG', 'C.UTF-8', '--setenv', 'LC_ALL', 'C.UTF-8', '--setenv', 'LD_LIBRARY_PATH', '/one/lib',
      '--chdir', '/', '--', '/one/project-os-one', '--capabilities',
    ]);
    const binds = plan.args.flatMap((a, i) => (a === '--ro-bind' ? [[plan.args[i + 1], plan.args[i + 2]]] : []));
    expect(binds.map(([, target]) => target)).toEqual(['/lib64/ld-linux-x86-64.so.2', '/one/lib/libc.so.6', '/one/lib/libgcc_s.so.1', '/one/project-os-one']);
    for (const forbidden of ['--bind', '--dev-bind', '--proc', '--dev', '--share-net']) expect(plan.args).not.toContain(forbidden);
    expect(plan.args.slice(-3)).toEqual(['--', '/one/project-os-one', '--capabilities']);
    expect(plan.stdinBytes).toBeUndefined();
  });

  it('entrée standard bornée transmise ; mode, chemins et bibliothèques hors profil refusés', () => {
    const bytes = Buffer.from('octets');
    expect(buildOneIsolationPlan(runtime, '/tmp/a/project-os-one', '--read-section', { ...bounds, stdinBytes: bytes, maxStdinBytes: 16 })).toMatchObject({ stdinBytes: bytes, maxStdinBytes: 16 });
    expect(() => buildOneIsolationPlan(runtime, '/tmp/a/project-os-one', '--autre' as never, bounds)).toThrow(/incohérent/);
    for (const bad of ['relatif/project-os-one', '/tmp/a/../b', '/tmp/a/', '/tmp/a\nb']) expect(() => buildOneIsolationPlan(runtime, bad, '--capabilities', bounds)).toThrow(/incohérent/);
    expect(() => buildOneIsolationPlan({ ...runtime, libraries: runtime.libraries.slice(0, 1) }, '/tmp/a/x', '--capabilities', bounds)).toThrow(/incohérent/);
    expect(() => buildOneIsolationPlan({ ...runtime, bwrapPath: 'bwrap' }, '/tmp/a/x', '--capabilities', bounds)).toThrow(/incohérent/);
  });

  it('refus de Bubblewrap distingué des sorties du lecteur (0 succès, 2 refus de lecture)', () => {
    expect(isSandboxSetupFailure(1, 'bwrap: setting up uid map: Permission denied\n')).toBe(true);
    expect(isSandboxSetupFailure(1, 'bwrap: Unknown option --disable-userns\n')).toBe(true);
    expect(isSandboxSetupFailure(2, 'bwrap: x')).toBe(false);
    expect(isSandboxSetupFailure(0, '')).toBe(false);
    expect(isSandboxSetupFailure(1, 'erreur du lecteur')).toBe(false);
    expect(isSandboxSetupFailure(null, '')).toBe(false);
    // Lecteur impossible à lancer dans le confinement (dossier temporaire « noexec ») : pas un refus des espaces de noms.
    expect(isSandboxSetupFailure(1, 'bwrap: execvp /one/project-os-one: Permission denied\n')).toBe(false);
    expect(isSandboxExecFailure(1, 'bwrap: execvp /one/project-os-one: Permission denied\n')).toBe(true);
    expect(isSandboxExecFailure(1, 'bwrap: setting up uid map: Permission denied\n')).toBe(false);
  });

  it('message d’indisponibilité : l’élément manquant est nommé (Bubblewrap, chargeur ou bibliothèque)', () => {
    expect(oneSandboxMissingMessage('bwrap')).toMatch(/Bubblewrap.*Installez-le/);
    expect(oneSandboxMissingMessage(null)).toMatch(/Bubblewrap/);
    expect(oneSandboxMissingMessage('libgcc_s.so.1')).toMatch(/bibliothèque libgcc_s\.so\.1 est introuvable dans \/lib\/x86_64-linux-gnu/);
    expect(oneSandboxMissingMessage('libgcc_s.so.1')).not.toMatch(/Installez-le/);
    expect(oneSandboxMissingMessage('loader')).toMatch(/chargeur \/lib64\/ld-linux-x86-64\.so\.2/);
  });
});

const located = process.platform === 'linux' && process.arch === 'x64' ? locateOneSandbox() : null;
let work: string | undefined;
afterEach(() => {
  if (work) rmSync(work, { recursive: true, force: true });
  work = undefined;
});

/**
 * Témoin du système copié en privé (0500) et monté à la place du lecteur ; `target` remplace le mode. `observe` ajoute
 * au seul témoin un `/proc` propre à son espace de processus, pour lire son réseau et son environnement : il ne change
 * ni l'espace réseau ni le vidage de l'environnement, qui sont ce que l'essai vérifie.
 */
async function inSandbox(tool: 'cat' | 'tee', target: string, options: { stdin?: Buffer; observe?: boolean } = {}) {
  work ??= mkdtempSync(join(tmpdir(), 'one-isolation-'));
  const copy = join(work, tool);
  if (!existsSync(copy)) {
    copyFileSync(`/usr/bin/${tool}`, copy);
    chmodSync(copy, 0o500);
  }
  const plan = buildOneIsolationPlan(located!, copy, '--capabilities', options.stdin ? { ...bounds, stdinBytes: options.stdin, maxStdinBytes: 1024 } : bounds);
  const args = plan.args.slice(0, -1);
  if (options.observe) args.splice(args.indexOf('--remount-ro'), 0, '--proc', '/proc');
  return runExternal({ ...plan, args: [...args, target], cwd: work });
}

describe.skipIf(!located)('profil ONE : confinement réel par Bubblewrap', () => {
  it('un programme lié à la libc démarre confiné et échange par ses flux standard', async () => {
    const r = await inSandbox('cat', '-', { stdin: Buffer.from('octets fictifs par l’entrée standard') });
    expect(r.code, r.stderr).toBe(0);
    expect(r.stdout).toBe('octets fictifs par l’entrée standard');
    expect(isSandboxSetupFailure(r.code, r.stderr)).toBe(false);
  });

  it('aucun fichier de l’hôte visible : un fichier lisible de l’hôte est introuvable dans le confinement', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'one-hote-'));
    try {
      const secret = join(outside, 'secret-fictif.txt');
      writeFileSync(secret, 'contenu fictif hors du confinement');
      const r = await inSandbox('cat', secret);
      expect(r.code).not.toBe(0);
      expect(r.stdout).toBe('');
      expect(r.stderr).toMatch(/No such file or directory/);
      expect(isSandboxSetupFailure(r.code, r.stderr)).toBe(false);
      // « No such file or directory » (et non « Is a directory ») : le chemin n'existe pas dans le confinement.
      for (const host of ['/etc/passwd', '/home', '/root', '/tmp']) {
        const h = await inSandbox('cat', host);
        expect(h.code).not.toBe(0);
        expect(h.stderr).toMatch(/No such file or directory/);
      }
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('aucune écriture : racine en lecture seule, même pour le chemin du lecteur', async () => {
    const r = await inSandbox('tee', '/fichier-temoin', { stdin: Buffer.from('écriture refusée') });
    expect(r.code).not.toBe(0);
    expect(r.stderr).toMatch(/Read-only file system/);
    expect(existsSync('/fichier-temoin')).toBe(false);
    expect((await inSandbox('tee', '/one/project-os-one', { stdin: Buffer.from('x') })).code).not.toBe(0);
  });

  it('environnement vidé : seules les variables du profil, aucune variable de l’hôte (secret, mandataire)', async () => {
    process.env.ONE_ISOLATION_TEMOIN = 'secret-fictif';
    try {
      const r = await inSandbox('cat', '/proc/self/environ', { observe: true });
      expect(r.code, r.stderr).toBe(0);
      // `PWD` est posé par Bubblewrap pour `--chdir /` : il ne dit rien de l'hôte.
    expect(r.stdout.split('\0').filter(Boolean).sort()).toEqual(['LANG=C.UTF-8', 'LC_ALL=C.UTF-8', 'LD_LIBRARY_PATH=/one/lib', 'PWD=/']);
    } finally {
      delete process.env.ONE_ISOLATION_TEMOIN;
    }
  });

  it('aucun réseau : seule l’interface locale existe dans l’espace réseau du lecteur', async () => {
    const r = await inSandbox('cat', '/proc/net/dev', { observe: true });
    expect(r.code, r.stderr).toBe(0);
    const interfaces = r.stdout.split('\n').filter((l) => l.includes(':')).map((l) => l.split(':')[0]!.trim());
    expect(interfaces).toEqual(['lo']);
  });

  it('sans le témoin `/proc`, le profil ne laisse voir ni processus ni noyau', async () => {
    for (const target of ['/proc/self/environ', '/proc/cpuinfo', '/proc/1/cmdline']) expect((await inSandbox('cat', target)).code).not.toBe(0);
  });
});
