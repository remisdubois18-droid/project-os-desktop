/** Lanceur commun des composants locaux facultatifs ; aucun interpréteur hors .cmd/.bat explicite. */
import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { StringDecoder } from 'node:string_decoder';
import { win32 } from 'node:path';

export interface ExternalProcessPort {
  platform: NodeJS.Platform;
  env: NodeJS.ProcessEnv;
  spawn: typeof spawn;
}
export interface ExternalProcessOptions {
  executable: string;
  args: readonly string[];
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs: number;
  maxStdoutBytes: number;
  maxStderrBytes: number;
  /** Entrée binaire privée ; la borne est obligatoire lorsqu’une entrée est fournie. */
  stdinBytes?: Uint8Array;
  maxStdinBytes?: number;
  /** false seulement pour la compatibilité des anciens diagnostics LibreOffice bornés. */
  stopOnOutputLimit?: boolean;
  /** Arrêt demandé par la personne (D-582) : l'arbre du programme est arrêté, résultat marqué `cancelled`. */
  signal?: AbortSignal | undefined;
}
export interface ExternalProcessResult {
  /** Une fermeture prématurée du pipe n’est jamais une erreur non gérée du parent. */
  stdinFailed?: boolean;
  code: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  outputExceeded: boolean;
  /** Vrai seulement si `signal` a arrêté le programme. */
  cancelled?: boolean;
}

/**
 * Programme du système Windows par son chemin absolu (jamais le `PATH`) ; `systemRoot` toujours fourni (aucune valeur
 * par défaut lue dans le processus, MC35-L-1).
 */
function system32(name: string, systemRoot: string | undefined): string {
  return win32.join(systemRoot ?? 'C:\\Windows', 'System32', name);
}

/** Métacaractères de `cmd.exe`, échappés par `^`. */
const CMD_META = /([()\][%!^"`<>&|;, *?])/g;

/**
 * Ligne passée à `cmd.exe /d /s /c` pour un lanceur `.cmd` ou `.bat` (voir `spawnPlan`). Chaque argument est mis entre
 * guillemets selon les règles de Windows (barres obliques inverses doublées devant un guillemet et en fin d'argument ;
 * parcours linéaire, sans expression à retour arrière, MC33-L-5 : les expressions de `cross-spawn` 7.0.6 qui l'évitent
 * comptent mal deux barres ou plus, essai du 2026-10-02), puis tous les métacaractères sont
 * échappés deux fois : une pour `cmd.exe /c`, une pour la reprise des arguments par `%*` dans le lanceur ; aucun
 * argument n'est donc interprété (`%VAR%`, `!VAR!`, `&`, `|`…). Ce double échappement suppose un lanceur **qui reprend
 * `%*`** (comme le faux convertisseur des essais) : un lanceur qui lirait `%1` directement recevrait des `^` littéraux
 * et la conversion échouerait, sans rien interpréter (MC33-L-4). Même méthode que `cross-spawn` (MIT), réécrite ici
 * sans dépendance ; non vérifié sous Windows (recette, section F du prompt).
 */
export function batchCommandLine(file: string, args: readonly string[]): string {
  const windowsQuoted = (a: string) => {
    let out = '"';
    let slashes = 0;
    for (const c of a) {
      if (c === '\\') slashes++;
      else {
        out += c === '"' ? `${'\\'.repeat(2 * slashes + 1)}"` : `${'\\'.repeat(slashes)}${c}`;
        slashes = 0;
      }
    }
    return `${out}${'\\'.repeat(2 * slashes)}"`;
  };
  const quoted = (a: string) => windowsQuoted(a).replace(CMD_META, '^$1').replace(CMD_META, '^$1');
  return `"${[file.replace(CMD_META, '^$1'), ...args.map(quoted)].join(' ')}"`;
}

/** Programme, arguments et options du lancement du convertisseur (fonction pure, MC33-L-1). */
export interface SpawnPlan {
  file: string;
  args: string[];
  options: { windowsHide: true; detached: boolean; windowsVerbatimArguments: boolean };
}

/**
 * Plan de lancement, pour une plateforme et un environnement fournis explicitement (jamais lus ici dans le processus,
 * MC35-L-1 : le résultat ne dépend que des arguments ; en production, `converterProcess` fournit ceux du processus). Cas général : le convertisseur lui-même, sans interpréteur (`detached` hors Windows, pour arrêter
 * tout le groupe de processus au délai).
 *
 * **Lanceur `.cmd` ou `.bat` sous Windows** (LIV-20261002-1400-L ; portée fixée par la coordination, MC33-L-3, R-42) :
 * Node refuse de lancer un tel fichier sans interpréteur (`spawn` : `EINVAL`, correctif CVE-2024-27980) ; il est donc
 * lancé par `%SystemRoot%\System32\cmd.exe /d /s /c "<ligne>"` (chemin absolu, jamais le `PATH`), la ligne étant
 * passée telle quelle (`windowsVerbatimArguments` : sans lui, Node remettrait des guillemets autour de la ligne déjà
 * échappée). Portée : seulement un chemin **désigné explicitement** par `PROJECT_OS_CONVERTER` (la recherche
 * automatique, `locateConverter`, ne retient que `soffice.exe` et `soffice.com`, jamais un `.cmd` ni un `.bat`) ; il
 * sert au faux convertisseur des essais sur l'application installée (`tests/e2e/documents-pdf.spec.ts`). Seuls des
 * chemins du poste atteignent `cmd.exe` (dossier temporaire, profil jetable, sortie, extension), jamais un nom de
 * document : l'entrée est copiée en `source<ext>`. Voir `docs/formats/CONVERTISSEUR.md`.
 */
export function spawnPlan(exe: string, args: readonly string[], platform: NodeJS.Platform, env: NodeJS.ProcessEnv): SpawnPlan {
  if (platform === 'win32' && /\.(?:cmd|bat)$/i.test(exe)) {
    return { file: system32('cmd.exe', env['SystemRoot']), args: ['/d', '/s', '/c', batchCommandLine(exe, args)], options: { windowsHide: true, detached: false, windowsVerbatimArguments: true } };
  }
  return { file: exe, args: [...args], options: { windowsHide: true, detached: platform !== 'win32', windowsVerbatimArguments: false } };
}

/**
 * Lance un programme et arrête son arbre au délai ou au dépassement des sorties.
 *
 * `env` explicite : hors Windows, le fils reçoit exactement ces variables. **Sous Windows, `env: {}` n'est pas un
 * environnement vide** : libuv (`src/win/process.c`, `make_program_env`, lu dans la version 1.52.1) y ajoute, pour
 * chacune de ces onze variables absente de l'environnement fourni, la valeur du parent : PATH, TEMP, USERPROFILE,
 * USERNAME, USERDOMAIN, HOMEDRIVE, HOMEPATH, LOGONSERVER, SYSTEMDRIVE, SYSTEMROOT, WINDIR. Établi par la lecture de ce
 * code et par l'échec de l'essai sous windows-2022 (2026-10-15 : sortie du fils, qui imprimait notamment son `PATH`,
 * tronquée à 1 024 octets) ; la liste exacte reçue par un fils n'a pas été relevée sous Windows. Node n'offre
 * pas d'option pour l'empêcher. D'après le même code (comparaison par nom, sans casse ni valeur), une variable fournie
 * avec une valeur vide (`PATH: ''`) n'est pas recopiée — non essayé, et cela changerait le comportement du fils
 * (winsock échoue sans SYSTEMROOT et certaines API lisent TEMP, d'après le commentaire de libuv) : à ne faire que sur
 * décision et après essai sous Windows. Le confinement d'un
 * fils ne doit donc pas reposer sur l'absence de ces variables.
 */
export function runExternal(
  options: ExternalProcessOptions,
  port: ExternalProcessPort = { platform: process.platform, env: process.env, spawn },
): Promise<ExternalProcessResult> {
  const { executable, args, timeoutMs, maxStdoutBytes, maxStderrBytes } = options;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 ||
      !Number.isSafeInteger(maxStdoutBytes) || maxStdoutBytes < 0 ||
      !Number.isSafeInteger(maxStderrBytes) || maxStderrBytes < 0) {
    throw new RangeError('Bornes invalides pour le composant externe.');
  }
  if (options.stdinBytes !== undefined &&
      (!(options.stdinBytes instanceof Uint8Array) || !Number.isSafeInteger(options.maxStdinBytes) ||
       options.maxStdinBytes! < 0 || options.stdinBytes.byteLength > options.maxStdinBytes!)) {
    throw new RangeError('Entrée invalide ou trop grande pour le composant externe.');
  }
  // Une mutation du Buffer du demandeur après le lancement ne change pas les octets envoyés.
  const input = options.stdinBytes === undefined ? undefined : Buffer.from(options.stdinBytes);
  return new Promise((resolve) => {
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let timedOut = false;
    let outputExceeded = false;
    let stdinFailed = false;
    let cancelled = false;
    let child: ChildProcessByStdio<Writable | null, Readable, Readable>;
    const result = (code: number | null, error = ''): ExternalProcessResult => ({
      code, stdout: new StringDecoder('utf8').write(Buffer.concat(stdout)),
      stderr: new StringDecoder('utf8').write(Buffer.concat([...stderr, Buffer.from(error)]).subarray(0, maxStderrBytes)),
      timedOut, outputExceeded,
      ...(stdinFailed ? { stdinFailed: true } : {}),
      ...(cancelled ? { cancelled: true } : {}),
    });
    if (options.signal?.aborted) {
      cancelled = true;
      resolve(result(null));
      return;
    }
    try {
      const plan = spawnPlan(executable, args, port.platform, options.env ?? port.env);
      child = port.spawn(plan.file, plan.args, {
        ...plan.options, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
        ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
        ...(options.env === undefined ? {} : { env: options.env }),
      }) as ChildProcessByStdio<Writable | null, Readable, Readable>;
    } catch (e) {
      resolve(result(null, e instanceof Error ? e.message : String(e)));
      return;
    }
    const kill = () => {
      try {
        if (port.platform === 'win32' && child.pid) {
          port.spawn(system32('taskkill.exe', (options.env ?? port.env)['SystemRoot']), ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
            .on('error', () => child.kill('SIGKILL'));
        } else if (child.pid) process.kill(-child.pid, 'SIGKILL');
        else child.kill('SIGKILL');
      } catch { /* déjà terminé */ }
    };
    const timer = setTimeout(() => { timedOut = true; kill(); }, timeoutMs);
    const stop = () => { cancelled = true; kill(); };
    options.signal?.addEventListener('abort', stop, { once: true });
    const settled = () => { clearTimeout(timer); options.signal?.removeEventListener('abort', stop); };
    const capture = (data: Buffer | string, target: Buffer[], used: number, max: number): number => {
      const bytes = Buffer.isBuffer(data) ? data : Buffer.from(data);
      const left = Math.max(0, max - used);
      if (left) target.push(Buffer.from(bytes.subarray(0, left)));
      if (bytes.length > left) {
        const first = !outputExceeded;
        outputExceeded = true;
        if (first && options.stopOnOutputLimit !== false) kill();
      }
      return Math.min(max, used + bytes.length);
    };
    child.stdout.on('data', (d: Buffer) => { stdoutBytes = capture(d, stdout, stdoutBytes, maxStdoutBytes); });
    child.stderr.on('data', (d: Buffer) => { stderrBytes = capture(d, stderr, stderrBytes, maxStderrBytes); });
    child.on('error', (e) => { settled(); resolve(result(null, e.message)); });
    child.on('close', (code) => { settled(); resolve(result(code)); });
    if (input !== undefined) {
      if (!child.stdin) {
        stdinFailed = true;
        kill();
      } else {
        child.stdin.on('error', () => { stdinFailed = true; });
        child.stdin.end(input);
      }
    }
  });
}
