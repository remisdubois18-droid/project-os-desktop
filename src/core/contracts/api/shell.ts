/**
 * CONTRAT PARTAGÉ — Capacités du shell desktop (dialogues natifs, ouverture de fichiers).
 * Implémentées par le processus principal Electron ; indisponibles (UNSUPPORTED) ailleurs.
 */
import { z } from 'zod';
import { noParams, type ModuleApi } from './common';

/**
 * Filtres d'un dialogue (SEC-D-7) : une poignée de familles de types au plus ; nom et extensions courts, comme
 * les motifs de l'OS (« Classeurs », « xlsx »).
 */
const filters = z
  .array(z.strictObject({ name: z.string().max(200), extensions: z.array(z.string().max(20)).max(50) }))
  .max(50)
  .optional();
/** Titre et chemin proposé d'un dialogue (SEC-D-7) : la borne des paramètres de dossier (`workspace.create`). */
const dialogText = z.string().max(1024).optional();

export const shellParams = {
  'shell.chooseDirectory': z.strictObject({ title: dialogText, defaultPath: dialogText }).optional(),
  'shell.chooseFile': z
    .strictObject({ title: dialogText, defaultPath: dialogText, filters })
    .optional(),
  'shell.chooseSaveFile': z
    .strictObject({ title: dialogText, defaultPath: dialogText, filters })
    .optional(),
  /**
   * Destination d'un export (EC-51, décision R-41, V7-08) : comme `shell.chooseSaveFile`, mais indique si la personne
   * a confirmé le remplacement d'un fichier existant (à passer en `overwrite` au service d'export).
   */
  'shell.chooseSaveTarget': z
    .strictObject({ title: dialogText, defaultPath: dialogText, filters })
    .optional(),
  /** Ouvre un fichier avec l'application par défaut du système. Restreint au dossier de l'espace ouvert. */
  'shell.openPath': z.strictObject({ path: z.string().min(1).max(4096) }),
  'shell.showItemInFolder': z.strictObject({ path: z.string().min(1).max(4096) }),
  /**
   * Copie un secret (jeton, clé) dans le presse-papiers du poste par le processus principal (demande P-8 ; le moteur de
   * rendu n'a pas accès au presse-papiers). Effacé après `clearAfterSeconds`, à la fermeture de l'application ou par
   * `shell.clearCopiedSecret`, seulement s'il est encore dans le presse-papiers. Le secret n'est gardé nulle part.
   */
  'shell.copySecret': z.strictObject({ secret: z.string().min(1).max(4096) }),
  /** Vide le presse-papiers s'il contient encore le dernier secret copié par `shell.copySecret`. */
  'shell.clearCopiedSecret': noParams,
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
  'shell.copySecret': { clearAfterSeconds: number };
  /** `cleared` : le presse-papiers contenait encore le secret et a été vidé. */
  'shell.clearCopiedSecret': { cleared: boolean };
}

export type ShellApi = ModuleApi<typeof shellParams, ShellResults>;
