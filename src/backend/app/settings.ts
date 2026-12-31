/**
 * Réglages du poste (hors espace) : profil local, espaces récents, dernier espace ouvert.
 * Écriture atomique (fichier temporaire puis renommage), privée (0o600, comme le coffre — SEC-D-8).
 * FSE-09 (audit du 21/12/2026) : copie de secours `settings.copie.json` après chaque écriture réussie, reprise si le fichier
 * principal est abîmé ; l'accueil le dit (`repaired`).
 */
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs';
import { PosError } from '../../core/contracts/errors';
import { isDiskFull } from '../util/errors';
import { writePrivateFileDurable } from '../util/files';
import { join } from 'node:path';
import { z } from 'zod';
import { SCREEN_EXPORT_FORMATS } from '../../core/contracts/api/documents-exports';
import { FlowRhythmSchema } from '../../core/contracts/api/flows';
import { followOptionsSchema } from '../../core/contracts/api/reports';
import { NAME_HISTORY_MAX } from '../../core/domain/session-name';
import { OLD_DATA_KINDS, OLD_DATA_MONTHS } from '../../core/retention/old-data';
import { isUpdateVersion } from '../../core/updates/manifest';

/** Messages fermés gardés par espace. */
export const END_NOTICES_CLOSED_MAX = 100;
/** Verrouillage après inactivité (FDP-04, D-465) : 15 minutes par défaut ; de 1 minute à 8 heures. */
export const LOCK_AFTER_DEFAULT = 15;
export const LOCK_AFTER_MAX = 480;
/** Dossiers autorisés (disque monté sans lettre) gardés par espace (D233-DISQUE-SANS-LETTRE). */
export const MOUNT_PERMITS_MAX = 50;

/**
 * Autorisation d'un dossier créé par Project OS qui est un disque monté sans lettre de lecteur (D233-DISQUE-SANS-LETTRE) :
 * le dossier tel qu'il est (`place`, `path` dans l'espace avec des « / », `dev` et `ino` en chiffres décimaux, relevés en `bigint`).
 */
export const MountPermitSchema = z.object({
  place: z.enum(['documents', 'partage']),
  path: z.string().min(1).max(1024),
  dev: z.string().regex(/^\d{1,40}$/),
  ino: z.string().regex(/^\d{1,40}$/),
  allowedAt: z.string().max(64),
  label: z.string().max(300),
});
export type MountPermit = z.infer<typeof MountPermitSchema>;

/** `failing` : panne en cours, pour en dire l'âge après une fermeture. `seen` : dernier signe connu de chaque ordinateur de l'équipe. `reread` : ce qui se lisait bien en le relisant, et quand (D-1213). */
const teamPlaceState = {
  lastOkAt: z.string().nullable(),
  failing: z.object({ kind: z.string(), since: z.string() }).optional().catch(undefined),
  seen: z.record(z.string(), z.string()).optional().catch(undefined),
  reread: z.record(z.string(), z.number()).optional().catch(undefined),
};
const SettingsSchema = z.object({
  version: z.literal(1),
  profile: z.object({ id: z.string(), name: z.string() }).nullable(),
  recent: z.array(z.object({ directory: z.string(), name: z.string(), lastOpenedAt: z.string() })),
  lastWorkspace: z.string().nullable(),
  /** « Rappels de bureau » (P3a) : réglage de ce poste, jamais synchronisé ; absent d'un ancien fichier = activé. */
  desktopReminders: z.boolean().default(true),
  /** Fréquence des rappels de bureau (A4 ; `.catch` : une valeur illisible ne fait pas perdre le profil ni les espaces récents) : chaque jour à l'heure réglée (défaut, EP-14) ou au lancement de l'application ; réglage de ce poste. */
  reminderFrequency: z.enum(['launch', 'daily']).catch('daily'),
  /** Heure locale du rappel « Chaque jour » (EP-14, US-048) ; absente ou illisible = 9 h. */
  reminderHour: z.number().int().min(0).max(23).catch(9),
  /**
   * Arrière-plan (EP-14, US-048) : fermer la fenêtre la cache dans la zone de notification et l'application démarre avec la session
   * Windows, fenêtre cachée, pour que les rappels arrivent application « fermée ». Absent ou illisible = activé. Réglage de ce poste.
   */
  backgroundMode: z.boolean().catch(true),
  /** Prévenir à l'heure des tâches du plan du jour (D-1566) ; absent ou illisible = éteint. Réglage de ce poste. */
  taskHourReminders: z.boolean().catch(false),
  /** Message « Project OS reste dans la zone de notification » déjà montré une fois sur ce poste. */
  backgroundNoticeShown: z.boolean().catch(false),
  /**
   * Verrouiller l'espace après … minutes sans activité (FDP-04, D-465) ; `null` = jamais. Absent (réglages d'avant) ou illisible =
   * 15 minutes. Réglage de ce poste ; sans effet sur un espace dont ce poste garde la clé (« Se souvenir sur ce poste »).
   */
  lockAfterMinutes: z.number().int().min(1).max(LOCK_AFTER_MAX).nullable().catch(LOCK_AFTER_DEFAULT),
  /** Dernier jour (AAAA-MM-JJ, date locale du poste) où un rappel de bureau a été affiché, par identifiant d'espace (A4) ; jamais synchronisé. */
  reminderDays: z.record(z.string(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).catch({}),
  /**
   * Rappels des cartes du tableau (TL1B, D-69) : réglages de ce poste, jamais synchronisés, indépendants de ceux des rappels du projet.
   * `boardReminders` absent = suit `desktopReminders` (qui avait coupé la notification de bureau n'en découvre pas une nouvelle) ;
   * `boardLeadDays` absent ou illisible = 3 ; un réglage reçu seul n'écrit pas l'autre. `.catch` : une valeur illisible ne fait
   * perdre ni le profil ni les espaces récents.
   */
  boardReminders: z.boolean().optional().catch(undefined),
  boardLeadDays: z.union([z.literal(0), z.literal(1), z.literal(3), z.literal(7)]).optional().catch(undefined),
  /** Touches `f` et `x` du filtre (TL3) : réglage de ce poste, jamais synchronisé ; absent ou illisible = activé (une valeur illisible ne fait perdre ni le profil ni les espaces récents). */
  keyShortcuts: z.boolean().optional().catch(undefined),
  /** Garder le lieu de la prise de vue dans les photos jointes (D-1430) : réglage de ce poste ; absent ou illisible = le lieu est retiré. */
  keepPhotoPlace: z.boolean().optional().catch(undefined),
  /** Durée des données personnelles dans un projet qui dure, en mois, par famille (D-1431) : réglage de ce poste ; absent ou illisible = aucune. */
  oldDataMonths: z.partialRecord(z.enum(OLD_DATA_KINDS), z.literal(OLD_DATA_MONTHS)).optional().catch(undefined),
  /** Raccourci d'ajout d'une tâche (D-747) : réglage de ce poste, jamais synchronisé ; absent ou illisible = actif, touches de départ. */
  quickAdd: z.object({ enabled: z.boolean().optional().catch(undefined), keys: z.string().optional().catch(undefined) }).optional().catch(undefined),
  /**
   * Mise à jour de l'application (D-338) : source (dossier ou adresse https) et vérification au lancement, réglages de ce poste,
   * jamais synchronisés ; `lastCheckDay` = dernier jour (AAAA-MM-JJ) d'une vérification au lancement. Absent ou illisible =
   * aucune source (rien n'est jamais lu) ; une valeur illisible ne fait perdre ni le profil ni les espaces récents.
   */
  updates: z
    .object({
      source: z
        .discriminatedUnion('kind', [
          z.object({ kind: z.literal('folder'), path: z.string().min(1) }),
          z.object({ kind: z.literal('url'), url: z.string().min(1) }),
        ])
        .nullable(),
      autoCheck: z.boolean(),
      lastCheckDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
      /** Version la plus haute lue dans un avis signé (SAP-14) ; illisible = aucune, sans perdre la source réglée. */
      highestVersion: z.string().refine(isUpdateVersion).optional().catch(undefined),
      highestVersionKey: z.string().regex(/^[0-9a-f]{16}$/).optional().catch(undefined),
    })
    .optional()
    .catch(undefined),
  /** Dernier jour (AAAA-MM-JJ) où la notification des cartes du tableau a été affichée, par identifiant d'espace (TL1B) ; jamais synchronisé. */
  boardReminderDays: z.record(z.string(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).catch({}),
  /** « Dossier des documents » (P4B) : réglage de ce poste, clé = identifiant d'espace, jamais synchronisé ni sauvegardé ; absent = dans l'espace. */
  documentsFolders: z.record(z.string(), z.string()).default({}),
  /**
   * Dossiers de projet que la personne a choisis ou acceptés sur ce poste (D-485) : espace, puis dossier (`folderId`), avec son chemin.
   * Un dossier écrit dans la base et absent d'ici n'est jamais contacté : l'espace a pu être reçu d'une autre personne. Illisible = aucun.
   */
  projectFolders: z.record(z.string(), z.record(z.string(), z.object({ folder: z.string(), real: z.string() }))).catch({}),
  /**
   * Place de l'équipe choisie sur ce poste, par Espace de travail, et dernier échange réussi : un dossier (D-534), ou l'adresse d'un petit
   * serveur, sans code d'installation (D-541). Jamais dans la base : une base reçue d'une
   * autre personne ne fait ainsi contacter aucun serveur. Illisible = aucun, et l'équipe attend qu'on montre le dossier.
   */
  teamPlaces: z.record(z.string(), z.union([
    z.object({ teamId: z.string(), folder: z.string(), real: z.string(), ...teamPlaceState }),
    z.object({ teamId: z.string(), server: z.string(), ...teamPlaceState }),
  ])).catch({}),
  /** Les collègues d'une équipe voient quand la personne est là et ce qu'elle a ouvert (D-540). Faux : elle ne voit plus non plus qui est là. */
  teamPresence: z.boolean().catch(true),
  /**
   * Accès en lecture ouvert à Claude ou à ChatGPT sur ce poste, par Espace de travail (D-740) : numéro de l'adresse locale, et empreinte du code de
   * chaque application (`null` : aucun code donné). Jamais le code. `at` : heure du choix enregistré dans l'Espace de travail, qui doit être la même. Absent ou illisible : tout est coupé ; un Espace de travail reçu ou restauré
   * sur un autre poste y est donc coupé.
   */
  assistantReading: z.record(z.string(), z.object({
    port: z.number().int().min(1024).max(65535),
    apps: z.partialRecord(z.enum(['claude', 'chatgpt']), z.object({ hash: z.string().regex(/^[0-9a-f]{64}$/).nullable(), at: z.string() })),
  })).catch({}),
  /**
   * Page de suivi d'un projet (D-1082), par Espace de travail puis projet : fichier choisi par la personne, empreinte de ce qui y a été écrit, et
   * ses choix. Jamais dans la base : un Espace de travail reçu d'une autre personne ne fait écrire nulle part. Illisible = aucune page.
   */
  followPages: z.record(z.string(), z.record(z.string(), z.object({ path: z.string(), sha256: z.string(), writtenAt: z.string(), options: followOptionsSchema, shown: z.array(z.string()) }))).catch({}),
  /**
   * Dépôt automatique d'un rapport (D-1545), par Espace de travail puis rapport. Jamais dans la base : un Espace de travail reçu d'une autre
   * personne ne fait écrire nulle part. `since` : minute locale déjà couverte ; `setAt` reconnaît le réglage. Illisible = aucun dépôt.
   */
  reportDeposits: z.record(z.string(), z.record(z.string(), z.object({
    folder: z.string(),
    format: z.enum(SCREEN_EXPORT_FORMATS),
    every: FlowRhythmSchema,
    at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    setAt: z.string(),
    since: z.string(),
    last: z.object({ at: z.string(), path: z.string() }).nullable(),
    problem: z.object({ at: z.string(), message: z.string(), streak: z.number().int().min(1) }).nullable(),
  }))).catch({}),
  /**
   * Connexions dont le fichier d'échange ou le serveur a été choisi sur ce poste (SEC-N11 étendu aux connecteurs, D-1200), par
   * Espace de travail puis connexion, avec l'origine retenue (chemin du fichier local, ou adresse du serveur) et l'heure du choix.
   * Jamais dans la base : une connexion écrite dans une base reçue d'une autre personne, absente d'ici, n'est jamais contactée
   * (ni par la surveillance, ni par une lecture, un essai ou une écriture). Illisible = aucune.
   */
  connectorPlaces: z.record(z.string(), z.record(z.string(), z.object({ origin: z.string(), at: z.string() }))).catch({}),
  /**
   * Accords d'exécution planifiée d'extension donnés sur CE poste (D-1476) : clé d'espace, puis identifiant d'accord → moment de
   * l'accord. Réglage de ce poste, hors base, jamais synchronisé ni sauvegardé. Une planification ne s'exécute que si elle figure
   * ici (en plus du poste inscrit dans l'accord) : un accord d'une base reçue d'une autre personne, absent d'ici, ne lance rien.
   * `.catch` : une valeur illisible ne fait perdre ni le profil ni les espaces récents (les planifications sont alors à redonner).
   */
  extensionSchedulePlaces: z.record(z.string(), z.record(z.string(), z.object({ at: z.string() }))).catch({}),
  /** Dossier marqué pour une équipe neuve, tant que sa création n'a pas abouti (D-532) : le même geste la reprend, sinon ce dossier serait celui d'une autre. */
  teamStarting: z.record(z.string(), z.object({ teamId: z.string(), folder: z.string() })).catch({}),
  /**
   * Nom de session confirmé au premier geste de partage, puis modifiable une seule fois (F2, UC-37) : réglage de ce poste, jamais
   * synchronisé. `null` = non confirmé (le nom se change librement). `.catch` : une valeur illisible ne fait perdre ni le profil ni
   * les espaces récents ni les dossiers des documents. Le verrou protège la traçabilité, pas la sécurité (le fichier est modifiable à la main).
   */
  profileNameLock: z
    .object({ confirmedAt: z.string(), changesUsed: z.union([z.literal(0), z.literal(1)]) })
    .nullable()
    .catch(null),
  /**
   * Messages de fin de prêt fermés (F3B partie B, D-87 (3)) : réglage de ce poste, clé = identifiant d'espace, jamais synchronisé
   * ni sauvegardé ; cent identifiants au plus par espace (les plus anciens sortent). `.catch` : une valeur illisible ne fait perdre
   * ni le profil ni les espaces récents (un message fermé peut alors revenir une fois, sans conséquence).
   */
  endNoticesClosed: z
    .record(z.string(), z.array(z.string().max(120)).catch([]).transform((ids) => ids.slice(-END_NOTICES_CLOSED_MAX)))
    .catch({}),
  /**
   * Disques montés sans lettre autorisés sur ce poste (D233-DISQUE-SANS-LETTRE) : réglage de ce poste, clé = identifiant d'espace,
   * jamais dans la base de l'espace, jamais sauvegardé ni synchronisé ; cinquante au plus par espace (les plus anciens sortent).
   * `.catch` : une valeur illisible (ou une entrée abîmée) ne vaut aucune autorisation et ne fait perdre ni le profil ni les
   * espaces récents.
   */
  mountPermits: z
    .record(z.string(), z.array(MountPermitSchema).catch([]).transform((permits) => permits.slice(-MOUNT_PERMITS_MAX)))
    .catch({}),
  /** Noms adoptés depuis la confirmation (le plus ancien en premier), dix au plus ; illisible : vide. */
  nameHistory: z
    .array(z.object({ name: z.string(), at: z.string() }))
    .catch([])
    .transform((h) => h.slice(-NAME_HISTORY_MAX)),
});
export type AppSettings = z.infer<typeof SettingsSchema>;

const DEFAULTS: AppSettings = { version: 1, profile: null, recent: [], lastWorkspace: null, desktopReminders: true, reminderFrequency: 'daily', reminderHour: 9, backgroundMode: true, taskHourReminders: false, backgroundNoticeShown: false, lockAfterMinutes: LOCK_AFTER_DEFAULT, reminderDays: {}, boardReminderDays: {}, documentsFolders: {}, projectFolders: {}, teamPlaces: {}, teamStarting: {}, followPages: {}, reportDeposits: {}, connectorPlaces: {}, extensionSchedulePlaces: {}, assistantReading: {}, teamPresence: true, profileNameLock: null, nameHistory: [], endNoticesClosed: {}, mountPermits: {} };
export const MAX_RECENT = 10;
/** FSE-09 (audit du 21/12/2026) : copie de secours des réglages, réécrite après chaque enregistrement réussi. */
export const SETTINGS_COPY_FILE = 'settings.copie.json';

/**
 * Réglages abîmés trouvés au lancement (FSE-09) : `copy` = repris de la copie de secours (profil, espaces récents, réglages du
 * dernier enregistrement réussi) ; `reset` = copie absente ou abîmée aussi, valeurs par défaut. `null` : rien d'abîmé.
 */
export type SettingsRepair = 'copy' | 'reset' | null;

export class AppSettingsStore {
  private data: AppSettings;
  readonly file: string;
  /** Fichier existant mais illisible (abîmé, écrit par autre chose) : copié avant le premier écrasement. */
  private unreadable = false;
  /** FSE-09 : réglages abîmés trouvés au lancement, et ce qui a été repris (dit à l'accueil). */
  readonly repaired: SettingsRepair;
  private readonly copyFile: string;

  constructor(private readonly dir: string) {
    this.file = join(dir, 'settings.json');
    this.copyFile = join(dir, SETTINGS_COPY_FILE);
    const loaded = this.load();
    this.data = loaded.data;
    this.repaired = loaded.repaired;
  }

  /** Lecture d'un fichier de réglages ; `null` s'il est illisible ou invalide. */
  private static read(file: string): AppSettings | null {
    try {
      const parsed = SettingsSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  /**
   * Fichier absent : premier lancement, valeurs par défaut (la copie de secours n'est pas reprise : un fichier retiré à la main
   * vaut remise à zéro). Fichier présent mais illisible (tronqué, vide, abîmé) : copie de secours si elle se lit (FSE-09),
   * sinon valeurs par défaut ; le fichier abîmé est gardé à côté avant le premier écrasement.
   */
  private load(): { data: AppSettings; repaired: SettingsRepair } {
    if (!existsSync(this.file)) return { data: structuredClone(DEFAULTS), repaired: null };
    const main = AppSettingsStore.read(this.file);
    if (main) return { data: main, repaired: null };
    this.unreadable = true;
    const copy = existsSync(this.copyFile) ? AppSettingsStore.read(this.copyFile) : null;
    return copy ? { data: copy, repaired: 'copy' } : { data: structuredClone(DEFAULTS), repaired: 'reset' };
  }

  /** Copie du fichier illisible à côté de lui (`settings.illisible-<date>.json`) avant que les valeurs par défaut ne l'écrasent ; sans effet si elle échoue. */
  private keepUnreadableCopy(): void {
    this.unreadable = false;
    try {
      if (!lstatSync(this.file).isFile()) return;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      copyFileSync(this.file, join(this.dir, `settings.illisible-${stamp}.json`));
    } catch {
      /* rien à copier ou copie refusée : l'écriture des réglages continue */
    }
  }

  get(): AppSettings {
    return structuredClone(this.data);
  }

  private readonly listeners = new Set<(settings: AppSettings) => void>();

  /** Avis après chaque écriture réussie (miroir du processus principal, US-017). */
  onChange(listener: (settings: AppSettings) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Remplace les réglages puis les écrit. Si une étape après le remplacement de la mémoire échoue (dossier ou écriture), la valeur
   * en mémoire est rétablie et l'erreur rendue, pour tous les réglages (D-233, décision 12 d'ORCH) : une autorisation ou un autre
   * réglage jamais écrit ne reste pas valable en mémoire jusqu'au redémarrage.
   */
  update(fn: (draft: AppSettings) => void): AppSettings {
    const draft = structuredClone(this.data);
    fn(draft);
    const previous = this.data;
    const wasUnreadable = this.unreadable;
    this.data = SettingsSchema.parse(draft);
    try {
      mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      if (this.unreadable) this.keepUnreadableCopy();
      // Temporaire recréé en 0600, synchronisé sur le disque avant renommage (SEC-D-8 ; revue zone 1 m-5).
      writePrivateFileDurable(this.file, JSON.stringify(this.data, null, 2));
    } catch (e) {
      this.data = previous;
      this.unreadable = wasUnreadable;
      // Souvent un autre disque que celui de l'Espace de travail, que la phrase commune accuserait (D-1404).
      if (isDiskFull(e)) throw new PosError('STORAGE', `L’opération n’a pas été enregistrée. Le disque où Project OS garde les réglages de cet ordinateur est plein (« ${this.dir} ») : libérez de la place, puis réessayez.`, { diskFull: true, systemCode: (e as { code?: unknown }).code });
      throw e;
    }
    // FSE-09 : copie de secours des réglages qui viennent d'être écrits (même contenu, privée). Jamais bloquant : l'écriture
    // principale est faite ; une copie manquée sera refaite au prochain enregistrement.
    try {
      writePrivateFileDurable(this.copyFile, JSON.stringify(this.data, null, 2));
    } catch {
      /* copie de secours impossible pour l'instant (disque plein, accès refusé) */
    }
    for (const l of this.listeners) l(this.get());
    return this.get();
  }
}
