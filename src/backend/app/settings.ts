/**
 * Réglages du poste (hors espace) : profil local, espaces récents, dernier espace ouvert.
 * Écriture atomique (fichier temporaire puis renommage), privée (0o600, comme le coffre — SEC-D-8).
 */
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync } from 'node:fs';
import { writePrivateFileDurable } from '../util/files';
import { join } from 'node:path';
import { z } from 'zod';
import { NAME_HISTORY_MAX } from '../../core/domain/session-name';

/** Messages fermés gardés par espace. */
export const END_NOTICES_CLOSED_MAX = 100;

const SettingsSchema = z.object({
  version: z.literal(1),
  profile: z.object({ id: z.string(), name: z.string() }).nullable(),
  recent: z.array(z.object({ directory: z.string(), name: z.string(), lastOpenedAt: z.string() })),
  lastWorkspace: z.string().nullable(),
  /** « Rappels de bureau » (P3a) : réglage de ce poste, jamais synchronisé ; absent d'un ancien fichier = activé. */
  desktopReminders: z.boolean().default(true),
  /** Fréquence des rappels de bureau (A4 ; `.catch` : une valeur illisible ne fait pas perdre le profil ni les espaces récents) : au lancement de l'application (défaut) ou une fois par jour ; réglage de ce poste. */
  reminderFrequency: z.enum(['launch', 'daily']).catch('launch'),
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
  /** Dernier jour (AAAA-MM-JJ) où la notification des cartes du tableau a été affichée, par identifiant d'espace (TL1B) ; jamais synchronisé. */
  boardReminderDays: z.record(z.string(), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).catch({}),
  /** « Dossier des documents » (P4B) : réglage de ce poste, clé = identifiant d'espace, jamais synchronisé ni sauvegardé ; absent = dans l'espace. */
  documentsFolders: z.record(z.string(), z.string()).default({}),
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
  /** Noms adoptés depuis la confirmation (le plus ancien en premier), dix au plus ; illisible : vide. */
  nameHistory: z
    .array(z.object({ name: z.string(), at: z.string() }))
    .catch([])
    .transform((h) => h.slice(-NAME_HISTORY_MAX)),
});
export type AppSettings = z.infer<typeof SettingsSchema>;

const DEFAULTS: AppSettings = { version: 1, profile: null, recent: [], lastWorkspace: null, desktopReminders: true, reminderFrequency: 'launch', reminderDays: {}, boardReminderDays: {}, documentsFolders: {}, profileNameLock: null, nameHistory: [], endNoticesClosed: {} };
export const MAX_RECENT = 10;

export class AppSettingsStore {
  private data: AppSettings;
  readonly file: string;
  /** Fichier existant mais illisible (abîmé, écrit par autre chose) : copié avant le premier écrasement. */
  private unreadable = false;

  constructor(private readonly dir: string) {
    this.file = join(dir, 'settings.json');
    this.data = this.load();
  }

  private load(): AppSettings {
    if (!existsSync(this.file)) return structuredClone(DEFAULTS);
    try {
      const parsed = SettingsSchema.safeParse(JSON.parse(readFileSync(this.file, 'utf8')));
      if (!parsed.success) this.unreadable = true;
      return parsed.success ? parsed.data : structuredClone(DEFAULTS);
    } catch {
      this.unreadable = true;
      return structuredClone(DEFAULTS);
    }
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

  update(fn: (draft: AppSettings) => void): AppSettings {
    const draft = structuredClone(this.data);
    fn(draft);
    this.data = SettingsSchema.parse(draft);
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    if (this.unreadable) this.keepUnreadableCopy();
    // Temporaire recréé en 0600, synchronisé sur le disque avant renommage (SEC-D-8 ; revue zone 1 m-5).
    writePrivateFileDurable(this.file, JSON.stringify(this.data, null, 2));
    return this.get();
  }
}
