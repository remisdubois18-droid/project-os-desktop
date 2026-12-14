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

/** Borne des nombres d'un rappel de bureau. */
export const REMINDER_COUNT_MAX = 100_000;

/** Fréquence des rappels de bureau : au lancement de l'application, ou une fois par jour. */
export const REMINDER_FREQUENCIES = ['launch', 'daily'] as const;
export type ReminderFrequency = (typeof REMINDER_FREQUENCIES)[number];

/** Les cinq nombres d'un rappel (ceux du centre de notifications), et le sixième, facultatif : les échéances des modules (BAO-11). */
export interface ReminderCounts {
  overdue: number;
  soon: number;
  milestones: number;
  meetings: number;
  decisions: number;
  /** Échéances des modules (groupe « Échéances des modules » du centre). Facultatif : un envoi à cinq nombres reste valide. */
  modules?: number;
}

/** Heure du rappel quotidien (EP-14, US-048) : 9 h par défaut. */
export const REMINDER_HOUR_DEFAULT = 9;

/** Réglages des rappels de ce poste. */
export interface ReminderSettings {
  enabled: boolean;
  frequency: ReminderFrequency;
  /** Heure locale (0 à 23) du rappel « Chaque jour » : avant elle, rien n'est émis ce jour-là ; après elle, au premier tour. */
  hour: number;
  /**
   * Arrière-plan (EP-14, US-048) : fermer la fenêtre la cache (l'application reste dans la zone de notification, les rappels
   * continuent) et l'application démarre, fenêtre cachée, à l'ouverture de la session Windows. Faux : fermer la fenêtre quitte.
   */
  background: boolean;
}

/** Avances proposées pour « Me prévenir » des cartes du tableau (TL1B) : liste fermée, aucune valeur hostile ne passe. */
export const BOARD_LEAD_DAYS = [0, 1, 3, 7] as const;
export type BoardLeadDays = (typeof BOARD_LEAD_DAYS)[number];
const boardLead = z.union([z.literal(0), z.literal(1), z.literal(3), z.literal(7)]);

/** Réglages des rappels des cartes du tableau de ce poste (TL1B, D-69) : indépendants de ceux des rappels du projet. */
export interface BoardReminderSettings {
  enabled: boolean;
  leadDays: BoardLeadDays;
}

/** Réglage du poste « Touches f et x » du filtre (TL3, UC-16) : activé au départ ; propre à ce poste, jamais synchronisé. */
export interface ShortcutSettings {
  enabled: boolean;
}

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
  /**
   * Rappel de bureau (P3a, RC-14/RC-15 ; A4) : cinq entiers bornés (retards, échéances proches, jalons, réunions,
   * décisions), aucun texte. Le processus principal compose lui-même la phrase (nombres seulement, jamais un titre
   * d'objet) et émet la notification, une fois par lancement ou une fois par jour et par espace selon le réglage.
   */
  'shell.notifyDesktop': z.strictObject({
    overdue: z.number().int().min(0).max(REMINDER_COUNT_MAX),
    soon: z.number().int().min(0).max(REMINDER_COUNT_MAX),
    milestones: z.number().int().min(0).max(REMINDER_COUNT_MAX),
    meetings: z.number().int().min(0).max(REMINDER_COUNT_MAX),
    decisions: z.number().int().min(0).max(REMINDER_COUNT_MAX),
    /** Échéances des modules (BAO-11) : facultatif, absent = aucune. */
    modules: z.number().int().min(0).max(REMINDER_COUNT_MAX).optional(),
  }),
  /** Réglages des rappels de ce poste (A4) : jamais synchronisés, jamais lus pour un autre compte. */
  'shell.getReminderSettings': noParams,
  'shell.setReminderSettings': z.strictObject({
    enabled: z.boolean().optional(),
    frequency: z.enum(REMINDER_FREQUENCIES).optional(),
    hour: z.number().int().min(0).max(23).optional(),
    background: z.boolean().optional(),
  }),
  /** Réglages des rappels des cartes du tableau de ce poste (TL1B) : la notification, activée ou coupée, et l'avance « Me prévenir ». Jamais synchronisés. */
  'shell.getBoardReminderSettings': noParams,
  'shell.setBoardReminderSettings': z.strictObject({ enabled: z.boolean().optional(), leadDays: boardLead.optional() }),
  /** Touches `f` et `x` du filtre des vues d'un projet (TL3) : un booléen, toute autre forme est refusée. Réglage de ce poste. */
  'shell.getShortcutSettings': noParams,
  'shell.setShortcutSettings': z.strictObject({ enabled: z.boolean() }),
  /**
   * Notification de bureau des cartes du tableau (TL1B, D-69) : deux entiers bornés (cartes en retard, cartes à échéance proche),
   * aucun texte, aucun titre de carte. Le processus principal compose la phrase et émet la notification, une fois par jour et par
   * espace selon le réglage ; elle est indépendante de `shell.notifyDesktop` (garde, interrupteur, texte).
   */
  'shell.notifyBoardCards': z.strictObject({
    overdue: z.number().int().min(0).max(REMINDER_COUNT_MAX),
    soon: z.number().int().min(0).max(REMINDER_COUNT_MAX),
  }),
  /**
   * Ouvre le lien d'une description dans le navigateur ou la messagerie du poste (EDITEUR, EDITEUR-D1, CH-129). Le processus
   * principal rejuge l'adresse par la règle du noyau (`core/domain/rich-text-links.ts` : `https:`, `http:`, `mailto:` seulement),
   * pose lui-même la confirmation (hôte réel, adresse complète) et n'ouvre que la forme normalisée qu'il a calculée. Une seule
   * confirmation à la fois. Rien n'est écrit ni journalisé.
   */
  'shell.openExternal': z.strictObject({ url: z.string().min(1).max(2048) }),
} as const;

/** Destination choisie ; `replaceConfirmed` : la cible existe et son remplacement a été confirmé (EC-51). */
export interface SaveTarget {
  path: string;
  replaceConfirmed: boolean;
}

/** Raison pour laquelle aucun rappel n'a été affiché (`shell.notifyDesktop`). */
export type DesktopReminderSkip = 'disabled' | 'unsupported' | 'already' | 'nothing';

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
  /** `shown` faux : `reason` dit pourquoi (réglage coupé, système sans notification, déjà fait ce lancement, rien à signaler). */
  'shell.notifyDesktop': { shown: boolean; reason?: DesktopReminderSkip };
  'shell.getReminderSettings': ReminderSettings;
  'shell.setReminderSettings': ReminderSettings;
  'shell.getBoardReminderSettings': BoardReminderSettings;
  'shell.setBoardReminderSettings': BoardReminderSettings;
  'shell.getShortcutSettings': ShortcutSettings;
  'shell.setShortcutSettings': ShortcutSettings;
  /** Comme `shell.notifyDesktop` : `shown` faux, `reason` dit pourquoi. */
  'shell.notifyBoardCards': { shown: boolean; reason?: DesktopReminderSkip };
  /** `opened` faux : la personne a répondu « Ne pas ouvrir », ou une confirmation était déjà ouverte. */
  'shell.openExternal': { opened: boolean };
}

export type ShellApi = ModuleApi<typeof shellParams, ShellResults>;
