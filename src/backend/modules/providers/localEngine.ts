/**
 * Pilote du moteur de transcription local (R-34, CH-T) : lance `src/backend/stt-worker.ts` en processus séparé
 * (`child_process.fork` sous Node dans les essais, `utilityProcess` d'Electron dans l'application, SEC-02), une transcription
 * à la fois, délai borné, aucun réseau. Le VAD vit dans le dossier moteur `engine/vad/` (installateur :
 * `resources/engine/` ; développement : `build/engine/`). Le modèle (D-334) : `engine/models/whisper-small/` s'il est
 * livré (installateur complet, développement), sinon le modèle rangé sur le poste (`localModel.ts`, téléchargé au premier
 * usage ou copié depuis un dossier). Dossier moteur et processus remplaçables par `POS_STT_ENGINE_DIR` et
 * `POS_STT_WORKER` (essais, moteur factice) — ignorées dans l'application installée, où seul le moteur livré est admis
 * (SEC-A-2).
 */
import { nodeProcessHost, type NodeChild } from '../../util/node-process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOCAL_STT_PASSAGES_SUFFIX } from '../../../core/contracts/api/recordings';
import { LOCAL_STT_DEFAULT_TIMEOUT_MS, LOCAL_STT_MAX_SECONDS, LOCAL_STT_MODEL_FILES, LOCAL_STT_VAD_FILE } from '../../../core/providers/localStt';
import { appIsPackaged } from '../../app/packaged';
import { shippedComponentProblem } from '../../util/shipped-files';
import { distrustStationModel, stationModelDir, stationModelReady, verifiedModelProblem } from './localModel';
import { sha256 } from '../../util/hash';

/** Dossier des réglages du poste (modèle rangé sur le poste, D-334) : posé par le module à la création des gestionnaires. */
let stationDir: string | null = null;
export function configureStationModels(settingsDir: string | null): void {
  stationDir = settingsDir;
}

export interface LocalSttJob {
  wavPath: string;
  language: string | null;
  maxSeconds: number;
  threads: number;
}

export interface LocalSttOutput {
  text: string;
  segments: { startMs: number; endMs: number; text: string; speaker: null }[];
  language: string | null;
  seconds: number;
}

/** Rappels facultatifs d'une transcription : avancement (phase, `done` sur `of` échantillons de parole) et fermeture d'annulation. */
export interface LocalSttHooks {
  progress?: ((done: number, of: number, phase: 'loading' | 'vad' | 'transcribing' | 'voices' | null) => void) | null;
  /** Reçoit la fermeture qui arrête le processus du moteur (l'échec porte alors le genre `cancelled`). */
  onCancelable?: ((cancel: () => void) => void) | null;
}

/**
 * Chemins retirés d'un message du moteur (il peut recopier un chemin avec le nom de l'utilisateur) : remplacés par « … ».
 * Le message gardé dans une erreur, une trace ou le Journal n'en contient plus ; le dossier du moteur reste lisible dans
 * `engineReadiness` (détail technique de l'état du moteur, pas une trace).
 */
export function scrubPaths(text: string): string {
  return text
    .replace(/[A-Za-z]:[\\/][^\s"'<>|;,)]*/g, '…')
    .replace(/\\\\[^\s"'<>|;,)]+/g, '…')
    .replace(/(^|[\s("'])\/(?:[^\s"'<>|;,)/]+\/)*[^\s"'<>|;,)/]*/g, '$1…');
}

export class LocalSttError extends Error {
  constructor(
    readonly kind: string,
    message: string,
  ) {
    super(message);
    this.name = 'LocalSttError';
  }
}

/** Dossier moteur : `resources/engine` seul dans l'application installée (jamais la variable d'essai ni le répertoire courant — SEC-A-2, SEC-H-5) ; variable d'essai, `resources/engine`, puis `build/engine` du dépôt ailleurs. */
export function engineDir(): string {
  const res = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (appIsPackaged()) {
    if (!res) throw new LocalSttError('engine_missing', 'Dossier des ressources introuvable : le moteur de transcription est indisponible (installation incomplète).');
    return join(res, 'engine');
  }
  if (process.env.POS_STT_ENGINE_DIR) return process.env.POS_STT_ENGINE_DIR;
  if (res && existsSync(join(res, 'engine', 'vad'))) return join(res, 'engine');
  return join(process.cwd(), 'build', 'engine');
}

/** Script du processus de travail : à côté du dossier moteur seul dans l'application installée ; variable d'essai, puis `dist/` du dépôt ailleurs. */
export function workerPath(): string {
  if (appIsPackaged()) return join(engineDir(), 'stt-worker.js');
  if (process.env.POS_STT_WORKER) return process.env.POS_STT_WORKER;
  const dir = engineDir();
  if (existsSync(join(dir, 'stt-worker.js'))) return join(dir, 'stt-worker.js');
  return join(process.cwd(), 'dist', 'stt-worker.js');
}

const BUNDLED_MODEL = join('models', 'whisper-small');

/** Modèle livré avec le moteur (installateur complet, `build/engine` en développement) : présence des trois fichiers. */
function bundledModelDir(dir: string): string | null {
  const m = join(dir, BUNDLED_MODEL);
  return Object.values(LOCAL_STT_MODEL_FILES).every((f) => existsSync(join(m, f))) ? m : null;
}

/** Dossier du modèle utilisé : le modèle livré d'abord, sinon celui rangé sur le poste s'il est complet et vérifié ; `null` sinon. */
export function modelDir(): string | null {
  let dir: string;
  try {
    dir = engineDir();
  } catch {
    return null;
  }
  return bundledModelDir(dir) ?? (stationDir && stationModelReady(stationDir) ? stationModelDir(stationDir) : null);
}

/**
 * Présence lisible des fichiers du moteur (étapes du « test de connexion » local). `runtime` : moteur, VAD et processus de
 * travail présents (livrés par l'installateur) ; `model` : modèle présent (livré ou rangé sur le poste). Sans modèle, le
 * moteur est installé mais le modèle reste à télécharger ou à copier (D-334).
 */
export function engineReadiness(): { ok: boolean; detail: string; runtime: boolean; model: boolean } {
  let dir: string;
  try {
    dir = engineDir();
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e), runtime: false, model: false };
  }
  const missing = [join('vad', LOCAL_STT_VAD_FILE)].filter((p) => !existsSync(join(dir, p)));
  if (!existsSync(workerPath())) missing.push('stt-worker.js');
  if (missing.length) return { ok: false, detail: `fichiers manquants dans ${dir} : ${missing.join(', ')}`, runtime: false, model: false };
  const model = modelDir();
  if (!model) {
    const where = stationDir ? stationModelDir(stationDir) : 'dossier des réglages du poste';
    return { ok: false, detail: `modèle de transcription absent (ni dans ${join(dir, BUNDLED_MODEL)}, ni dans ${where}) : à télécharger ou à copier depuis un dossier`, runtime: true, model: false };
  }
  return { ok: true, detail: `le moteur et le modèle sont présents (${dir} ; modèle : ${model})`, runtime: true, model: true };
}

/** Une seule transcription locale à la fois (mémoire et processeur bornés, conception M). */
let running: Promise<unknown> | null = null;

/**
 * Environnement du processus de travail (SEC-H-9) : liste blanche comme celle du point
 * (`point-admin/process.ts`) — PATH et variables système nécessaires au démarrage, plus les clés métier ;
 * jamais tout `process.env`. Les aiguillages du processus factice (`POS_STUB_*`) ne passent qu'hors de
 * l'application installée.
 */
function workerEnv(job: Record<string, unknown>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH ?? '',
    POS_STT_JOB: JSON.stringify(job),
  };
  for (const k of ['SystemRoot', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'LANG']) if (process.env[k]) env[k] = process.env[k];
  if (!appIsPackaged()) for (const [k, v] of Object.entries(process.env)) if (k.startsWith('POS_STUB_') && v !== undefined) env[k] = v;
  return env;
}

/**
 * Mandat D-288, rd-4g (RD-4g) : chaque passage rendu par le moteur (`{passage:{…}}`) est ajouté au relevé posé à côté du
 * fichier de travail (`<son>` + `LOCAL_STT_PASSAGES_SUFFIX`), que `recordings.transcribe` lit si la transcription est annulée
 * ou coupée, puis efface avec le fichier de travail. Une écriture impossible ne gêne jamais la transcription (rien de gardé).
 */
function keepPassage(job: Record<string, unknown>, p: unknown): void {
  if (job.mode !== 'transcribe' || typeof job.wavPath !== 'string' || typeof p !== 'object' || p === null) return;
  const { startMs, endMs, text } = p as Record<string, unknown>;
  if (typeof startMs !== 'number' || typeof endMs !== 'number' || typeof text !== 'string' || !text.trim()) return;
  try {
    appendFileSync(job.wavPath + LOCAL_STT_PASSAGES_SUFFIX, `${JSON.stringify({ startMs, endMs, text })}\n`);
  } catch {
    /* relevé impossible : la transcription continue, aucune partielle ne sera gardée */
  }
}

/** Empreinte SHA-256 de `stt-worker.js`, fixée à la construction (`scripts/build.mjs`) ; absente dans les essais directs. */
declare const __POS_STT_WORKER_SHA256__: string | null | undefined;
let workerPinForTests: string | null = null;
/** Essais seulement : empreinte attendue quand ils simulent l'application installée (jamais lue d'une variable d'environnement). */
export function pinWorkerForTests(sha256: string | null): void {
  workerPinForTests = sha256;
}
const expectedWorkerSha256 = (): string | null => workerPinForTests ?? (typeof __POS_STT_WORKER_SHA256__ === 'string' ? __POS_STT_WORKER_SHA256__ : null);

/**
 * Contrôle du script du processus de travail avant son lancement (SAP-09, EFC-08 de l'audit du 21/12/2026) : l'installation
 * par compte le range dans un dossier que la session peut modifier ; dans l'application installée, son empreinte doit être
 * celle fixée à la construction. Rend le motif d'un refus, ou `null`. Hors de l'application installée : rien n'est contrôlé
 * (moteur d'essai, variables d'essai).
 */
export function workerIntegrityProblem(path: string, expected: string | null = expectedWorkerSha256(), packaged: boolean = appIsPackaged()): string | null {
  if (!packaged) return null;
  if (!expected) return 'l’empreinte attendue du moteur manque dans cette construction';
  let actual: string;
  try {
    actual = sha256(readFileSync(path));
  } catch {
    return 'le script du moteur est illisible';
  }
  return actual === expected ? null : 'le script du moteur a été modifié depuis l’installation';
}

const notLaunched = (problem: string): LocalSttError => new LocalSttError('spawn_failed', `Le moteur de transcription n’a pas été lancé : ${problem}. Réinstallez Project OS pour le remettre en état.`);

/**
 * Lance le processus de travail et lit son protocole JSON sur la sortie standard. Dans l'application installée, les
 * bibliothèques que ce processus charge (sherpa-onnx, détection de la parole) sont relues d'abord (V-21 de l'audit du 21/12/2026).
 */
async function spawnWorker(job: Record<string, unknown>, timeoutMs: number, hooks: LocalSttHooks = {}): Promise<{ line: Record<string, unknown>; child: NodeChild }> {
  const problem = await shippedComponentProblem('engine', engineDir());
  if (problem) throw notLaunched(problem);
  return new Promise((resolve, reject) => {
    let child: NodeChild;
    try {
      const path = workerPath();
      const tampered = workerIntegrityProblem(path);
      if (tampered) {
        reject(notLaunched(tampered));
        return;
      }
      child = nodeProcessHost().fork(path, [], { env: workerEnv(job), serviceName: 'Transcription locale' });
    } catch (e) {
      reject(new LocalSttError('spawn_failed', scrubPaths(`Le moteur de transcription n’a pas pu démarrer : ${e instanceof Error ? e.message : String(e)}`)));
      return;
    }
    // Le processus du moteur ne survit ni à l'application ni à une annulation (aucun processus orphelin).
    const killOnExit = () => child.kill();
    process.once('exit', killOnExit);
    let cancelled = false;
    hooks.onCancelable?.(() => {
      cancelled = true;
      child.kill();
    });
    let buf = '';
    let lastLine: Record<string, unknown> | null = null;
    // rd-4g : plus aucun passage relevé une fois l'issue tranchée (le relevé est alors lu puis effacé par l'appelant ;
    // une ligne tardive le recréerait dans l'espace).
    let settled = false;
    const stderr: string[] = [];
    const timer = setTimeout(() => {
      settled = true;
      child.kill();
      reject(new LocalSttError('timeout', `Transcription arrêtée après ${Math.round(timeoutMs / 60000)} min (délai maximal).`));
    }, timeoutMs);
    child.stdout.on('data', (d: Buffer) => {
      buf += d.toString('utf8');
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line) continue;
        try {
          const j = JSON.parse(line) as Record<string, unknown>;
          lastLine = j;
          if (j.passage !== undefined && !settled) keepPassage(job, j.passage);
          const p = j.progress as { phase?: string; done?: number; of?: number } | undefined;
          if (p && hooks.progress && typeof p.done === 'number' && typeof p.of === 'number') {
            const phase = p.phase === 'loading' || p.phase === 'vad' || p.phase === 'transcribing' || p.phase === 'voices' ? p.phase : null;
            hooks.progress(p.done, p.of, phase);
          }
        } catch {
          /* ligne de diagnostic non JSON : ignorée */
        }
      }
    });
    child.stderr.on('data', (d: Buffer) => {
      stderr.push(d.toString('utf8'));
      if (stderr.join('').length > 64 * 1024) stderr.splice(0, 1);
    });
    child.on('error', (e) => {
      settled = true;
      clearTimeout(timer);
      process.removeListener('exit', killOnExit);
      reject(new LocalSttError('spawn_failed', scrubPaths(`Le moteur de transcription n’a pas pu démarrer : ${e.message}`)));
    });
    // Relance 2 : issue tranchée une fois la sortie lue en entier ; l'hôte ne rend `exit` qu'après la fin des deux sorties
    // (`node-process.ts`), aucun passage reçu n'est perdu.
    child.on('exit', (code) => finish(code));
    function finish(code: number | null) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      process.removeListener('exit', killOnExit);
      if (cancelled) reject(new LocalSttError('cancelled', 'Transcription annulée : rien n’a été conservé.'));
      else if (lastLine && lastLine.ok === true) resolve({ line: lastLine, child });
      else if (lastLine && lastLine.ok === false) {
        const err = lastLine.error as { kind?: string; message?: string } | undefined;
        reject(new LocalSttError(err?.kind ?? 'failed', scrubPaths(err?.message ?? 'Transcription locale échouée.')));
      } else reject(new LocalSttError('crashed', scrubPaths(`Le moteur de transcription s’est arrêté sans résultat (code ${code}). ${stderr.join('').slice(-400)}`.trim())));
    }
  });
}

/** Transcription locale en cours sur ce poste (le modèle ne se remplace pas pendant ce temps, D-334). */
export function localTranscriptionBusy(): boolean {
  return running !== null;
}

async function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  if (running) throw new LocalSttError('busy', 'Une transcription est déjà en cours sur ce poste : elle se termine avant la suivante.');
  const p = fn();
  running = p.catch(() => undefined);
  try {
    return await p;
  } finally {
    running = null;
  }
}

/**
 * Modèle contrôlé avant usage (EFC-09 de l'audit du 21/12/2026) : ses fichiers sont dans un dossier que la session peut
 * modifier, et l'état affiché n'en relit que la taille. Dans l'application installée, leurs empreintes sont relues une fois
 * par lancement ; un modèle rangé sur le poste et devenu différent perd son témoin (l'écran propose de le réinstaller).
 * Hors de l'application installée : rien n'est contrôlé (modèle d'essai), comme pour le script du moteur.
 */
async function trustedModelDir(): Promise<string | null> {
  const dir = modelDir();
  if (!dir || !appIsPackaged()) return dir;
  const problem = await verifiedModelProblem(dir);
  if (!problem) return dir;
  if (problem.kind === 'unreadable') {
    throw new LocalSttError('model_unreadable', `Le modèle de transcription n’a pas pu être lu (${problem.file}) : un autre programme l’utilise peut-être (antivirus, sauvegarde). Recommencez dans un instant.`);
  }
  const onStation = stationDir !== null && dir === stationModelDir(stationDir);
  if (onStation) distrustStationModel(stationDir!);
  throw new LocalSttError(
    'model_modified',
    `Le modèle de transcription a changé depuis son installation (${problem.file}) : il n’a pas été utilisé. ${onStation ? 'Téléchargez-le de nouveau, ou copiez-le depuis un dossier.' : 'Réinstallez Project OS pour le remettre en état.'}`,
  );
}

/** Transcription par le moteur du poste ; `hooks` (facultatif) reçoit l'avancement et la fermeture d'annulation. */
export async function runLocalTranscription(job: LocalSttJob, timeoutMs = LOCAL_STT_DEFAULT_TIMEOUT_MS, hooks: LocalSttHooks = {}): Promise<LocalSttOutput> {
  return exclusive(async () => {
    // Une annulation demandée pendant ce contrôle est gardée par le suivi : elle arrête le moteur dès son lancement.
    const model = await trustedModelDir();
    const { line } = await spawnWorker({ mode: 'transcribe', engineDir: engineDir(), modelDir: model, ...job }, timeoutMs, hooks);
    return (line.result ?? {}) as LocalSttOutput;
  });
}

/** Qui a parlé quand (D-1073) : `voice` est un numéro arbitraire, sans nom ; aucune empreinte de voix ne sort du processus. */
export interface VoiceTurn {
  startMs: number;
  endMs: number;
  voice: number;
}

/** Séparation des voix d'un son préparé, par le moteur du poste (`recordings.separateVoices`) ; une seule tâche à la fois. */
export async function runVoiceSeparation(job: { wavPath: string; voices: number | null }, hooks: LocalSttHooks = {}): Promise<VoiceTurn[]> {
  return exclusive(async () => {
    const { line } = await spawnWorker({ mode: 'voices', engineDir: engineDir(), maxSeconds: LOCAL_STT_MAX_SECONDS, threads: 2, ...job }, LOCAL_STT_DEFAULT_TIMEOUT_MS, hooks);
    const turns = (line.result as { turns?: unknown } | undefined)?.turns;
    if (!Array.isArray(turns)) throw new LocalSttError('failed', 'Le moteur n’a pas rendu les tours de parole.');
    return turns.filter((t): t is VoiceTurn => !!t && [t.startMs, t.endMs, t.voice].every((n) => typeof n === 'number' && Number.isFinite(n)) && t.endMs > t.startMs);
  });
}

/** Contrôle du moteur du poste (« test de connexion » d'une connexion locale) : fichiers, chargement, essai sur un court silence. */
export async function localSelfTest(timeoutMs = 5 * 60 * 1000): Promise<{ ok: boolean; detail: string; engine: Record<string, unknown> | null }> {
  try {
    const { line } = await spawnWorker({ mode: 'selftest', engineDir: engineDir(), modelDir: await trustedModelDir(), maxSeconds: 0, threads: 2 }, timeoutMs);
    const r = line.result as { engine?: Record<string, unknown> } | undefined;
    // Les versions du moteur restent en donnée (`engine`), pas dans la phrase montrée.
    return { ok: true, detail: 'Le contrôle du moteur a réussi.', engine: r?.engine ?? null };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.message : String(e), engine: null };
  }
}
