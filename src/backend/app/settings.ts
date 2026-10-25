/**
 * Réglages du poste (hors espace) : profil local, espaces récents, dernier espace ouvert.
 * Écriture atomique (fichier temporaire puis renommage), privée (0o600, comme le coffre — SEC-D-8).
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { writePrivateFileDurable } from '../util/files';
import { join } from 'node:path';
import { z } from 'zod';

const SettingsSchema = z.object({
  version: z.literal(1),
  profile: z.object({ id: z.string(), name: z.string() }).nullable(),
  recent: z.array(z.object({ directory: z.string(), name: z.string(), lastOpenedAt: z.string() })),
  lastWorkspace: z.string().nullable(),
  /** « Rappels de bureau » (P3a) : réglage de ce poste, jamais synchronisé ; absent d'un ancien fichier = activé. */
  desktopReminders: z.boolean().default(true),
  /** « Dossier des documents » (P4B) : réglage de ce poste, clé = identifiant d'espace, jamais synchronisé ni sauvegardé ; absent = dans l'espace. */
  documentsFolders: z.record(z.string(), z.string()).default({}),
});
export type AppSettings = z.infer<typeof SettingsSchema>;

const DEFAULTS: AppSettings = { version: 1, profile: null, recent: [], lastWorkspace: null, desktopReminders: true, documentsFolders: {} };
export const MAX_RECENT = 10;

export class AppSettingsStore {
  private data: AppSettings;
  readonly file: string;

  constructor(private readonly dir: string) {
    this.file = join(dir, 'settings.json');
    this.data = this.load();
  }

  private load(): AppSettings {
    if (!existsSync(this.file)) return structuredClone(DEFAULTS);
    try {
      const parsed = SettingsSchema.safeParse(JSON.parse(readFileSync(this.file, 'utf8')));
      return parsed.success ? parsed.data : structuredClone(DEFAULTS);
    } catch {
      return structuredClone(DEFAULTS);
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
    // Temporaire recréé en 0600, synchronisé sur le disque avant renommage (SEC-D-8 ; revue zone 1 m-5).
    writePrivateFileDurable(this.file, JSON.stringify(this.data, null, 2));
    return this.get();
  }
}
