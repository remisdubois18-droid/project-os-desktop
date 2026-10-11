/**
 * Copie d'un secret dans le presse-papiers du poste (demande P-8 du chantier P ; choix réversible de la coordination).
 * Le moteur de rendu n'a aucun accès au presse-papiers (politique de permissions de `main.ts`) : la copie passe par le
 * processus principal. Seule l'empreinte SHA-256 du secret copié est gardée en mémoire, jamais le secret lui-même. Le
 * presse-papiers est vidé après `clearAfterSeconds`, à la demande ou à la fermeture de l'application, **seulement s'il
 * contient encore ce secret** : un texte copié ensuite par la personne n'est jamais effacé.
 */
import { createHash } from 'node:crypto';
import { PosError } from '../core/contracts/errors';

/** Partie du presse-papiers d'Electron utilisée (asynchrone depuis Electron 44) : remplaçable dans les tests. */
export interface ClipboardLike {
  readText(): Promise<string> | string;
  writeText(text: string): Promise<void> | void;
  clear(): void;
  /**
   * Sélection primaire (Linux, X11 : collage au clic du milieu) ; absente ailleurs. La copie d'Electron 44 l'écrit
   * aussi : elle est vidée de la même façon, seulement si elle contient encore le secret (MC17-P8-1).
   */
  selection?: Omit<ClipboardLike, 'selection'> | undefined;
}

export interface TimerLike {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Délai d'effacement d'un secret copié, en secondes. */
export const SECRET_CLEAR_AFTER_SECONDS = 60;

/**
 * Longueur maximale d'un secret copié (SEC-A-7) : même borne que le contrat `shell.copySecret`, revérifiée ici
 * — la chaîne vient du moteur de rendu et n'est retenue que dans le presse-papiers (jamais gardée).
 */
export const SECRET_COPY_MAX_CHARS = 4096;

const digest = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

export class SecretClipboard {
  private owned: string | null = null;
  private timer: unknown = null;

  constructor(
    private readonly clipboard: ClipboardLike,
    private readonly timers: TimerLike = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
    private readonly clearAfterSeconds = SECRET_CLEAR_AFTER_SECONDS,
  ) {}

  /** Un secret copié n'a pas encore été effacé ni oublié (à vérifier avant de quitter l'application). */
  get holdsSecret(): boolean {
    return this.owned !== null;
  }

  /**
   * Copie le secret ; l'effacement automatique est programmé (un secret copié avant et remplacé par celui-ci est oublié).
   * Si l'écriture échoue, le secret copié avant reste suivi et son effacement programmé est gardé (MC19-P-5).
   */
  async copy(text: string): Promise<{ clearAfterSeconds: number }> {
    if (text.length < 1 || text.length > SECRET_COPY_MAX_CHARS) {
      throw new PosError('VALIDATION', `Le secret à copier fait 1 à ${SECRET_COPY_MAX_CHARS} caractères.`);
    }
    await this.clipboard.writeText(text);
    this.cancelTimer();
    this.owned = digest(text);
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      void this.clearIfOwned().catch(() => false);
    }, this.clearAfterSeconds * 1000);
    return { clearAfterSeconds: this.clearAfterSeconds };
  }

  /**
   * Vide le presse-papiers (et la sélection primaire sous Linux) s'il contient encore le dernier secret copié ;
   * `true` si un effacement a eu lieu. Chaque presse-papiers est vérifié à part : un texte copié ou sélectionné
   * ensuite par la personne n'est jamais effacé. Une lecture qui échoue n'empêche pas d'examiner l'autre
   * presse-papiers (MC18-COORD-2) ; la première erreur est ensuite rendue à l'appelant (aucun nouvel essai : le secret
   * est oublié).
   */
  async clearIfOwned(): Promise<boolean> {
    this.cancelTimer();
    const owned = this.owned;
    this.owned = null;
    if (owned === null) return false;
    let cleared = false;
    let failure: { error: unknown } | null = null;
    for (const board of [this.clipboard, this.clipboard.selection]) {
      if (!board) continue;
      try {
        if (digest(await board.readText()) !== owned) continue;
        board.clear();
        cleared = true;
      } catch (error) {
        failure ??= { error };
      }
    }
    if (failure) throw failure.error;
    return cleared;
  }

  private cancelTimer(): void {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
  }
}

/** Délai maximal d'attente du presse-papiers avant de quitter l'application (MC17-P8-2). */
export const QUIT_CLEAR_TIMEOUT_MS = 2000;

/**
 * À la fermeture de l'application (`will-quit`) : si un secret copié est peut-être encore dans le presse-papiers,
 * l'efface puis demande de nouveau à quitter, **au tour suivant** et au plus tard après `timeoutMs` (lecture qui ne
 * se termine pas, ou erreur) : l'arrêt n'est jamais perdu (MC17-P8-2). Rend `true` si l'appelant doit différer la
 * fermeture (`event.preventDefault()`) ; une seule fois par secret copié.
 */
export function deferQuitForSecret(
  secretClipboard: SecretClipboard,
  quit: () => void,
  timeoutMs = QUIT_CLEAR_TIMEOUT_MS,
  timers: TimerLike = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) },
  nextTurn: (fn: () => void) => void = (fn) => setImmediate(fn),
): boolean {
  if (!secretClipboard.holdsSecret) return false;
  let done = false;
  let timer: unknown = null;
  const finish = () => {
    if (done) return;
    done = true;
    if (timer !== null) timers.clearTimeout(timer);
    nextTurn(quit);
  };
  timer = timers.setTimeout(finish, timeoutMs);
  void secretClipboard
    .clearIfOwned()
    .catch(() => false)
    .then(finish);
  return true;
}
