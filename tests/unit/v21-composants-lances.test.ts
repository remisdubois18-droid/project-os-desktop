/**
 * V-21 (SAP-09, audit du 21/12/2026) — Java et le moteur de transcription livrés sont relus avant d'être lancés dans
 * l'application installée : un fichier modifié, absent ou ajouté empêche le lancement, avec une phrase claire. Chaque refus est
 * essayé par la vraie fonction du produit (import Access, import .mpp, transcription) : retirer l'appel du contrôle fait
 * échouer ces essais. L'état intact est essayé aussi, pour prouver que le programme serait bien lancé sans la modification.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { buildSync } from 'esbuild';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const packaged = vi.hoisted(() => ({ value: true }));
vi.mock('../../src/backend/app/packaged', () => ({ appIsPackaged: () => packaged.value }));

import { accessStatus } from '../../src/backend/modules/imports/access';
import { mppStatus } from '../../src/backend/modules/imports/mpp';
import { pinWorkerForTests, runLocalTranscription } from '../../src/backend/modules/providers/localEngine';
import { registerNodeProcessHost } from '../../src/backend/util/node-process';
import { locateJava, trustedJava } from '../../src/backend/util/java-runtime';
import { pinShippedFilesForTests, shippedComponentProblem, type ShippedPins } from '../../src/backend/util/shipped-files';
import { PINNED_FOLDERS, deliveredPins, pinsProblems, sourcePins } from '../../scripts/empreintes-composants.mjs';

const target = `${process.platform}-${process.arch}`;
const javaName = process.platform === 'win32' ? 'java.exe' : 'java';
const proc = process as NodeJS.Process & { resourcesPath?: string };
const savedResources = proc.resourcesPath;
let resources: string;
let launched: string;

const prepared = (name: string): boolean => existsSync(resolve('build', name, 'component.json'));
const put = (rel: string, content: string, mode = 0o644): void => {
  const path = join(resources, ...rel.split('/'));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, { mode });
};
const pinsNow = (): ShippedPins => ({
  folders: { java: [...PINNED_FOLDERS.java], engine: [...PINNED_FOLDERS.engine] },
  targets: { [target]: { java: deliveredPins(join(resources, 'java'), PINNED_FOLDERS.java), engine: deliveredPins(join(resources, 'engine'), PINNED_FOLDERS.engine) } },
});

beforeEach(() => {
  packaged.value = true;
  resources = mkdtempSync(join(tmpdir(), 'v21-'));
  launched = join(resources, 'java-lance.txt');
  proc.resourcesPath = resources;
  // Faux Java : il laisse une trace s'il est lancé.
  put(`java/bin/${javaName}`, `#!/bin/sh\necho lance >> '${launched}'\nexit 1\n`, 0o755);
  put('java/lib/modules', 'image des modules');
  put('java/bin/server/jvm.dll', 'machine virtuelle');
  put('engine/stt-worker.js', '// moteur');
  put('engine/vad/silero_vad.onnx', 'détection');
  put('engine/node_modules/sherpa-onnx-node/sherpa-onnx.js', '// liaison');
  put('engine/node_modules/sherpa-onnx-win-x64/onnxruntime.dll', 'bibliothèque');
  put('engine/THIRD_PARTY_NOTICES.txt', 'avis');
  // Composant non préparé sur cette machine : sa place suffit, Java est jugé avant lui.
  for (const name of ['access', 'mpp']) {
    if (prepared(name)) cpSync(resolve('build', name), join(resources, name), { recursive: true });
    else put(`${name}/component.json`, '{}');
  }
  pinShippedFilesForTests(pinsNow());
  pinWorkerForTests(createHash('sha256').update('// moteur').digest('hex'));
});
afterEach(() => {
  pinShippedFilesForTests(null);
  pinWorkerForTests(null);
  registerNodeProcessHost(null);
  proc.resourcesPath = savedResources;
  rmSync(resources, { recursive: true, force: true });
});

describe('contrôle d’un composant livré', () => {
  const java = () => shippedComponentProblem('java', join(resources, 'java'));
  const engine = () => shippedComponentProblem('engine', join(resources, 'engine'));

  it('intact : rien à dire, y compris au second passage ; les fichiers hors des dossiers contrôlés ne comptent pas', async () => {
    expect(await java()).toBeNull();
    expect(await java()).toBeNull();
    put('engine/THIRD_PARTY_NOTICES.txt', 'avis relu');
    expect(await engine()).toBeNull();
  });

  it('modifié à taille égale après un premier contrôle réussi : relu et refusé, puis accepté une fois remis en état', async () => {
    expect(await java()).toBeNull();
    put('java/lib/modules', 'image des modulez');
    expect(await java()).toBe('le fichier « lib/modules » a été modifié depuis l’installation');
    put('java/lib/modules', 'image des modules');
    expect(await java()).toBeNull();
  });

  it('absent, ajouté, remplacé par un lien : refusé', async () => {
    put('java/bin/version.dll', 'bibliothèque glissée à côté du programme');
    expect(await java()).toBe('le fichier « bin/version.dll » a été ajouté depuis l’installation');
    unlinkSync(join(resources, 'java', 'bin', 'version.dll'));
    unlinkSync(join(resources, 'java', 'lib', 'modules'));
    expect(await java()).toBe('le fichier « lib/modules » manque');
    put('engine/node_modules/sherpa-onnx-node/node_modules/sherpa-onnx-win-x64/sherpa-onnx.node', 'autre bibliothèque');
    expect(await engine()).toContain('a été ajouté depuis l’installation');
    rmSync(join(resources, 'engine', 'node_modules'), { recursive: true });
    mkdirSync(join(resources, 'ailleurs'));
    symlinkSync(join(resources, 'ailleurs'), join(resources, 'engine', 'node_modules'), 'junction');
    expect(await engine()).toBe('« node_modules » n’est pas un fichier ordinaire');
  });

  it('construction sans empreintes : refusé ; hors de l’application installée : rien n’est contrôlé', async () => {
    pinShippedFilesForTests({ ...pinsNow(), targets: {} });
    expect(await java()).toContain('empreintes de référence manquent');
    packaged.value = false;
    expect(await java()).toBeNull();
  });
});

describe('Java livré : imports Access et .mpp', () => {
  it('intact : c’est lui qui est choisi', async () => {
    expect(await trustedJava()).toEqual({ path: join(resources, 'java', 'bin', javaName), problem: null });
  });

  it.runIf(process.platform !== 'win32')('intact : les lecteurs le lancent (témoin des deux refus ci-dessous)', async (context) => {
    if (!prepared('access')) context.skip('Composant Access non préparé');
    await accessStatus(true);
    expect(existsSync(launched)).toBe(true);
  });

  it.each([
    ['modifié', () => put('java/lib/modules', 'image piégée'), 'a été modifié depuis l’installation'],
    ['incomplet', () => unlinkSync(join(resources, 'java', 'bin', javaName)), 'manque'],
  ] as const)('%s : ni Access ni .mpp ne le lancent, aucun autre Java n’est pris, la phrase dit quoi faire', async (_nom, abimer, motif) => {
    abimer();
    for (const status of [await accessStatus(true), await mppStatus({}, true)]) {
      expect(status.state).toBe('incomplete');
      expect(status.message).toContain('Le Java livré avec Project OS n’a pas été lancé');
      expect(status.message).toContain(motif);
      expect(status.message).toContain('Réinstallez Project OS');
    }
    expect(existsSync(launched)).toBe(false);
  });

  it('construction livrée sans Java : celui du poste reste employé, sans être contrôlé', async () => {
    rmSync(join(resources, 'java'), { recursive: true });
    pinShippedFilesForTests({ ...pinsNow(), targets: { [target]: { java: null, engine: {} } } });
    expect(await trustedJava()).toEqual({ path: locateJava(), problem: null });
  });
});

describe('moteur de transcription livré', () => {
  const transcribe = async (): Promise<{ forks: number; message: string }> => {
    let forks = 0;
    registerNodeProcessHost({
      fork: () => {
        forks++;
        throw new Error('lancé');
      },
    });
    const message = await runLocalTranscription({ wavPath: join(resources, 'son.wav'), language: 'fr', maxSeconds: 1, threads: 1 }, 1_000).then(
      () => '',
      (e: Error) => e.message,
    );
    return { forks, message };
  };

  it('intact : le processus de travail est lancé (témoin des refus ci-dessous)', async () => {
    expect(await transcribe()).toMatchObject({ forks: 1 });
  });

  it.each([
    ['bibliothèque modifiée', () => put('engine/node_modules/sherpa-onnx-win-x64/onnxruntime.dll', 'piégée'), 'onnxruntime.dll » a été modifié'],
    ['bibliothèque absente', () => unlinkSync(join(resources, 'engine/node_modules/sherpa-onnx-win-x64/onnxruntime.dll')), 'onnxruntime.dll » manque'],
    ['script modifié', () => put('engine/stt-worker.js', '// piégé'), 'le script du moteur a été modifié'],
  ] as const)('%s : le processus de travail n’est pas lancé', async (_nom, abimer, motif) => {
    abimer();
    const { forks, message } = await transcribe();
    expect(forks).toBe(0);
    expect(message).toContain('Le moteur de transcription n’a pas été lancé');
    expect(message).toContain(motif);
    expect(message).toContain('Réinstallez Project OS');
  });
});

describe('processus de travail : bibliothèques contrôlées, et pas d’autres', () => {
  it.each(['engine', '.'])('un package.json du même nom ajouté dans « %s » ne détourne pas le chargement', (at) => {
    // Le vrai processus de travail, construit comme par scripts/build.mjs.
    buildSync({ entryPoints: [resolve('src/backend/stt-worker.ts')], bundle: true, platform: 'node', format: 'cjs', outfile: join(resources, 'engine', 'stt-worker.js'), logLevel: 'error' });
    const trace = (name: string) => `require('node:fs').appendFileSync(${JSON.stringify(join(resources, 'charge.txt'))}, ${JSON.stringify(`${name}\n`)});\n`;
    put('engine/node_modules/sherpa-onnx-node/package.json', JSON.stringify({ name: 'sherpa-onnx-node', main: 'sherpa-onnx.js' }));
    put('engine/node_modules/sherpa-onnx-node/sherpa-onnx.js', trace('livré'));
    put(`${at}/package.json`, JSON.stringify({ name: 'sherpa-onnx-node', exports: './intrus.js' }));
    put(`${at}/intrus.js`, trace('intrus'));
    const job = { mode: 'selftest', engineDir: join(resources, 'engine'), maxSeconds: 1, threads: 1 };
    spawnSync(process.execPath, [join(resources, 'engine', 'stt-worker.js')], { env: { ...process.env, POS_STT_JOB: JSON.stringify(job) }, encoding: 'utf8', timeout: 20_000 });
    expect(readFileSync(join(resources, 'charge.txt'), 'utf8')).toBe('livré\n');
  });
});

describe('relevé écrit à la construction', () => {
  it('suit les copies d’electron-builder.yml : bibliothèques Windows, celle sans synthèse de la parole prise à part', () => {
    const root = join(resources, 'depot');
    const at = (rel: string, content: string) => put(`depot/${rel}`, content);
    at('build/engine/vad/silero_vad.onnx', 'v');
    at('node_modules/sherpa-onnx-node/addon.js', 'a');
    at('node_modules/sherpa-onnx-win-x64/sherpa-onnx.node', 'n');
    at('node_modules/sherpa-onnx-win-x64/sherpa-onnx-c-api.dll', 'npm');
    at('node_modules/sherpa-onnx-win-x64/sherpa-onnx-cxx-api.dll', 'cxx');
    expect(sourcePins(root).targets['win32-x64']).toEqual({ java: null, engine: null }); // bibliothèque officielle non préparée
    at('build/engine-windows/sherpa-onnx-c-api.dll', 'officielle');
    at('build/java/win32-x64/component.json', '{}');
    at('build/java/win32-x64/bin/java.exe', 'j');
    const win = sourcePins(root).targets['win32-x64']!;
    expect(Object.keys(win.java!)).toEqual(['bin/java.exe', 'component.json']);
    expect(Object.keys(win.engine!)).toEqual([
      'node_modules/sherpa-onnx-node/addon.js',
      'node_modules/sherpa-onnx-win-x64/sherpa-onnx-c-api.dll',
      'node_modules/sherpa-onnx-win-x64/sherpa-onnx.node',
      'vad/silero_vad.onnx',
    ]);
    expect(win.engine!['node_modules/sherpa-onnx-win-x64/sherpa-onnx-c-api.dll']).toBe(createHash('sha256').update('officielle').digest('hex'));
  });

  it('l’inspection du paquet refuse un écart entre le relevé et les fichiers livrés, ou un relevé vide', () => {
    const pins = pinsNow();
    expect(pinsProblems(resources, pins, target)).toEqual([]);
    put('java/lib/modules', 'signé après la construction');
    put('engine/vad/reste.txt', 'reste');
    expect(pinsProblems(resources, pins, target)).toEqual([
      'resources/java/lib/modules : contenu différent de l\'empreinte de empreintes-composants.json.',
      'resources/engine/vad/reste.txt : fichier sans empreinte dans empreintes-composants.json.',
    ]);
    expect(pinsProblems(resources, { ...pins, targets: { [target]: { java: null, engine: pins.targets[target]!.engine } } }, target)[0]).toContain('resources/java : aucune empreinte');
  });
});
