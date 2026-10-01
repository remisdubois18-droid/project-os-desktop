/**
 * Copie d'un secret dans le presse-papiers du poste (demande P-8 du chantier P ; choix réversible de la coordination).
 * Le moteur de rendu n'a aucun accès au presse-papiers (politique de permissions de `main.ts`) : la copie passe par le
 * processus principal. Seule l'empreinte SHA-256 du secret copié est gardée en mémoire, jamais le secret lui-même. Le
 * presse-papiers est vidé après `clearAfterSeconds`, à la demande ou à la fermeture de l'application, **seulement s'il
 * contient encore ce secret** : un texte copié ensuite par la personne n'est jamais effacé.
 */
import { createHash } from 'node:crypto';

/** Partie du presse-papiers d'Electron utilisée (asynchrone depuis Electron 44) : remplaçable dans les tests. */
export interface ClipboardLike {
  readText(): Promise<string> | string;
  writeText(text: string): Promise<void> | void;
  clear(): void;
}

export interface TimerLike {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** Délai d'effacement d'un secret copié, en secondes. */
export const SECRET_CLEAR_AFTER_SECONDS = 60;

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

  /** Copie le secret ; l'effacement automatique est programmé (un secret copié avant est oublié, pas effacé). */
  async copy(text: string): Promise<{ clearAfterSeconds: number }> {
    this.cancelTimer();
    this.owned = null;
    await this.clipboard.writeText(text);
    this.owned = digest(text);
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      void this.clearIfOwned().catch(() => false);
    }, this.clearAfterSeconds * 1000);
    return { clearAfterSeconds: this.clearAfterSeconds };
  }

  /** Vide le presse-papiers s'il contient encore le dernier secret copié ; `true` si un effacement a eu lieu. */
  async clearIfOwned(): Promise<boolean> {
    this.cancelTimer();
    const owned = this.owned;
    this.owned = null;
    if (owned === null) return false;
    if (digest(await this.clipboard.readText()) !== owned) return false;
    this.clipboard.clear();
    return true;
  }

  private cancelTimer(): void {
    if (this.timer !== null) this.timers.clearTimeout(this.timer);
    this.timer = null;
  }
}
