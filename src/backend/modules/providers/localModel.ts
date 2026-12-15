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
 */
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { LOCAL_STT_MODEL_MANIFEST, type LocalSttModelFile } from '../../../core/providers/localStt';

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
}

/**
 * Télécharge le modèle depuis les adresses épinglées du manifeste (une fois par poste), contrôle taille et empreinte de
 * chaque fichier pendant la réception, puis le met en place. Aucune donnée de l'espace n'est envoyée : seules des requêtes
 * de lecture des fichiers publics du modèle.
 */
export function downloadModel(settingsDir: string, opts: DownloadOptions = {}): Promise<{ bytes: number }> {
  const manifest = opts.manifest ?? LOCAL_STT_MODEL_MANIFEST;
  const doFetch = opts.fetchImpl ?? fetch;
  const total = manifest.reduce((n, f) => n + f.bytes, 0);
  return exclusive('download', total, async (own) => {
    const signal = opts.signal ? AbortSignal.any([opts.signal, own]) : own;
    const progress = track(opts.onProgress);
    sweepStaging(settingsDir);
    const staged = stagingDir(settingsDir);
    let done = 0;
    try {
      for (const f of manifest) {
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
            progress(done + got, total);
            cb(null, chunk);
          },
        });
        try {
          await pipeline(Readable.fromWeb(res.body as never), meter, createWriteStream(join(staged, f.name)), { signal });
        } catch (e) {
          if (e instanceof LocalModelError) throw e;
          if (signal.aborted) throw new LocalModelError('cancelled', 'Téléchargement annulé : rien n’a été gardé.');
          throw new LocalModelError('network', `Téléchargement interrompu (${f.name}) : ${e instanceof Error ? e.message : String(e)}. Réessayez.`);
        }
        if (got !== f.bytes || h.digest('hex') !== f.sha256) throw new LocalModelError('integrity', `${f.name} : contenu différent du modèle attendu (taille ou empreinte), refusé.`);
        done += f.bytes;
      }
      await install(settingsDir, staged, 'téléchargement', manifest, signal);
      return { bytes: done };
    } finally {
      if (existsSync(staged)) rmSync(staged, { recursive: true, force: true });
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

