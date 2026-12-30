/**
 * Opérations longues du module de sauvegarde : une seule à la fois, progression consultable,
 * annulation coopérative, dossiers temporaires marqués pour être nettoyés après une interruption
 * brutale (arrêt de l'application, coupure de courant).
 */
import { closeSync, existsSync, fsyncSync, lstatSync, openSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { hostname, uptime } from 'node:os';
import { join, resolve } from 'node:path';
import type { BackupOperationKind, BackupProgress } from '../../../core/contracts/api/backup';
import { PosError } from '../../../core/contracts/errors';
import { removeTreeSync, renameWithRetrySync, syncDirectory } from '../../util/files';
import { OPERATION_MARKER_FILE } from '../../workspace/layout';

export interface Progress {
  phase: string;
  doneBytes: number;
  totalBytes: number;
  currentEntry: string | null;
}

/** Contrôle d'une opération : annulation et remontée de progression. */
export interface RunControl {
  signal?: AbortSignal | undefined;
  onProgress?: ((p: Progress) => void) | undefined;
  /** Vrai une fois fermé l'Espace de travail que l'opération lit : elle s'arrête comme si on l'avait demandé. */
  isClosed?: (() => boolean) | undefined;
}

export const cancelledError = () =>
  new PosError('CANCELLED', 'Opération annulée à votre demande. Aucun fichier partiel n’a été conservé.', { cancelled: true });

export function throwIfAborted(ctl: RunControl | undefined): void {
  if (ctl?.signal?.aborted || ctl?.isClosed?.()) throw cancelledError();
}

/** Rend la main à la boucle d'événements (IPC, minuteurs) entre deux blocs de travail. */
export const yieldToLoop = () => new Promise<void>((r) => setImmediate(r));

/**
 * Exécute un générateur en rendant la main entre deux pas ; l'annulation est injectée dans le générateur. Un pas qui rend une promesse
 * est attendu avant la suite, et son échec est injecté de même.
 */
export async function runAsync<T>(gen: Generator<unknown, T>, ctl?: RunControl): Promise<T> {
  let r = gen.next();
  while (!r.done) {
    let failed: { error: unknown } | null = null;
    if (r.value instanceof Promise) await r.value.catch((error: unknown) => (failed = { error }));
    else await yieldToLoop();
    const failure = failed as { error: unknown } | null;
    r = failure ? gen.throw(failure.error) : ctl?.signal?.aborted ? gen.throw(cancelledError()) : gen.next();
  }
  return r.value;
}

/* ------------------------------------------------------------------ Suivi dans l'application */

interface Current extends Progress {
  operation: BackupOperationKind;
  startedAt: string;
  controller: AbortController;
  /** Passage de la sauvegarde programmée (SAV-4) : nommé dans le refus des autres opérations, annulation réservée. */
  scheduled: boolean;
  /** Espace du passage programmé, pris à son lancement (D-253) ; `null` hors programmation. */
  workspaceId: string | null;
}

/** Avancement en pour cent, entier ; 0 tant que le volume total n'est pas connu. */
function percent(c: Progress): number {
  return c.totalBytes > 0 ? Math.min(100, Math.floor((c.doneBytes / c.totalBytes) * 100)) : 0;
}

export class OperationTracker {
  private current: Current | null = null;

  /**
   * Une seule opération à la fois, sans préemption. Le refus est rendu tel quel par les appelants : pendant un passage de la
   * sauvegarde programmée, il la nomme et dit quoi faire (fiche SAV, § 4.A 6).
   */
  async run<T>(operation: BackupOperationKind, phase: string, fn: (ctl: RunControl) => Promise<T>, opts: { scheduled?: boolean; workspaceId?: string } = {}): Promise<T> {
    const busy = this.current;
    if (busy) {
      if (busy.scheduled) {
        throw new PosError(
          'CONFLICT',
          `Une sauvegarde programmée est en cours (${percent(busy)} %) : annulez-la depuis « Sauvegarde et restauration » ou attendez sa fin.`,
          { running: busy.operation, scheduled: true },
        );
      }
      throw new PosError('CONFLICT', 'Une sauvegarde, une vérification, une restauration ou un export est déjà en cours. Attendez sa fin ou annulez-la.', {
        running: busy.operation,
      });
    }
    const controller = new AbortController();
    const cur: Current = {
      operation,
      phase,
      doneBytes: 0,
      totalBytes: 0,
      currentEntry: null,
      startedAt: new Date().toISOString(),
      controller,
      scheduled: opts.scheduled === true,
      workspaceId: opts.scheduled === true ? (opts.workspaceId ?? null) : null,
    };
    this.current = cur;
    try {
      return await fn({
        signal: controller.signal,
        onProgress: (p) => Object.assign(cur, p),
      });
    } finally {
      this.current = null;
    }
  }

  progress(): BackupProgress | null {
    const c = this.current;
    if (!c) return null;
    return {
      operation: c.operation,
      phase: c.phase,
      doneBytes: c.doneBytes,
      totalBytes: c.totalBytes,
      currentEntry: c.currentEntry,
      startedAt: c.startedAt,
      cancelling: c.controller.signal.aborted,
      scheduled: c.scheduled,
      workspaceId: c.workspaceId,
    };
  }

  /** Vrai pendant un passage de la sauvegarde programmée. */
  scheduledRunning(): boolean {
    return this.current?.scheduled === true;
  }

  /** Espace du passage programmé en cours, ou `null` (D-253). */
  scheduledWorkspaceId(): string | null {
    return this.current?.scheduled === true ? this.current.workspaceId : null;
  }

  cancel(): boolean {
    if (!this.current || this.current.controller.signal.aborted) return false;
    this.current.controller.abort();
    return true;
  }
}

/* ------------------------------------------------------------------ Dossiers temporaires marqués */

/** Préfixe des dossiers de travail posés à côté d'une sauvegarde, reconnu pour le nettoyage après une interruption. */
export const CREATE_TEMP_PREFIX = '.posbackup-en-cours-';

export const MARKER_FILE = OPERATION_MARKER_FILE;

interface Marker {
  pid: number;
  host: string;
  startedAt: string;
  kind: string;
}

/**
 * Dossiers temporaires créés par ce programme : `true` tant que l'opération s'en sert. Un dossier qui reste après elle (support retiré
 * pendant l'écriture) porte la marque d'un programme toujours en marche : sans cette liste, il restait jusqu'au redémarrage.
 */
const ownTemps = new Map<string, boolean>();

/** Heure de lancement de ce programme : une marque de son numéro mais plus ancienne vient d'un programme arrêté, dont il a repris le numéro. */
const LAUNCHED_AT = Date.now() - process.uptime() * 1000;

/** L'opération est finie, son dossier retiré ou non : s'il reste, ou revient avec son support, la suivante le retire. */
export const releaseTemp = (dir: string): void => void ownTemps.set(resolve(dir), false);

/** La marque est sur le disque, entière, avant la première donnée : une coupure de courant la laissait vide, et le reste ne partait plus (D-1282). */
export function writeMarker(dir: string, kind: string): void {
  // Avant l'écriture : la marque manque si le support est retiré aussitôt.
  ownTemps.set(resolve(dir), true);
  const m: Marker = { pid: process.pid, host: hostname(), startedAt: new Date().toISOString(), kind };
  try {
    const written = join(dir, `${MARKER_FILE}${PARTIAL_MARKER}`);
    const fd = openSync(written, 'wx');
    try {
      writeFileSync(fd, JSON.stringify(m));
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameWithRetrySync(written, join(dir, MARKER_FILE));
    syncDirectory(dir);
  } catch (e) {
    releaseTemp(dir);
    throw e;
  }
}

const PARTIAL_MARKER = '.partiel';

/** Marque posée avant le dernier démarrage de l'ordinateur : son programme n'est plus là, même si un autre a repris son numéro. */
const CLOCK_SLACK_MS = 5_000;
const beforeBoot = (startedAt: string): boolean => Date.parse(startedAt) < Date.now() - uptime() * 1000 - CLOCK_SLACK_MS;

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/** Délai au-delà duquel un dossier temporaire d'un autre poste (lecteur partagé) est considéré abandonné. */
const FOREIGN_STALE_MS = 24 * 3600 * 1000;

/**
 * Supprime, dans `parent`, les dossiers temporaires `prefix*` laissés par une opération interrompue :
 * dossier de ce programme dont l'opération est finie, marqueur d'un processus disparu sur ce poste (ou de notre numéro, posé
 * avant notre lancement), marqueur d'un autre poste vieux de plus de 24 h, ou
 * (`legacyWithoutMarker`) dossier sans marqueur créé par une version antérieure. Retourne les dossiers supprimés.
 */
export const cleanStaleTemps = (parent: string, prefix: string | RegExp, opts: { legacyWithoutMarker?: boolean } = {}): string[] => sweepTemps(parent, prefix, opts).removed;

/** Le même ménage ; `left` : les restes qui n'ont pas pu partir (fichier retenu), ou dont la marque illisible ne dit pas s'ils servent encore. */
export function sweepTemps(parent: string, prefix: string | RegExp, opts: { legacyWithoutMarker?: boolean } = {}): { removed: string[]; left: string[] } {
  const removed: string[] = [];
  const left: string[] = [];
  if (!existsSync(parent)) return { removed, left };
  let names: string[];
  try {
    names = readdirSync(parent);
  } catch {
    return { removed, left };
  }
  for (const name of names) {
    if (!(typeof prefix === 'string' ? name.startsWith(prefix) : prefix.test(name))) continue;
    const dir = join(parent, name);
    let known = false;
    try {
      if (!statSync(dir).isDirectory()) continue;
      const markerPath = join(dir, MARKER_FILE);
      let stale = false;
      const own = ownTemps.get(resolve(dir));
      if (own !== undefined) stale = !own;
      else if (existsSync(markerPath)) {
        let m: Marker | null = null;
        try {
          m = JSON.parse(readFileSync(markerPath, 'utf8')) as Marker;
        } catch (e) {
          // Lecture refusée (antivirus, partage) : elle ne dit rien d'une opération peut-être en cours, sur ce poste ou un autre.
          if (!(e instanceof SyntaxError)) {
            left.push(dir);
            continue;
          }
        }
        if (!m) {
          // Vide ou coupée : version antérieure arrêtée par une coupure de courant.
          const written = statSync(markerPath).mtime;
          stale = beforeBoot(written.toISOString()) || Date.now() - written.getTime() > FOREIGN_STALE_MS;
          if (!stale) left.push(dir);
        }
        // Notre numéro, chemin inconnu de `ownTemps` : peut-être notre dossier en cours sous un autre nom (casse, lien, lecteur relié).
        else if (m.host === hostname()) stale = m.pid === process.pid ? Date.parse(m.startedAt) < LAUNCHED_AT : beforeBoot(m.startedAt) || !processAlive(m.pid);
        else stale = Date.now() - Date.parse(m.startedAt) > FOREIGN_STALE_MS;
      } else {
        stale = !!opts.legacyWithoutMarker;
      }
      if (stale) {
        known = true;
        removeStale(dir);
        ownTemps.delete(resolve(dir));
        removed.push(dir);
      }
    } catch {
      /* dossier inaccessible, ou élément retenu (verrou) : laissé en place, marqueur compris, repris à l'opération suivante */
      if (known && existsSync(dir)) left.push(dir);
    }
  }
  return { removed, left };
}

/**
 * Retrait d'un dossier temporaire abandonné, sans `rmSync` (constat M2 de l'audit des retraits récursifs) : les restes
 * d'une restauration contiennent les contenus du magasin en 0o400. Constaté sous Windows (recette XLSB du 2026-10-15) :
 * le `rmSync` du processus principal d'Electron a levé EPERM sur un dossier de fichiers en lecture seule (cause déduite des sources, non exécutée : l'attribut lecture seule). Déduit du code,
 * non exécuté sous Windows : le refus était avalé ici et les copies des données s'accumulaient. `removeTreeSync`
 * (util/files.ts) passe par libuv, dont l'effacement ignore cet attribut (lu dans les sources de Node 24.21.0) ; appelant
 * synchrone (`createSteps` est un générateur synchrone), aucune reprise ici : un élément retenu arrête le retrait, le
 * dossier est repris à l'opération suivante. Le marqueur est retiré en dernier : un retrait arrêté en chemin laisse un
 * dossier toujours reconnu comme abandonné. Un lien au nom d'un temporaire est retiré lui-même, jamais suivi.
 */
function removeStale(dir: string): void {
  if (lstatSync(dir).isDirectory()) {
    for (const name of readdirSync(dir)) if (name !== MARKER_FILE) removeTreeSync(join(dir, name));
  }
  removeTreeSync(dir);
}

/**
 * Fin d'une opération : son dossier est retiré, marque en dernier. Retrait refusé (antivirus, fichier retenu, support retiré) : l'issue de
 * l'opération n'en change pas, et le reste, toujours marqué, part à l'opération suivante, même après un redémarrage.
 */
export function finishTemp(dir: string): void {
  try {
    removeStale(dir);
  } catch {
    /* laissé en place, marqué */
  }
  releaseTemp(dir);
}
