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
 * Limites (D-314) : les écritures de fond du processus (minuteries, connecteurs) faites pendant un lot entrent dans ce
 * lot ; un fichier copié sur le disque par un appel du lot reste en place si le lot est annulé (il n'est plus référencé
 * par la base, le nettoyage des fichiers orphelins le retire).
 */
import { PosError } from '../../core/contracts/errors';
import type { ApiResponse } from '../../core/contracts/api';
import { newId } from '../../core/domain/ids';
import type { WorkspaceSession } from '../workspace/session';

/** Durée sans appel après laquelle un lot ouvert est annulé (une fenêtre de confirmation peut s'ouvrir au milieu d'un geste). */
export const BATCH_IDLE_MS = 120_000;

export const BATCH_GONE_MESSAGE = 'L’opération a été interrompue avant la fin (délai dépassé ou espace fermé) : rien n’a été enregistré. Recommencez.';

const COMMIT_OR_ABORT = new Set(['batch.commit', 'batch.abort']);

interface OpenBatch {
  id: string;
  session: WorkspaceSession;
  inflight: number;
  timer: ReturnType<typeof setTimeout> | null;
}

export class BatchGate {
  private open: OpenBatch | null = null;
  private beginning = false;
  private waiters: Array<() => void> = [];

  constructor(
    private readonly sessionOf: () => WorkspaceSession,
    private readonly idleMs: number = BATCH_IDLE_MS,
  ) {}

  /** Numéro du lot ouvert, `null` sans lot (essais, diagnostic). */
  get openId(): string | null {
    return this.open?.id ?? null;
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
      if (!open || open.id !== batchId) return { ok: false, error: { code: 'CONFLICT', message: BATCH_GONE_MESSAGE, details: { batch: 'gone' } } };
      open.inflight += 1;
      this.disarm(open);
      try {
        return await fn();
      } finally {
        open.inflight -= 1;
        if (this.open === open && open.inflight === 0) this.arm(open);
      }
    }
    while (this.open || this.beginning) await new Promise<void>((resolve) => this.waiters.push(resolve));
    if (method !== 'batch.begin') return fn();
    this.beginning = true;
    try {
      return await fn();
    } finally {
      this.beginning = false;
      if (!this.open) this.release();
    }
  }

  /** Gestionnaire de `batch.begin` : ouvre la transaction du lot sur l'espace ouvert. */
  begin(): { id: string } {
    if (this.open) throw new PosError('CONFLICT', 'Une autre opération en plusieurs étapes est en cours : réessayez dans un instant.');
    const session = this.sessionOf();
    session.beginBatch();
    const open: OpenBatch = { id: newId(), session, inflight: 0, timer: null };
    this.open = open;
    this.arm(open);
    return { id: open.id };
  }

  /** Gestionnaire de `batch.commit` : valide tout le lot, puis les appels en attente reprennent. */
  commit(id: string): { committed: true } {
    const open = this.require(id);
    if (open.inflight > 0) throw new PosError('CONFLICT', 'Un appel de cette opération est encore en cours : attendez sa fin avant de valider.');
    this.close(open);
    open.session.commitBatch();
    return { committed: true };
  }

  /** Gestionnaire de `batch.abort` : annule tout le lot. Sans effet si le lot n'est déjà plus ouvert. */
  abort(id: string): { aborted: true } {
    const open = this.open;
    if (open && open.id === id) {
      this.close(open);
      open.session.abortBatch();
    }
    return { aborted: true };
  }

  /** Espace fermé ou changé : le lot ouvert est annulé (la fermeture de la session annule aussi sa transaction). */
  reset(): void {
    const open = this.open;
    if (!open) return;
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
      this.close(open);
      try {
        open.session.abortBatch();
      } catch {
        /* session déjà fermée */
      }
    }, this.idleMs);
    // Une minuterie de lot ne retient jamais le processus.
    (open.timer as { unref?: () => void }).unref?.();
  }

  private disarm(open: OpenBatch): void {
    if (open.timer) clearTimeout(open.timer);
    open.timer = null;
  }
}
