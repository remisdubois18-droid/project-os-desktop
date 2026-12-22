/**
 * CONTRAT DE MODULE « activity » (BAO-21, UC-16, UC-37, UC-42). « Pour vous » est calculé à l'écran depuis `history.list` ; ce
 * module garde seulement la marque « vu jusqu'ici » (`seq` du dernier événement vu), propre au poste : ni répliquée, ni captée,
 * ni dans le fichier d'un projet, aucun événement. `activity.markSeen` ne la fait jamais reculer.
 */
import { z } from 'zod';
import { noParams, type ModuleApi } from './common';

export interface ActivitySeen {
  /** Numéro d'ordre (`seq` de `history.list`) du dernier événement marqué vu sur ce poste ; `null` : jamais. */
  seq: number | null;
}

export const activityParams = {
  'activity.seen': noParams,
  'activity.markSeen': z.strictObject({ seq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER) }),
};

export interface ActivityResults {
  'activity.seen': ActivitySeen;
  'activity.markSeen': ActivitySeen;
}

export type ActivityApi = ModuleApi<typeof activityParams, ActivityResults>;
