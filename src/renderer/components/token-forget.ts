/**
 * Durée pendant laquelle un jeton « affiché une seule fois » reste à l'écran (SEC-C-6) : passé ce délai, il est
 * oublié de l'état de l'écran — partagé par l'hébergement (`HostingPage`) et l'émission des jetons d'équipe
 * (`team-setup/PromoteWizard`).
 */
export const HOSTING_TOKEN_DISPLAY_MS = 60_000;

/** Minuteries injectables (motif `TimerLike` de `secret-clipboard`) : essais sans horloge réelle. */
export interface TokenForgetTimers {
  setTimeout(fn: () => void, ms?: number): number;
  clearTimeout(handle: number): void;
}

/** Arme l'oubli du jeton affiché : rappelle `onForget` au délai borné ; l'annulation rendue arrête la minuterie. */
export function scheduleTokenForget(onForget: () => void, timers: TokenForgetTimers = globalThis): () => void {
  const handle = timers.setTimeout(onForget, HOSTING_TOKEN_DISPLAY_MS);
  return () => timers.clearTimeout(handle);
}
