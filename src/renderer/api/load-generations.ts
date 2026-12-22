/**
 * Garde « chargement dépassé » des écrans qui lisent plusieurs projets : un nouveau chargement (ou l'écran quitté) arrête l'ancien
 * avant son appel suivant.
 */

// Jamais affichée : un chargement n'est dépassé que si l'écran a relancé un chargement (nouvelle génération de
// `useQuery`, qui ignore le résultat de l'ancienne) ou a été démonté (plus rien n'est affiché).
export class SupersededLoadError extends Error {
  constructor() {
    super('Chargement remplacé par un plus récent.');
    this.name = 'SupersededLoadError';
  }
}

/** Générations de chargement : `start()` rend un témoin « toujours le plus récent ». */
export function loadGenerations(): { start(): () => boolean; cancel(): void } {
  let current = 0;
  return {
    start() {
      const g = ++current;
      return () => g === current;
    },
    cancel() {
      current++;
    },
  };
}

/** À placer juste avant chaque appel : lève `SupersededLoadError` si le chargement est dépassé ou l'écran quitté. */
export function ensureLatest(isLatest: () => boolean): void {
  if (!isLatest()) throw new SupersededLoadError();
}
