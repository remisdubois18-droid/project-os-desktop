/**
 * CONTRAT PARTAGÉ — Capacités du shell desktop (dialogues natifs, ouverture de fichiers).
 * Implémentées par le processus principal Electron ; indisponibles (UNSUPPORTED) ailleurs.
 */
import { z } from 'zod';
import { noParams, type ModuleApi } from './common';
import { DIRECTORY_PURPOSE_NAMES } from '../path-access';
import { QuestionnaireSchema } from '../../surveys/model';
import { FORM_PAGE_LOOKS } from './forms';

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
  /** Réservations de la personne en conflit (D-822). Facultatif. */
  bookings?: number;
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
  /** Prévenir à l'heure d'une tâche du plan du jour (D-1566) : éteint au départ. */
  taskHours: boolean;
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

/**
 * Raccourci qui ajoute une tâche depuis n'importe quel logiciel (D-747) : réglage de ce poste, jamais synchronisé. `state` : `on`, le
 * système nous le réserve ; `taken`, un autre logiciel le tient déjà ; `off`, coupé.
 */
export interface QuickAddShortcut {
  enabled: boolean;
  /** « Ctrl+Alt+T » (`core/ui/quick-window.ts`). */
  keys: string;
  state: 'on' | 'taken' | 'off';
}

/**
 * Mise à jour de l'application (SEC-04, US-006 ; D-338). Source réglée sur ce poste : un dossier (réseau, synchronisé, clé
 * USB) ou une adresse https où sont déposés l'avis de version signé et l'installateur. Réglage du poste, jamais dans l'espace.
 */
export type UpdateSource = { kind: 'folder'; path: string } | { kind: 'url'; url: string };
export interface UpdateSettings {
  /** `null` : aucune source réglée, rien n'est jamais lu. */
  source: UpdateSource | null;
  /** Regarder au lancement, une fois par jour au plus, si une nouvelle version est déposée. */
  autoCheck: boolean;
}
export interface UpdateState {
  currentVersion: string;
  /** Faux : cette version ne connaît aucune clé de publication (mises à jour pas encore activées pour ce logiciel). */
  enabled: boolean;
  settings: UpdateSettings;
  /** Faux hors de l'application installée pour ce compte sous Windows : la vérification marche, l'installation est faite à la main. */
  canInstall: boolean;
  /** Pourquoi l'installation automatique n'est pas possible ici (`canInstall` faux). */
  cannotInstallReason?: string;
  /** Dernière mise à jour lancée qui n'a pas abouti (installateur non lancé, ou version attendue absente), sinon `null`. */
  installProblem: string | null;
  /** Vrai au premier lancement qui suit cet échec : il est aussi dit en bandeau. */
  installProblemIsNew: boolean;
  /** Vrai au premier lancement qui suit une mise à jour lancée depuis l'application, quand la version attendue est bien là (D-1427). */
  justUpdated: boolean;
  /** Téléchargement de l'installateur en cours, en octets, sinon `null`. */
  download: { received: number; total: number } | null;
  /**
   * Contrôle de la signature Windows de l'installateur : `required` quand cette version attend un éditeur signé (certificat
   * acheté, empreinte du certificat épinglée), `not_yet` tant que l'installateur n'est pas signé (l'avis de version signé reste exigé dans les deux cas).
   */
  windowsSignature: 'required' | 'not_yet';
  /** Dernière vérification de ce lancement, s'il y en a eu une. */
  lastCheck: UpdateCheck | null;
}
export const UPDATE_CHECK_OUTCOMES = ['disabled', 'no_source', 'skipped', 'up_to_date', 'available', 'failed'] as const;
export type UpdateCheckOutcome = (typeof UPDATE_CHECK_OUTCOMES)[number];
export interface UpdateCheck {
  outcome: UpdateCheckOutcome;
  currentVersion: string;
  /** Instant de la vérification (ISO) ; absent si rien n'a été lu (`disabled`, `no_source`, `skipped`). */
  checkedAt?: string;
  /** Version trouvée, plus récente que celle-ci (`available`), avis signé vérifié. */
  available?: { version: string; publishedAt: string; notes: string; size: number };
  /** Phrase à montrer (`failed` surtout ; `up_to_date` : avis plus ancien que l'application). */
  message?: string;
  /** `failed` à signaler dès le lancement, sans attendre l'écran « Mises à jour » : avis plus ancien que celui déjà lu, ou arrivé à sa date de fin (SAP-14). */
  alert?: true;
}
export interface UpdateInstallResult {
  /**
   * `restarting` : installateur vérifié, l'application se ferme puis il s'exécute et relance la nouvelle version ;
   * `cancelled` : la personne a répondu « Plus tard » ou annulé le téléchargement ; `failed` : rien n'est installé, `message` dit pourquoi.
   */
  outcome: 'restarting' | 'cancelled' | 'failed';
  message?: string;
}

/** Fichiers au plus dans un même choix : ce que tient un élément (`CARD_FILE_MAX_PER_ITEM`). */
export const CHOSEN_FILES_MAX = 20;

export const shellParams = {
  /** `purpose` (SAP-03) : geste qui utilisera le dossier ; l'accord donné ne vaut que pour lui (`DIRECTORY_PURPOSES`). */
  'shell.chooseDirectory': z.strictObject({ title: dialogText, defaultPath: dialogText, purpose: z.enum(DIRECTORY_PURPOSE_NAMES).optional() }).optional(),
  'shell.chooseFile': z
    .strictObject({ title: dialogText, defaultPath: dialogText, filters })
    .optional(),
  /** D-1078 : plusieurs fichiers dans la même fenêtre, `CHOSEN_FILES_MAX` au plus ; les suivants sont laissés de côté. Vide : annulé. */
  'shell.chooseFiles': z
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
  /**
   * Confirmation d'un chemin hors de l'espace qui n'a pas été choisi dans une fenêtre du système (chemin tapé, chemin gardé
   * par un écran ; SEC-N11, D-425) : le processus principal montre le chemin complet et l'accès demandé (lire, écrire, dossier)
   * dans une fenêtre du système, « Annuler » par défaut, une seule à la fois. Confirmé : la partie locale note le chemin
   * comme choisi (accord de courte durée, `core/contracts/path-access.ts`). Chemin complet exigé. Rien n'est lu ni écrit ici.
   */
  'shell.confirmPath': z.strictObject({ path: z.string().min(1).max(4096), access: z.enum(['read', 'write', 'readDir', 'writeDir']) }),
  /** Ouvre un fichier avec l'application par défaut du système. Restreint au dossier de l'espace ouvert. */
  'shell.openPath': z.strictObject({ path: z.string().min(1).max(4096) }),
  'shell.showItemInFolder': z.strictObject({ path: z.string().min(1).max(4096) }),
  /**
   * Copie un secret (jeton, clé) dans le presse-papiers du poste par le processus principal (demande P-8 ; le moteur de
   * rendu n'a pas accès au presse-papiers). Effacé après `clearAfterSeconds`, à la fermeture de l'application ou par
   * `shell.clearCopiedSecret`, seulement s'il est encore dans le presse-papiers. Le secret n'est gardé nulle part.
   */
  'shell.copySecret': z.strictObject({ secret: z.string().min(1).max(4096) }),
  /** Copie un texte ordinaire (réponse de l'assistant, saisie retrouvée…) : gardé comme toute copie, jamais effacé (D-582). */
  'shell.copyText': z.strictObject({ text: z.string().min(1).max(1_000_000) }),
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
    /** Réservations en conflit (D-822) : facultatif, absent = aucune. */
    bookings: z.number().int().min(0).max(REMINDER_COUNT_MAX).optional(),
  }),
  /** Réglages des rappels de ce poste (A4) : jamais synchronisés, jamais lus pour un autre compte. */
  'shell.getReminderSettings': noParams,
  'shell.setReminderSettings': z.strictObject({
    enabled: z.boolean().optional(),
    frequency: z.enum(REMINDER_FREQUENCIES).optional(),
    hour: z.number().int().min(0).max(23).optional(),
    background: z.boolean().optional(),
    taskHours: z.boolean().optional(),
  }),
  /** Réglages des rappels des cartes du tableau de ce poste (TL1B) : la notification, activée ou coupée, et l'avance « Me prévenir ». Jamais synchronisés. */
  'shell.getBoardReminderSettings': noParams,
  'shell.setBoardReminderSettings': z.strictObject({ enabled: z.boolean().optional(), leadDays: boardLead.optional() }),
  /** Touches `f` et `x` du filtre des vues d'un projet (TL3) : un booléen, toute autre forme est refusée. Réglage de ce poste. */
  'shell.getShortcutSettings': noParams,
  'shell.setShortcutSettings': z.strictObject({ enabled: z.boolean() }),
  /** Raccourci d'ajout (D-747). Des touches déjà prises sont refusées (`CONFLICT`) et l'ancien raccourci reste. */
  'shell.getQuickAddShortcut': noParams,
  'shell.setQuickAddShortcut': z.strictObject({ enabled: z.boolean().optional(), keys: z.string().max(40).optional() }),
  /** Le temps de choisir d'autres touches, le raccourci en place ne se déclenche pas. */
  'shell.holdQuickAddShortcut': z.strictObject({ held: z.boolean() }),
  /** Aperçu de la page d'un formulaire dans une fenêtre à part (D-971). Rien n'est écrit ; le questionnaire peut ne pas être enregistré. */
  'shell.previewForm': z.strictObject({ questionnaire: QuestionnaireSchema, look: z.enum(FORM_PAGE_LOOKS).optional() }),
  /**
   * Notification de bureau des cartes du tableau (TL1B, D-69) : deux entiers bornés (cartes en retard, cartes à échéance proche),
   * aucun texte, aucun titre de carte. Le processus principal compose la phrase et émet la notification, une fois par jour et par
   * espace selon le réglage ; elle est indépendante de `shell.notifyDesktop` (garde, interrupteur, texte).
   */
  'shell.notifyBoardCards': z.strictObject({
    overdue: z.number().int().min(0).max(REMINDER_COUNT_MAX),
    soon: z.number().int().min(0).max(REMINDER_COUNT_MAX),
  }),
  /** Rappels posés par la personne et arrivés à l'heure (D-602) : leur nombre seulement, aucun texte. Suit l'interrupteur « Notification de bureau ». */
  'shell.notifyPersonal': z.strictObject({ count: z.number().int().min(1).max(REMINDER_COUNT_MAX) }),
  /** Nouveautés de « Pour vous » arrivées d'un collègue (D-540) : leur nombre seulement. Même interrupteur. */
  'shell.notifyForYou': z.strictObject({ count: z.number().int().min(1).max(REMINDER_COUNT_MAX) }),
  /** Étapes de déroulé de la personne sur le point de commencer (D-832) : leur nombre seulement. Même interrupteur. */
  'shell.notifySteps': z.strictObject({ count: z.number().int().min(1).max(REMINDER_COUNT_MAX) }),
  /** Tâches du plan dont l'heure est venue (D-1566) : leur nombre seulement. Même interrupteur. */
  'shell.notifyTasks': z.strictObject({ count: z.number().int().min(1).max(REMINDER_COUNT_MAX) }),
  /** Heure du prochain rappel posé, sans rien d'autre : gardée en mémoire du poste pour inviter à ouvrir l'Espace de travail s'il est verrouillé à cette heure. */
  'shell.expectPersonal': z.strictObject({ at: z.iso.datetime().nullable() }),
  /** De même pour la prochaine étape de déroulé à annoncer (D-832). */
  'shell.expectStep': z.strictObject({ at: z.iso.datetime().nullable() }),
  /** De même pour la prochaine tâche du plan qui a une heure (D-1566). */
  'shell.expectTask': z.strictObject({ at: z.iso.datetime().nullable() }),
  /**
   * Ouvre le lien d'une description dans le navigateur ou la messagerie du poste (EDITEUR, EDITEUR-D1, CH-129). Le processus
   * principal rejuge l'adresse par la règle du noyau (`core/domain/rich-text-links.ts` : `https:`, `http:`, `mailto:` seulement),
   * pose lui-même la confirmation (hôte réel, adresse complète) et n'ouvre que la forme normalisée qu'il a calculée. Une seule
   * confirmation à la fois. Rien n'est écrit ni journalisé.
   */
  'shell.openExternal': z.strictObject({ url: z.string().min(1).max(2048) }),
  /** Mise à jour de l'application (D-338) : état, version, réglage du poste. */
  'shell.getUpdateState': noParams,
  /**
   * Règle la source (`none`, `folder` avec `folderPath`, `url` avec `url` https) et/ou la vérification au lancement. Rien n'est
   * lu ici. Paramètres à plat : un chemin local n'est jamais imbriqué (règle commune des paramètres, P3-1).
   */
  'shell.setUpdateSettings': z
    .strictObject({
      source: z.enum(['none', 'folder', 'url']).optional(),
      folderPath: z.string().min(1).max(4096).optional(),
      url: z.string().min(1).max(2048).optional(),
      autoCheck: z.boolean().optional(),
    })
    .refine((p) => (p.source === 'folder' ? p.folderPath !== undefined : p.folderPath === undefined), { message: 'folderPath va avec source « folder », et seulement avec elle' })
    .refine((p) => (p.source === 'url' ? p.url !== undefined : p.url === undefined), { message: 'url va avec source « url », et seulement avec elle' }),
  /**
   * Lit l'avis de version de la source réglée, vérifie sa signature et compare la version. `startup` : seulement si la
   * vérification au lancement est active et pas déjà faite aujourd'hui (sinon `skipped`). Rien n'est téléchargé ni installé.
   */
  'shell.checkForUpdate': z.strictObject({ trigger: z.enum(['manual', 'startup']) }),
  /**
   * Installe la version annoncée : l'avis est relu et revérifié, l'installateur copié puis contrôlé (taille, empreinte, et
   * signature Windows quand elle sera exigée), puis le processus principal pose lui-même la confirmation. Sur « Installer »,
   * l'application se ferme normalement (garde des modifications comprise) et l'installateur s'exécute.
   */
  'shell.installUpdate': z.strictObject({ version: z.string().min(5).max(20) }),
  /** « Annuler » pendant le téléchargement de l'installateur : `shell.installUpdate` rend alors `cancelled`. Sans effet ensuite. */
  'shell.cancelUpdateDownload': noParams,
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
  'shell.chooseFiles': { paths: string[]; left: number };
  'shell.chooseSaveFile': string | null;
  'shell.chooseSaveTarget': SaveTarget | null;
  /** `confirmed` faux : « Annuler », ou une confirmation était déjà ouverte. `path` : chemin complet normalisé, celui qui a été montré. */
  'shell.confirmPath': { confirmed: boolean; path: string };
  'shell.openPath': null;
  'shell.showItemInFolder': null;
  'shell.copySecret': { clearAfterSeconds: number };
  'shell.copyText': null;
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
  'shell.getQuickAddShortcut': QuickAddShortcut;
  'shell.setQuickAddShortcut': QuickAddShortcut;
  'shell.holdQuickAddShortcut': null;
  'shell.previewForm': null;
  /** Comme `shell.notifyDesktop` : `shown` faux, `reason` dit pourquoi. */
  'shell.notifyBoardCards': { shown: boolean; reason?: DesktopReminderSkip };
  'shell.notifyPersonal': { shown: boolean; reason?: DesktopReminderSkip };
  'shell.notifyForYou': { shown: boolean; reason?: DesktopReminderSkip };
  'shell.notifySteps': { shown: boolean; reason?: DesktopReminderSkip };
  'shell.expectPersonal': { at: string | null };
  'shell.expectStep': { at: string | null };
  'shell.notifyTasks': { shown: boolean; reason?: DesktopReminderSkip };
  'shell.expectTask': { at: string | null };
  /** `opened` faux : la personne a répondu « Ne pas ouvrir », ou une confirmation était déjà ouverte. */
  'shell.openExternal': { opened: boolean };
  'shell.getUpdateState': UpdateState;
  'shell.setUpdateSettings': UpdateState;
  'shell.checkForUpdate': UpdateCheck;
  'shell.installUpdate': UpdateInstallResult;
  'shell.cancelUpdateDownload': null;
}

export type ShellApi = ModuleApi<typeof shellParams, ShellResults>;
