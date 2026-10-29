/**
 * Fonctions pures du fichier du projet (F1A) : lecture de l'en-tête seul, jugement du corps, nom proposé, relation entre
 * historiques. Aucune base, aucun fichier, aucune importation hors du noyau. Contrat : `contracts/project-file.ts`.
 * Aucun message ne recopie une valeur lue dans le fichier.
 */
import {
  HISTORY_RELATIONS,
  PROJECT_FILE_EXTENSION,
  PROJECT_FILE_FORMAT,
  PROJECT_FILE_FORMAT_VERSION,
  PROJECT_FILE_LIMITS,
  PROJECT_FILE_PHRASES,
  projectFileBodySchema,
  projectFileHeaderSchema,
  type HistoryRelation,
  type ProjectFileBody,
  type ProjectFileHeader,
  type ProjectFileReason,
} from '../contracts/project-file';
import { METHOD_DEFINITION_MAX_BYTES, jsonByteLength } from '../contracts/api/common';
import { portableFileName } from './archive-paths';

export type Refusal = { ok: false; reason: ProjectFileReason; message: string };
const refuse = (reason: ProjectFileReason): Refusal => ({ ok: false, reason, message: PROJECT_FILE_PHRASES[reason] });

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 64;

/** Vrai si une clé `__proto__`, `constructor` ou `prototype` apparaît à une profondeur quelconque (ou si l'imbrication est excessive). */
export function findForbiddenKey(value: unknown): boolean {
  const stack: { v: unknown; d: number }[] = [{ v: value, d: 0 }];
  while (stack.length > 0) {
    const { v, d } = stack.pop()!;
    if (v === null || typeof v !== 'object') continue;
    if (d > MAX_DEPTH) return true;
    if (Array.isArray(v)) {
      for (const x of v) stack.push({ v: x, d: d + 1 });
      continue;
    }
    for (const k of Object.keys(v)) {
      if (FORBIDDEN_KEYS.has(k)) return true;
      stack.push({ v: (v as Record<string, unknown>)[k], d: d + 1 });
    }
  }
  return false;
}

/** Vrai si le texte ne porte ni caractère nul ni moitié isolée d'une paire UTF-16. */
export function isCleanText(s: string): boolean {
  if (s.includes('\u0000')) return false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const n = s.charCodeAt(i + 1);
      if (!(n >= 0xdc00 && n <= 0xdfff)) return false;
      i++;
    } else if (c >= 0xdc00 && c <= 0xdfff) return false;
  }
  return true;
}

/* ------------------------------------------------------------------ En-tête ---------------------------------- */

export type HeaderResult = { ok: true; header: ProjectFileHeader; headerBytes: number } | Refusal;

const EOL = 10;
const CR = 13;

function judgeHeader(line: Uint8Array): { ok: true; header: ProjectFileHeader } | Refusal {
  if (line.length === 0 || line[line.length - 1] === CR) return refuse('not_project_file');
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(line));
  } catch {
    return refuse('not_project_file');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return refuse('not_project_file');
  const obj = parsed as Record<string, unknown>;
  if (obj.format !== PROJECT_FILE_FORMAT) return refuse('not_project_file');
  if (typeof obj.formatVersion !== 'number' || !Number.isInteger(obj.formatVersion) || obj.formatVersion < 1) return refuse('not_project_file');
  if (obj.formatVersion > PROJECT_FILE_FORMAT_VERSION) return refuse('too_new');
  if (findForbiddenKey(obj)) return refuse('not_project_file');
  const checked = projectFileHeaderSchema.safeParse(obj);
  if (!checked.success) return refuse('not_project_file');
  const relay = checked.data.relay;
  if (relay !== undefined && (jsonByteLength(relay) ?? Infinity) > PROJECT_FILE_LIMITS.relayBytes) return refuse('not_project_file');
  return { ok: true, header: checked.data };
}

/**
 * Lit l'en-tête depuis les premiers octets d'un fichier (au plus `headerBytes + 1` sont regardés). Sans fin de ligne : un
 * en-tête valide seul est un fichier **incomplet** (`truncated`), un autre contenu n'est pas un fichier du projet.
 */
export function parseProjectFileHeader(input: Uint8Array | string): HeaderResult {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const head = bytes.subarray(0, PROJECT_FILE_LIMITS.headerBytes + 1);
  const eol = head.indexOf(EOL);
  if (eol < 0) {
    if (bytes.length > PROJECT_FILE_LIMITS.headerBytes) return refuse('not_project_file');
    const whole = judgeHeader(head);
    return whole.ok ? refuse('truncated') : whole;
  }
  const judged = judgeHeader(head.subarray(0, eol));
  return judged.ok ? { ok: true, header: judged.header, headerBytes: eol } : judged;
}

/* ------------------------------------------------------------------ Corps ------------------------------------ */

export type BodyResult = { ok: true; body: ProjectFileBody } | Refusal;

/** Juge un corps déjà décodé du JSON : structure stricte, bornes, valeurs scalaires propres. Toute faute est `hostile`. */
export function parseProjectFileBody(value: unknown): BodyResult {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return refuse('hostile');
  if (findForbiddenKey(value)) return refuse('hostile');
  const checked = projectFileBodySchema.safeParse(value);
  if (!checked.success) return refuse('hostile');
  const data = checked.data;
  if ((jsonByteLength(data.method) ?? Infinity) > METHOD_DEFINITION_MAX_BYTES) return refuse('hostile');
  const seen = new Set<string>();
  let total = 0;
  for (const t of data.tables) {
    if (seen.has(t.name)) return refuse('hostile');
    seen.add(t.name);
    if (new Set(t.columns).size !== t.columns.length) return refuse('hostile');
    if (t.rows.length > PROJECT_FILE_LIMITS.rowsPerTable) return refuse('hostile');
    total += t.rows.length;
    if (total > PROJECT_FILE_LIMITS.rowsTotal) return refuse('hostile');
    const width = t.columns.length;
    for (const row of t.rows) {
      if (row.length !== width) return refuse('hostile');
      for (const v of row) {
        if (v === null) continue;
        if (typeof v === 'string') {
          if (v.length > PROJECT_FILE_LIMITS.stringChars || !isCleanText(v)) return refuse('hostile');
        } else if (typeof v === 'number') {
          if (!Number.isFinite(v) || (Number.isInteger(v) && !Number.isSafeInteger(v))) return refuse('hostile');
        } else return refuse('hostile');
      }
    }
  }
  for (const f of data.files) if (!isCleanText(f.name) || !isCleanText(f.rowId) || (f.itemRef !== null && !isCleanText(f.itemRef))) return refuse('hostile');
  return { ok: true, body: data as ProjectFileBody };
}

/* ------------------------------------------------------------------ Nom proposé ------------------------------- */

const STEM_MAX = 40;

/** Partie « nom » du fichier proposé : nom portable d'au plus 40 caractères, **idempotent** (`f(f(x)) = f(x)`, leçon 7). */
export function projectFileStem(name: string): string {
  let current = portableFileName(name, 'projet', STEM_MAX);
  for (let pass = 0; pass < 8; pass++) {
    const next = portableFileName(current, 'projet', STEM_MAX);
    if (next === current) break;
    current = next;
  }
  return current;
}

/** `AAAAMMJJ-<nom portable ≤ 40>-<8 premiers signes du code de contrôle>.posprojet`. Jamais d'exception. */
export function projectFileName(name: string, createdAt: string, bodySha256: string): string {
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(createdAt);
  const date = d ? `${d[1]}${d[2]}${d[3]}` : '00000000';
  const sha = /^[0-9a-f]{8}/.test(bodySha256) ? bodySha256.slice(0, 8) : '00000000';
  return `${date}-${projectFileStem(name)}-${sha}${PROJECT_FILE_EXTENSION}`;
}

/* ------------------------------------------------------------------ Relation entre historiques --------------- */

/**
 * Relation entre l'ensemble des identifiants d'événements du projet chez le receveur (`local`) et celui du fichier : égaux,
 * le local inclus dans le fichier (`file-newer`), le fichier inclus dans le local (`local-newer`), ou chacun a des événements
 * que l'autre n'a pas (`diverged`). Doublons et ordre sans effet.
 */
export function historyRelation(local: readonly string[], file: readonly string[]): HistoryRelation {
  const l = new Set(local);
  const f = new Set(file);
  let localOnly = 0;
  for (const id of l) if (!f.has(id)) localOnly++;
  let fileOnly = 0;
  for (const id of f) if (!l.has(id)) fileOnly++;
  const relation: HistoryRelation = localOnly === 0 && fileOnly === 0 ? 'identical' : localOnly === 0 ? 'file-newer' : fileOnly === 0 ? 'local-newer' : 'diverged';
  return HISTORY_RELATIONS.includes(relation) ? relation : 'diverged';
}
