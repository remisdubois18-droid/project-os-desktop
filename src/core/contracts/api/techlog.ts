/**
 * CONTRAT DE MODULE « techlog » — lot SM-05 du Studio (journal technique local du poste ; mission §47, D-133, D-139).
 * Une seule méthode : exporter le journal dans un fichier choisi par la personne (`shell.chooseSaveTarget`, aide commune
 * des exports `export-target.ts`). Le journal lui-même n'est pas une API : il s'écrit depuis le backend, en liste fermée de champs.
 */
import { z } from 'zod';
import type { ModuleApi } from './common';

export const techlogParams = {
  /** Écrit le journal (lignes JSON, de la plus ancienne à la plus récente) dans le fichier choisi ; jamais dans l'espace ouvert. */
  'techlog.export': z.strictObject({ path: z.string().min(1).max(1024), overwrite: z.boolean().optional() }),
};

export interface TechlogResults {
  'techlog.export': { path: string; bytes: number; lines: number; replaced: boolean };
}

export type TechlogApi = ModuleApi<typeof techlogParams, TechlogResults>;
