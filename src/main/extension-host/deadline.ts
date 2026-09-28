/**
 * Durée maximale d'une exécution, suspendue pendant l'attente d'une personne (M2-N-4 : dialogue `files.choose`).
 *
 * Hors pause : décompte en temps écoulé. En pause : le temps d'attente ne compte pas, mais le **temps de calcul** du
 * processus isolé, lui, continue de compter (mesuré par le système : `cpuSeconds`) ; le code reste donc borné à la
 * durée maximale de calcul, même s'il calcule pendant que la personne choisit. Si le temps de calcul n'est pas
 * mesurable, la pause n'a aucun effet (le décompte continue en temps écoulé : jamais d'exécution non bornée).
 * Logique sans Electron, éprouvée par les tests unitaires.
 */
export type DeadlineExpiry = 'elapsed' | 'paused' | 'lost';

export class PausableDeadline {
  private remaining: number;
  private segmentStart = 0;
  private timer: NodeJS.Timeout | null = null;
  private poll: NodeJS.Timeout | null = null;
  private depth = 0;
  private cpuAtPause: number | null = null;
  private done = false;
  /** Vrai dès qu'une pause mesurée a eu lieu : une attente a été décomptée, et le message le dit. */
  private suspended = false;
  /** Mesure du calcul perdue pendant une pause (constaté au sondage ou à la reprise) : arrêt immédiat, par prudence. */
  private lost = false;
  /** Une pause n'a pas pu être mesurée : son attente a été comptée, le message redevient neutre (M2R3-N-3). */
  private unmeasured = false;

  constructor(
    budgetMs: number,
    /**
     * `kind` : `elapsed` (aucune attente décomptée : temps écoulé), `paused` (une attente de la personne a été décomptée :
     * le reste du temps compté est du temps écoulé hors pause, plus le calcul pendant les pauses), `lost` (mesure du
     * calcul perdue pendant une pause : arrêt par prudence).
     */
    private readonly onExpire: (kind: DeadlineExpiry) => void,
    /** Secondes de calcul cumulées du processus isolé ; `null` si non mesurable. */
    private readonly cpuSeconds: () => number | null,
    private readonly now: () => number = Date.now,
    private readonly pollMs = 250,
  ) {
    this.remaining = budgetMs;
  }

  start(): void {
    this.segmentStart = this.now();
    this.arm();
  }

  /** Suspend le décompte (imbrications permises) ; rend la fonction de reprise (sans effet au second appel). */
  pause(): () => void {
    if (this.done) return () => undefined;
    const cpu = this.cpuSeconds();
    // Calcul non mesurable : aucune suspension.
    if (cpu === null && this.depth === 0) {
      this.unmeasured = true;
      return () => undefined;
    }
    if (this.depth++ === 0) {
      this.suspended = true;
      this.clearTimer();
      this.remaining -= this.now() - this.segmentStart;
      this.cpuAtPause = cpu;
      this.poll = setInterval(() => {
        if (this.cpuUsedMs(true) >= this.remaining) this.expire();
      }, this.pollMs);
    }
    let resumed = false;
    return () => {
      if (resumed || this.done) return;
      resumed = true;
      if (--this.depth > 0) return;
      if (this.poll) clearInterval(this.poll);
      this.poll = null;
      this.remaining -= this.cpuUsedMs(true);
      this.cpuAtPause = null;
      this.segmentStart = this.now();
      this.arm();
    };
  }

  /** Temps restant (ms), pour les tests et le compte rendu. */
  remainingMs(): number {
    if (this.depth > 0) return this.remaining - this.cpuUsedMs();
    return this.remaining - (this.now() - this.segmentStart);
  }

  get paused(): boolean {
    return this.depth > 0;
  }

  stop(): void {
    this.done = true;
    this.clearTimer();
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
  }

  /** `decide` : vrai au sondage et à la reprise (seuls moments où une mesure perdue arrête l'exécution). */
  private cpuUsedMs(decide = false): number {
    if (this.cpuAtPause === null) return 0;
    const now = this.cpuSeconds();
    // Mesure perdue pendant la pause (processus disparu) : compté comme épuisé.
    if (now === null) {
      if (decide) this.lost = true;
      return Infinity;
    }
    return Math.max(0, (now - this.cpuAtPause) * 1000);
  }

  private arm(): void {
    this.clearTimer();
    this.timer = setTimeout(() => this.expire(), Math.max(0, this.remaining));
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private expire(): void {
    if (this.done) return;
    this.stop();
    this.onExpire(this.lost ? 'lost' : this.suspended && !this.unmeasured ? 'paused' : 'elapsed');
  }
}
