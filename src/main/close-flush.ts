/**
 * Écritures en attente vidées avant la fermeture de la fenêtre (constat SAP-01, course relevée sur GitHub le 22/12/2026).
 *
 * L'écran garde quelques écritures en attente (copie de secours d'une saisie de réunion, écrite après une pause de frappe).
 * Lancées pendant `beforeunload`, rien ne les attendait : la fenêtre pouvait être détruite avant leur arrivée, et le processus
 * principal refuse un appel d'une fenêtre qui n'existe plus. Désormais, quand la fenêtre va vraiment se fermer (fermeture
 * confirmée ou arrêt de l'application), sa fermeture est retenue le temps que l'écran dise « écrit » (notification sans
 * donnée), **au plus `CLOSE_FLUSH_TIMEOUT_MS`** : un écran planté ne retient jamais la fenêtre. Une seule demande par
 * fermeture ; une fermeture suivante (fenêtre recréée) en refait une.
 *
 * Pendant un arrêt de l'application (`app.quit()`), retenir la fenêtre **annule l'arrêt** (règle d'Electron) : la reprise
 * passée à `intercept` doit donc redemander l'arrêt (`app.quit()`), pas seulement refermer la fenêtre (`main.ts`).
 */
import type { TimerLike } from './secret-clipboard';

/** Attente au plus de l'écran avant de fermer la fenêtre. */
export const CLOSE_FLUSH_TIMEOUT_MS = 3000;

export class CloseFlush {
  private state: 'idle' | 'waiting' | 'done' = 'idle';
  private timer: unknown = null;
  private onReady: (() => void) | null = null;

  constructor(
    /** Demande à l'écran de vider ses écritures en attente (notification sans donnée). */
    private readonly request: () => void,
    private readonly timers: TimerLike = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
    private readonly timeoutMs = CLOSE_FLUSH_TIMEOUT_MS,
  ) {}

  /**
   * À l'événement `close` d'une fenêtre qui va se fermer : `true` si la fermeture doit être retenue maintenant (l'appelant fait
   * `event.preventDefault()`) ; `ready` est appelé une fois, quand l'écran a répondu ou que le délai est écoulé, pour refermer.
   * `false` : déjà vidé, la fermeture passe.
   */
  intercept(ready: () => void): boolean {
    if (this.state === 'done') return false;
    this.onReady = ready;
    if (this.state === 'idle') {
      this.state = 'waiting';
      try {
        this.request();
      } catch {
        // Demande impossible (fenêtre déjà détruite) : rien à attendre, la fermeture en cours continue normalement.
        this.state = 'done';
        this.onReady = null;
        return false;
      }
      this.timer = this.timers.setTimeout(() => this.finish(), this.timeoutMs);
    }
    return true;
  }

  /** L'écran a écrit ses écritures en attente. */
  answered(): void {
    if (this.state === 'waiting') this.finish();
  }

  /** Fenêtre fermée (ou recréée) : la prochaine fermeture redemande. */
  reset(): void {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
    this.state = 'idle';
    this.onReady = null;
  }

  private finish(): void {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
    this.state = 'done';
    const ready = this.onReady;
    this.onReady = null;
    ready?.();
  }
}
