/**
 * D-334 — modèle de transcription rangé sur le poste (installateur allégé) : téléchargement au premier usage et copie
 * depuis un dossier, chacun contrôlé par empreinte ; état `model_missing` du moteur ; mise en place atomique (rien de
 * gardé après un échec ou une annulation). Faux réseau (`fetchImpl`) et manifeste réduit pour les cas de contenu ; l'état
 * du moteur par l'API réelle avec le faux processus de travail (`POS_STT_ENGINE_DIR`, `POS_STT_WORKER`).
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BackendApp } from '../../src/backend/app/backend-app';
import { MemorySecretStore } from '../../src/backend/app/secrets';
import { cancelModelInstall, distrustStationModel, downloadModel, importModel, LocalModelError, MODEL_STAMP, modelInstallProgress, stationModelDir, stationModelReady, tarReadsBzip2, verifiedModelProblem } from '../../src/backend/modules/providers/localModel';
import { LOCAL_STT_MODEL_MANIFEST, type LocalSttModelArchive, type LocalSttModelFile } from '../../src/core/providers/localStt';

let root: string;
const saved: Record<string, string | undefined> = {};
function setEnv(k: string, v: string | undefined) {
  if (!(k in saved)) saved[k] = process.env[k];
  if (v === undefined) delete process.env[k];
  else process.env[k] = v;
}
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'pos-d334-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
  for (const k of Object.keys(saved)) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
    delete saved[k];
  }
});

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
/** Manifeste réduit : deux petits fichiers au contenu connu. */
const contents: Record<string, Buffer> = { 'a.onnx': Buffer.from('encodeur de test '.repeat(500)), 'b.txt': Buffer.from('jetons') };
const manifest: LocalSttModelFile[] = Object.entries(contents).map(([name, b]) => ({ name, bytes: b.length, sha256: sha(b), url: `https://exemple.invalid/${name}` }));

/** Faux réseau : rend le contenu demandé (ou `override`), en morceaux. */
function fakeFetch(override: Record<string, Buffer | number> = {}, seen: string[] = []): typeof fetch {
  return (async (url: string | URL | Request) => {
    const name = String(url).split('/').pop()!;
    seen.push(String(url));
    const o = override[name];
    if (typeof o === 'number') return new Response(null, { status: o });
    const body = o ?? contents[name]!;
    return new Response(
      new ReadableStream({
        start(c) {
          for (let i = 0; i < body.length; i += 1000) c.enqueue(new Uint8Array(body.subarray(i, i + 1000)));
          c.close();
        },
      }),
    );
  }) as typeof fetch;
}

const settings = () => join(root, 'settings');
const leftovers = () => (existsSync(join(settings(), 'transcription')) ? readdirSync(join(settings(), 'transcription')).filter((n) => n.startsWith('.')) : []);

describe('D-334 — téléchargement au premier usage', () => {
  it('fichiers reçus, contrôlés puis mis en place avec le témoin ; avancement jusqu’au total', async () => {
    const seen: string[] = [];
    const steps: number[] = [];
    const r = await downloadModel(settings(), { fetchImpl: fakeFetch({}, seen), manifest, onProgress: (d) => steps.push(d) });
    expect(r.bytes).toBe(contents['a.onnx']!.length + contents['b.txt']!.length);
    expect(seen).toEqual(manifest.map((f) => f.url));
    expect(existsSync(join(stationModelDir(settings()), 'a.onnx'))).toBe(true);
    expect(existsSync(join(stationModelDir(settings()), MODEL_STAMP))).toBe(true);
    expect(steps.at(-1)).toBe(r.bytes);
    expect(leftovers()).toEqual([]);
    expect(modelInstallProgress()).toBeNull();
  });

  it('réinstallation : le nouveau modèle remplace l’ancien, aucun dossier mis de côté ne reste', async () => {
    await downloadModel(settings(), { fetchImpl: fakeFetch(), manifest });
    await importModel(settings(), stationModelDir(settings()), null, manifest);
    expect(existsSync(join(stationModelDir(settings()), 'a.onnx'))).toBe(true);
    expect(readdirSync(join(settings(), 'transcription'))).toEqual(['whisper-small']);
  });

  it('contenu différent (empreinte) : refusé, rien gardé, ancien modèle intact', async () => {
    await downloadModel(settings(), { fetchImpl: fakeFetch(), manifest });
    const bad = Buffer.from(contents['b.txt']!);
    bad[0] = bad[0]! ^ 1;
    await expect(downloadModel(settings(), { fetchImpl: fakeFetch({ 'b.txt': bad }), manifest })).rejects.toMatchObject({ kind: 'integrity' });
    expect(existsSync(join(stationModelDir(settings()), 'b.txt'))).toBe(true);
    expect(leftovers()).toEqual([]);
  });

  it('fichier plus grand que prévu : coupé pendant la réception ; réponse HTTP refusée : erreur réseau lisible', async () => {
    await expect(downloadModel(settings(), { fetchImpl: fakeFetch({ 'a.onnx': Buffer.concat([contents['a.onnx']!, Buffer.from('x')]) }), manifest })).rejects.toMatchObject({ kind: 'integrity' });
    await expect(downloadModel(settings(), { fetchImpl: fakeFetch({ 'a.onnx': 404 }), manifest })).rejects.toMatchObject({ kind: 'network', message: expect.stringContaining('HTTP 404') });
    expect(existsSync(stationModelDir(settings()))).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it('adresse non https refusée avant toute requête', async () => {
    const seen: string[] = [];
    await expect(downloadModel(settings(), { fetchImpl: fakeFetch({}, seen), manifest: [{ ...manifest[0]!, url: 'http://exemple.invalid/a.onnx' }] })).rejects.toBeInstanceOf(LocalModelError);
    expect(seen).toEqual([]);
  });

  it('annulation pendant le téléchargement : erreur « cancelled », rien gardé ; une seule installation à la fois', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = (async (_url: string, init?: RequestInit) => {
      await gate;
      if (init?.signal?.aborted) throw new DOMException('annulé', 'AbortError');
      return new Response(contents['a.onnx']);
    }) as unknown as typeof fetch;
    const p = downloadModel(settings(), { fetchImpl: slow, manifest });
    await expect(downloadModel(settings(), { fetchImpl: fakeFetch(), manifest })).rejects.toMatchObject({ kind: 'busy' });
    expect(modelInstallProgress()).toMatchObject({ mode: 'download', done: 0 });
    expect(cancelModelInstall()).toBe(true);
    release();
    await expect(p).rejects.toMatchObject({ kind: 'cancelled' });
    expect(existsSync(stationModelDir(settings()))).toBe(false);
    expect(leftovers()).toEqual([]);
    expect(cancelModelInstall()).toBe(false);
  });
});

// L'archive d'essai est faite par le `tar` du poste : celui d'un ancien Windows ne connaît pas bzip2.
const SYSTEM_TAR = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
const noBzip2 = process.platform === 'win32' && !tarReadsBzip2(spawnSync(SYSTEM_TAR, ['--version'], { encoding: 'utf8' }).stdout ?? '');

describe.skipIf(noBzip2)('EFC-09 — adresse de secours et empreintes relues avant usage', () => {
  const FOLDER = 'modele';
  /** Archive de secours réelle (tar et bzip2 du système), avec un fichier de plus jamais mis en place. */
  function packed(files: Record<string, Buffer> = contents): { archive: LocalSttModelArchive; body: Buffer } {
    const src = mkdtempSync(join(root, 'archive-'));
    mkdirSync(join(src, FOLDER));
    for (const [n, b] of Object.entries({ ...files, 'essai.wav': Buffer.from('son') })) writeFileSync(join(src, FOLDER, n), b);
    expect(spawnSync(SYSTEM_TAR, ['-cjf', join(src, 'modele.tar.bz2'), '-C', src, FOLDER]).status).toBe(0);
    const body = readFileSync(join(src, 'modele.tar.bz2'));
    return { body, archive: { url: 'https://secours.invalid/modele.tar.bz2', bytes: body.length, sha256: sha(body), folder: FOLDER } };
  }

  it('première adresse en panne ou contenu différent : l’archive de secours prend le relais, seuls les fichiers attendus sont gardés', async () => {
    const { archive, body } = packed();
    for (const failure of [503, Buffer.from('autre contenu')]) {
      const seen: string[] = [];
      const r = await downloadModel(settings(), { fetchImpl: fakeFetch({ 'b.txt': failure, 'modele.tar.bz2': body }, seen), manifest, archive });
      expect(seen).toEqual([...manifest.map((f) => f.url), archive.url]);
      expect(r.bytes).toBe(manifest.reduce((n, f) => n + f.bytes, 0));
      expect(readdirSync(stationModelDir(settings())).sort()).toEqual(['a.onnx', 'b.txt', MODEL_STAMP].sort());
      expect(readFileSync(join(stationModelDir(settings()), 'a.onnx')).equals(contents['a.onnx']!)).toBe(true);
      expect(leftovers()).toEqual([]);
      rmSync(stationModelDir(settings()), { recursive: true });
    }
  });

  it('première adresse bonne : l’archive de secours n’est pas demandée', async () => {
    const seen: string[] = [];
    await downloadModel(settings(), { fetchImpl: fakeFetch({}, seen), manifest, archive: packed().archive });
    expect(seen).toEqual(manifest.map((f) => f.url));
  });

  it('archive différente, ou fichier différent dans une archive conforme : refusé, rien gardé', async () => {
    const { archive, body } = packed();
    const other = Buffer.from(body);
    other[body.length - 1] = other[body.length - 1]! ^ 1;
    await expect(downloadModel(settings(), { fetchImpl: fakeFetch({ 'a.onnx': 404, 'modele.tar.bz2': other }), manifest, archive })).rejects.toMatchObject({ kind: 'integrity' });
    const wrong = packed({ ...contents, 'b.txt': Buffer.from('jetonZ') });
    await expect(downloadModel(settings(), { fetchImpl: fakeFetch({ 'a.onnx': 404, 'modele.tar.bz2': wrong.body }), manifest, archive: wrong.archive })).rejects.toMatchObject({ kind: 'integrity', message: expect.stringContaining('b.txt') });
    expect(existsSync(stationModelDir(settings()))).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it('annulation : l’adresse de secours n’est pas essayée', async () => {
    const seen: string[] = [];
    const stop = new AbortController();
    const cut = (async (url: string) => {
      seen.push(url);
      stop.abort();
      throw new DOMException('annulé', 'AbortError');
    }) as unknown as typeof fetch;
    await expect(downloadModel(settings(), { fetchImpl: cut, manifest, archive: packed().archive, signal: stop.signal })).rejects.toMatchObject({ kind: 'cancelled' });
    expect(seen).toHaveLength(1);
  });

  it('modèle modifié à taille égale après son installation : repéré avant usage, même déjà contrôlé pendant ce lancement', async () => {
    await downloadModel(settings(), { fetchImpl: fakeFetch(), manifest });
    const dir = stationModelDir(settings());
    expect(await verifiedModelProblem(dir, manifest)).toBeNull();
    expect(await verifiedModelProblem(dir, manifest)).toBeNull();
    writeFileSync(join(dir, 'b.txt'), 'jetonZ'); // même taille
    utimesSync(join(dir, 'b.txt'), new Date(), new Date(Date.now() + 5000));
    expect(await verifiedModelProblem(dir, manifest)).toEqual({ kind: 'modified', file: 'b.txt' });
    distrustStationModel(settings());
    expect(existsSync(join(dir, MODEL_STAMP))).toBe(false);
    rmSync(join(dir, 'a.onnx'));
    expect(await verifiedModelProblem(dir, manifest)).toEqual({ kind: 'modified', file: 'a.onnx' });
    // Lecture impossible (ici, un dossier à la place du fichier) : jamais prise pour une modification.
    mkdirSync(join(dir, 'a.onnx'));
    expect(await verifiedModelProblem(dir, [{ ...manifest[0]!, bytes: statSync(join(dir, 'a.onnx')).size }])).toEqual({ kind: 'unreadable', file: 'a.onnx' });
  });

  it('tar du poste sans bzip2 (Windows 10) : l’archive n’est pas téléchargée pour rien, la première panne est dite', async () => {
    const seen: string[] = [];
    await expect(downloadModel(settings(), { fetchImpl: fakeFetch({ 'a.onnx': 503 }, seen), manifest, archive: packed().archive, canUnpack: async () => false })).rejects.toMatchObject({ kind: 'network', message: expect.stringContaining('copiez le modèle depuis un dossier') });
    expect(seen).toHaveLength(1);
    expect(tarReadsBzip2('bsdtar 3.5.2 - libarchive 3.5.2 zlib/1.2.5.f-ipp')).toBe(false);
    expect(tarReadsBzip2('bsdtar 3.8.4 - libarchive 3.8.4 zlib/1.2.13.1-motley liblzma/5.8.1 bz2lib/1.0.8 libzstd/1.5.7')).toBe(true);
  });
});

describe('D-334 — copie depuis un dossier (poste sans internet)', () => {
  it('dossier conforme copié et contrôlé ; contenu différent refusé sans rien garder', async () => {
    const src = join(root, 'cle-usb');
    mkdirSync(src);
    for (const [n, b] of Object.entries(contents)) writeFileSync(join(src, n), b);
    await importModel(settings(), src, null, manifest);
    expect(existsSync(join(stationModelDir(settings()), 'a.onnx'))).toBe(true);
    rmSync(stationModelDir(settings()), { recursive: true });
    const bad = Buffer.from(contents['a.onnx']!);
    bad[3] = bad[3]! ^ 1;
    writeFileSync(join(src, 'a.onnx'), bad);
    await expect(importModel(settings(), src, null, manifest)).rejects.toMatchObject({ kind: 'integrity' });
    expect(existsSync(stationModelDir(settings()))).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it('dossier sans le modèle attendu : message qui nomme les trois fichiers', async () => {
    await expect(importModel(settings(), join(root, 'vide'))).rejects.toMatchObject({ kind: 'not_found', message: expect.stringContaining('small-decoder.int8.onnx') });
  });
});

describe('D-334 — état du moteur : model_missing, puis prêt avec le modèle du poste', () => {
  let app: BackendApp;
  let engineDir: string;
  beforeEach(async () => {
    engineDir = join(root, 'engine');
    mkdirSync(join(engineDir, 'vad'), { recursive: true });
    writeFileSync(join(engineDir, 'vad', 'silero_vad.onnx'), 'vad factice');
    app = new BackendApp({ settingsDir: settings(), appName: 'Project OS', appVersion: '0.0.0-test', platform: process.platform, desktop: false, defaultWorkspacesDir: join(root, 'ws'), defaultUserName: 'Testeur', secrets: new MemorySecretStore() });
    await app.call('workspace.create', { directory: join(root, 'ws', 'espace'), name: 'WS' });
    setEnv('POS_STT_ENGINE_DIR', engineDir);
    setEnv('POS_STT_WORKER', resolve('tests/helpers/stt-worker-stub.cjs'));
  });
  afterEach(() => app.dispose());

  it('moteur livré sans modèle : model_missing avec la taille annoncée ; copie impossible → CONFLICT lisible', async () => {
    const s = await app.call('providers.localEngine');
    expect(s).toMatchObject({ state: 'model_missing', modelBytes: 375485327, modelInstall: null });
    expect(s.detail).toContain('à télécharger ou à copier');
    await expect(app.call('providers.localModelImport', { directory: join(root, 'rien') })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(await app.call('providers.localModelProgress')).toBeNull();
    expect(await app.call('providers.localModelCancel')).toEqual({ cancelled: false });
  });

  it('modèle du poste en place (tailles exactes + témoin) : état to_prepare, contrôle du moteur réussi', async () => {
    const dir = stationModelDir(settings());
    mkdirSync(dir, { recursive: true });
    // Fichiers creux aux tailles exactes du manifeste (le faux processus de travail ne les lit pas).
    for (const f of LOCAL_STT_MODEL_MANIFEST) {
      writeFileSync(join(dir, f.name), '');
      truncateSync(join(dir, f.name), f.bytes);
    }
    expect(stationModelReady(settings())).toBe(false); // sans témoin : non vérifié
    expect((await app.call('providers.localEngine')).state).toBe('model_missing');
    // Témoin d'une autre version du modèle (empreintes différentes) : refusé ; témoin du manifeste actuel : accepté.
    writeFileSync(join(dir, MODEL_STAMP), JSON.stringify({ files: LOCAL_STT_MODEL_MANIFEST.map((f) => ({ name: f.name, sha256: '0'.repeat(64) })) }));
    expect(stationModelReady(settings())).toBe(false);
    writeFileSync(join(dir, MODEL_STAMP), JSON.stringify({ files: LOCAL_STT_MODEL_MANIFEST.map((f) => ({ name: f.name, sha256: f.sha256 })) }));
    expect(stationModelReady(settings())).toBe(true);
    expect((await app.call('providers.localEngine')).state).toBe('to_prepare');
    const c = await app.call('providers.create', { providerId: 'transcription-local' });
    expect((await app.call('providers.test', { id: c.id })).ok).toBe(true);
    // Taille modifiée : le modèle n'est plus reconnu.
    truncateSync(join(dir, LOCAL_STT_MODEL_MANIFEST[2]!.name), 10);
    expect((await app.call('providers.localEngine')).state).toBe('model_missing');
  });
});
