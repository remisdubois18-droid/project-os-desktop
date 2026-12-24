/**
 * Place d'un appel de l'écran dans la file des opérations en plusieurs étapes (`app/batch-gate.ts`) pendant qu'il attend un dossier
 * partagé. Hors d'une telle opération, il en sort : un serveur muet ne retient plus celle d'un autre écran. Il y revient avant de toucher
 * de nouveau la base. À l'intérieur d'une opération, il y reste, et un silence l'annule.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

export interface CallPlace {
  /** L'appel fait partie d'une opération en plusieurs étapes. */
  readonly inBatch: boolean;
  leave(): void;
  comeBack(): Promise<void>;
  /** Un emplacement s'est tu pendant l'opération : elle sera annulée en entier. */
  cancelBatch(): void;
}

const places = new AsyncLocalStorage<CallPlace>();

export const withPlace = <T>(place: CallPlace, call: () => Promise<T>): Promise<T> => places.run(place, call);
export const currentPlace = (): CallPlace | undefined => places.getStore();

/** Où un appel de l'écran range ce qu'il apporte d'un partage, jusqu'à sa fin (`workspace/share-run.ts`). */
export interface CallFiles {
  dir: string | null;
  count: number;
}
export const callFiles = new AsyncLocalStorage<CallFiles>();

/** Travail de fond lancé pendant un appel, que celui-ci n'attend pas : il n'a pas de place à tenir, et les fichiers de l'appel ne lui survivent pas. */
export const inBackground = <T>(work: () => T): T => places.exit(() => callFiles.exit(work));

/**
 * Attend `work`, qui ne touche qu'à des dossiers partagés, hors de la file. À poser autour de plusieurs attentes menées ensemble :
 * l'appel ne revient qu'une fois, après la dernière.
 */
export async function awayFromQueue<T>(work: () => Promise<T>): Promise<T> {
  const place = places.getStore();
  if (place === undefined || place.inBatch) return work();
  place.leave();
  try {
    return await places.exit(work);
  } finally {
    await place.comeBack();
  }
}
