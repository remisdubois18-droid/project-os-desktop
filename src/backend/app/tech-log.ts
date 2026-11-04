/**
 * Journal technique local du poste (lot SM-05 ; mission du Studio §47 ; D-133, D-139 Q-RELAIS).
 *
 * - Hors de l'espace : dans le dossier de l'application du poste (`<dossier du poste>/logs`), comme les réglages ; jamais
 *   synchronisé, jamais sauvegardé avec l'espace.
 * - Une ligne JSON par événement, **liste fermée de champs** (`TECH_LOG_FIELDS`) : horodatage, code, méthode d'API, clé@version
 *   d'une méthode, identifiants techniques (UUID), nombres, durées, code système. Tout autre champ est ignoré ; une valeur
 *   d'un champ de la liste qui n'a pas la forme attendue est ignorée aussi : un titre, un nom de personne, un chemin ou
 *   une valeur de champ ne peut donc pas atteindre le fichier, même par erreur d'un appelant. Un événement sans code valide n'est pas écrit.
 * - Au plus 5 fichiers de 1 Mio (`tech-log.jsonl`, puis `.1` à `.4`) : le plus ancien disparaît.
 * - Aucun appel réseau, aucun module réseau importé. Écrire ne fait jamais échouer l'appelant.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { TechlogApi } from '../../core/contracts/api';
import { UUID_PATTERN } from '../../core/domain/ids';
import { prepareExportTarget, writeExportFile } from '../util/export-target';
import type { BackendModule, Handlers } from '../modules/types';

export const TECH_LOG_MAX_FILES = 5;
export const TECH_LOG_MAX_BYTES = 1024 * 1024;
export const TECH_LOG_FIELDS = ['at', 'code', 'method', 'ref', 'ids', 'count', 'durationMs', 'systemCode'] as const;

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
}

const CODE = /^[A-Z][A-Z0-9_]{1,40}$/;
const METHOD = /^[a-z][A-Za-z0-9]{0,40}\.[A-Za-z][A-Za-z0-9]{0,60}$/;
const REF = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*@\d+\.\d+\.\d+$/;
const IDS_MAX = 5;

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

export function readTechLog(): string {
  return active.readAll();
}

const EXAMPLE = 'C:\\Users\\vous\\Documents\\journal-technique.jsonl';

/** Module « techlog » : l'export du journal ; aucune migration, aucune donnée de l'espace. */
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
  }),
};
