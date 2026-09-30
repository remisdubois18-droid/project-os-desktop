/**
 * CONTRAT PARTAGÉ — Capacités du shell desktop (dialogues natifs, ouverture de fichiers).
 * Implémentées par le processus principal Electron ; indisponibles (UNSUPPORTED) ailleurs.
 */
import { z } from 'zod';
import { type ModuleApi } from './common';

const filters = z.array(z.strictObject({ name: z.string(), extensions: z.array(z.string()) })).optional();

export const shellParams = {
  'shell.chooseDirectory': z.strictObject({ title: z.string().optional(), defaultPath: z.string().optional() }).optional(),
  'shell.chooseFile': z
    .strictObject({ title: z.string().optional(), defaultPath: z.string().optional(), filters })
    .optional(),
  'shell.chooseSaveFile': z
    .strictObject({ title: z.string().optional(), defaultPath: z.string().optional(), filters })
    .optional(),
  /**
   * Destination d'un export (EC-51, décision R-41, V7-08) : comme `shell.chooseSaveFile`, mais indique si la personne
   * a confirmé le remplacement d'un fichier existant (à passer en `overwrite` au service d'export).
   */
  'shell.chooseSaveTarget': z
    .strictObject({ title: z.string().optional(), defaultPath: z.string().optional(), filters })
    .optional(),
  /** Ouvre un fichier avec l'application par défaut du système. Restreint au dossier de l'espace ouvert. */
  'shell.openPath': z.strictObject({ path: z.string().min(1) }),
  'shell.showItemInFolder': z.strictObject({ path: z.string().min(1) }),
} as const;

/** Destination choisie ; `replaceConfirmed` : la cible existe et son remplacement a été confirmé (EC-51). */
export interface SaveTarget {
  path: string;
  replaceConfirmed: boolean;
}

export interface ShellResults {
  'shell.chooseDirectory': string | null;
  'shell.chooseFile': string | null;
  'shell.chooseSaveFile': string | null;
  'shell.chooseSaveTarget': SaveTarget | null;
  'shell.openPath': null;
  'shell.showItemInFolder': null;
}

export type ShellApi = ModuleApi<typeof shellParams, ShellResults>;
