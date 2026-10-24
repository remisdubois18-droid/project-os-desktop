/**
 * Sauvegarde programmée (REV-DE-1, chantier SAV, tranche SAV-2) : réglage et état **propres à ce PC**, rangés dans
 * `<réglages du poste>/backup/programmation.json` — jamais dans l'espace : ni dans ses sauvegardes, ni dans l'export, ni
 * dans la synchronisation ; lisibles même coffre verrouillé ; aucune migration. Rien de secret ici : le mot de passe de la
 * sauvegarde programmée est gardé **seul** dans le coffre du poste (`schedulePasswordKey`), écrit au réglage seulement.
 *
 * Écriture atomique et privée (`writePrivateFileDurable` : temporaire 0600 synchronisé puis renommé ; sous Windows,
 * droits hérités du dossier des réglages, CH-102). Une seule instance de l'application par session du système écrit ce
 * fichier (`main.ts`, instance unique). Fichier illisible : il est gardé à côté (`programmation.illisible-<date>.json`),
 * jamais réécrit par-dessus, et l'état « réglage illisible » est rendu jusqu'à un nouveau réglage — rien n'est sauvegardé
 * ni effacé entre-temps.
 */
import { existsSync, mkdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { PosError } from '../../../core/contracts/errors';
import { writePrivateFileDurable } from '../../util/files';

export const SCHEDULE_DIR = 'backup';
export const SCHEDULE_FILE = 'programmation.json';

/** Heure locale « HH:MM » (00:00 à 23:59). */
export const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const rhythmSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('daily'), time: z.string().regex(HHMM) }),
  // Jours ISO : 1 = lundi … 7 = dimanche.
  z.strictObject({ kind: z.literal('weekly'), day: z.number().int().min(1).max(7), time: z.string().regex(HHMM) }),
]);
export type ScheduleRhythm = z.infer<typeof rhythmSchema>;

/** Fichier écrit par la programmation (rotation « garder les N dernières », SAV-5) : identité forte, jamais un nom seul. */
const writtenFileSchema = z.strictObject({
  name: z.string().min(1).max(255),
  size: z.number().int().nonnegative(),
  createdAt: z.string().min(1).max(40),
  /** Sel et préfixe de nonce de l'en-tête POSENC, tirés au sort par fichier. */
  salt: z.string().min(1).max(200),
  noncePrefix: z.string().min(1).max(200),
});
export type ScheduleWrittenFile = z.infer<typeof writtenFileSchema>;

const failureKinds = ['destination', 'disk', 'vault', 'access', 'other'] as const;

const entrySchema = z.strictObject({
  /** Chemin réel du dossier de l'espace au réglage : un espace déplacé ou copié ailleurs ne sauvegarde pas (« moved »). */
  workspaceDir: z.string().min(1).max(4096),
  /** Compte qui a programmé : seul ce compte, actif sur ce PC, déclenche les sauvegardes (SAV-3). */
  accountId: z.string().min(1).max(64),
  destination: z.string().min(1).max(4096),
  rhythm: rhythmSchema,
  /** `null` : tout garder (R-14, par défaut). */
  keep: z.number().int().min(1).max(99).nullable(),
  configuredAt: z.string().min(1).max(40),
  lastSuccessAt: z.string().max(40).nullable(),
  lastAttemptAt: z.string().max(40).nullable(),
  lastError: z.strictObject({ kind: z.enum(failureKinds), message: z.string().max(2000), at: z.string().max(40) }).nullable(),
  failureStreak: z.number().int().nonnegative(),
  files: z.array(writtenFileSchema).max(200),
});
export type ScheduleEntry = z.infer<typeof entrySchema>;

const fileSchema = z.strictObject({
  version: z.literal(1),
  workspaces: z.record(z.string().min(1).max(64), entrySchema),
  /** Fichier précédent illisible, gardé à côté sous ce nom ; levé au réglage suivant. */
  unreadable: z.strictObject({ keptAs: z.string().min(1).max(255), at: z.string().max(40) }).nullable().optional(),
});
type ScheduleFile = z.infer<typeof fileSchema>;

const empty = (): ScheduleFile => ({ version: 1, workspaces: {} });

/** Clé du mot de passe de la sauvegarde programmée dans la vue du coffre du module (`backup/…`, `KEY_PATTERN`). */
export const schedulePasswordKey = (workspaceId: string) => `backup/schedule-pw-${workspaceId}`;

export class ScheduleStore {
  readonly dir: string;
  readonly file: string;

  constructor(
    settingsDir: string,
    private readonly now: () => Date = () => new Date(),
  ) {
    this.dir = join(settingsDir, SCHEDULE_DIR);
    this.file = join(this.dir, SCHEDULE_FILE);
  }

  /** Contenu actuel ; un fichier illisible est mis de côté une seule fois et signalé par `unreadable`. */
  private load(): ScheduleFile {
    if (!existsSync(this.file)) return empty();
    let parsed: ScheduleFile | null = null;
    try {
      const r = fileSchema.safeParse(JSON.parse(readFileSync(this.file, 'utf8')));
      parsed = r.success ? r.data : null;
    } catch {
      parsed = null;
    }
    if (parsed) return parsed;
    // Illisible : gardé à côté sous un nom unique, jamais écrasé ; un fichier neuf dit l'incident.
    const at = this.now().toISOString();
    const keptAs = `programmation.illisible-${at.replace(/[:.]/g, '-')}.json`;
    let target = join(this.dir, keptAs);
    for (let i = 2; existsSync(target); i++) target = join(this.dir, keptAs.replace(/\.json$/, `-${i}.json`));
    renameSync(this.file, target);
    const fresh: ScheduleFile = { ...empty(), unreadable: { keptAs: target.slice(this.dir.length + 1), at } };
    this.write(fresh);
    return fresh;
  }

  private write(data: ScheduleFile): void {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    writePrivateFileDurable(this.file, JSON.stringify(fileSchema.parse(data), null, 2));
  }

  /** Réglage de l'espace, ou `null` ; `unreadable` : le fichier précédent était illisible (gardé à côté). */
  get(workspaceId: string): { entry: ScheduleEntry | null; unreadable: { keptAs: string; at: string } | null } {
    const data = this.load();
    return { entry: data.workspaces[workspaceId] ?? null, unreadable: data.unreadable ?? null };
  }

  /** Enregistre le réglage complet de l'espace ; lève l'indication « illisible » (nouveau réglage). */
  set(workspaceId: string, entry: ScheduleEntry): void {
    const data = this.load();
    data.workspaces[workspaceId] = entrySchema.parse(entry);
    delete data.unreadable;
    this.write(data);
  }

  /** Met à jour l'état d'un réglage existant (passage programmé) ; sans effet si le réglage a été retiré entre-temps. */
  update(workspaceId: string, fn: (entry: ScheduleEntry) => ScheduleEntry): ScheduleEntry | null {
    const data = this.load();
    const current = data.workspaces[workspaceId];
    if (!current) return null;
    const next = entrySchema.parse(fn(structuredClone(current)));
    data.workspaces[workspaceId] = next;
    this.write(data);
    return next;
  }

  /** Retire le réglage de l'espace ; `false` s'il n'y en avait pas. Aucun fichier de sauvegarde n'est touché. */
  remove(workspaceId: string): boolean {
    const data = this.load();
    if (!data.workspaces[workspaceId]) return false;
    delete data.workspaces[workspaceId];
    this.write(data);
    return true;
  }
}

/**
 * État du coffre du poste vu par la programmation, lu par `vault.status` (toujours permise, sans valeur de secret) : même
 * définition « utilisable » que `VaultManager.state()` (trousseau du système ou coffre applicatif déverrouillé).
 * Sans gestionnaire de coffre (processus du point, essais) : la méthode n'existe pas, le coffre de l'application tranche
 * par sa disponibilité. Le chemin du coffre n'est jamais rendu.
 */
export type ScheduleVault = 'usable' | 'locked' | 'risk-accepted' | 'none';

export async function scheduleVaultState(call: (method: 'vault.status') => Promise<{ status: string }>, available: () => boolean): Promise<ScheduleVault> {
  let status: string;
  try {
    status = (await call('vault.status')).status;
  } catch (e) {
    // Seulement « méthode inconnue » (aucun gestionnaire de coffre branché) ; toute autre erreur remonte.
    const unknown =
      PosError.is(e) &&
      ((e.code === 'UNSUPPORTED' && e.message === 'Opération inconnue : vault.status.') || (e.code === 'NOT_FOUND' && e.message === 'Méthode d’API inconnue.'));
    if (unknown) return available() ? 'usable' : 'none';
    throw e;
  }
  if (status === 'os-keyring' || status === 'app-vault-unlocked') return 'usable';
  if (status === 'app-vault-locked') return 'locked';
  if (status === 'risk-accepted') return 'risk-accepted';
  return 'none';
}
