/**
 * CONTRAT DE MODULE « trash » — responsable : chantier CORBEILLE-PURGE (audit du 2026-12-11, DATA-03, DATA-05, US-015, US-016 ;
 * D-326). Les méthodes de ce module sont préfixées par `trash.`. Seul le responsable du module modifie ce fichier.
 *
 * - `trash.list` : objets supprimés d'un projet, tous genres (éléments, points d'avancement, sondages, pièces jointes retirées sur ce poste), le plus récent d'abord ;
 * - `trash.filesLeft` : fichiers d'objets effacés pour de bon, encore sur le disque (retenus par un autre logiciel), dans tout l'Espace de travail (D-841) ;
 * - `trash.restore` : remet un point d'avancement, un sondage ou une pièce jointe (les éléments gardent `items.restore`, avec leur révision) ;
 * - `trash.purge` : suppression définitive d'objets **déjà en corbeille** d'un projet ; `trash.empty` : toute la corbeille du projet.
 * Projet actif exigé (clos, archivé ou prêté : refusé) ; un projet supprimé actif peut vider sa corbeille (D-379).
 * - `trash.purgeProject` : effacement définitif d'un projet supprimé (D-379, DATA-N07). Les lignes et les fichiers sont effacés ; les événements du journal
 * qui les concernent gardent leur place mais perdent leur contenu (jeton `{ purged }`).
 */
import { z } from 'zod';
import type { ProjectPurgeResult, TrashEntry, TrashPurgeResult } from '../../trash';
import { idSchema, type ModuleApi } from './common';

export type { ProjectPurgeResult, TrashEntry, TrashKind, TrashPurgeResult, TrashTarget } from '../../trash';

const kindSchema = z.enum(['item', 'report', 'survey', 'file']);

export const trashParams = {
  'trash.list': z.strictObject({ projectId: idSchema }),
  'trash.filesLeft': z.strictObject({}),
  'trash.restore': z.strictObject({ kind: z.enum(['report', 'survey', 'file']), id: idSchema }),
  'trash.purge': z.strictObject({
    projectId: idSchema,
    targets: z.array(z.strictObject({ kind: kindSchema, id: idSchema })).min(1).max(5000),
  }),
  'trash.empty': z.strictObject({ projectId: idSchema }),
  /**
   * D-379 (DATA-N07) : efface définitivement un projet **supprimé**, avec ses éléments, documents et fichiers. `confirmName` :
   * le nom du projet tapé par la personne (refus s'il diffère). Projet clôturé, archivé ou prêté : refusé.
   */
  'trash.purgeProject': z.strictObject({ projectId: idSchema, confirmName: z.string().min(1).max(500) }),
};

export interface TrashResults {
  'trash.list': TrashEntry[];
  'trash.filesLeft': { count: number };
  'trash.restore': TrashEntry;
  'trash.purge': TrashPurgeResult;
  'trash.empty': TrashPurgeResult;
  'trash.purgeProject': ProjectPurgeResult;
}

export type TrashApi = ModuleApi<typeof trashParams, TrashResults>;
