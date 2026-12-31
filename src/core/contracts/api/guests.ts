/**
 * CONTRAT DE MODULE « guests » (D-1406, UC-16) : la liste d'accueil à tenir sur un téléphone, et le retour des arrivées. Le fichier vient de
 * l'extérieur : il se relit d'abord (`readArrivals`), et rien n'est écrit avant que la personne confirme (`importArrivals`).
 */
import { z } from 'zod';
import type { DoorPlan } from '../../guests/door';
import { DOOR_ADDED_MAX } from '../../guests/door';
import { idSchema, type ModuleApi } from './common';

const pathParam = z.string().min(1).max(4096);

export const guestsParams = {
  'guests.exportDoor': z.strictObject({ projectId: idSchema, targetPath: pathParam, overwrite: z.boolean().optional() }),
  'guests.readArrivals': z.strictObject({ projectId: idSchema, filePath: pathParam }),
  /** `digest` : celui de la relecture. `companions` : corriger aussi le nombre d'accompagnants. `skip` : personnes à ne pas ajouter aux invités. */
  'guests.importArrivals': z.strictObject({
    projectId: idSchema,
    filePath: pathParam,
    digest: z.string().regex(/^[0-9a-f]{64}$/),
    companions: z.boolean(),
    skip: z.array(z.string().regex(/^[0-9a-f]{32}$/)).max(DOOR_ADDED_MAX),
  }),
};

export interface ArrivalsPreview extends DoorPlan {
  digest: string;
}

export interface GuestsResults {
  /** `left` : invités que la page ne porte pas, faute de place. */
  'guests.exportDoor': { path: string; replaced: boolean; guests: number; left: number };
  'guests.readArrivals': ArrivalsPreview;
  'guests.importArrivals': { arrived: number; corrected: number; added: string[] };
}

export type GuestsApi = ModuleApi<typeof guestsParams, GuestsResults>;
