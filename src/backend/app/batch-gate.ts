/**
 * Lot atomique de l'écran (audit du 2026-12-11, constat DATA-01, décision D-314).
 *
 * Un geste de l'écran fait de plusieurs appels (copie d'un projet, décalage du Gantt, nivellement, copie d'une carte ou
 * d'un tableau, conversion d'une case en carte, saisie rapide du Kanban) s'exécute dans **une seule transaction** :
 * `batch.begin` l'ouvre, chaque appel marqué du numéro du lot y écrit (SAVEPOINT), `batch.commit` valide le tout,
 * `batch.abort` annule le tout. Le processus arrêté avant la validation ne laisse rien : SQLite annule la transaction
 * ouverte à la réouverture. Critère d'acceptation : une copie interrompue est complète ou absente.
 *
 * Isolement : tant qu'un lot est ouvert, tout autre appel de l'écran (lecture comprise) attend sa fin, dans l'ordre
 * d'arrivée ; un second `batch.begin` attend aussi. Un lot sans appel depuis `idleMs` est annulé (écran fermé, geste
 * abandonné) ; un appel marqué d'un lot qui n'est plus ouvert est refusé (`CONFLICT`), sans rien écrire.
 *
 * Dossiers partagés (D-490) : un appel ordinaire qui en attend un sort de la file pendant l'attente et y revient avant de toucher de
 * nouveau la base (`shared/call-place.ts`) : un serveur muet ne retient pas le début d'un lot. Dans un lot, il y reste ; un silence de
 * `SHARED_FOLDER_RULES.batchMs` annule le lot entier. Les partages déjà utilisés sont essayés juste avant l'ouverture, hors de la file.
 *
 * Limites (D-314) : les écritures de fond par `tx` faites pendant un lot entrent dans ce lot (la sauvegarde programmée,
 * elle, attend la fin du lot) ; `outsideOperation` est refusée pendant un lot ; deux `withBatch` imbriqués s'attendraient ;
 * un fichier copié sur le disque par un appel du lot est retiré si le lot est annulé par ce processus et que l'appel l'a
 * inscrit (`session.onBatchAbort`, D-345) ; sinon, ou si le processus est arrêté avant la validation, il reste dans `files/`
 * sans ligne qui le cite : la sauvegarde ne l'emporte pas, et il est mis de côté (jamais effacé) à une ouverture de l'espace
 * 24 h plus tard (`workspace/orphan-files.ts`, D-420), dans la liste fermée des dossiers que ce relevé connaît.
 */
import { PosError } from '../../core/contracts/errors';
import type { ApiResponse } from '../../core/contracts/api';
import { newId } from '../../core/domain/ids';
import { sharedFolders } from '../shared/folders';
import { withPlace, type CallPlace } from '../shared/call-place';
import type { WorkspaceSession } from '../workspace/session';

/** Durée sans appel après laquelle un lot ouvert est annulé (une fenêtre de confirmation peut s'ouvrir au milieu d'un geste). */
export const BATCH_IDLE_MS = 120_000;

export const BATCH_GONE_MESSAGE = 'L’opération a été interrompue avant la fin (délai dépassé ou Espace de travail fermé) : rien n’a été enregistré. Recommencez.';

const COMMIT_OR_ABORT = new Set(['batch.commit', 'batch.abort']);

interface OpenBatch {
  id: string;
  session: WorkspaceSession;
  inflight: number;
  timer: ReturnType<typeof setTimeout> | null;
  /** Annulation demandée pendant qu'un appel du lot était en cours : faite à la fin du dernier (jamais d'écriture hors lot ensuite). */
  aborting: boolean;
}

export class BatchGate {
  private open: OpenBatch | null = null;
  private beginning = false;
  /** Appels ordinaires de l'écran en cours : un lot ne s'ouvre qu'une fois tous finis (leurs écritures n'entrent jamais dans un lot). */
  private outside = 0;
  /** Parmi eux, ceux qui travaillent vraiment : une fenêtre du système laissée ouverte (`shell.*`) n'en est pas un (FDP-04). */
  private working = 0;
  private waiters: Array<() => void> = [];

  constructor(
    private readonly sessionOf: () => WorkspaceSession,
    private readonly idleMs: number = BATCH_IDLE_MS,
  ) {}

  /** Numéro du lot ouvert, `null` sans lot (essais, diagnostic). */
  get openId(): string | null {
    return this.open?.id ?? null;
  }

  /** Un lot ouvert ou un appel de l'écran en cours (hors fenêtres du système) : l'espace ne se verrouille pas maintenant (FDP-04). */
  get busy(): boolean {
    return this.open !== null || this.beginning || this.working > 0;
  }

  /** Travail d'un appel hors de la file (fichier apporté d'un serveur, export posé là-bas) : l'espace ne se verrouille pas pendant ce temps. */
  async busyWith<T>(work: () => Promise<T>): Promise<T> {
    this.working += 1;
    try {
      return await work();
    } finally {
      this.working -= 1;
    }
  }

  /**
   * Fait passer un appel de l'écran par la porte : `batchId` marqué → dans le lot (refus s'il n'est plus ouvert) ; sinon
   * l'appel attend qu'aucun lot ne soit ouvert. `batch.commit` et `batch.abort` passent toujours (leur gestionnaire
   * contrôle le numéro).
   */
  async run(method: string, batchId: string | undefined, fn: () => Promise<ApiResponse>): Promise<ApiResponse> {
    if (COMMIT_OR_ABORT.has(method)) return fn();
    if (batchId !== undefined) {
      const open = this.open;
      if (!open || open.id !== batchId || open.aborting) return { ok: false, error: { code: 'CONFLICT', message: BATCH_GONE_MESSAGE, details: { batch: 'gone' } } };
      open.inflight += 1;
      this.disarm(open);
      try {
        return await withPlace({ inBatch: true, leave: () => undefined, comeBack: () => Promise.resolve(), cancelBatch: () => void (open.aborting = true) }, fn);
      } finally {
        open.inflight -= 1;
        if (this.open === open && open.inflight === 0) {
          if (open.aborting) this.finish(open);
          else this.arm(open);
        }
      }
    }
    if (method === 'batch.begin') await sharedFolders.checkBeforeBatch();
    while (this.open || this.beginning) await new Promise<void>((resolve) => this.waiters.push(resolve));
    if (method !== 'batch.begin') {
      const works = !method.startsWith('shell.');
      const place = this.enter();
      if (works) this.working += 1;
      try {
        return await withPlace(place, fn);
      } finally {
        if (works) this.working -= 1;
        place.end();
      }
    }
    // Réservé dès maintenant : les appels qui arrivent attendent ; ceux déjà en cours finissent avant l'ouverture du lot.
    this.beginning = true;
    try {
      while (this.outside > 0) await new Promise<void>((resolve) => this.waiters.push(resolve));
      return await fn();
    } finally {
      this.beginning = false;
      if (!this.open) this.release();
    }
  }

  /** Place d'un appel ordinaire dans la file : comptée dans `outside` sauf pendant qu'il attend un dossier partagé. */
  private enter(): CallPlace & { end(): void } {
    let counted = true;
    let ended = false;
    this.outside += 1;
    const leave = () => {
      if (!counted) return;
      counted = false;
      this.outside -= 1;
      if (this.outside === 0) this.release();
    };
    return {
      inBatch: false,
      leave,
      comeBack: async () => {
        // Plusieurs attentes menées ensemble : la première finie reprend la place pour toutes.
        while (!counted && !ended && (this.open || this.beginning)) await new Promise<void>((resolve) => this.waiters.push(resolve));
        if (counted || ended) return;
        counted = true;
        this.outside += 1;
      },
      cancelBatch: () => undefined,
      end: () => {
        ended = true;
        leave();
      },
    };
  }

  /** Gestionnaire de `batch.begin` : ouvre la transaction du lot sur l'espace ouvert. */
  begin(): { id: string } {
    if (this.open) throw new PosError('CONFLICT', 'Une autre opération en plusieurs étapes est en cours : réessayez dans un instant.');
    const session = this.sessionOf();
    session.beginBatch();
    const open: OpenBatch = { id: newId(), session, inflight: 0, timer: null, aborting: false };
    this.open = open;
    this.arm(open);
    return { id: open.id };
  }

  /** Gestionnaire de `batch.commit` : valide tout le lot, puis les appels en attente reprennent. */
  commit(id: string): { committed: true } {
    const open = this.require(id);
    if (open.aborting) throw new PosError('CONFLICT', BATCH_GONE_MESSAGE, { batch: 'gone' });
    if (open.inflight > 0) throw new PosError('CONFLICT', 'Un appel de cette opération est encore en cours : attendez sa fin avant de valider.');
    this.close(open);
    open.session.commitBatch();
    return { committed: true };
  }

  /** Gestionnaire de `batch.abort` : annule tout le lot. Sans effet si le lot n'est déjà plus ouvert. */
  abort(id: string): { aborted: true } {
    const open = this.open;
    if (open && open.id === id) this.cancel(open);
    return { aborted: true };
  }

  /** Espace fermé ou changé : le lot ouvert est annulé (la fermeture de la session annule aussi sa transaction). */
  reset(): void {
    const open = this.open;
    if (open) this.cancel(open);
  }

  /** Annule le lot : tout de suite sans appel en cours, sinon à la fin du dernier appel en cours (refus des suivants). */
  private cancel(open: OpenBatch): void {
    if (open.inflight > 0) {
      open.aborting = true;
      this.disarm(open);
      return;
    }
    this.finish(open);
  }

  private finish(open: OpenBatch): void {
    this.close(open);
    try {
      open.session.abortBatch();
    } catch {
      /* session déjà fermée : SQLite a annulé la transaction */
    }
  }

  private require(id: string): OpenBatch {
    const open = this.open;
    if (!open || open.id !== id) throw new PosError('CONFLICT', BATCH_GONE_MESSAGE, { batch: 'gone' });
    return open;
  }

  private close(open: OpenBatch): void {
    this.disarm(open);
    if (this.open === open) this.open = null;
    this.release();
  }

  private release(): void {
    const waiting = this.waiters.splice(0);
    for (const resolve of waiting) resolve();
  }

  private arm(open: OpenBatch): void {
    this.disarm(open);
    open.timer = setTimeout(() => {
      if (this.open !== open || open.inflight > 0) return;
      this.finish(open);
    }, this.idleMs);
    // Une minuterie de lot ne retient jamais le processus.
    (open.timer as { unref?: () => void }).unref?.();
  }

  private disarm(open: OpenBatch): void {
    if (open.timer) clearTimeout(open.timer);
    open.timer = null;
  }
}
