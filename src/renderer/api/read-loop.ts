/**
 * Relecture d'une donnée affichée, sans React (utilisée par `useQuery`).
 * - Écritures en rafale (FSE-05) : une relecture à la fois, puis une dernière après la dernière écriture ; `everyMs` espace en
 *   plus les relectures d'un écran coûteux. La donnée affichée finit donc toujours à jour.
 * - Lecture lente (RCI-04) : au-delà de `SLOW_READ_MS`, l'écran propose de la refaire. Rien n'est jamais coupé : si la première finit par
 *   répondre, sa réponse sert, sauf si une plus récente est déjà là. Si une écriture l'attendait, la relecture part seule.
 */
import { forgetSharedReads } from './shared-reads';

export const SLOW_READ_MS = 10_000;

/** Lectures en cours, tous écrans confondus : départ de chacune et façon de la refaire. */
const pending = new Map<{ retry(): void }, number>();
const slowReads = (): { retry(): void }[] => [...pending].filter(([, since]) => Date.now() - since >= SLOW_READ_MS).map(([loop]) => loop);
export const hasSlowReads = (): boolean => slowReads().length > 0;
/** Refait les lectures lentes par un nouvel appel ; une écriture en cours n'est pas touchée. */
export function retrySlowReads(): void {
  const slow = slowReads();
  forgetSharedReads();
  for (const loop of slow) loop.retry();
}

export interface ReadTarget<T> {
  read(): Promise<T>;
  everyMs(): number;
  /** Travail long par nature (conversion d'un document) : ni proposé à refaire, ni refait seul avant sa réponse. */
  long?(): boolean;
  started(): void;
  data(value: T): void;
  failed(error: unknown): void;
  /** Plus rien à lire pour l'instant. */
  idle(): void;
}

export class ReadLoop<T> {
  /** Change quand la donnée demandée change, ou que l'écran est quitté : plus aucune réponse d'avant n'est prise. */
  private epoch = 0;
  private issued = 0;
  private answered = 0;
  private startedAt = 0;
  private reading = false;
  /** Une écriture est arrivée pendant la lecture en cours : à refaire dès qu'elle finit. */
  private again = false;
  /** Dernière lecture en échec : la prochaine écriture, quelle qu'elle soit, la refait. */
  broken = false;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly target: ReadTarget<T>) {}

  /** Nouvelle lecture, tout de suite ; la réponse des précédentes est ignorée. */
  readonly reload = (): void => {
    this.stop();
    this.start();
  };

  /** Nouvelle lecture, sans renoncer à celle qui tarde. */
  readonly retry = (): void => {
    this.clearTimer();
    this.start();
  };

  /** Une écriture concerne cette donnée. */
  readonly changed = (): void => {
    if (this.timer !== null) return;
    const elapsed = Date.now() - this.startedAt;
    const long = this.target.long?.() ?? false;
    if (this.reading && (long || elapsed < SLOW_READ_MS)) {
      this.again = true;
      if (!long) this.timer = setTimeout(this.retry, SLOW_READ_MS - elapsed);
      return;
    }
    const wait = this.target.everyMs() - elapsed;
    if (wait <= 0) this.start();
    else this.timer = setTimeout(this.retry, wait);
  };

  /** Écran quitté : plus aucune réponse n'est prise, plus aucune relecture n'est prévue. */
  readonly stop = (): void => {
    this.epoch++;
    this.reading = false;
    this.again = false;
    pending.delete(this);
    this.clearTimer();
  };

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private start(): void {
    const epoch = this.epoch;
    const mine = ++this.issued;
    this.startedAt = Date.now();
    this.reading = true;
    this.again = false;
    if (!this.target.long?.()) pending.set(this, this.startedAt);
    this.target.started();
    this.target.read().then(
      (value) => {
        if (epoch !== this.epoch || mine < this.answered) return;
        this.answered = mine;
        this.broken = false;
        this.target.data(value);
        if (mine === this.issued) this.settled();
      },
      (error: unknown) => {
        // Une lecture plus récente est partie : c'est elle qui dira si la donnée se lit.
        if (epoch !== this.epoch || mine !== this.issued) return;
        this.broken = true;
        this.target.failed(error);
        this.settled();
      },
    );
  }

  private settled(): void {
    this.reading = false;
    pending.delete(this);
    this.clearTimer();
    if (!this.again) return this.target.idle();
    this.again = false;
    this.changed();
  }
}
