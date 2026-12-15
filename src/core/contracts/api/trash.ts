/**
 * CONTRAT DE MODULE « trash » — responsable : chantier CORBEILLE-PURGE (audit du 2026-12-11, DATA-03, DATA-05, US-015, US-016 ;
 * D-326). Les méthodes de ce module sont préfixées par `trash.`. Seul le responsable du module modifie ce fichier.
 *
 * - `trash.list` : objets supprimés d'un projet, tous genres (éléments, points d'avancement, sondages), le plus récent d'abord ;
 * - `trash.restore` : remet un point d'avancement ou un sondage (les éléments gardent `items.restore`, avec leur révision) ;
 * - `trash.purge` : suppression définitive d'objets **déjà en corbeille** d'un projet ; `trash.empty` : toute la corbeille du projet.
 * Projet modifiable exigé (clos, archivé ou prêté : refusé). Les lignes et les fichiers sont effacés ; les événements du journal
 * qui les concernent gardent leur place mais perdent leur contenu (jeton `{ purged }`).
 */
import { z } from 'zod';
import type { TrashEntry, TrashPurgeResult } from '../../trash';
import { idSchema, type ModuleApi } from './common';

export type { TrashEntry, TrashKind, TrashPurgeResult, TrashTarget } from '../../trash';

const kindSchema = z.enum(['item', 'report', 'survey']);

export const trashParams = {
  'trash.list': z.strictObject({ projectId: idSchema }),
  'trash.restore': z.strictObject({ kind: z.enum(['report', 'survey']), id: idSchema }),
  'trash.purge': z.strictObject({
    projectId: idSchema,
    targets: z.array(z.strictObject({ kind: kindSchema, id: idSchema })).min(1).max(5000),
  }),
  'trash.empty': z.strictObject({ projectId: idSchema }),
};

export interface TrashResults {
  'trash.list': TrashEntry[];
  'trash.restore': TrashEntry;
  'trash.purge': TrashPurgeResult;
  'trash.empty': TrashPurgeResult;
}

export type TrashApi = ModuleApi<typeof trashParams, TrashResults>;
