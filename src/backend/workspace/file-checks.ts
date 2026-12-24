/**
 * Contrôle des fichiers conservés sans faire attendre l'ouverture (D-379, DATA-N05).
 *
 * À l'ouverture, chaque fichier conservé est seulement « regardé » : présence, nature (ni lien ni dossier) et taille, une
 * lecture d'attributs par fichier. Son empreinte n'est relue que plus tard, en arrière-plan et un fichier à la fois, sauf si
 * ce poste l'a déjà vérifiée et que rien n'a changé depuis (même taille, mêmes dates de modification et de changement). Un
 * écart trouvé en arrière-plan rejoint la liste « Fichiers à vérifier » (D-372). La sauvegarde garde sa vérification complète
 * (empreinte de chaque fichier, sans mémoire) ; « Vérifier les fichiers » relit tout sur demande.
 *
 * La mémoire du poste (`fichiers-verifies.json` dans les réglages) ne contient que des tailles, des dates, et les marques des chemins et des
 * contenus : leurs empreintes, calculées avec la clé du magasin de l'Espace de travail (D-500). Une empreinte simple dirait à qui possède un
 * document que cet Espace de travail l'a aussi. Illisible : ignorée (tout est relu en arrière-plan), jamais bloquante ; d'avant ces marques :
 * retirée.
 */
import { logTech, systemCodeOf } from '../app/tech-log';
import { createHash, createHmac, hkdfSync } from 'node:crypto';
import { closeSync, openSync, readFileSync, readSync, rmSync, type Stats } from '../util/fs';
import { open } from 'node:fs/promises';
import { keptAt } from '../util/kept-files';
import type { Db } from '../db/sqlite';
import { writeFileAtomic } from '../util/files';
import { CONTENTS_KEY_BYTES, contentsKeyOf } from './contents-key';
import { isAltered } from './kept-contents';
import { attachmentFiles, damagedFilesOf, lookAtFile, type LookedFile, requiredFiles, setDamagedFiles, type FileProblem, type FileProblemKind, type RequiredFile, type SkippedDocuments } from './integrity';

export const VERIFIED_FILES_FILE = 'fichiers-verifies.json';
const VERSION = 2;
/** Au-delà, la mémoire d'un espace n'est plus complétée (jamais un fichier de réglages démesuré) : le reste est relu à chaque ouverture. */
const MAX_ENTRIES_PER_WORKSPACE = 50_000;

/** Marque d'un chemin ou d'un contenu, que seule la clé de cet Espace de travail permet de recalculer. */
type Mark = (kind: 'chemin' | 'contenu', text: string) => string;
const marks = new WeakMap<Db, Mark>();
/** `null` : base d'avant D-500, encore sans clé ; rien n'est retenu. */
function markOf(db: Db): Mark | null {
  const known = marks.get(db);
  if (known) return known;
  const contents = contentsKeyOf(db);
  if (contents === null) return null;
  const key = Buffer.from(hkdfSync('sha256', contents.key, Buffer.alloc(0), 'project-os/fichiers-verifies/2', CONTENTS_KEY_BYTES));
  const mark: Mark = (kind, text) => createHmac('sha256', key).update(`${kind}:${text}`).digest('hex').slice(0, 32);
  marks.set(db, mark);
  return mark;
}

/** Repère d'un fichier dont ce poste a vérifié l'empreinte : taille, dates (ms) et marque du contenu vérifié. */
type Stamp = [size: number, mtimeMs: number, ctimeMs: number, content: string];

/** Mémoire des vérifications de ce poste, par espace. `null` en essai ou sans dossier de réglages : rien n'est retenu. */
export class VerifiedFiles {
  private data: Record<string, Record<string, Stamp>> = {};
  private loaded = false;
  constructor(private readonly file: string | null) {}

  /** Appelée à chaque ouverture : une mémoire d'avant les marques est retirée, même quand l'ouverture ne s'en sert pas. */
  load(): void {
    if (this.loaded) return;
    this.loaded = true;
    if (!this.file) return;
    try {
      const raw = JSON.parse(readFileSync(this.file, 'utf8')) as { version?: unknown; workspaces?: unknown };
      if (raw.version === VERSION && raw.workspaces && typeof raw.workspaces === 'object') this.data = raw.workspaces as Record<string, Record<string, Stamp>>;
      else if (typeof raw.version === 'number' && raw.version < VERSION) rmSync(this.file, { force: true });
    } catch {
      this.data = {};
    }
  }

  matches(mark: Mark | null, workspaceId: string, file: RequiredFile, st: Stats): boolean {
    this.load();
    const s = mark === null ? undefined : this.data[workspaceId]?.[mark('chemin', file.path)];
    return Array.isArray(s) && s[0] === st.size && s[1] === st.mtimeMs && s[2] === st.ctimeMs && file.sha256 !== null && s[3] === mark!('contenu', file.sha256);
  }

  remember(mark: Mark | null, workspaceId: string, path: string, st: Stats, sha256: string): void {
    this.load();
    if (mark === null) return;
    const ws = (this.data[workspaceId] ??= {});
    const key = mark('chemin', path);
    if (!(key in ws) && Object.keys(ws).length >= MAX_ENTRIES_PER_WORKSPACE) return;
    ws[key] = [st.size, st.mtimeMs, st.ctimeMs, mark('contenu', sha256)];
  }

  forget(mark: Mark | null, workspaceId: string, path: string): void {
    this.load();
    if (mark !== null) delete this.data[workspaceId]?.[mark('chemin', path)];
  }

  /** Écrit la mémoire, en ne gardant pour cet espace que les chemins encore conservés. Un échec d'écriture n'est jamais bloquant. */
  flush(mark: Mark | null, workspaceId: string, keep: ReadonlySet<string>): void {
    this.load();
    if (mark === null) return;
    const ws = this.data[workspaceId];
    const kept = new Set([...keep].map((path) => mark('chemin', path)));
    if (ws) for (const key of Object.keys(ws)) if (!kept.has(key)) delete ws[key];
    if (!this.file) return;
    try {
      writeFileAtomic(this.file, JSON.stringify({ version: VERSION, workspaces: this.data }), { failure: 'Mémoire des fichiers vérifiés non écrite' });
    } catch {
      /* mémoire seulement : la prochaine ouverture relira ces fichiers en arrière-plan */
    }
  }
}

/** Avancement du contrôle en arrière-plan d'un espace ouvert. */
/** `failed` (RCD-17) : contrôle arrêté par une erreur, jamais montré comme terminé ; `stopped` seul : arrêt voulu (fermeture, relance). */
interface Progress { total: number; done: number; generation: number; stopped: boolean; failed?: boolean; finished: Promise<void> }
const progress = new WeakMap<Db, Progress>();
/** Espace ouvert : son dossier, son identifiant et la mémoire du poste, pour « Vérifier les fichiers ». */
const contexts = new WeakMap<Db, { directory: string; workspaceId: string; verified: VerifiedFiles }>();

/** Rattache à la base ouverte ce qu'il faut pour relire ses fichiers sur demande. */
export function attachFileChecks(db: Db, directory: string, workspaceId: string, verified: VerifiedFiles): void {
  contexts.set(db, { directory, workspaceId, verified });
}

/** Fin du contrôle en arrière-plan en cours (essais, « Vérifier les fichiers »). */
export const fileChecksFinished = (db: Db): Promise<void> => progress.get(db)?.finished ?? Promise.resolve();

/**
 * « Vérifier les fichiers » : relit maintenant l'empreinte de tous les fichiers conservés, sans la mémoire du poste. La liste
 * « Fichiers à vérifier » est refaite à partir de ce relevé. Rend le nombre de fichiers lus et d'écarts.
 */
export async function verifyAllFiles(db: Db, skipDocuments: boolean): Promise<{ checked: number; problems: number }> {
  const c = contexts.get(db);
  if (!c) return { checked: 0, problems: damagedFilesOf(db).length };
  stopFileChecks(db);
  const inspected = quickInspect(db, c.directory, c.workspaceId, c.verified, { skipDocuments, withAttachments: true, full: true });
  setDamagedFiles(db, inspected.problems);
  const run = verifyInBackground(db, c.directory, c.workspaceId, c.verified, inspected.required, inspected.toHash);
  await run;
  return { checked: new Set(inspected.required.map((f) => f.path)).size, problems: new Set(damagedFilesOf(db).map((p) => p.path)).size };
}

/** État montré à l'écran : fichiers encore à relire, et compteur qui change quand la liste « Fichiers à vérifier » change. */
export function fileCheckProgress(db: Db): { pending: number; total: number; generation: number; interrupted: boolean; unchecked: number } {
  const p = progress.get(db);
  if (!p) return { pending: 0, total: 0, generation: 0, interrupted: false, unchecked: 0 };
  // RCD-17 (audit du 21/12/2026) : contrôle interrompu par une erreur : plus rien en cours (`pending` à 0, l'écran cesse de
  // relire), mais dit « interrompu », avec le nombre de fichiers non relus ; « Vérifier les fichiers » le relance.
  if (p.failed) return { pending: 0, total: p.total, generation: p.generation, interrupted: true, unchecked: p.total - p.done };
  return { pending: p.stopped ? 0 : p.total - p.done, total: p.total, generation: p.generation, interrupted: false, unchecked: 0 };
}

/** Arrête le contrôle en arrière-plan (fermeture de l'espace). */
export function stopFileChecks(db: Db): void {
  const p = progress.get(db);
  if (p) p.stopped = true;
}

/**
 * Relevé rapide à l'ouverture : écarts visibles sans lire le contenu (absent, lien, autre élément, illisible, autre taille), et
 * liste des fichiers dont l'empreinte reste à relire. `full` : aucune mémoire, tous les fichiers à relire.
 */
export function quickInspect(
  db: Db,
  directory: string,
  workspaceId: string,
  verified: VerifiedFiles,
  opts: { skipDocuments?: SkippedDocuments; withAttachments?: boolean; full?: boolean } = {},
): { required: RequiredFile[]; problems: FileProblem[]; toHash: RequiredFile[] } {
  const required = [...requiredFiles(db, opts.skipDocuments), ...(opts.withAttachments ? attachmentFiles(db) : [])];
  const mark = markOf(db);
  const looked = new Map<string, LookedFile>();
  const problems: FileProblem[] = [];
  const toHash: RequiredFile[] = [];
  for (const file of required) {
    let state = looked.get(file.path);
    if (!state) {
      state = lookAtFile(db, directory, file);
      looked.set(file.path, state);
    }
    if (state.kind !== 'file') problems.push({ ...file, problem: state.kind });
    // Dans le magasin, un contenu porte son empreinte : la taille qu'annonce la ligne ne le condamne pas, il est relu.
    else if (file.size !== null && file.size !== state.st.size && (file.sha256 === null || !isInStore(state))) problems.push({ ...file, problem: 'altered' });
    else if (file.sha256 !== null && (opts.full || !verified.matches(mark, workspaceId, file, state.st))) toHash.push(file);
  }
  // Rien à relire : la mémoire du poste est tout de même ramenée aux fichiers encore cités (fichiers effacés oubliés).
  if (toHash.length === 0) verified.flush(markOf(db), workspaceId, new Set(required.map((f) => f.path)));
  return { required, problems, toHash };
}

/** Fichiers encore cités par la base (documents compris, où qu'ils soient rangés) : sert à écarter un fichier effacé entre-temps. */
function stillCitedPaths(db: Db): Set<string> {
  return new Set([...requiredFiles(db), ...attachmentFiles(db)].map((f) => f.path));
}

/**
 * Après un effacement définitif (corbeille, projet) : « Fichiers à vérifier » ne garde que les fichiers encore cités, pour
 * ne jamais nommer ni proposer de remplacer un fichier effacé.
 */
export function pruneDamagedFiles(db: Db): void {
  const list = damagedFilesOf(db);
  if (list.length === 0) return;
  const cited = stillCitedPaths(db);
  const kept = list.filter((p) => cited.has(p.path));
  if (kept.length === list.length) return;
  setDamagedFiles(db, kept);
  const state = progress.get(db);
  if (state) state.generation++;
}

/** Le passage au chiffré vient de relire ce contenu en entier dans le magasin : une copie qu'il a refaite n'est plus à vérifier. */
export function forgetRepaired(db: Db, directory: string, sha256: string): void {
  const list = damagedFilesOf(db);
  const kept = list.filter((p) => p.sha256 !== sha256 || !isInStore(lookAtFile(db, directory, p)));
  if (kept.length === list.length) return;
  setDamagedFiles(db, kept);
  const state = progress.get(db);
  if (state) state.generation++;
}
const isInStore = (looked: LookedFile): boolean => looked.kind === 'file' && keptAt(looked.path) !== null;

/** Empreinte d'un fichier lue par blocs de 1 Mio, sans bloquer la partie locale (lecture asynchrone). */
async function hashAsync(path: string, isStopped: () => boolean): Promise<string | null> {
  const handle = await open(path, 'r');
  try {
    const hash = createHash('sha256');
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    for (;;) {
      if (isStopped()) return null;
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
      if (!bytesRead) break;
      hash.update(buffer.subarray(0, bytesRead));
    }
    return hash.digest('hex');
  } finally {
    await handle.close();
  }
}

/** Empreinte d'un contenu gardé chiffré, qui ne se lit que par `util/fs.ts` : la main est rendue avant chaque bloc. */
async function hashKept(path: string, isStopped: () => boolean): Promise<string | null> {
  const fd = openSync(path, 'r');
  try {
    const hash = createHash('sha256'), buffer = Buffer.allocUnsafe(1024 * 1024);
    for (;;) {
      await new Promise<void>((resolve) => setImmediate(resolve));
      if (isStopped()) return null;
      const n = readSync(fd, buffer, 0, buffer.length, null);
      if (n === 0) return hash.digest('hex');
      hash.update(buffer.subarray(0, n));
    }
  } finally {
    closeSync(fd);
  }
}

/**
 * Relit en arrière-plan l'empreinte des fichiers `toHash`, un à la fois. Un écart s'ajoute à « Fichiers à vérifier » ; un
 * fichier conforme est retenu dans la mémoire du poste (sauf s'il a changé pendant sa lecture). S'arrête à la fermeture.
 */
export async function verifyInBackground(
  db: Db,
  directory: string,
  workspaceId: string,
  verified: VerifiedFiles,
  required: readonly RequiredFile[],
  toHash: readonly RequiredFile[],
): Promise<void> {
  const previous = progress.get(db);
  if (previous) previous.stopped = true;
  let finish = () => {};
  const state: Progress = { total: toHash.length, done: 0, generation: (previous?.generation ?? 0) + 1, stopped: false, finished: new Promise((r) => (finish = r)) };
  progress.set(db, state);
  try {
    await hashAll(db, directory, workspaceId, verified, required, toHash, state);
  } catch (e) {
    state.stopped = true;
    state.failed = true;
    // RCD-17 : écrit au journal technique du poste (code système seulement : ni chemin ni nom de fichier).
    logTech({ code: 'FILE_CHECK_FAILED', count: state.total - state.done, systemCode: systemCodeOf(e) });
    throw e;
  } finally {
    finish();
  }
}

async function hashAll(
  db: Db,
  directory: string,
  workspaceId: string,
  verified: VerifiedFiles,
  required: readonly RequiredFile[],
  toHash: readonly RequiredFile[],
  state: Progress,
): Promise<void> {
  const isStopped = () => state.stopped;
  const results = new Map<string, { sha: string } | { problem: FileProblemKind }>();
  for (const file of toHash) {
    if (isStopped()) return;
    let result = results.get(file.path);
    if (!result) {
      const before = lookAtFile(db, directory, file);
      if (before.kind !== 'file') result = { problem: before.kind };
      else {
        let sha: string | null | { problem: FileProblemKind };
        try {
          sha = await (keptAt(before.path) === null ? hashAsync : hashKept)(before.path, isStopped);
        } catch (e) {
          sha = { problem: isAltered(e) ? 'altered' : 'unreadable' };
        }
        if (sha === null) return; // arrêté pendant la lecture
        if (typeof sha !== 'string') result = sha;
        else {
          result = { sha };
          const after = lookAtFile(db, directory, file);
          // Retenu seulement si le fichier n'a pas bougé pendant sa lecture et correspond à ce qui est enregistré.
          if (after.kind === 'file' && after.st.size === before.st.size && after.st.mtimeMs === before.st.mtimeMs && sha === file.sha256) {
            verified.remember(markOf(db), workspaceId, file.path, after.st, sha);
          }
        }
      }
      results.set(file.path, result);
    }
    const problem: FileProblemKind | null = 'problem' in result ? result.problem : result.sha !== file.sha256 ? 'altered' : null;
    if (isStopped()) return;
    // Un fichier effacé (corbeille, projet) pendant la relecture n'est pas un fichier abîmé.
    if (problem && !stillCitedPaths(db).has(file.path)) {
      state.done++;
      continue;
    }
    if (problem) {
      verified.forget(markOf(db), workspaceId, file.path);
      const list = damagedFilesOf(db);
      if (!list.some((p) => p.path === file.path && p.table === file.table)) {
        setDamagedFiles(db, [...list, { ...file, problem }]);
        state.generation++;
      }
    }
    state.done++;
  }
  verified.flush(markOf(db), workspaceId, new Set(required.map((f) => f.path)));
}
