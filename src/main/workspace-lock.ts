/**
 * Verrouillage de l'espace (audit du 21/12/2026, constat FDP-04, D-465) : l'espace ouvert est **fermé** et sa clé oubliée, comme à
 * une fermeture normale, quand Windows se verrouille, quand le poste se met en veille, ou après une inactivité réglable.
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
    private readonly send: (id: number) => void,
    private readonly timers: TimerLike = realTimers,
    private readonly timeoutMs = SHELTER_ANSWER_TIMEOUT_MS,
  ) {}

  ask(): Promise<ShelterAnswer> {
    this.finish('busy');
    const id = ++this.seq;
    return new Promise((resolve) => {
      this.waiting = { id, resolve, timer: this.timers.setTimeout(() => this.finish('failed'), this.timeoutMs) };
      try {
        this.send(id);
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

export interface WorkspaceLockDeps {
  /** Un espace est ouvert (aucune ouverture en cours) et l'application ne s'arrête pas. */
  open: () => boolean;
  /** Réglage du poste « Verrouiller après … minutes » ; `null` : jamais après inactivité. */
  afterMinutes: () => number | null;
  /** Inactivité du poste, en secondes (`powerMonitor.getSystemIdleTime`). */
  systemIdleSeconds: () => number;
  /** Projection sur l'écran public en cours : jamais de verrouillage pendant une séance projetée. */
  projecting: () => boolean;
  readiness: () => Promise<LockReadiness>;
  shelter: () => Promise<ShelterAnswer>;
  lock: (reason: LockReason) => Promise<LockOutcome>;
  /** L'espace reste ouvert après la demande faite à l'écran : il rend la main (`busy`), ou le dit à la personne (`failed`). */
  refused: (why: 'busy' | 'failed') => void;
  now?: () => number;
}

export class WorkspaceLock {
  private wanted: LockReason | null = null;
  private running = false;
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
    return this.request('suspend');
  }

  /** Le poste sort de veille : un verrouillage que la veille n'a pas laissé finir est repris. */
  resumed(): Promise<void> {
    return this.attempt();
  }

  /** À intervalle régulier : inactivité atteinte, ou verrouillage retardé à refaire. */
  tick(): Promise<void> {
    if (!this.deps.open()) {
      this.wanted = null;
      this.idleSettled = false;
      return Promise.resolve();
    }
    const idle = this.idleReached();
    if (!idle) {
      this.idleSettled = false;
      if (this.wanted === 'idle') this.wanted = null;
    } else if (this.wanted === null && !this.idleSettled) this.wanted = 'idle';
    return this.attempt();
  }

  /**
   * Inactivité réglée atteinte. Le poste et la fenêtre comptent tous les deux : un geste reçu par la fenêtre sans passer par le
   * clavier ni la souris du poste (outil d'accessibilité, prise en main à distance) vaut activité.
   */
  private idleReached(): boolean {
    const minutes = this.deps.afterMinutes();
    if (minutes === null) return false;
    const inWindow = (this.now() - this.lastInput) / 1000;
    return Math.min(this.deps.systemIdleSeconds(), inWindow) >= minutes * 60;
  }

  private request(reason: LockReason): Promise<void> {
    this.wanted = reason;
    return this.attempt();
  }

  /** Toujours voulu ? La personne a pu rouvrir Windows ou reprendre la souris pendant la mise à l'abri. */
  private stillWanted(): boolean {
    return this.deps.open() && this.wanted !== null && (this.wanted !== 'idle' || this.idleReached());
  }

  private settle(): void {
    this.wanted = null;
    this.idleSettled = true;
  }

  private async attempt(): Promise<void> {
    if (this.running || this.wanted === null || !this.deps.open() || this.deps.projecting()) return;
    this.running = true;
    let asked = false;
    try {
      const readiness = await this.deps.readiness();
      if (readiness === 'none') return this.settle();
      if (readiness === 'busy' || !this.stillWanted()) return;
      asked = true;
      const sheltered = await this.deps.shelter();
      if (sheltered === 'failed') {
        this.settle();
        return this.deps.refused('failed');
      }
      if (sheltered === 'busy' || !this.stillWanted() || this.deps.projecting()) return this.deps.refused('busy');
      const outcome = await this.deps.lock(this.wanted!);
      if (outcome === 'locked') this.wanted = null;
      else {
        if (outcome === 'none') this.settle();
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
