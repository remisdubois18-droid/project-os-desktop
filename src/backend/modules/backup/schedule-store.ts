/**
 * Sauvegarde programmée (REV-DE-1, chantier SAV, tranche SAV-2) : réglage et état **propres à ce poste**, rangés dans
 * `<réglages du poste>/backup/programmation.json` — jamais dans l'espace : ni dans ses sauvegardes, ni dans l'export, ni
 * dans la synchronisation ; lisibles même coffre verrouillé ; aucune migration. Rien de secret ici : le mot de passe de la
 * sauvegarde programmée est gardé **seul** dans le coffre du poste (`schedulePasswordKey`), écrit au réglage seulement.
 *
 * Écriture atomique et privée (`writePrivateFileDurable` : temporaire 0600 synchronisé puis renommé ; sous Windows,
 * droits hérités du dossier des réglages, CH-102). Une seule instance de l'application par dossier des réglages écrit ce
 * fichier (`main.ts`, instance unique ; le processus du point a ses propres réglages). Chaque méthode relit le fichier.
 *
 * Lecture, du plus sûr au moins sûr :
 * - fichier absent : aucun réglage ;
 * - erreur de lecture du système (droits, fichier retenu par un antivirus) : l'erreur remonte, **rien n'est renommé** ;
 * - version plus récente (`version` > 3, écrit par un logiciel plus récent) : **lecture seule** — aucun réglage n'est
 *   rendu ni modifié (« mettez le logiciel à jour »), le fichier n'est jamais touché ;
 * - JSON invalide ou sans version : fichier gardé à côté (`programmation.illisible-<date>-<aléa>.json`), jamais écrasé,
 *   et l'indication « réglage illisible » rendue pour **chaque** espace jusqu'à ce qu'il refasse son réglage ;
 * - entrée d'un espace invalide : cet espace seul est « illisible » (entrée gardée telle quelle), les autres restent.
 * `get` peut donc écrire (mise de côté d'un fichier illisible). L'indication se lève par un nouveau réglage, un retrait ou
 * une prise d'acte (`acknowledge`), et ne vaut pas pour un espace né après l'incident.
 *
 * Point ouvert pour SAV-3 : comparer `host` sans tenir compte de la casse (noms de machine Windows) et, s'il diffère,
 * demander confirmation à l'écran plutôt que d'arrêter en silence (renommage du poste, deux postes issus d'une même image).
 * `renameWithRetrySync` vient d'`archive.ts` (même module, déjà chargé par le module) plutôt que d'une seconde copie.
 *
 * Règle de format : tout champ ajouté à une entrée ou au fichier fait passer `version` au numéro suivant (un logiciel plus
 * ancien lira alors le fichier en lecture seule au lieu de le réécrire sans ce champ). Version 2 : `lateSlotAt` (V-04). Elle
 * n'est écrite que pendant qu'un retard est en attente. Version 3 : `absent` (D-485), tant qu'une sauvegarde de la liste n'a pas tous les
 * fichiers des dossiers de projet. Sinon le fichier reste en version 1, relu par tout logiciel.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { z } from 'zod';
import { PosError } from '../../../core/contracts/errors';
import { writePrivateFileDurable } from '../../util/files';
import { renameWithRetrySync } from './archive';

export const SCHEDULE_DIR = 'backup';
export const SCHEDULE_FILE = 'programmation.json';
export const SCHEDULE_FORMAT_VERSION = 3;
/** Version écrite quand un retard est en attente et que rien ne manque dans les sauvegardes. */
const LATE_FORMAT_VERSION = 2;
/** Version écrite quand aucune entrée n'emploie de champ ajouté depuis. */
const BASE_FORMAT_VERSION = 1;

/** Heure locale « HH:MM » (00:00 à 23:59). */
export const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
/** Horodatage ISO 8601 en UTC, comme `Date.toISOString()`. */
const isoDate = z.iso.datetime();
/**
 * Chemin absolu de ce poste. Sous Windows, avec un lecteur (`C:\…`) ou un partage (`\\serveur\partage\…`) : `\media` ou
 * `/media` (relatifs au lecteur courant) sont refusés. Borne : longueur maximale d'un chemin Windows étendu.
 */
export function isPortableAbsolute(path: string, platform: NodeJS.Platform = process.platform): boolean {
  if (platform === 'win32') return /^[A-Za-z]:[\\/]/.test(path) || /^\\\\[^\\/]+\\[^\\/]+/.test(path);
  return isAbsolute(path);
}
const absolutePath = z.string().min(1).max(32767).refine((p) => isPortableAbsolute(p), 'Chemin absolu attendu.');
/** Identifiant d'espace utilisable comme clé (mêmes caractères que les clés du coffre ; jamais une clé héritée). */
const WORKSPACE_ID = /^[A-Za-z0-9._:@-]{1,64}$/;
const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
/** Fichiers écrits gardés dans l'état, au plus (la rotation de SAV-5 travaille dessous). */
export const SCHEDULE_FILES_MAX = 200;
/** Espaces qui ont pris acte d'un incident, au plus ; au-delà, l'indication est retirée pour tous (jamais un refus). */
export const SCHEDULE_CLEARED_MAX = 1000;

const rhythmSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('daily'), time: z.string().regex(HHMM) }),
  // Jours ISO : 1 = lundi … 7 = dimanche.
  z.strictObject({ kind: z.literal('weekly'), day: z.number().int().min(1).max(7), time: z.string().regex(HHMM) }),
]);
export type ScheduleRhythm = z.infer<typeof rhythmSchema>;

/** Fichiers nommés un par un, au plus ; au-delà, seulement qu'il en manque beaucoup. */
export const ABSENT_FILES_MAX = 200;
/**
 * Fichiers d'un projet absents d'une sauvegarde (D-485) : tous (dossier injoignable), certains, désignés par une empreinte (`last-copies.ts`),
 * ou beaucoup. `why` : raison prête à montrer, gardée pour la dernière sauvegarde seulement.
 */
const absentFilesSchema = z.strictObject({
  projectId: z.string().min(1).max(64),
  files: z.union([z.literal('all'), z.literal('many'), z.array(z.string().regex(/^[0-9a-f]{16}$/)).min(1).max(ABSENT_FILES_MAX)]),
  why: z.string().min(1).max(500).optional(),
});
export type AbsentFiles = z.infer<typeof absentFilesSchema>;

/** Fichier écrit par la programmation (rotation « garder les N dernières », SAV-5) : identité forte, jamais un nom seul. */
const writtenFileSchema = z.strictObject({
  /** Chemin réel du dossier où le fichier a été écrit. */
  directory: absolutePath,
  name: z.string().min(1).max(255),
  size: z.number().int().nonnegative(),
  createdAt: isoDate,
  /** Sel et préfixe de nonce de l'en-tête POSENC, tirés au sort par fichier. */
  salt: z.string().min(1).max(200),
  noncePrefix: z.string().min(1).max(200),
  /** Fichiers des dossiers de projet qui n'y sont pas ; absent : ils y sont tous. */
  absent: z.array(absentFilesSchema).min(1).optional(),
});
export type ScheduleWrittenFile = z.infer<typeof writtenFileSchema>;

export const SCHEDULE_FAILURE_KINDS = ['destination', 'disk', 'vault', 'access', 'other'] as const;

const entrySchema = z.strictObject({
  /** Nom de la machine au réglage : un profil itinérant qui suit la personne sur un autre PC ne sauvegarde pas sans confirmation. */
  host: z.string().min(1).max(255),
  /** Chemin réel du dossier de l'espace au réglage : un espace déplacé ou copié ailleurs ne sauvegarde pas (« moved »). */
  workspaceDir: absolutePath,
  /** Compte qui a programmé : seul ce compte, actif sur ce poste, déclenche les sauvegardes (SAV-3). */
  accountId: z.string().min(1).max(64),
  destination: absolutePath,
  rhythm: rhythmSchema,
  /** `null` : tout garder (R-14, par défaut). */
  keep: z.number().int().min(1).max(99).nullable(),
  configuredAt: isoDate,
  /**
   * Échéance déjà en retard quand le réglage a été enregistré (V-04, audit du 21/12/2026) : elle reste due malgré le nouveau
   * réglage. Absente sans retard ; retirée par la première sauvegarde réussie ou annulée par la personne.
   */
  lateSlotAt: isoDate.optional(),
  lastSuccessAt: isoDate.nullable(),
  lastAttemptAt: isoDate.nullable(),
  lastError: z.strictObject({ kind: z.enum(SCHEDULE_FAILURE_KINDS), message: z.string().min(1).max(2000), at: isoDate }).nullable(),
  failureStreak: z.number().int().nonnegative(),
  /** Nom réservé par création exclusive pendant une publication (SAV-3) ; retiré à la fin, ou au passage suivant si vide. */
  pendingReservation: z.strictObject({ path: absolutePath, at: isoDate }).nullable(),
  files: z.array(writtenFileSchema).max(SCHEDULE_FILES_MAX),
});
export type ScheduleEntry = z.infer<typeof entrySchema>;

const unreadableSchema = z.strictObject({
  keptAs: z.string().min(1).max(255),
  at: isoDate,
  /** Espaces qui ont refait leur réglage depuis l'incident : l'indication ne vaut plus pour eux. */
  clearedFor: z.array(z.string().min(1).max(64)).max(SCHEDULE_CLEARED_MAX),
});
export type ScheduleUnreadable = z.infer<typeof unreadableSchema>;

const fileSchema = z.strictObject({
  version: z.union([z.literal(BASE_FORMAT_VERSION), z.literal(LATE_FORMAT_VERSION), z.literal(SCHEDULE_FORMAT_VERSION)]),
  /** Entrées brutes, validées une à une (une entrée invalide ne fait pas perdre les autres). */
  workspaces: z.record(z.string(), z.unknown()),
  unreadable: unreadableSchema.nullable().optional(),
});

interface Loaded {
  /** Version plus récente : lecture seule. */
  newer: boolean;
  workspaces: Map<string, unknown>;
  unreadable: ScheduleUnreadable | null;
}

export interface ScheduleRead {
  entry: ScheduleEntry | null;
  /** Indication « réglage illisible » pour cet espace (fichier mis de côté, ou entrée de cet espace invalide). */
  unreadable: { keptAs: string | null; at: string | null } | null;
  /** Fichier écrit par une version plus récente du logiciel : rien n'est rendu ni modifiable. */
  newer: boolean;
}

/** Champs d'état qu'un passage programmé met à jour ; les champs du réglage ne changent qu'au réglage (`set`). */
export type ScheduleState = Pick<ScheduleEntry, 'lateSlotAt' | 'lastSuccessAt' | 'lastAttemptAt' | 'lastError' | 'failureStreak' | 'pendingReservation' | 'files'>;

/** Clé du mot de passe de la sauvegarde programmée dans la vue du coffre du module (`backup/…`, `KEY_PATTERN`). */
export const schedulePasswordKey = (workspaceId: string) => `backup/schedule-pw-${requireWorkspaceId(workspaceId)}`;

function requireWorkspaceId(id: string): string {
  if (!WORKSPACE_ID.test(id) || RESERVED_KEYS.has(id)) {
    throw new PosError('VALIDATION', 'Identifiant d’espace inutilisable pour la sauvegarde programmée.', { workspaceId: id.slice(0, 64) });
  }
  return id;
}

const asPosError = (e: unknown): never => {
  if (e instanceof z.ZodError) throw new PosError('VALIDATION', 'Réglage de la sauvegarde programmée invalide.', { issues: e.issues.slice(0, 5).map((i) => `${i.path.join('.')} : ${i.message}`) });
  throw e;
};

export class ScheduleStore {
  readonly dir: string;
  readonly file: string;

  constructor(
    settingsDir: string,
    private readonly now: () => Date = () => new Date(),
    readonly host: string = hostname(),
    /** Écriture du fichier (essais : injection d'un échec). */
    private readonly writeFile: (path: string, content: string) => void = writePrivateFileDurable,
  ) {
    this.dir = join(settingsDir, SCHEDULE_DIR);
    this.file = join(this.dir, SCHEDULE_FILE);
  }

  private load(): Loaded {
    let text: string;
    try {
      text = readFileSync(this.file, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { newer: false, workspaces: new Map(), unreadable: null };
      // Erreur du système (droits, fichier retenu, dossier à la place du fichier) : rien n'est renommé ni réinitialisé.
      throw new PosError('INTERNAL', 'Le réglage de la sauvegarde programmée n’a pas pu être lu sur ce poste ; il n’a pas été modifié.', {
        code: (e as NodeJS.ErrnoException).code ?? null,
      });
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return this.setAside();
    }
    const version = (json as { version?: unknown } | null)?.version;
    // Tout nombre supérieur à la version connue (4, 3.5, l'infini) : écrit par un logiciel plus récent.
    if (typeof version === 'number' && version > SCHEDULE_FORMAT_VERSION) {
      return { newer: true, workspaces: new Map(), unreadable: null };
    }
    const parsed = fileSchema.safeParse(json);
    if (!parsed.success) return this.setAside();
    return {
      newer: false,
      workspaces: new Map(Object.entries(parsed.data.workspaces)),
      unreadable: parsed.data.unreadable ?? null,
    };
  }

  /** Met le fichier illisible de côté (nom unique, jamais écrasé) et écrit un fichier neuf qui le signale. */
  private setAside(): Loaded {
    const at = this.now().toISOString();
    const keptAs = `programmation.illisible-${at.replace(/[:.]/g, '-')}-${randomBytes(4).toString('hex')}.json`;
    const target = join(this.dir, keptAs);
    const failed = (e: unknown) =>
      new PosError('INTERNAL', 'Le réglage illisible de la sauvegarde programmée n’a pas pu être mis de côté ; il n’a pas été modifié.', {
        keptAs,
        code: (e as NodeJS.ErrnoException)?.code ?? null,
      });
    if (existsSync(target)) throw failed(null);
    try {
      renameWithRetrySync(this.file, target);
    } catch (e) {
      throw failed(e);
    }
    const fresh: Loaded = { newer: false, workspaces: new Map(), unreadable: { keptAs, at, clearedFor: [] } };
    try {
      this.write(fresh);
    } catch (e) {
      // Écriture impossible (disque plein) : le fichier d'origine reprend sa place (avec reprises), l'incident n'est pas oublié.
      try {
        renameWithRetrySync(target, this.file);
      } catch {
        /* la copie reste sous son nom de mise de côté, signalée par l'erreur */
      }
      throw failed(e);
    }
    return fresh;
  }

  private write(data: Loaded): void {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 });
    const entries = [...data.workspaces.values()].filter((e): e is Record<string, unknown> => typeof e === 'object' && e !== null);
    const incomplete = entries.some((e) => Array.isArray(e.files) && e.files.some((f: unknown) => typeof f === 'object' && f !== null && 'absent' in f));
    const late = entries.some((e) => 'lateSlotAt' in e);
    const content = { version: incomplete ? SCHEDULE_FORMAT_VERSION : late ? LATE_FORMAT_VERSION : BASE_FORMAT_VERSION, workspaces: Object.fromEntries(data.workspaces), unreadable: data.unreadable };
    this.writeFile(this.file, JSON.stringify(fileSchema.parse(content), null, 2));
  }

  private writable(): Loaded {
    const data = this.load();
    if (data.newer) {
      throw new PosError('CONFLICT', 'Le réglage de la sauvegarde programmée a été écrit par une version plus récente de Project OS : mettez le logiciel à jour ; rien n’a été modifié.');
    }
    return data;
  }

  /**
   * Réglage de l'espace (ou `null`), indication « illisible » pour cet espace, version plus récente. `since` : date de
   * création de l'espace (ou de la copie restaurée) ; un espace né après l'incident n'avait pas de réglage à perdre.
   */
  get(workspaceId: string, since?: string): ScheduleRead {
    requireWorkspaceId(workspaceId);
    const data = this.load();
    if (data.newer) return { entry: null, unreadable: null, newer: true };
    const raw = data.workspaces.get(workspaceId);
    const parsed = raw === undefined ? null : entrySchema.safeParse(raw);
    if (parsed && !parsed.success) return { entry: null, unreadable: { keptAs: null, at: null }, newer: false };
    const u = data.unreadable;
    const concerned = u && !u.clearedFor.includes(workspaceId) && !(since !== undefined && since > u.at);
    return { entry: parsed ? parsed.data : null, unreadable: concerned ? { keptAs: u.keptAs, at: u.at } : null, newer: false };
  }

  /** Prend acte de l'indication « illisible » pour cet espace (la personne ne veut pas refaire de programmation). */
  acknowledge(workspaceId: string): void {
    requireWorkspaceId(workspaceId);
    const data = this.writable();
    if (this.clear(data, workspaceId)) this.write(data);
  }

  /** Lève l'indication pour l'espace ; au-delà de la borne, la retire pour tous. Vrai si quelque chose a changé. */
  private clear(data: Loaded, workspaceId: string): boolean {
    const u = data.unreadable;
    if (!u || u.clearedFor.includes(workspaceId)) return false;
    if (u.clearedFor.length >= SCHEDULE_CLEARED_MAX) data.unreadable = null;
    else u.clearedFor.push(workspaceId);
    return true;
  }

  /** Enregistre le réglage complet de l'espace (nouveau réglage : l'indication « illisible » ne vaut plus pour lui). */
  set(workspaceId: string, entry: ScheduleEntry): void {
    requireWorkspaceId(workspaceId);
    let valid: ScheduleEntry;
    try {
      valid = entrySchema.parse(entry);
    } catch (e) {
      return asPosError(e);
    }
    if (valid.host !== this.host) throw new PosError('VALIDATION', 'Le réglage de la sauvegarde programmée doit être fait sur ce poste.', { host: valid.host });
    const data = this.writable();
    data.workspaces.set(workspaceId, valid);
    this.clear(data, workspaceId);
    this.write(data);
  }

  /**
   * Met à jour l'état d'un réglage (passage programmé) **seulement s'il est toujours celui du passage** (`configuredAt`
   * attendu) : un réglage retiré ou refait entre-temps n'est jamais modifié par un passage tardif (`null`). `fn` ne rend que
   * les champs d'état : le réglage lui-même (dossier, rythme, compte, poste…) est repris de l'entrée courante. La liste des
   * fichiers écrits est bornée (les plus anciens sortent de la liste sans être effacés).
   */
  update(workspaceId: string, expectedConfiguredAt: string, fn: (state: ScheduleState, entry: ScheduleEntry) => ScheduleState): ScheduleEntry | null {
    requireWorkspaceId(workspaceId);
    const data = this.writable();
    const raw = data.workspaces.get(workspaceId);
    const current = raw === undefined ? null : entrySchema.safeParse(raw);
    if (!current?.success || current.data.configuredAt !== expectedConfiguredAt) return null;
    const c = current.data;
    const state = fn(
      { ...(c.lateSlotAt === undefined ? {} : { lateSlotAt: c.lateSlotAt }), lastSuccessAt: c.lastSuccessAt, lastAttemptAt: c.lastAttemptAt, lastError: c.lastError, failureStreak: c.failureStreak, pendingReservation: c.pendingReservation, files: [...c.files] },
      structuredClone(c),
    );
    const { lateSlotAt: _late, ...rest } = c;
    let next: ScheduleEntry;
    try {
      next = entrySchema.parse({
        ...rest,
        ...(state.lateSlotAt === undefined ? {} : { lateSlotAt: state.lateSlotAt }),
        lastSuccessAt: state.lastSuccessAt,
        lastAttemptAt: state.lastAttemptAt,
        lastError: state.lastError,
        failureStreak: state.failureStreak,
        pendingReservation: state.pendingReservation,
        files: Array.isArray(state.files) ? state.files.slice(-SCHEDULE_FILES_MAX) : state.files,
      });
    } catch (e) {
      return asPosError(e);
    }
    data.workspaces.set(workspaceId, next);
    this.write(data);
    return next;
  }

  /**
   * Retire le réglage de l'espace (et prend acte de l'indication « illisible ») ; `false` s'il n'y avait pas de réglage.
   * Aucun fichier de sauvegarde n'est touché.
   */
  remove(workspaceId: string): boolean {
    requireWorkspaceId(workspaceId);
    const data = this.writable();
    const had = data.workspaces.delete(workspaceId);
    const cleared = this.clear(data, workspaceId);
    if (had || cleared) this.write(data);
    return had;
  }
}

/**
 * État du coffre du poste vu par la programmation, lu par `vault.status` (toujours permise, sans valeur de secret) : même
 * définition « utilisable » que `VaultManager.state()` (trousseau du système ou coffre applicatif déverrouillé).
 * `hasVault` : la méthode est enregistrée (gestionnaire de coffre branché ; toujours vrai dans l'application de bureau).
 * Sinon (processus du point, essais), le coffre de l'application tranche par sa disponibilité. Le chemin du coffre n'est
 * jamais rendu ; un état inconnu vaut « aucun ».
 */
export type ScheduleVault = 'usable' | 'locked' | 'none';

export async function scheduleVaultState(
  call: (method: 'vault.status') => Promise<{ status?: string }>,
  hasVault: boolean,
  available: () => boolean,
): Promise<ScheduleVault> {
  if (!hasVault) return available() ? 'usable' : 'none';
  const status = (await call('vault.status')).status;
  if (status === 'os-keyring' || status === 'app-vault-unlocked') return 'usable';
  if (status === 'app-vault-locked') return 'locked';
  return 'none';
}
