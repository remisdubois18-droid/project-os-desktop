/**
 * SEC-01 / CH-79 — aiguillages de développement et environnement des processus (SEC-A-2 = SEC-H-2, SEC-H-5,
 * SEC-H-9). Dans l'application installée, les variables qui désignent du code ou des chemins exécutables sont
 * ignorées, le moteur STT ne replie jamais sur le répertoire courant, et le processus de travail ne reçoit
 * qu'une liste blanche d'environnement, sans `execArgv` hérité. En développement (Electron lancé sur le dépôt,
 * essais unitaires, point servi par un Node du poste), les mêmes variables restent honorées — les essais de
 * bout en bout et les essais d'intégration en dépendent.
 */
import { EventEmitter } from 'node:events';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, fork: vi.fn() };
});
import { fork } from 'node:child_process';

import { appIsPackaged } from '../../src/backend/app/packaged';
import { childProcessHost, registerNodeProcessHost } from '../../src/backend/util/node-process';
import { engineDir, engineReadiness, LocalSttError, runLocalTranscription, workerPath } from '../../src/backend/modules/providers/localEngine';
import { defaultPointEntry } from '../../src/backend/point-admin/process';
import { CONVERTER_ENV, locateConverter } from '../../src/backend/modules/documents/converter';

type Mutable = Omit<NodeJS.Process, 'versions'> & { versions: Record<string, string | undefined>; defaultApp?: boolean; resourcesPath?: string };
const proc = process as unknown as Mutable;
const forkMock = vi.mocked(fork);

const savedEnv: Record<string, string | undefined> = {};
const savedRuntime = { electron: proc.versions.electron, defaultApp: proc.defaultApp, resourcesPath: proc.resourcesPath };
const dirs: string[] = [];

function setEnv(k: string, v: string | undefined): void {
  if (!(k in savedEnv)) savedEnv[k] = proc.env[k];
  if (v === undefined) delete proc.env[k];
  else proc.env[k] = v;
}
function dir(): string {
  const d = mkdtempSync(join(tmpdir(), 'pos-env-'));
  dirs.push(d);
  return d;
}
/** Propriétés posées par Electron seul (`defaultApp`, `resourcesPath`) : retrait pour simuler un autre runtime. */
const del = (key: 'defaultApp' | 'resourcesPath'): void => {
  delete (proc as unknown as Record<string, unknown>)[key];
};
/** Runtime « application installée » : Electron présent, jamais `defaultApp` (comme `app.isPackaged`). */
function simulatePackaged(resourcesPath?: string): void {
  proc.versions.electron = '44.0.0';
  del('defaultApp');
  if (resourcesPath === undefined) del('resourcesPath');
  else proc.resourcesPath = resourcesPath;
}
/** Runtime « développement » : lancement `electron <chemin>` (defaultApp posé par Electron). */
function simulateDev(resourcesPath?: string): void {
  proc.versions.electron = '44.0.0';
  proc.defaultApp = true;
  if (resourcesPath === undefined) del('resourcesPath');
  else proc.resourcesPath = resourcesPath;
}

afterEach(() => {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete proc.env[k];
    else proc.env[k] = v;
    delete savedEnv[k];
  }
  if (savedRuntime.electron === undefined) delete proc.versions.electron;
  else proc.versions.electron = savedRuntime.electron;
  if (savedRuntime.defaultApp === undefined) del('defaultApp');
  else proc.defaultApp = savedRuntime.defaultApp;
  if (savedRuntime.resourcesPath === undefined) del('resourcesPath');
  else proc.resourcesPath = savedRuntime.resourcesPath;
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  forkMock.mockReset();
});

describe('détection « application installée » (même source que app.isPackaged)', () => {
  it('hors Electron : jamais empaqueté (essais, point servi par Node)', () => {
    delete proc.versions.electron;
    expect(appIsPackaged()).toBe(false);
  });
  it('Electron sans defaultApp : empaqueté ; avec defaultApp : développement', () => {
    simulatePackaged();
    expect(appIsPackaged()).toBe(true);
    simulateDev();
    expect(appIsPackaged()).toBe(false);
  });
});

describe('moteur STT : variables ignorées en empaqueté, honorées en développement (SEC-A-2)', () => {
  it('POS_STT_ENGINE_DIR et POS_STT_WORKER ignorées dans l’application installée', () => {
    const res = join(dir(), 'resources');
    const bogus = join(dir(), 'hostile');
    setEnv('POS_STT_ENGINE_DIR', bogus);
    setEnv('POS_STT_WORKER', join(bogus, 'worker.js'));
    simulatePackaged(res);
    expect(engineDir()).toBe(join(res, 'engine'));
    expect(workerPath()).toBe(join(res, 'engine', 'stt-worker.js'));
  });

  it('POS_STT_ENGINE_DIR et POS_STT_WORKER honorées hors empaquetage (essais)', () => {
    const bogus = join(dir(), 'essai');
    setEnv('POS_STT_ENGINE_DIR', bogus);
    setEnv('POS_STT_WORKER', join(bogus, 'worker.js'));
    delete proc.versions.electron;
    expect(engineDir()).toBe(bogus);
    expect(workerPath()).toBe(join(bogus, 'worker.js'));
    simulateDev();
    expect(engineDir()).toBe(bogus);
    expect(workerPath()).toBe(join(bogus, 'worker.js'));
  });
});

describe('moteur STT : jamais de repli sur le répertoire courant en empaqueté (SEC-H-5)', () => {
  it('resources/engine absent : chemin des ressources quand même, pas cwd ; l’état le dit honnêtement', () => {
    const res = join(dir(), 'resources');
    simulatePackaged(res);
    expect(engineDir()).toBe(join(res, 'engine'));
    expect(workerPath()).toBe(join(res, 'engine', 'stt-worker.js'));
    const cwd = process.cwd();
    expect(engineDir().startsWith(cwd)).toBe(false);
    expect(workerPath().startsWith(cwd)).toBe(false);
    const r = engineReadiness();
    expect(r.ok).toBe(false);
    expect(r.detail).toContain(join(res, 'engine'));
  });

  it('resourcesPath indisponible : refus honnête, jamais un fork arbitraire', () => {
    simulatePackaged();
    expect(() => engineDir()).toThrow(LocalSttError);
    const r = engineReadiness();
    expect(r.ok).toBe(false);
  });
});

describe('processus de travail STT : environnement en liste blanche, execArgv vide (SEC-H-9)', () => {
  /** Faux enfant : répond immédiatement au protocole puis sort. */
  function stubChild(): void {
    forkMock.mockImplementation(() => {
      const child = new EventEmitter() as EventEmitter & {
        stdout: EventEmitter;
        stderr: EventEmitter;
        kill: () => boolean;
      };
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.kill = vi.fn(() => true);
      setImmediate(() => {
        child.stdout.emit('data', Buffer.from('{"ok":true,"result":{"text":"x"}}\n'));
        child.emit('exit', 0);
        child.emit('close', 0);
      });
      return child as never;
    });
  }
  /** Options `fork` réellement passées après une transcription (résolue par le faux enfant). */
  async function forkOptions(): Promise<{ env: NodeJS.ProcessEnv; execArgv?: string[] }> {
    await runLocalTranscription({ wavPath: join(dir(), 'a.wav'), language: 'fr', maxSeconds: 1, threads: 1 }, 5_000);
    expect(forkMock).toHaveBeenCalledTimes(1);
    return forkMock.mock.calls[0]![2] as { env: NodeJS.ProcessEnv; execArgv?: string[] };
  }

  it('l’enfant ne voit que la liste blanche + les clés métier ; execArgv vide', async () => {
    stubChild();
    setEnv('POS_STT_WORKER', join(dir(), 'worker.js'));
    setEnv('POS_STUB_DELAY_MS', '5');
    setEnv('SECRET_A_NE_PAS_FUITER', 'valeur');
    setEnv('POS_STT_JOB', 'ne-doit-pas-passer-tel-quel');
    const opts = await forkOptions();
    expect(opts.execArgv).toEqual([]);
    const env = opts.env;
    expect(env).not.toHaveProperty('SECRET_A_NE_PAS_FUITER');
    // Liste blanche : PATH + variables système nécessaires (comme le point) + clés métier + aiguillages d'essai POS_STUB_.
    const system = ['SystemRoot', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'LANG', 'PATH'].filter((k) => process.env[k] !== undefined);
    // SEC-02 : plus d'ELECTRON_RUN_AS_NODE (processus utilitaire d'Electron dans l'application).
    const expected = [...system, 'POS_STT_JOB', 'POS_STUB_DELAY_MS'].sort();
    expect(Object.keys(env).sort()).toEqual(expected);
    const job = JSON.parse(env['POS_STT_JOB']!);
    expect(job.mode).toBe('transcribe');
    expect(env['POS_STT_JOB']).not.toBe('ne-doit-pas-passer-tel-quel');
    expect(env).not.toHaveProperty('ELECTRON_RUN_AS_NODE');
  });

  it('aiguillages du stub transmis hors empaquetage, retirés en empaqueté', async () => {
    stubChild();
    setEnv('POS_STT_WORKER', join(dir(), 'worker.js'));
    setEnv('POS_STUB_CRASH', '1');
    delete proc.versions.electron;
    let env = (await forkOptions()).env;
    expect(env['POS_STUB_CRASH']).toBe('1');
    forkMock.mockClear();
    simulatePackaged(join(dir(), 'resources'));
    // Dans l'application, l'hôte du processus principal (utilityProcess) est installé ; ici, le même `fork` simulé.
    registerNodeProcessHost({
      fork: (m, a, o) => {
        const saved = proc.versions.electron;
        delete proc.versions.electron;
        try {
          return childProcessHost.fork(m, a, o);
        } finally {
          proc.versions.electron = saved;
        }
      },
    });
    try {
      env = (await forkOptions()).env;
    } finally {
      registerNodeProcessHost(null);
    }
    expect(env).not.toHaveProperty('POS_STUB_CRASH');
    expect(env).not.toHaveProperty('POS_STT_WORKER');
    expect(env).not.toHaveProperty('ELECTRON_RUN_AS_NODE');
  });
});

describe('entrée du point : POS_POINT_ENTRY ignorée en empaqueté (SEC-A-2)', () => {
  it('honorée hors empaquetage (essais d’intégration)', () => {
    const fake = join(dir(), 'point.js');
    setEnv('POS_POINT_ENTRY', fake);
    delete proc.versions.electron;
    expect(defaultPointEntry()).toBe(fake);
    simulateDev();
    expect(defaultPointEntry()).toBe(fake);
  });

  it('ignorée dans l’application installée : l’entrée livrée seule est cherchée', () => {
    const fake = join(dir(), 'point.js');
    setEnv('POS_POINT_ENTRY', fake);
    simulatePackaged(join(dir(), 'resources'));
    const found = defaultPointEntry();
    expect(found).not.toBe(fake);
  });
});

describe('convertisseur : PROJECT_OS_CONVERTER ignoré en empaqueté (SEC-A-2)', () => {
  /** Fichier existant qui passe pour un exécutable (F_OK sous Windows ; +x ailleurs). */
  function fakeExe(): string {
    const p = join(dir(), 'faux-convertisseur');
    writeFileSync(p, 'faux');
    if (process.platform !== 'win32') chmodSync(p, 0o755);
    return p;
  }

  it('honorée hors empaquetage : chemin retenu, « none » pris en compte', () => {
    const exe = fakeExe();
    setEnv(CONVERTER_ENV, exe);
    delete proc.versions.electron;
    expect(locateConverter()).toEqual({ path: exe, disabled: false, configured: true });
    setEnv(CONVERTER_ENV, 'none');
    expect(locateConverter()).toEqual({ path: null, disabled: true, configured: true });
  });

  it('ignorée dans l’application installée : ni le chemin ni « none » ne sont lus', () => {
    const exe = fakeExe();
    setEnv(CONVERTER_ENV, exe);
    simulatePackaged(join(dir(), 'resources'));
    const found = locateConverter();
    expect(found.configured).toBe(false);
    expect(found.disabled).toBe(false);
    expect(found.path).not.toBe(exe);
    setEnv(CONVERTER_ENV, 'none');
    expect(locateConverter().disabled).toBe(false);
  });
});
