/**
 * Verrouillage de l'espace (audit du 21/12/2026, constat FDP-04, D-465) : l'espace ouvert est **fermé** et sa clé oubliée, comme à
 * une fermeture normale, quand Windows se verrouille, quand le poste se met en veille, après une inactivité réglable, ou quand la
 * personne le demande (D-888).
 *
 * Ordre, toujours le même : la partie locale dit si l'espace peut se fermer (mot de passe demandé à chaque ouverture, ni
 * enregistrement, ni sauvegarde, ni geste en cours) ; l'écran met à l'abri ce qui est en train d'être écrit
 * (`typing-shelter.ts`) ; alors seulement l'espace est fermé. L'écran n'a pas pu tout mettre à l'abri, ou ne répond pas : l'espace
 * **reste ouvert**, l'écran le dit au retour.
 *
 * Aucune donnée ici et pas d'Electron : `main.ts` branche `powerMonitor`, la fenêtre et la partie locale ; les essais, des doubles.
 */
import type { LockOutcome, LockReadiness, LockReason } from '../backend/app/workspace-lock';
import type { TimerLike } from './secret-clipboard';

/** Intervalle de surveillance : inactivité, et nouvel essai d'un verrouillage retardé (enregistrement, projection, sauvegarde). */
export const LOCK_TICK_MS = 15_000;
/** Attente au plus de la mise à l'abri par l'écran (l'écran renonce de lui-même avant : `SHELTER_TIMEOUT_MS`). */
export const SHELTER_ANSWER_TIMEOUT_MS = 15_000;

/** Essais « écran occupé » ou sans réponse avant de renoncer et de le dire (environ deux minutes). */
export const SHELTER_TRIES = 8;

/** Demande faite par la personne : durée au plus des essais avant de dire que l'espace ne peut pas se verrouiller maintenant. */
export const MANUAL_WAIT_MS = 4_000;
const MANUAL_RETRY_MS = 250;

/** `ok` : rien à perdre ou tout est à l'abri ; `busy` : geste en cours, à refaire plus tard ; `failed` : une saisie serait perdue. */
export type ShelterAnswer = 'ok' | 'busy' | 'failed';
const ANSWERS: readonly unknown[] = ['ok', 'busy', 'failed'] satisfies ShelterAnswer[];

/** Réponse de l'écran, contrôlée : le numéro de la demande et un mot de la liste fermée ; toute autre forme est ignorée. */
export function parseShelterAnswer(id: unknown, answer: unknown): { id: number; answer: ShelterAnswer } | null {
  return typeof id === 'number' && Number.isSafeInteger(id) && ANSWERS.includes(answer) ? { id, answer: answer as ShelterAnswer } : null;
}

const realTimers: TimerLike = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) };

/** Demande de mise à l'abri faite à l'écran : une seule à la fois ; une réponse tardive ou d'une autre demande est ignorée. */
export class ShelterRequest {
  private seq = 0;
  private waiting: { id: number; resolve: (a: ShelterAnswer) => void; timer: unknown } | null = null;

  constructor(
    private readonly send: (id: number, closing: boolean) => void,
    private readonly timers: TimerLike = realTimers,
    private readonly timeoutMs = SHELTER_ANSWER_TIMEOUT_MS,
  ) {}

  /** `closing` : l'application va se fermer (D-1425), et non l'espace se verrouiller ; l'écran le dit avec ces mots. */
  ask(closing = false): Promise<ShelterAnswer> {
    this.finish('busy');
    const id = ++this.seq;
    return new Promise((resolve) => {
      this.waiting = { id, resolve, timer: this.timers.setTimeout(() => this.finish('busy'), this.timeoutMs) };
      try {
        this.send(id, closing);
      } catch {
        this.finish('failed');
      }
    });
  }

  answered(id: unknown, answer: unknown): void {
    const a = parseShelterAnswer(id, answer);
    if (a && this.waiting?.id === a.id) this.finish(a.answer);
  }

  private finish(answer: ShelterAnswer): void {
    const w = this.waiting;
    if (!w) return;
    this.waiting = null;
    this.timers.clearTimeout(w.timer);
    w.resolve(answer);
  }
}

export type LockRefusal = 'busy' | 'failed' | 'later';

export interface WorkspaceLockDeps {
  /** Un espace est ouvert (aucune ouverture en cours) et l'application ne s'arrête pas. */
  open: () => boolean;
  /** Une ouverture est en cours : un verrouillage demandé pendant ce temps se fera juste après. */
  opening: () => boolean;
  /** Réglage du poste « Verrouiller après … minutes » ; `null` : jamais après inactivité. */
  afterMinutes: () => number | null;
  /** Inactivité du poste, en secondes (`powerMonitor.getSystemIdleTime`). */
  systemIdleSeconds: () => number;
  /** Projection sur l'écran public en cours : jamais de verrouillage pendant une séance projetée. */
  projecting: () => boolean;
  readiness: () => Promise<LockReadiness>;
  shelter: () => Promise<ShelterAnswer>;
  lock: (reason: LockReason) => Promise<LockOutcome>;
  /**
   * L'espace reste ouvert après la demande faite à l'écran : il rend la main (`busy`), ou le dit à la personne (`failed` : saisie
   * impossible à garder ; `later` : elle a demandé le verrouillage, un travail en cours l'empêche).
   */
  refused: (why: LockRefusal) => void;
  now?: () => number;
  pause?: (ms: number) => Promise<void>;
}

export class WorkspaceLock {
  private wanted: LockReason | null = null;
  /** Numéro de la dernière demande : l'issue d'un essai ne vaut que pour la demande qu'il traitait. */
  private demand = 0;
  /** Essais de suite sans que l'écran ait pu répondre. */
  private tries = 0;
  /** Sortie de veille, tant qu'un verrouillage demandé par la veille attend encore. */
  private resumedAt: number | null = null;
  private running = false;
  /** Essai en route, pour l'attendre. */
  private current: Promise<void> | null = null;
  /** Inactivité déjà traitée sans verrouillage (espace non concerné, saisie impossible à garder) : pas de nouvel essai avant une activité. */
  private idleSettled = false;
  private lastInput: number;
  private readonly now: () => number;

  constructor(private readonly deps: WorkspaceLockDeps) {
    this.now = deps.now ?? (() => Date.now());
    this.lastInput = this.now();
  }

  /** Geste dans la fenêtre de l'application, ou espace qui vient de s'ouvrir. */
  noteActivity(): void {
    this.lastInput = this.now();
  }

  /** Windows vient de se verrouiller. */
  sessionLocked(): Promise<void> {
    return this.request('session');
  }

  /** Session Windows rouverte par la personne : un verrouillage qui attendait n'a plus lieu d'être. */
  sessionUnlocked(): void {
    if (this.wanted === 'session' || this.wanted === 'suspend') this.wanted = null;
    this.noteActivity();
  }

  /** Le poste se met en veille. */
  suspending(): Promise<void> {
    this.resumedAt = null;
    return this.request('suspend');
  }

  /** Le poste sort de veille : un verrouillage que la veille n'a pas laissé finir est repris. */
  resumed(): Promise<void> {
    this.resumedAt = this.now();
    return this.attempt();
  }

  /**
   * La personne demande le verrouillage : fait maintenant, ou dit impossible. Jamais gardé pour plus tard : l'espace ne doit pas se
   * fermer pendant qu'elle a repris son travail.
   */
  async lockNow(): Promise<void> {
    // Un essai déjà en route décide d'abord : jamais « impossible » pendant qu'il ferme, l'écran jetterait la saisie mise à l'abri.
    await this.current;
    const asked = (): boolean => this.wanted === 'manual';
    if (asked() || !this.deps.open()) return;
    const pause = this.deps.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const end = this.now() + MANUAL_WAIT_MS;
    this.want('manual');
    const mine = this.demand;
    // Un appel de l'écran peut finir tout juste (champ quitté en cliquant) : quelques essais.
    for (;;) {
      await this.attempt();
      while (this.current) await this.current;
      if (this.demand !== mine || !asked()) return;
      if (!this.deps.open()) break;
      if (this.deps.projecting() || this.now() >= end) break;
      await pause(MANUAL_RETRY_MS);
    }
    this.wanted = null;
    if (this.deps.open()) this.deps.refused('later');
  }

  /** À intervalle régulier : inactivité atteinte, ou verrouillage retardé à refaire. */
  tick(): Promise<void> {
    if (!this.deps.open()) {
      if (this.deps.opening()) return Promise.resolve();
      this.wanted = null;
      this.idleSettled = false;
      return Promise.resolve();
    }
    // Retardé par la veille (enregistrement, projection), et la personne s'est remise au travail depuis : plus lieu d'être.
    if (this.wanted === 'suspend' && !this.running && this.resumedAt !== null && this.lastGesture() > this.resumedAt + LOCK_TICK_MS) this.wanted = null;
    const idle = this.idleReached();
    if (!idle) {
      this.idleSettled = false;
      if (this.wanted === 'idle') this.wanted = null;
    } else if (this.wanted === null && !this.idleSettled) this.want('idle');
    return this.attempt();
  }

  /** Dernier geste connu, sur le poste ou dans la fenêtre. */
  private lastGesture(): number {
    return Math.max(this.lastInput, this.now() - this.deps.systemIdleSeconds() * 1000);
  }

  /**
   * Inactivité réglée atteinte. Le poste et la fenêtre comptent tous les deux : un geste reçu par la fenêtre sans passer par le
   * clavier ni la souris du poste (outil d'accessibilité, prise en main à distance) vaut activité.
   */
  private idleReached(): boolean {
    const minutes = this.deps.afterMinutes();
    if (minutes === null) return false;
    return (this.now() - this.lastGesture()) / 1000 >= minutes * 60;
  }

  /** Un verrouillage est en train de se faire (écran sollicité ou espace en cours de fermeture). */
  get working(): boolean {
    return this.running;
  }

  private want(reason: LockReason): void {
    this.wanted = reason;
    this.demand++;
    this.tries = 0;
  }

  private request(reason: LockReason): Promise<void> {
    this.want(reason);
    return this.attempt();
  }

  /** Toujours voulu ? La personne a pu rouvrir Windows ou reprendre la souris pendant la mise à l'abri. */
  private stillWanted(): boolean {
    return this.deps.open() && this.wanted !== null && (this.wanted !== 'idle' || this.idleReached());
  }

  /** L'essai de la demande `demand` a décidé ; une demande arrivée entre-temps (Windows verrouillé pendant la veille) reste à traiter. */
  private settle(demand: number): void {
    if (demand !== this.demand) return;
    this.wanted = null;
    this.idleSettled = true;
  }

  private attempt(): Promise<void> {
    if (this.running || this.wanted === null || !this.deps.open() || this.deps.projecting()) return Promise.resolve();
    const run = this.run().finally(() => void (this.current = null));
    this.current = run;
    return run;
  }

  private async run(): Promise<void> {
    this.running = true;
    const demand = this.demand;
    let asked = false;
    try {
      const readiness = await this.deps.readiness();
      if (readiness === 'none') return this.settle(demand);
      if (readiness === 'busy' || !this.stillWanted()) return;
      asked = true;
      const sheltered = await this.deps.shelter();
      if (sheltered === 'failed' || (sheltered === 'busy' && ++this.tries >= SHELTER_TRIES)) {
        this.settle(demand);
        return this.deps.refused('failed');
      }
      if (sheltered === 'busy' || !this.stillWanted() || this.deps.projecting()) return this.deps.refused('busy');
      const outcome = await this.deps.lock(this.wanted!);
      if (outcome === 'locked') this.wanted = null;
      else {
        if (outcome === 'none') this.settle(demand);
        this.deps.refused('busy');
      }
    } catch {
      // Partie locale ou écran injoignable : l'espace reste ouvert, l'essai suivant décidera.
      if (asked) this.deps.refused('busy');
    } finally {
      this.running = false;
    }
  }
}
