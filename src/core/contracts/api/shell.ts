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
  /** Ouvre un fichier avec l'application par défaut du système. Restreint au dossier de l'espace ouvert. */
  'shell.openPath': z.strictObject({ path: z.string().min(1) }),
  'shell.showItemInFolder': z.strictObject({ path: z.string().min(1) }),
} as const;

export interface ShellResults {
  'shell.chooseDirectory': string | null;
  'shell.chooseFile': string | null;
  'shell.chooseSaveFile': string | null;
  'shell.openPath': null;
  'shell.showItemInFolder': null;
}

export type ShellApi = ModuleApi<typeof shellParams, ShellResults>;
