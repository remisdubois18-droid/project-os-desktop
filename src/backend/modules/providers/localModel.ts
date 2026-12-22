/**
 * Modèle du moteur de transcription local, rangé **sur le poste** (D-334) : l'installateur ne contient plus le modèle
 * Whisper (≈ 358 Mio) ; il est téléchargé une fois par poste au premier usage, ou copié depuis un dossier pour un poste
 * sans internet. Dans les deux cas chaque fichier est contrôlé (taille et empreinte sha256 épinglées dans
 * `LOCAL_STT_MODEL_MANIFEST`) avant d'être mis en place ; un fichier non conforme est effacé, jamais gardé.
 *
 * Emplacement : `<réglages du poste>/transcription/whisper-small/` (dossier `userData` d'Electron, propre à la session
 * Windows, hors de tout espace de travail). Un modèle livré dans `resources/engine/models/whisper-small/` (installateur
 * complet, ou `build/engine` en développement) reste prioritaire.
 *
 * Mise en place atomique : les fichiers sont écrits dans un dossier temporaire voisin, contrôlés, puis le dossier est
 * renommé ; une coupure en cours de route ne laisse jamais un modèle à moitié en place.
 *
 * Constat EFC-09 de l'audit du 21/12/2026 : adresses figées sur une révision, adresse de secours (archive officielle des
 * publications de sherpa-onnx), empreintes relues avant usage une fois par lancement (`verifiedModelProblem`).
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { LOCAL_STT_MODEL_ARCHIVE, LOCAL_STT_MODEL_MANIFEST, type LocalSttModelArchive, type LocalSttModelFile } from '../../../core/providers/localStt';
import { runExternal } from '../../util/external-process';

/** Sous-dossier des réglages du poste qui reçoit le modèle. */
export const STATION_MODEL_SUBDIR = join('transcription', 'whisper-small');

/** Fichier témoin écrit après le contrôle complet (empreintes) : sa présence dit « modèle vérifié ». */
export const MODEL_STAMP = 'modele-verifie.json';

export class LocalModelError extends Error {
  constructor(
    readonly kind: 'busy' | 'network' | 'integrity' | 'not_found' | 'cancelled' | 'io',
    message: string,
  ) {
    super(message);
    this.name = 'LocalModelError';
  }
}

export function stationModelDir(settingsDir: string): string {
  return join(settingsDir, STATION_MODEL_SUBDIR);
}

/** Problèmes de présence et de taille des fichiers du modèle dans `dir` (contrôle rapide, sans empreinte). */
export function modelFileProblems(dir: string): string[] {
  const out: string[] = [];
  for (const f of LOCAL_STT_MODEL_MANIFEST) {
    const p = join(dir, f.name);
    if (!existsSync(p)) out.push(`${f.name} absent`);
    else if (statSync(p).size !== f.bytes) out.push(`${f.name} de taille inattendue`);
  }
  return out;
}

/**
 * Modèle rangé sur le poste et complet : fichiers présents à la bonne taille **et** témoin du contrôle des empreintes.
 * (Les empreintes ne sont pas recalculées à chaque lecture de l'état : 358 Mio à relire.)
 */
export function stationModelReady(settingsDir: string): boolean {
  const dir = stationModelDir(settingsDir);
  if (!existsSync(join(dir, MODEL_STAMP)) || modelFileProblems(dir).length > 0) return false;
  // Témoin d'une autre version du modèle (empreintes différentes du manifeste actuel) : à réinstaller.
  try {
    const stamp = JSON.parse(readFileSync(join(dir, MODEL_STAMP), 'utf8')) as { files?: { name?: string; sha256?: string }[] };
    return LOCAL_STT_MODEL_MANIFEST.every((f) => stamp.files?.some((x) => x.name === f.name && x.sha256 === f.sha256));
  } catch {
    return false;
  }
}

async function sha256Of(path: string): Promise<string> {
  const h = createHash('sha256');
  await pipeline(createReadStream(path), async function* (chunks: AsyncIterable<Buffer>) {
    for await (const c of chunks) h.update(c);
  });
  return h.digest('hex');
}

/** Fichiers déjà relus pendant ce lancement : identité (taille, dates, numéro) au moment du contrôle conforme. */
const verified = new Map<string, string>();

/** Identité d'un fichier : tant qu'elle ne change pas, son empreinte n'est pas recalculée. */
function fileIdentity(path: string): string {
  const s = statSync(path);
  return `${s.size}:${s.mtimeMs}:${s.ctimeMs}:${s.ino}`;
}

export interface ModelProblem {
  /** `modified` : absent, taille ou empreinte différente. `unreadable` : fichier retenu ou illisible pour l'instant. */
  kind: 'modified' | 'unreadable';
  file: string;
}

/**
 * Empreintes des fichiers du modèle relues avant usage (EFC-09) : une fois par lancement de l'application, puis de nouveau
 * si un fichier a changé de taille ou de date. Rend le premier fichier non conforme, ou `null`. Une lecture impossible
 * (antivirus, sauvegarde) est retentée une fois et ne passe jamais pour une modification.
 */
export async function verifiedModelProblem(dir: string, manifest: readonly LocalSttModelFile[] = LOCAL_STT_MODEL_MANIFEST): Promise<ModelProblem | null> {
  for (const f of manifest) {
    const path = join(dir, f.name);
    for (let attempt = 0; ; attempt++) {
      try {
        const identity = fileIdentity(path);
        if (verified.get(path) === identity) break;
        verified.delete(path);
        if (statSync(path).size !== f.bytes || (await sha256Of(path)) !== f.sha256) return { kind: 'modified', file: f.name };
        // Date changée pendant la lecture : contenu bon, mais à relire la prochaine fois.
        if (fileIdentity(path) === identity) verified.set(path, identity);
        break;
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { kind: 'modified', file: f.name };
        if (attempt > 0) return { kind: 'unreadable', file: f.name };
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }
  return null;
}

/** Retire le témoin « vérifié » d'un modèle devenu non conforme : l'écran propose alors de le réinstaller. */
export function distrustStationModel(settingsDir: string): void {
  rmSync(join(stationModelDir(settingsDir), MODEL_STAMP), { force: true });
}

/** Avancement : octets mis en place sur le total du modèle. */
export type ModelProgress = (done: number, of: number) => void;

let busy = false;
let progressNow: { mode: 'download' | 'import'; done: number; of: number } | null = null;
let abort: AbortController | null = null;

async function exclusive<T>(mode: 'download' | 'import', of: number, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
  if (busy) throw new LocalModelError('busy', 'Le modèle de transcription est déjà en cours d’installation sur ce poste.');
  busy = true;
  progressNow = { mode, done: 0, of };
  abort = new AbortController();
  try {
    return await fn(abort.signal);
  } finally {
    busy = false;
    progressNow = null;
    abort = null;
  }
}

/** Avancement de l'installation en cours (`null` si aucune). */
export function modelInstallProgress(): { mode: 'download' | 'import'; done: number; of: number } | null {
  return progressNow ? { ...progressNow } : null;
}

/** Annule l'installation en cours (rien n'est gardé) ; `false` si aucune n'est en cours. */
export function cancelModelInstall(): boolean {
  if (!abort) return false;
  abort.abort();
  return true;
}

const track = (onProgress: ModelProgress | null | undefined): ModelProgress => (done, of) => {
  if (progressNow) progressNow = { ...progressNow, done, of };
  onProgress?.(done, of);
};

/** Dossier temporaire voisin (même volume : le renommage final est atomique). */
function stagingDir(settingsDir: string): string {
  const parent = join(settingsDir, 'transcription');
  mkdirSync(parent, { recursive: true });
  const dir = join(parent, `.whisper-small-${process.pid}-${Date.now()}`);
  mkdirSync(dir);
  return dir;
}

/** Met le dossier contrôlé à la place de l'ancien modèle (s'il existait) et écrit le témoin. */
async function install(settingsDir: string, staged: string, source: string, manifest: readonly LocalSttModelFile[], signal: AbortSignal): Promise<void> {
  if (signal.aborted) throw new LocalModelError('cancelled', 'Installation annulée : rien n’a été gardé.');
  writeFileSync(join(staged, MODEL_STAMP), `${JSON.stringify({ source, at: new Date().toISOString(), files: manifest.map((f) => ({ name: f.name, bytes: f.bytes, sha256: f.sha256 })) }, null, 2)}\n`);
  const target = stationModelDir(settingsDir);
  // L'ancien modèle est mis de côté (jamais effacé avant que le nouveau soit en place), puis rétabli si le renommage échoue.
  const aside = existsSync(target) ? `${target}.ancien-${process.pid}-${Date.now()}` : null;
  if (aside) await renameRetry(target, aside);
  try {
    await renameRetry(staged, target);
  } catch (e) {
    if (aside) await renameRetry(aside, target).catch(() => undefined);
    throw new LocalModelError('io', `Mise en place du modèle impossible : ${e instanceof Error ? e.message : String(e)}. Réessayez.`);
  }
  if (aside) rmSync(aside, { recursive: true, force: true });
}

/** Renommage avec quelques nouveaux essais (Windows : dossier tenu un instant par l'antivirus ou l'indexation). */
async function renameRetry(from: string, to: string): Promise<void> {
  for (let i = 0; ; i++) {
    try {
      renameSync(from, to);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code;
      if (i >= 5 || !['EPERM', 'EBUSY', 'EACCES'].includes(code ?? '')) throw e;
      await new Promise((r) => setTimeout(r, 200 * (i + 1)));
    }
  }
}

/**
 * Retire le dossier de travail sans jamais cacher le motif d'un échec : sous Windows, `tar` qu'on vient d'arrêter peut tenir
 * l'archive un instant. Ce qui resterait est effacé à l'installation suivante (`sweepStaging`).
 */
function discard(staged: string): void {
  try {
    rmSync(staged, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    /* effacé plus tard */
  }
}

/** Efface les dossiers temporaires laissés par une installation coupée (arrêt brutal de l'application). */
function sweepStaging(settingsDir: string): void {
  const parent = join(settingsDir, 'transcription');
  if (!existsSync(parent)) return;
  for (const n of readdirSync(parent)) if (n.startsWith('.whisper-small-') || n.startsWith('whisper-small.ancien-')) rmSync(join(parent, n), { recursive: true, force: true });
}

export interface DownloadOptions {
  fetchImpl?: typeof fetch;
  onProgress?: ModelProgress | null;
  signal?: AbortSignal | null;
  /** Fichiers attendus (essais seulement : manifeste réduit) ; par défaut `LOCAL_STT_MODEL_MANIFEST`. */
  manifest?: readonly LocalSttModelFile[];
  /** Archive de secours ; par défaut `LOCAL_STT_MODEL_ARCHIVE` avec le manifeste complet, aucune avec un manifeste réduit. */
  archive?: LocalSttModelArchive | null;
  /** Le poste sait-il lire l'archive de secours ? (essais seulement ; par défaut, `tar` du système interrogé). */
  canUnpack?: () => Promise<boolean>;
}

/** Erreurs du disque du poste (place, droits) : l'autre adresse n'y changerait rien. */
const DISK_ERRORS = ['ENOSPC', 'EDQUOT', 'EACCES', 'EPERM', 'EROFS', 'EIO', 'EMFILE'];

/** Reçoit un fichier public dans `to`, en contrôlant taille et empreinte pendant la réception. */
async function receive(doFetch: typeof fetch, f: { name: string; url: string; bytes: number; sha256: string }, to: string, signal: AbortSignal, received: (bytes: number) => void): Promise<void> {
  if (!/^https:\/\//.test(f.url)) throw new LocalModelError('integrity', `Adresse refusée pour ${f.name} (https exigé).`);
  let res: Response;
  try {
    res = await doFetch(f.url, { redirect: 'follow', signal });
  } catch (e) {
    if (signal.aborted) throw new LocalModelError('cancelled', 'Téléchargement annulé : rien n’a été gardé.');
    throw new LocalModelError('network', `Téléchargement impossible (${f.name}) : ${e instanceof Error ? e.message : String(e)}. Vérifiez l’accès à internet, ou copiez le modèle depuis un dossier.`);
  }
  if (!res.ok || !res.body) throw new LocalModelError('network', `Téléchargement refusé (${f.name}) : réponse HTTP ${res.status}. Réessayez plus tard, ou copiez le modèle depuis un dossier.`);
  const h = createHash('sha256');
  let got = 0;
  const meter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      got += chunk.length;
      if (got > f.bytes) {
        cb(new LocalModelError('integrity', `${f.name} : fichier plus grand que prévu, refusé.`));
        return;
      }
      h.update(chunk);
      received(got);
      cb(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(res.body as never), meter, createWriteStream(to), { signal });
  } catch (e) {
    if (e instanceof LocalModelError) throw e;
    if (signal.aborted) throw new LocalModelError('cancelled', 'Téléchargement annulé : rien n’a été gardé.');
    const code = (e as NodeJS.ErrnoException).code ?? '';
    if (DISK_ERRORS.includes(code)) throw new LocalModelError('io', `Écriture impossible sur ce poste (${f.name}, ${code}). Vérifiez la place libre, puis réessayez.`);
    throw new LocalModelError('network', `Téléchargement interrompu (${f.name}) : ${e instanceof Error ? e.message : String(e)}. Réessayez.`);
  }
  if (got !== f.bytes || h.digest('hex') !== f.sha256) throw new LocalModelError('integrity', `${f.name} : contenu différent du modèle attendu (taille ou empreinte), refusé.`);
}

/** `tar` du système : celui de Windows par son chemin absolu (jamais le `PATH`), sinon celui du poste. */
const systemTar = (): string => (process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar');

/**
 * Vrai si le `tar` du système sait lire l'archive de secours (bzip2). Celui de Windows 10 et des premiers Windows 11 ne le
 * sait pas : à savoir avant de recevoir 610 Mio pour rien. Ailleurs, `tar` passe par le programme `bzip2` du poste.
 */
async function canUnpack(): Promise<boolean> {
  if (process.platform !== 'win32') return true;
  const r = await runExternal({ executable: systemTar(), args: ['--version'], timeoutMs: 10_000, maxStdoutBytes: 4096, maxStderrBytes: 4096 });
  return r.code === 0 && tarReadsBzip2(r.stdout);
}

/** `tar --version` de Windows (bsdtar) nomme les compressions qu'il contient : « … zlib/1.2.13 bz2lib/1.0.8 ». */
export const tarReadsBzip2 = (version: string): boolean => /\bbz2lib\//.test(version);

/** Temps laissé à la décompression de l'archive (≈ 610 Mio, une à deux minutes sur un poste courant). */
const EXTRACT_TIMEOUT_MS = 20 * 60 * 1000;

/** Adresse de secours : archive officielle reçue et contrôlée, puis ses seuls fichiers attendus extraits et contrôlés un à un. */
async function receiveArchive(doFetch: typeof fetch, archive: LocalSttModelArchive, staged: string, manifest: readonly LocalSttModelFile[], signal: AbortSignal, progress: ModelProgress): Promise<void> {
  const work = join(staged, '.archive');
  mkdirSync(work);
  const packed = join(work, 'modele.tar.bz2');
  await receive(doFetch, { ...archive, name: 'archive de secours' }, packed, signal, (got) => progress(got, archive.bytes));
  const r = await runExternal(
    { executable: systemTar(), args: ['-xjf', packed, '-C', work, ...manifest.map((f) => `${archive.folder}/${f.name}`)], timeoutMs: EXTRACT_TIMEOUT_MS, maxStdoutBytes: 4096, maxStderrBytes: 4096 },
    { platform: process.platform, env: process.env, spawn: ((file: string, args: string[], options: object) => spawn(file, args, { ...options, signal })) as typeof spawn },
  );
  if (signal.aborted) throw new LocalModelError('cancelled', 'Téléchargement annulé : rien n’a été gardé.');
  if (r.code !== 0) throw new LocalModelError('io', 'L’archive de secours du modèle n’a pas pu être décompressée. Vérifiez la place libre, puis réessayez, ou copiez le modèle depuis un dossier.');
  for (const f of manifest) {
    const from = join(work, archive.folder, f.name);
    const conforming = existsSync(from) && lstatSync(from).isFile() && statSync(from).size === f.bytes && (await sha256Of(from)) === f.sha256;
    if (!conforming) throw new LocalModelError('integrity', `${f.name} : contenu différent du modèle attendu (taille ou empreinte), refusé.`);
    await renameRetry(from, join(staged, f.name));
  }
  rmSync(work, { recursive: true, force: true });
}

/**
 * Télécharge le modèle depuis les adresses épinglées du manifeste (une fois par poste), contrôle taille et empreinte de
 * chaque fichier pendant la réception, puis le met en place. Adresse injoignable ou contenu différent : l'archive
 * officielle prend le relais (EFC-09) si le poste sait la lire (`canUnpack`), avec les mêmes contrôles. Aucune donnée de l'espace n'est envoyée : seules des
 * requêtes de lecture des fichiers publics du modèle.
 */
export function downloadModel(settingsDir: string, opts: DownloadOptions = {}): Promise<{ bytes: number }> {
  const manifest = opts.manifest ?? LOCAL_STT_MODEL_MANIFEST;
  const archive = opts.archive !== undefined ? opts.archive : opts.manifest ? null : LOCAL_STT_MODEL_ARCHIVE;
  const doFetch = opts.fetchImpl ?? fetch;
  const total = manifest.reduce((n, f) => n + f.bytes, 0);
  return exclusive('download', total, async (own) => {
    const signal = opts.signal ? AbortSignal.any([opts.signal, own]) : own;
    const progress = track(opts.onProgress);
    sweepStaging(settingsDir);
    const staged = stagingDir(settingsDir);
    try {
      let source = 'téléchargement';
      try {
        let done = 0;
        for (const f of manifest) {
          await receive(doFetch, f, join(staged, f.name), signal, (got) => progress(done + got, total));
          done += f.bytes;
        }
      } catch (e) {
        if (!archive || !(e instanceof LocalModelError) || (e.kind !== 'network' && e.kind !== 'integrity')) throw e;
        if (!(await (opts.canUnpack ?? canUnpack)())) throw e;
        for (const f of manifest) rmSync(join(staged, f.name), { force: true });
        progress(0, archive.bytes);
        source = 'téléchargement (adresse de secours)';
        await receiveArchive(doFetch, archive, staged, manifest, signal, progress);
      }
      await install(settingsDir, staged, source, manifest, signal);
      return { bytes: total };
    } finally {
      discard(staged);
    }
  });
}

/**
 * Dossier qui contient les fichiers du modèle : le dossier choisi lui-même, ou son sous-dossier
 * `sherpa-onnx-whisper-small` (archive officielle décompressée), ou `models/whisper-small` (dossier moteur d'un autre poste).
 */
export function findModelFolder(chosen: string): string | null {
  for (const dir of [chosen, join(chosen, 'sherpa-onnx-whisper-small'), join(chosen, 'whisper-small'), join(chosen, 'models', 'whisper-small'), join(chosen, 'engine', 'models', 'whisper-small')]) {
    if (existsSync(dir) && modelFileProblems(dir).length === 0) return dir;
  }
  return null;
}

/**
 * Copie le modèle depuis un dossier choisi (poste sans internet : clé USB, partage réseau, archive officielle
 * décompressée). Chaque fichier est contrôlé (empreinte) **après** copie, dans le dossier temporaire.
 */
export function importModel(settingsDir: string, chosen: string, onProgress: ModelProgress | null = null, manifest: readonly LocalSttModelFile[] = LOCAL_STT_MODEL_MANIFEST): Promise<{ bytes: number }> {
  const total = manifest.reduce((n, f) => n + f.bytes, 0);
  return exclusive('import', total, async (signal) => {
    const progress = track(onProgress);
    const source = manifest === LOCAL_STT_MODEL_MANIFEST ? findModelFolder(chosen) : chosen;
    if (!source) {
      throw new LocalModelError(
        'not_found',
        `Ce dossier ne contient pas le modèle attendu : il faut les trois fichiers ${manifest.map((f) => f.name).join(', ')} (tailles exactes). L’archive officielle sherpa-onnx-whisper-small.tar.bz2 décompressée convient.`,
      );
    }
    sweepStaging(settingsDir);
    const staged = stagingDir(settingsDir);
    let done = 0;
    try {
      for (const f of manifest) {
        const to = join(staged, f.name);
        try {
          await pipeline(
            createReadStream(join(source, f.name)),
            new Transform({
              transform(chunk: Buffer, _enc, cb) {
                done += chunk.length;
                progress(Math.min(done, total), total);
                cb(null, chunk);
              },
            }),
            createWriteStream(to),
            { signal },
          );
        } catch (e) {
          if (signal.aborted) throw new LocalModelError('cancelled', 'Copie annulée : rien n’a été gardé.');
          throw new LocalModelError('io', `Copie impossible de ${f.name} : ${e instanceof Error ? e.message : String(e)}`);
        }
        if (statSync(to).size !== f.bytes || (await sha256Of(to)) !== f.sha256) throw new LocalModelError('integrity', `${f.name} : contenu différent du modèle attendu (empreinte), refusé. Le dossier contient peut-être une autre version du modèle.`);
      }
      await install(settingsDir, staged, 'copie depuis un dossier', manifest, signal);
      return { bytes: total };
    } finally {
      if (existsSync(staged)) rmSync(staged, { recursive: true, force: true });
    }
  });
}

/** Retire le modèle rangé sur le poste (place libérée ; un nouveau téléchargement le remet). */
export function removeStationModel(settingsDir: string): void {
  if (busy) throw new LocalModelError('busy', 'Le modèle de transcription est en cours d’installation : attendez la fin.');
  rmSync(stationModelDir(settingsDir), { recursive: true, force: true });
}

