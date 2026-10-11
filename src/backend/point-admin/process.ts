/**
 * Processus du point lancé sur ce poste (chantier O, UC-42, lot C6) : démarrage de l'entrée empaquetée
 * (`dist/point/point.js`, `launcher.ts`), attente de `LISTENING <port>`, arrêt propre par l'entrée standard, arrêt forcé
 * après délai. Sous Electron, le même exécutable sert d'interpréteur (`ELECTRON_RUN_AS_NODE=1`) : aucun Node à
 * installer. Environnement réduit : le jeton d'amorçage n'est transmis qu'au processus du point.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { appIsPackaged } from '../app/packaged';

export interface PointLaunch {
  entry: string;
  dataDir: string;
  bootstrapToken: string;
  host: string;
  port: number;
  /** Archive de l'espace d'équipe (premier démarrage seulement). */
  archive?: string;
  certificatePath?: string;
  keyPath?: string;
  /** Délai d'attente de l'écoute (ms). */
  timeoutMs?: number;
}

export type PointExit = { code: number | null; signal: string | null; message: string | null };

/** Chemin de l'entrée du point : `POS_POINT_ENTRY` (ignorée dans l'application installée, SEC-A-2), sinon `../point/point.js` à côté du bundle principal. */
export function defaultPointEntry(): string | null {
  const fromEnv = appIsPackaged() ? undefined : process.env.POS_POINT_ENTRY;
  if (fromEnv) return fromEnv;
  const here = typeof __dirname === 'string' ? __dirname : null;
  if (!here) return null;
  const candidate = join(here, '..', 'point', 'point.js');
  return existsSync(candidate) ? candidate : null;
}

/** Dernière ligne lisible de la sortie d'erreur (message du point), bornée. */
function lastLine(text: string): string | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const l = lines.at(-1);
  return l ? l.slice(0, 500) : null;
}

export class LocalPointProcess {
  private child: ChildProcess | null = null;
  private stderr = '';
  private exited: PointExit | null = null;
  private readonly exitWaiters: ((e: PointExit) => void)[] = [];
  port: number | null = null;
  /** Appelé à une sortie non demandée (arrêt inattendu). */
  onUnexpectedExit: ((e: PointExit) => void) | null = null;
  private stopping = false;

  get running(): boolean {
    return !!this.child && !this.exited;
  }

  get pid(): number | null {
    return this.child?.pid ?? null;
  }

  /** Démarre et attend l'écoute ; rejette avec le message du point si celui-ci s'arrête avant. */
  start(opts: PointLaunch): Promise<number> {
    const env: NodeJS.ProcessEnv = {
      PATH: process.env.PATH ?? '',
      POS_SYNC_TOKEN: opts.bootstrapToken,
      POS_SYNC_HOST: opts.host,
      POS_SYNC_PORT: String(opts.port),
      POS_SYNC_DATA: opts.dataDir,
      POS_POINT_PARENT: '1',
    };
    // Windows : variables système nécessaires au démarrage d'un processus (non vérifié sous Windows).
    for (const k of ['SystemRoot', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'LANG']) if (process.env[k]) env[k] = process.env[k];
    if (opts.archive) env.POS_SYNC_ARCHIVE = opts.archive;
    if (opts.certificatePath && opts.keyPath) {
      env.POS_SYNC_TLS_CERT = opts.certificatePath;
      env.POS_SYNC_TLS_KEY = opts.keyPath;
    }
    if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1';
    // Avertissement « expérimental » de `node:sqlite` retiré : la sortie d'erreur ne porte que les messages du point.
    const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', opts.entry], { env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    this.child = child;
    return new Promise<number>((resolve, reject) => {
      let out = '';
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        void this.stop().then(() => reject(new Error('Le point n’a pas démarré dans le délai prévu.')));
      }, opts.timeoutMs ?? 60_000);
      child.stdout!.setEncoding('utf8');
      child.stdout!.on('data', (d: string) => {
        out += d;
        const m = /LISTENING (\d+)/.exec(out);
        if (m && !settled) {
          settled = true;
          clearTimeout(timer);
          this.port = Number(m[1]);
          resolve(this.port);
        }
        if (out.length > 4096) out = out.slice(-256);
      });
      child.stderr!.setEncoding('utf8');
      child.stderr!.on('data', (d: string) => {
        this.stderr = (this.stderr + d).slice(-4096);
      });
      child.stdin!.on('error', () => undefined);
      child.on('error', (e) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Lancement du point impossible (${(e as NodeJS.ErrnoException).code ?? 'erreur'}).`));
      });
      child.on('exit', (code, signal) => {
        // Seul le code 2 porte un message du point destiné à la personne (configuration refusée, K) ; tout autre arrêt
        // (exception non interceptée : dernière ligne « Node.js v… ») reçoit un message générique (MC12-O-5).
        const e: PointExit = { code, signal, message: code === 2 ? lastLine(this.stderr) : null };
        this.exited = e;
        for (const w of this.exitWaiters.splice(0)) w(e);
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(e.message ?? `erreur interne du point ou installation incomplète (code ${code ?? signal ?? '?'}).`));
        } else if (!this.stopping) {
          this.onUnexpectedExit?.(e);
        }
      });
    });
  }

  private waitExit(): Promise<PointExit> {
    if (this.exited || !this.child) return Promise.resolve(this.exited ?? { code: null, signal: null, message: null });
    return new Promise((r) => this.exitWaiters.push(r));
  }

  /** Arrêt propre (`STOP` puis fermeture de l'entrée standard), forcé après `graceMs`. */
  async stop(graceMs = 10_000): Promise<PointExit> {
    const child = this.child;
    if (!child || this.exited) return this.exited ?? { code: null, signal: null, message: null };
    this.stopping = true;
    try {
      child.stdin!.write('STOP\n');
      child.stdin!.end();
    } catch {
      // Entrée déjà fermée.
    }
    const forced = setTimeout(() => child.kill('SIGKILL'), graceMs);
    const e = await this.waitExit();
    clearTimeout(forced);
    return e;
  }
}
