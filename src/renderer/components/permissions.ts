/**
 * Chargements des écrans qui lisent plusieurs projets (D-428, ARCH-N02) : V1 sans comptes ni droits (D-313), les anciennes aides de droits
 * (`callIfAllowed`, `decisionFor`, `permissionFor`, `isAllowed`) sont retirées, les écrans appellent directement l'API. Restent la garde
 * « chargement dépassé » et `readProjectRights`, qui la porte (tout est permis).
 */

/** Droit reçu par quelques aides d'écran (`yes`, `no`, `partial`) : toujours `yes` en V1, le reste est sans effet. */
export type Permission = 'yes' | 'no' | 'partial';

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

/** Droits d'un écran sur les projets : tout permis en V1. */
export interface ProjectRights {
  /** `copy` : ignoré en V1 (aucun droit propre à une copie). */
  forProject(projectId: string, copy?: boolean): Promise<(method: string) => boolean>;
  /** Juste avant chaque appel : lève `SupersededLoadError` si le chargement est dépassé ou l'écran quitté. */
  ensureCurrent(): void;
}

export async function readProjectRights(_methods: readonly string[], isLatest: () => boolean = () => true): Promise<ProjectRights> {
  const ensureCurrent = () => {
    if (!isLatest()) throw new SupersededLoadError();
  };
  return {
    forProject: async () => {
      ensureCurrent();
      return () => true;
    },
    ensureCurrent,
  };
}
