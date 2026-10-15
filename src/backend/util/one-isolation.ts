/**
 * Profil Linux du lecteur ONE (revue du 2026-10-14, zone 4 ; décision 11A du propriétaire, 2026-10-15) : même modèle de
 * confinement que le lecteur ODB (`odb-isolation.ts`). Bubblewrap sépare utilisateur, réseau, processus, IPC et nom
 * d'hôte, retire toute capacité et interdit de nouveaux espaces de noms ; la racine est un tmpfs remonté en lecture
 * seule où ne figurent que la copie privée du lecteur, le chargeur ELF et les deux bibliothèques qu'il lie — ni `/proc`,
 * ni `/dev`, ni `/tmp` (le lecteur n'en a pas l'usage, vérifié sur le binaire réel). Environnement vidé. Le lecteur ne lit que son entrée standard et n'écrit que
 * sur ses sorties : aucun fichier, aucun réseau. Les destinations sont fixes, jamais tirées du document.
 *
 * Plan pur (aucune E/S) d'un côté, localisation des fichiers du système de l'autre ; seul `runExternal` lance, borne et
 * arrête. Aucun repli sans confinement : sans Bubblewrap utilisable, le lecteur est indisponible (comme ODB).
 */
import { lstatSync, realpathSync } from 'node:fs';
import { join, posix } from 'node:path';
import { PosError } from '../../core/contracts/errors';
import type { ExternalProcessOptions } from './external-process';

/** Chemin fixe du programme Bubblewrap, jamais pris dans le `PATH` (comme ODB). */
export const ONE_BWRAP_PATH = '/usr/bin/bwrap';
/** Chargeur imposé par l'ABI x86-64 (en-tête `PT_INTERP` du lecteur). */
export const ONE_ELF_LOADER = '/lib64/ld-linux-x86-64.so.2';
/** Bibliothèques liées par le lecteur (`DT_NEEDED` de `x86_64-unknown-linux-gnu`, hors chargeur). */
export const ONE_SANDBOX_LIBRARIES = Object.freeze(['libc.so.6', 'libgcc_s.so.1'] as const);
/** Répertoires du système consultés, dans cet ordre (Debian/Ubuntu multiarch, puis Fedora/openSUSE). */
const LIBRARY_DIRECTORIES = Object.freeze(['/lib/x86_64-linux-gnu', '/usr/lib/x86_64-linux-gnu', '/lib64', '/usr/lib64']);
const SANDBOX_EXECUTABLE = '/one/project-os-one';
const SANDBOX_LIBRARY_DIRECTORY = '/one/lib';

export interface OneSandboxRuntime {
  readonly bwrapPath: string;
  readonly loaderRealPath: string;
  readonly libraries: readonly { readonly name: (typeof ONE_SANDBOX_LIBRARIES)[number]; readonly sourceRealPath: string }[];
}
export type OneSandboxMode = '--capabilities' | '--read-section';
export interface OneSandboxBounds {
  timeoutMs: number;
  maxStdoutBytes: number;
  maxStderrBytes: number;
  stdinBytes?: Uint8Array;
  maxStdinBytes?: number;
}

/** Fichier du système : chemin réel, fichier ordinaire, propriété de root, non modifiable par un autre compte. */
function systemFile(path: string, executable: boolean): string | null {
  let real: string;
  try {
    real = realpathSync(path);
  } catch {
    return null;
  }
  const st = lstatSync(real);
  if (!st.isFile() || st.uid !== 0 || (st.mode & 0o022) !== 0) return null;
  if (executable && (st.mode & 0o111) === 0) return null;
  return real;
}

/**
 * Fichiers du système nécessaires au confinement ; `null` si l'un manque ou n'est pas digne de confiance (programme ou
 * bibliothèque modifiable par un autre compte que root). La capacité réelle (espaces de noms autorisés par le noyau,
 * options reconnues par cette version de Bubblewrap) est éprouvée par la sonde du lecteur, lancée confinée.
 */
export function locateOneSandbox(): OneSandboxRuntime | null {
  const found = inspectOneSandbox();
  return 'runtime' in found ? found.runtime : null;
}

/** Élément du système manquant ou non digne de confiance : nommé dans le message rendu (revue indépendante du 2026-10-15). */
export type OneSandboxMissing = 'bwrap' | 'loader' | (typeof ONE_SANDBOX_LIBRARIES)[number];

export function inspectOneSandbox(): { runtime: OneSandboxRuntime } | { missing: OneSandboxMissing } {
  if (!systemFile(ONE_BWRAP_PATH, true)) return { missing: 'bwrap' };
  const loaderRealPath = systemFile(ONE_ELF_LOADER, true);
  if (!loaderRealPath) return { missing: 'loader' };
  const libraries: { name: (typeof ONE_SANDBOX_LIBRARIES)[number]; sourceRealPath: string }[] = [];
  for (const name of ONE_SANDBOX_LIBRARIES) {
    const found = LIBRARY_DIRECTORIES.map((directory) => systemFile(join(directory, name), false)).find((p): p is string => p !== null);
    if (!found) return { missing: name };
    libraries.push({ name, sourceRealPath: found });
  }
  return { runtime: { bwrapPath: ONE_BWRAP_PATH, loaderRealPath, libraries } };
}

/** Message d'indisponibilité selon l'élément manquant ; `null` (inconnu) : message général. */
export function oneSandboxMissingMessage(missing: OneSandboxMissing | null): string {
  const tail = 'Aucun import n’est effectué.';
  if (missing === 'bwrap' || missing === null) return `Le lecteur OneNote ne s’exécute que confiné : Bubblewrap (/usr/bin/bwrap, paquet « bubblewrap ») est absent de ce poste ou n’appartient pas au système (root, non modifiable par un autre compte). Installez-le puis réessayez. ${tail}`;
  const what = missing === 'loader' ? `le chargeur ${ONE_ELF_LOADER}` : `la bibliothèque ${missing}`;
  return `Le lecteur OneNote ne s’exécute que confiné : ${what} est introuvable dans ${missing === 'loader' ? 'le système' : LIBRARY_DIRECTORIES.join(', ')}, ou n’appartient pas à root, ou est modifiable par un autre compte. ${tail}`;
}

function refuse(): never {
  throw new PosError('UNSUPPORTED', 'Le profil de confinement du lecteur OneNote est incohérent.', { reason: 'SANDBOX_UNAVAILABLE' });
}
function absolute(value: unknown): string {
  if (typeof value !== 'string' || value.length > 4096 || !posix.isAbsolute(value) || value.endsWith('/') || posix.normalize(value) !== value || /[\x00-\x1f\x7f\\]/.test(value)) refuse();
  return value;
}

/** Ligne de commande confinée d'un appel du lecteur ; `executablePath` est la copie privée 0500 vérifiée par empreinte. */
export function buildOneIsolationPlan(runtime: OneSandboxRuntime, executablePath: string, mode: OneSandboxMode, bounds: OneSandboxBounds): ExternalProcessOptions {
  if (mode !== '--capabilities' && mode !== '--read-section') refuse();
  if (runtime.libraries.length !== ONE_SANDBOX_LIBRARIES.length || runtime.libraries.some((l, i) => l.name !== ONE_SANDBOX_LIBRARIES[i])) refuse();
  const args: string[] = [
    '--unshare-user', '--unshare-net', '--unshare-pid', '--unshare-ipc', '--unshare-uts',
    '--die-with-parent', '--new-session', '--cap-drop', 'ALL', '--disable-userns',
    '--tmpfs', '/',
    '--ro-bind', absolute(runtime.loaderRealPath), ONE_ELF_LOADER,
  ];
  for (const library of runtime.libraries) args.push('--ro-bind', absolute(library.sourceRealPath), `${SANDBOX_LIBRARY_DIRECTORY}/${library.name}`);
  args.push(
    '--ro-bind', absolute(executablePath), SANDBOX_EXECUTABLE,
    '--remount-ro', '/', '--clearenv',
    '--setenv', 'LANG', 'C.UTF-8', '--setenv', 'LC_ALL', 'C.UTF-8', '--setenv', 'LD_LIBRARY_PATH', SANDBOX_LIBRARY_DIRECTORY,
    '--chdir', '/', '--', SANDBOX_EXECUTABLE, mode,
  );
  return {
    executable: absolute(runtime.bwrapPath), args, env: {},
    timeoutMs: bounds.timeoutMs, maxStdoutBytes: bounds.maxStdoutBytes, maxStderrBytes: bounds.maxStderrBytes,
    ...(bounds.stdinBytes ? { stdinBytes: bounds.stdinBytes, maxStdinBytes: bounds.maxStdinBytes } : {}),
  };
}

/**
 * Refus de Bubblewrap lui-même (espaces de noms interdits, option inconnue) : distingué d'un échec du lecteur. Un
 * échec du lancement du lecteur dans le confinement (`bwrap: execvp …`, par exemple dossier temporaire monté
 * `noexec`) n'en est pas un : voir `isSandboxExecFailure` (revue indépendante du 2026-10-15).
 */
export function isSandboxSetupFailure(code: number | null, stderr: string): boolean {
  return code !== 0 && code !== 2 && /^bwrap: (?!execvp )/m.test(stderr) && !isSandboxExecFailure(code, stderr);
}

/** Lecteur impossible à lancer dans le confinement (`bwrap: execvp …`). */
export function isSandboxExecFailure(code: number | null, stderr: string): boolean {
  return code !== 0 && code !== 2 && /^bwrap: execvp /m.test(stderr);
}
