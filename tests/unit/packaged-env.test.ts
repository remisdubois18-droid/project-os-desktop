/**
 * SEC-01 / CH-79 — aiguillages de développement et environnement des processus (SEC-A-2 = SEC-H-2, SEC-H-5,
 * SEC-H-9). Dans l'application installée, les variables qui désignent du code ou des chemins exécutables sont
 * ignorées, le moteur STT ne replie jamais sur le répertoire courant, et le processus de travail ne reçoit
 * qu'une liste blanche d'environnement, sans `execArgv` hérité. En développement (Electron lancé sur le dépôt,
 * essais unitaires), les mêmes variables restent honorées — les essais de
 * bout en bout et les essais d'intégration en dépendent.
 */
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:child_process', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:child_process')>();
  return { ...real, fork: vi.fn() };
});
import { fork } from 'node:child_process';

import { appIsPackaged } from '../../src/backend/app/packaged';
import { childProcessHost, registerNodeProcessHost } from '../../src/backend/util/node-process';
import { configureStationModels, engineDir, engineReadiness, LocalSttError, pinWorkerForTests, runLocalTranscription, workerPath } from '../../src/backend/modules/providers/localEngine';
import { MODEL_STAMP, stationModelDir } from '../../src/backend/modules/providers/localModel';
import { LOCAL_STT_MODEL_MANIFEST, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { CONVERTER_ENV, locateConverter } from '../../src/backend/modules/documents/converter';
import { locateJava } from '../../src/backend/util/java-runtime';
import { pinShippedFilesForTests } from '../../src/backend/util/shipped-files';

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
    const resources = join(dir(), 'resources');
    simulatePackaged(resources);
    // SAP-09 : en empaqueté, le script du moteur est contrôlé avant lancement ; ici, un script posé et son empreinte épinglée.
    mkdirSync(join(resources, 'engine'), { recursive: true });
    writeFileSync(join(resources, 'engine', 'stt-worker.js'), '// moteur simulé');
    pinWorkerForTests(createHash('sha256').update('// moteur simulé').digest('hex'));
    pinShippedFilesForTests({ folders: { java: ['.'], engine: ['node_modules', 'vad'] }, targets: { [`${process.platform}-${process.arch}`]: { java: null, engine: {} } } });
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
      pinWorkerForTests(null);
      pinShippedFilesForTests(null);
    }
    expect(env).not.toHaveProperty('POS_STUB_CRASH');
    expect(env).not.toHaveProperty('POS_STT_WORKER');
    expect(env).not.toHaveProperty('ELECTRON_RUN_AS_NODE');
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

describe('programmes du poste : ni PATH ni JAVA_HOME dans l’application installée (SEC-N12)', () => {
  /** Dossier contenant un faux exécutable `name` (F_OK sous Windows ; +x ailleurs). */
  function folderWith(name: string, sub = ''): { root: string; bin: string; exe: string } {
    const root = dir();
    const bin = sub ? join(root, sub) : root;
    mkdirSync(bin, { recursive: true });
    const exe = join(bin, name);
    writeFileSync(exe, 'faux');
    if (process.platform !== 'win32') chmodSync(exe, 0o755);
    return { root, bin, exe };
  }
  const soffice = process.platform === 'win32' ? 'soffice.exe' : 'soffice';
  const java = process.platform === 'win32' ? 'java.exe' : 'java';

  it('LibreOffice : un « soffice » du PATH est retenu en développement, jamais dans l’application installée', () => {
    const { bin, exe } = folderWith(soffice);
    setEnv(CONVERTER_ENV, undefined);
    // LibreOffice installé avec Project OS (retenu avant le PATH) : absent de ce profil d'essai, même sur un poste qui l'a
    // (recette Windows du 18/12/2026).
    setEnv('LOCALAPPDATA', dir());
    setEnv('PATH', bin);
    delete proc.versions.electron;
    expect(locateConverter().path).toBe(exe);
    simulatePackaged(join(dir(), 'resources'));
    expect(locateConverter().path).not.toBe(exe);
  });

  it('LibreOffice : un dossier relatif du PATH n’est jamais consulté, même en développement', () => {
    const { bin, exe } = folderWith(soffice);
    setEnv(CONVERTER_ENV, undefined);
    const cwd = process.cwd();
    process.chdir(bin);
    try {
      setEnv('PATH', ['.', 'relatif'].join(delimiter));
      delete proc.versions.electron;
      expect(locateConverter().path).not.toBe(join('.', soffice));
      expect(locateConverter().path).not.toBe(exe);
    } finally {
      process.chdir(cwd);
    }
  });

  it('Java : JAVA_HOME et PATH honorés en développement, ignorés dans l’application installée', () => {
    const home = folderWith(java, 'bin');
    const onPath = folderWith(java);
    setEnv('JAVA_HOME', home.root);
    setEnv('PATH', onPath.bin);
    simulateDev(join(dir(), 'sans-java'));
    // Développement : le runtime livré est cherché sous build/java du dépôt ; absent ou présent, JAVA_HOME reste un candidat.
    const devFound = locateJava();
    if (devFound !== null && !devFound.includes(join('build', 'java'))) expect(devFound).toBe(home.exe);
    simulatePackaged(join(dir(), 'resources'));
    const found = locateJava();
    expect(found).not.toBe(home.exe);
    expect(found).not.toBe(onPath.exe);
  });
});

describe('POS_APP_VERSION : figée à la construction, jamais lue dans l’environnement du poste (SEC-N12)', () => {
  it('scripts/build.mjs remplace la variable par la version du paquet dans les deux processus construits', async () => {
    const { readFileSync } = await import('node:fs');
    const build = readFileSync(join(process.cwd(), 'scripts', 'build.mjs'), 'utf8');
    for (const entry of ['src/main/main.ts', 'src/backend/process/entry.ts']) {
      const line = build.split('\n').find((l) => l.includes(`'${entry}'`));
      expect(line, entry).toBeDefined();
      expect(line).toContain(`'process.env.POS_APP_VERSION': JSON.stringify(pkg.version)`);
    }
  });
});

describe('modèle de transcription contrôlé avant usage dans l’application installée (EFC-09)', () => {
  const job = () => ({ wavPath: join(dir(), 'a.wav'), language: 'fr', maxSeconds: 1, threads: 1 });
  /** Fichiers aux tailles exactes du modèle, mais au contenu différent. */
  function fakeModel(to: string): void {
    mkdirSync(to, { recursive: true });
    for (const f of LOCAL_STT_MODEL_MANIFEST) {
      writeFileSync(join(to, f.name), '');
      truncateSync(join(to, f.name), f.bytes);
    }
  }
  afterEach(() => configureStationModels(null));

  it('modèle livré modifié : refusé, le moteur n’est pas lancé', async () => {
    const resources = join(dir(), 'resources');
    fakeModel(join(resources, 'engine', 'models', 'whisper-small'));
    simulatePackaged(resources);
    await expect(runLocalTranscription(job(), 5_000)).rejects.toMatchObject({ kind: 'model_modified', message: expect.stringContaining('Réinstallez Project OS') });
    expect(forkMock).not.toHaveBeenCalled();
  });

  it('modèle du poste modifié à taille égale : refusé, et proposé de nouveau au téléchargement', async () => {
    const resources = join(dir(), 'resources');
    mkdirSync(join(resources, 'engine', 'vad'), { recursive: true });
    writeFileSync(join(resources, 'engine', 'vad', LOCAL_STT_VAD_FILE), 'vad');
    writeFileSync(join(resources, 'engine', 'stt-worker.js'), '// moteur simulé');
    const settings = dir();
    fakeModel(stationModelDir(settings));
    writeFileSync(join(stationModelDir(settings), MODEL_STAMP), JSON.stringify({ files: LOCAL_STT_MODEL_MANIFEST }));
    configureStationModels(settings);
    simulatePackaged(resources);
    expect(engineReadiness()).toMatchObject({ ok: true, model: true });
    await expect(runLocalTranscription(job(), 5_000)).rejects.toMatchObject({ kind: 'model_modified', message: expect.stringContaining('Téléchargez-le de nouveau') });
    expect(forkMock).not.toHaveBeenCalled();
    expect(engineReadiness()).toMatchObject({ ok: false, runtime: true, model: false });
  });
});
