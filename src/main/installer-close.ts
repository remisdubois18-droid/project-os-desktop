/**
 * Fermeture demandée par un installateur (D-1425) : celui de Project OS remplace l'application ouverte, et le lui demande d'abord par les
 * messages que Windows prévoit pour cela (`session-end`, raison « close-app » seule : la session Windows, elle, continue).
 *
 * L'écran met à l'abri la saisie en cours, comme avant un verrouillage (`typing-shelter.ts`) : elle est proposée à la réouverture. Puis
 * l'application s'arrête normalement. Une saisie impossible à garder : la fenêtre se montre et pose sa question, comme « Quitter ».
 *
 * L'installateur attend 40 secondes (`posWait`, build/installateur/commun.nsh) : mise à l'abri 18 au plus, écritures 3, partie locale 15.
 */
import type { ShelterAnswer } from './workspace-lock';

/** Écran occupé : nouvel essai après cette pause… */
export const SHELTER_PAUSE_MS = 500;
/** … et plus aucun nouvel essai au-delà de cette durée (une demande en cours, elle, finit en 10 secondes au plus). */
export const SHELTER_TRIES_MS = 8_000;

/** Vrai seulement si Windows demande de fermer cette application, sans fin de session : là, il n'attendrait pas une mise à l'abri. */
export const askedByInstaller = (reasons: readonly string[]): boolean => reasons.length === 1 && reasons[0] === 'close-app';

export interface InstallerCloseDeps {
  shelter: () => Promise<ShelterAnswer>;
  quit: () => void;
  /** Montre la fenêtre, qui demande à la personne quoi faire de sa saisie. */
  askPerson: () => void;
  now?: () => number;
  pause?: (ms: number) => Promise<void>;
}

export class InstallerClose {
  private running = false;

  constructor(private readonly deps: InstallerCloseDeps) {}

  /** Mise à l'abri en cours : l'espace ne se verrouille pas en même temps. */
  get asking(): boolean {
    return this.running;
  }

  /** Une demande de plus pendant que la première est en cours ne change rien ; après un refus de la personne, elle recommence. */
  async request(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      if ((await this.sheltered()) === 'ok') this.deps.quit();
      else this.deps.askPerson();
    } finally {
      this.running = false;
    }
  }

  private async sheltered(): Promise<ShelterAnswer> {
    const now = this.deps.now ?? (() => Date.now());
    const pause = this.deps.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const end = now() + SHELTER_TRIES_MS;
    for (;;) {
      const answer = await this.deps.shelter().catch(() => 'failed' as const);
      if (answer !== 'busy' || now() >= end) return answer;
      await pause(SHELTER_PAUSE_MS);
    }
  }
}
