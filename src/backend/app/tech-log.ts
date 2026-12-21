/**
 * Journal technique local du poste (lot SM-05 ; mission du Studio §47 ; D-133, D-139 Q-RELAIS).
 *
 * - Hors de l'espace : dans le dossier de l'application du poste (`<dossier du poste>/logs`), comme les réglages ; jamais
 *   synchronisé, jamais sauvegardé avec l'espace.
 * - Une ligne JSON par événement, **liste fermée de champs** (`TECH_LOG_FIELDS`) : horodatage, code, méthode d'API, clé@version
 *   d'une méthode, identifiants techniques (UUID), nombres, durées, code système. Tout autre champ est ignoré ; une valeur
 *   d'un champ de la liste qui n'a pas la forme attendue est ignorée aussi : un titre, un nom de personne, un chemin ou
 *   une valeur de champ ne peut donc pas atteindre le fichier, même par erreur d'un appelant. Un événement sans code valide n'est pas écrit.
 * - OPS-N02 (audit du 2026-12-16, chantier F4 du 17/12) : chaque démarrage écrit `APP_STARTED` avec la version et la
 *   construction ; un arrêt inattendu d'un processus (`PROCESS_GONE` : cause et code de sortie fournis par Electron) et
 *   une erreur non rattrapée (`UNCAUGHT_EXCEPTION`, code système seulement, jamais le message) sont écrits aussi.
 * - Au plus 5 fichiers de 1 Mio (`tech-log.jsonl`, puis `.1` à `.4`) : le plus ancien disparaît.
 * - Aucun appel réseau, aucun module réseau importé. Écrire ne fait jamais échouer l'appelant.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { TechlogApi } from '../../core/contracts/api';
import { ERROR_NAME_PATTERN, errorNameOf, FRAME_PATTERN, FRAMES_MAX, stackFramesOf } from '../../core/domain/error-trace';
import { UUID_PATTERN } from '../../core/domain/ids';
import { prepareExportTarget, writeExportFile } from '../util/export-target';
import type { BackendModule, Handlers } from '../modules/types';

export const TECH_LOG_MAX_FILES = 5;
export const TECH_LOG_MAX_BYTES = 1024 * 1024;
export const TECH_LOG_FIELDS = ['at', 'code', 'method', 'ref', 'ids', 'count', 'durationMs', 'systemCode', 'version', 'build', 'process', 'reason', 'exitCode', 'errorName', 'frames'] as const;

/** Événement d'entrée : seuls ces champs sont lus ; le reste est ignoré. */
export interface TechEvent {
  /** Code d'erreur ou d'événement en capitales (`INTERNAL`, `METHOD_TO_VERIFY`…). Obligatoire. */
  code: string;
  /** Méthode d'API (`studio.publishVersion`). */
  method?: string;
  /** Clé et version d'une méthode (`prince2@1.2.0`). */
  ref?: string;
  /** Identifiants techniques (UUID), cinq au plus. */
  ids?: string[];
  count?: number;
  durationMs?: number;
  /** Code système d'une erreur (`ENOENT`). */
  systemCode?: string;
  /** Version de l'application (`0.9.1`). */
  version?: string;
  /** Empreinte courte du commit construit (hexadécimal). */
  build?: string;
  /** Type de processus selon Electron (`renderer`, `Utility`, `GPU`…). */
  process?: string;
  /** Cause d'arrêt selon Electron (`crashed`, `oom`, `killed`, `abnormal-exit`…). */
  reason?: string;
  /** Code de sortie d'un processus (entier, éventuellement négatif). */
  exitCode?: number;
  /** Classe d'une erreur (`TypeError`, `PosError`), jamais son message (RCD-05). */
  errorName?: string;
  /** Endroits du code livré où l'erreur est passée, `fichier:ligne`, cinq au plus, sans dossier ni message (RCD-05). */
  frames?: string[];
}

const CODE = /^[A-Z][A-Z0-9_]{1,40}$/;
const METHOD = /^[a-z][A-Za-z0-9]{0,40}\.[A-Za-z][A-Za-z0-9]{0,60}$/;
const REF = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*@\d+\.\d+\.\d+$/;
const IDS_MAX = 5;
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,6}$/;
const BUILD = /^[0-9a-f]{7,40}$/;
const PROCESS = /^[A-Za-z][A-Za-z -]{0,30}$/;
const REASON = /^[a-z][a-z-]{1,30}$/;

const pattern = (v: unknown, re: RegExp, max: number): string | undefined => (typeof v === 'string' && v.length <= max && re.test(v) ? v : undefined);
const whole = (v: unknown): number | undefined => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : undefined);

/** Ligne à écrire (champs de la liste fermée, valeurs de la forme attendue), ou `null` si l'événement n'a pas de code valide. */
export function sanitizeTechEvent(input: TechEvent, now: Date = new Date()): Record<string, unknown> | null {
  const e = (input ?? {}) as unknown as Record<string, unknown>;
  const code = pattern(e.code, CODE, 41);
  if (!code) return null;
  const out: Record<string, unknown> = { at: now.toISOString(), code };
  const method = pattern(e.method, METHOD, 110);
  if (method) out.method = method;
  const ref = pattern(e.ref, REF, 160);
  if (ref) out.ref = ref;
  if (Array.isArray(e.ids)) {
    const ids = e.ids.filter((v): v is string => typeof v === 'string' && UUID_PATTERN.test(v)).slice(0, IDS_MAX);
    if (ids.length) out.ids = ids;
  }
  const count = whole(e.count);
  if (count !== undefined) out.count = count;
  const durationMs = whole(e.durationMs);
  if (durationMs !== undefined) out.durationMs = durationMs;
  const systemCode = pattern(e.systemCode, CODE, 41);
  if (systemCode) out.systemCode = systemCode;
  const version = pattern(e.version, VERSION, 20);
  if (version) out.version = version;
  const build = pattern(e.build, BUILD, 40);
  if (build) out.build = build;
  const proc = pattern(e.process, PROCESS, 31);
  if (proc) out.process = proc;
  const reason = pattern(e.reason, REASON, 31);
  if (reason) out.reason = reason;
  if (typeof e.exitCode === 'number' && Number.isSafeInteger(e.exitCode)) out.exitCode = e.exitCode;
  const errorName = pattern(e.errorName, ERROR_NAME_PATTERN, 40);
  if (errorName) out.errorName = errorName;
  if (Array.isArray(e.frames)) {
    const frames = e.frames.filter((v): v is string => typeof v === 'string' && v.length <= 100 && FRAME_PATTERN.test(v)).slice(0, FRAMES_MAX);
    if (frames.length) out.frames = frames;
  }
  return out;
}

export interface TechLogOptions {
  /** Dossier du journal ; `null` : rien n'est écrit (essais, aucun poste configuré). */
  dir: string | null;
  maxBytes?: number;
  maxFiles?: number;
}

export class TechLog {
  private readonly dir: string | null;
  private readonly maxBytes: number;
  private readonly maxFiles: number;

  constructor(opts: TechLogOptions) {
    this.dir = opts.dir;
    this.maxBytes = opts.maxBytes ?? TECH_LOG_MAX_BYTES;
    this.maxFiles = opts.maxFiles ?? TECH_LOG_MAX_FILES;
  }

  private file(n: number): string {
    return join(this.dir!, n === 0 ? 'tech-log.jsonl' : `tech-log.${n}.jsonl`);
  }

  /** Écrit une ligne. Ne lève jamais : un journal en panne ne doit pas aggraver l'erreur qu'il décrit. */
  append(event: TechEvent): void {
    if (!this.dir) return;
    try {
      const row = sanitizeTechEvent(event);
      if (!row) return;
      const line = `${JSON.stringify(row)}\n`;
      mkdirSync(this.dir, { recursive: true, mode: 0o700 });
      const current = this.file(0);
      const size = existsSync(current) ? statSync(current).size : 0;
      if (size > 0 && size + Buffer.byteLength(line) > this.maxBytes) this.rotate();
      appendFileSync(current, line, { encoding: 'utf8', mode: 0o600 });
    } catch {
      /* Journal indisponible : l'appelant n'est pas touché. */
    }
  }

  private rotate(): void {
    rmSync(this.file(this.maxFiles - 1), { force: true });
    for (let n = this.maxFiles - 2; n >= 0; n--) if (existsSync(this.file(n))) renameSync(this.file(n), this.file(n + 1));
  }

  /** Tout le journal, de la ligne la plus ancienne à la plus récente. */
  readAll(): string {
    if (!this.dir) return '';
    let text = '';
    for (let n = this.maxFiles - 1; n >= 0; n--) {
      try {
        if (existsSync(this.file(n))) text += readFileSync(this.file(n), 'utf8');
      } catch {
        /* fichier illisible : les autres restent exportés */
      }
    }
    return text;
  }
}

let active = new TechLog({ dir: null });

/** Branche le journal du poste (processus principal, au démarrage) ; `null` le débranche (essais). */
export function configureTechLog(dir: string | null): void {
  active = new TechLog({ dir });
}

/** Une ligne au journal du poste ; sans effet tant que le dossier n'est pas configuré ; ne lève jamais. */
export function logTech(event: TechEvent): void {
  active.append(event);
}

/** Code système d'une erreur (`ENOENT`), jamais son message (qui peut porter un chemin ou un nom). */
export function systemCodeOf(error: unknown): string | undefined {
  const code = error && typeof error === 'object' ? (error as { code?: unknown }).code : undefined;
  return typeof code === 'string' ? code : undefined;
}

export { errorNameOf, stackFramesOf };

/** Ce qu'un événement peut dire d'une erreur : code système, classe, endroits du code ; jamais le message. */
export function errorFieldsOf(error: unknown): Pick<TechEvent, 'systemCode' | 'errorName' | 'frames'> {
  const out: Pick<TechEvent, 'systemCode' | 'errorName' | 'frames'> = {};
  const systemCode = systemCodeOf(error);
  if (systemCode !== undefined) out.systemCode = systemCode;
  const errorName = errorNameOf(error);
  if (errorName !== undefined) out.errorName = errorName;
  const frames = stackFramesOf(error);
  if (frames !== undefined) out.frames = frames;
  return out;
}

/**
 * Erreurs non rattrapées d'un processus, écrites au journal sans changer ce que Node en fait (`uncaughtExceptionMonitor`
 * observe seulement ; une promesse rejetée sans traitement y passe aussi, sous le mode par défaut de Node). Rend la
 * fonction qui retire l'écoute.
 */
export function watchUncaught(log: (event: TechEvent) => void, proc: Pick<NodeJS.Process, 'on' | 'off'> = process): () => void {
  const listener = (error: unknown, origin: string) =>
    log({ code: origin === 'unhandledRejection' ? 'UNHANDLED_REJECTION' : 'UNCAUGHT_EXCEPTION', systemCode: systemCodeOf(error), errorName: errorNameOf(error), frames: stackFramesOf(error) });
  proc.on('uncaughtExceptionMonitor', listener);
  return () => proc.off('uncaughtExceptionMonitor', listener);
}

export function readTechLog(): string {
  return active.readAll();
}

const EXAMPLE = 'C:\\Users\\vous\\Documents\\journal-technique.jsonl';

/** Module « techlog » : l'export du journal et la note d'une erreur d'affichage ; aucune migration, aucune donnée de l'espace. */
export const techLogModule: BackendModule = {
  id: 'techlog',
  migrations: [],
  createHandlers: (ctx): Handlers<keyof TechlogApi & string> => ({
    'techlog.export': (p) => {
      const target = prepareExportTarget(p.path, {
        workspaceDir: ctx.app.currentSession?.info.directory ?? null,
        overwrite: p.overwrite,
        what: 'Le journal technique exporté',
        example: EXAMPLE,
      });
      const text = readTechLog();
      const written = writeExportFile(target, text, 'Impossible d’écrire le fichier du journal technique.');
      return { path: written.path, bytes: written.size, lines: text === '' ? 0 : text.split('\n').filter(Boolean).length, replaced: written.replaced };
    },
    // RCI-02 : erreur d'affichage rattrapée par une barrière de l'écran ; les valeurs repassent par `sanitizeTechEvent`.
    'techlog.note': (p) => {
      logTech({ code: 'RENDER_ERROR', process: 'renderer', reason: p.where, errorName: p.errorName, frames: p.frames });
      return null;
    },
  }),
};
