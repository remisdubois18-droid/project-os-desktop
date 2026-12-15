/**
 * Vérification au lancement (D-338) : faite une seule fois par lancement de l'interface (le processus principal la limite en
 * plus à une fois par jour), son résultat est gardé ici pour le bandeau, qui peut être remonté à chaque changement d'écran.
 * Hors application desktop (`UNSUPPORTED`) ou en cas d'erreur, rien n'est montré.
 */
import type { UpdateCheck } from '../../../core/contracts/api/shell';
import { call } from '../../api/client';

let startup: Promise<UpdateCheck | null> | null = null;
let latest: UpdateCheck | null = null;
const listeners = new Set<(c: UpdateCheck | null) => void>();

/** Résultat d'une vérification faite depuis l'écran « Mises à jour » : le bandeau le suit. */
export function rememberUpdateCheck(c: UpdateCheck): void {
  latest = c;
  for (const l of listeners) l(c);
}

/** Vérification au lancement, une fois ; `skipped` (déjà faite aujourd'hui) reprend le dernier résultat connu du processus principal. */
export function startupUpdateCheck(): Promise<UpdateCheck | null> {
  startup ??= call('shell.checkForUpdate', { trigger: 'startup' })
    .then(async (c) => (c.outcome === 'skipped' ? (await call('shell.getUpdateState')).lastCheck : c))
    .then((c) => {
      if (c && !latest) latest = c;
      return latest;
    })
    .catch(() => null);
  return startup;
}

export function currentUpdateCheck(): UpdateCheck | null {
  return latest;
}

export function onUpdateCheck(listener: (c: UpdateCheck | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Taille lisible d'un installateur (Mo). */
export function formatUpdateSize(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / (1024 * 1024))).toLocaleString('fr-FR')} Mo`;
}

/** Réinitialisation pour les essais. */
export function resetUpdateCheckForTests(): void {
  startup = null;
  latest = null;
  listeners.clear();
}
