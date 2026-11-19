/**
 * CONTRAT DE MODULE « activity » — responsable : chantier BAO-21 (« Pour vous » du centre des rappels ; UC-16, UC-37, UC-42).
 * Les méthodes de ce module sont préfixées par `activity.`. Seul le responsable du module modifie ce fichier.
 *
 * « Pour vous » est **calculé** à l'écran depuis l'historique déjà lu et filtré par les droits (`history.list`, `core/activity`) :
 * ce module ne lit jamais la table d'historique et ne calcule rien. Il garde seulement la marque « vu jusqu'ici » : le numéro
 * d'ordre (`seq`) du dernier événement vu, **propre au poste et au compte** (`seq` est propre au poste). Ni répliquée, ni captée,
 * ni dans le fichier d'un projet, aucun événement : rien ne sort du poste.
 *
 * - `activity.seen` : la marque du compte de l'écran (`local` hors équipe, identifiant du compte en équipe) ; `available: false`
 *   sans compte choisi en équipe ; `seq: null` tant que rien n'a été marqué vu ;
 * - `activity.markSeen` : pose la marque ; elle ne recule jamais (la plus grande des deux est gardée). Sans compte choisi : refus.
 */
import { z } from 'zod';
import { noParams, type ModuleApi } from './common';

export interface ActivitySeen {
  /** `false` : aucun compte choisi (équipe) — aucune marque lue ni écrite. */
  available: boolean;
  /** Numéro d'ordre (`seq` de `history.list`) du dernier événement marqué vu sur ce poste par ce compte ; `null` : jamais. */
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
