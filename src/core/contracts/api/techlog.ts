/**
 * CONTRAT DE MODULE « techlog » — lot SM-05 du Studio (journal technique local du poste ; mission §47, D-133, D-139).
 * Exporter le journal dans un fichier choisi par la personne (`shell.chooseSaveTarget`, aide commune des exports
 * `export-target.ts`). Le journal s'écrit depuis le backend, en liste fermée de champs ; seule exception (audit du 21/12/2026,
 * RCI-02) : `techlog.note`, par laquelle la barrière d'erreur de l'écran dit qu'un affichage a échoué — classe de l'erreur et
 * endroits du code seulement, refiltrés par le journal.
 */
import { z } from 'zod';
import type { ModuleApi } from './common';

export const techlogParams = {
  /** Écrit le journal (lignes JSON, de la plus ancienne à la plus récente) dans le fichier choisi ; jamais dans l'espace ouvert. */
  'techlog.export': z.strictObject({ path: z.string().min(1).max(1024), overwrite: z.boolean().optional() }),
  /**
   * Erreur d'affichage rattrapée par une barrière de l'écran (`RENDER_ERROR`) : où (fenêtre entière, écran, fenêtre de dialogue),
   * la classe de l'erreur et les endroits du code (`fichier:ligne`). Jamais le message. Écrit au journal du poste seulement.
   */
  'techlog.note': z.strictObject({
    where: z.enum(['window', 'screen', 'dialog']),
    errorName: z.string().max(40).optional(),
    frames: z.array(z.string().max(100)).max(5).optional(),
  }),
};

export interface TechlogResults {
  'techlog.export': { path: string; bytes: number; lines: number; replaced: boolean };
  'techlog.note': null;
}

export type TechlogApi = ModuleApi<typeof techlogParams, TechlogResults>;
