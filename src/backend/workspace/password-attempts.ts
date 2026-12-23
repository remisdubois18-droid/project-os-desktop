/**
 * Délai croissant après des essais manqués du mot de passe de l'espace (D-396, constat SEC-N08), sur le modèle du coffre à
 * mots de passe (`app/vault.ts`, CH-95) : les trois premiers échecs ne coûtent rien (fautes de frappe) ; à partir du
 * quatrième, chaque échec impose une attente AVANT l'essai suivant (1 s, 2 s, 4 s… jusqu'à 30 s). Pendant l'attente,
 * l'essai est refusé sans calcul de la clé : mot de passe juste ou faux y rendent la même réponse. Un essai réussi remet
 * le compteur à zéro.
 *
 * État en mémoire seulement, par espace (identifiant du manifeste, sinon dossier) : relancer l'application le remet à zéro.
 * Limite écrite : une copie du dossier attaquée hors de l'application échappe à ce délai ; seul le coût du calcul de la
 * clé (scrypt) et un mot de passe robuste la freinent.
 */
import { resolve } from 'node:path';

/** Échecs sans attente. */
export const FREE_FAILURES = 3;
const DELAY_BASE_MS = 1000;
const DELAY_MAX_MS = 30_000;

/** Attente imposée après le n-ième échec consécutif. */
export function attemptDelayMs(failures: number): number {
  if (failures <= FREE_FAILURES) return 0;
  return Math.min(DELAY_BASE_MS * 2 ** (failures - FREE_FAILURES - 1), DELAY_MAX_MS);
}

/**
 * Clé du compteur d'un espace : son identifiant (manifeste) quand il est lisible — le même espace atteint par un autre
 * chemin (lecteur réseau et chemin UNC, lien) garde le même compteur —, sinon son dossier (casse ignorée sous Windows).
 */
export function attemptsKey(directory: string, workspaceId: string | null, platform: NodeJS.Platform = process.platform): string {
  if (workspaceId) return `Espace de travail:${workspaceId}`;
  const full = resolve(directory);
  return `dossier:${platform === 'win32' ? full.toLowerCase() : full}`;
}

export class PasswordAttempts {
  private readonly state = new Map<string, { failures: number; nextAllowedAt: number }>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  /** Attente restante (ms) avant un nouvel essai pour l'espace `key` (`attemptsKey`) ; 0 si l'essai est permis. */
  waitFor(key: string): number {
    const s = this.state.get(key);
    return s ? Math.max(0, s.nextAllowedAt - this.now()) : 0;
  }

  /** Note un échec (mot de passe faux), compté depuis sa fin : le calcul de la clé dure déjà environ une seconde. */
  failed(key: string): void {
    const failures = (this.state.get(key)?.failures ?? 0) + 1;
    this.state.set(key, { failures, nextAllowedAt: this.now() + attemptDelayMs(failures) });
  }

  /** Essai réussi : compteur remis à zéro. */
  succeeded(key: string): void {
    this.state.delete(key);
  }
}

/** Message du refus pendant l'attente (sans le nombre d'échecs). */
export function attemptsDelayedMessage(waitMs: number): string {
  return `Trop d’essais de mot de passe manqués : patientez encore ${Math.max(1, Math.ceil(waitMs / 1000))} s avant de réessayer.`;
}
