/**
 * Fonctions pures du fichier du projet (F1A) : lecture de l'en-tête seul, jugement du corps, nom proposé, relation entre
 * historiques. Aucune base, aucun fichier, aucune importation hors du noyau. Contrat : `contracts/project-file.ts`.
 * Aucun message ne recopie une valeur lue dans le fichier.
 */
import {
  HISTORY_RELATIONS,
  type ListEntryStatus,
  type MigrationCompat,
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
  type ProjectFileLimits,
  type ProjectFileReason,
} from '../contracts/project-file';
import { METHOD_DEFINITION_MAX_BYTES, jsonByteLength } from '../contracts/api/common';
import { isPortableSegment, portableFileName } from './archive-paths';
import { plural } from './text';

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

/** Nombres annoncés par l'en-tête ou par la copie qu'en porte le corps : jamais au-delà des bornes de l'usage. */
const countsWithin = (events: number, counts: Record<string, number>, max: number): boolean => events <= max && Object.values(counts).every((n) => n <= max);

function judgeHeader(line: Uint8Array, limits: ProjectFileLimits): { ok: true; header: ProjectFileHeader } | Refusal {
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
  if (!checked.success || checked.data.body.bytes > limits.fileBytes || !countsWithin(checked.data.history.events, checked.data.counts, limits.rowsTotal)) return refuse('not_project_file');
  const relay = checked.data.relay;
  if (relay !== undefined && (jsonByteLength(relay) ?? Infinity) > PROJECT_FILE_LIMITS.relayBytes) return refuse('not_project_file');
  return { ok: true, header: checked.data };
}

/**
 * Lit l'en-tête depuis les premiers octets d'un fichier (au plus `headerBytes + 1` sont regardés). Sans fin de ligne : un
 * en-tête valide seul est un fichier **incomplet** (`truncated`), un autre contenu n'est pas un fichier du projet.
 */
export function parseProjectFileHeader(input: Uint8Array | string, limits: ProjectFileLimits = PROJECT_FILE_LIMITS): HeaderResult {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const head = bytes.subarray(0, PROJECT_FILE_LIMITS.headerBytes + 1);
  const eol = head.indexOf(EOL);
  if (eol < 0) {
    if (bytes.length > PROJECT_FILE_LIMITS.headerBytes) return refuse('not_project_file');
    const whole = judgeHeader(head, limits);
    return whole.ok ? refuse('truncated') : whole;
  }
  const judged = judgeHeader(head.subarray(0, eol), limits);
  return judged.ok ? { ok: true, header: judged.header, headerBytes: eol } : judged;
}

/* ------------------------------------------------------------------ Corps ------------------------------------ */

export type BodyResult = { ok: true; body: ProjectFileBody } | Refusal;

/** Vrai si une ligne de table a le bon nombre de valeurs, toutes propres : texte borné, nombre sûr, ou rien. */
export function isCleanRow(row: readonly unknown[], width: number): boolean {
  if (row.length !== width) return false;
  return row.every((v) => {
    if (v === null) return true;
    if (typeof v === 'string') return v.length <= PROJECT_FILE_LIMITS.stringChars && isCleanText(v);
    return typeof v === 'number' && Number.isFinite(v) && (!Number.isInteger(v) || Number.isSafeInteger(v));
  });
}

/** Juge un corps déjà décodé du JSON : structure stricte, bornes, valeurs scalaires propres. Toute faute est `hostile`. */
export function parseProjectFileBody(value: unknown, limits: ProjectFileLimits = PROJECT_FILE_LIMITS): BodyResult {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return refuse('hostile');
  if (findForbiddenKey(value)) return refuse('hostile');
  const checked = projectFileBodySchema.safeParse(value);
  if (!checked.success) return refuse('hostile');
  const data = checked.data;
  if (!countsWithin(data.meta.history.events, { ...data.meta.counts, ...data.notCarried }, limits.rowsTotal)) return refuse('hostile');
  if ((jsonByteLength(data.method) ?? Infinity) > METHOD_DEFINITION_MAX_BYTES) return refuse('hostile');
  const seen = new Set<string>();
  let total = 0;
  for (const t of data.tables) {
    if (seen.has(t.name)) return refuse('hostile');
    seen.add(t.name);
    if (new Set(t.columns).size !== t.columns.length) return refuse('hostile');
    if (t.rows.length > limits.rowsPerTable) return refuse('hostile');
    total += t.rows.length;
    if (total > limits.rowsTotal) return refuse('hostile');
    const width = t.columns.length;
    for (const row of t.rows) if (!isCleanRow(row, width)) return refuse('hostile');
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

/* ------------------------------------------------------------------ Liste du dossier partagé (F2) ---------- */

/**
 * Compatibilité des versions de structure d'après les seules listes de migrations (`mine` : ce poste, `theirs` : le fichier) :
 * même ensemble, le fichier en a de plus (`file-newer`), ce poste en a de plus (`here-newer`), ou chacun en a que l'autre n'a
 * pas (`both`). Ordre et doublons sans effet. Règle unique, employée par la liste et par `verify.ts`.
 */
export function migrationSides(mine: readonly string[], theirs: readonly string[]): MigrationCompat {
  const m = new Set(mine);
  const t = new Set(theirs);
  const newerInFile = [...t].some((x) => !m.has(x));
  const newerHere = [...m].some((x) => !t.has(x));
  return newerInFile && newerHere ? 'both' : newerInFile ? 'file-newer' : newerHere ? 'here-newer' : 'same';
}

const DISPLAY_MAX = 120;
// Contrôles C0 (sauf les blancs : tabulation, saut de ligne…, regroupés ensuite) et C1, suppression, direction d'écriture (marques, formes isolées, isolats), marque de lettre arabe.
const NOT_DISPLAYED = /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
const LONE_HALF = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

/**
 * Texte venu d'un fichier, prêt à s'afficher : sans caractère de contrôle ni de direction d'écriture, sans moitié isolée de
 * paire, blancs regroupés, coupé à 120 signes entiers (jamais au milieu d'une paire) avec « … ». **Idempotent** : `f(f(x)) =
 * f(x)` (leçon 7). Les balises ne sont pas interprétées : elles restent du texte, l'écran n'insère jamais de HTML.
 */
export function displayText(value: string): string {
  const cleaned = value.replace(LONE_HALF, '').replace(NOT_DISPLAYED, '').replace(/\s+/g, ' ').trim();
  const signs = [...cleaned];
  if (signs.length <= DISPLAY_MAX) return cleaned;
  return `${signs.slice(0, DISPLAY_MAX - 1).join('').trimEnd()}…`;
}

/** Trois titres au plus, puis le nombre des autres. */
export const namedTitles = (titles: readonly string[]): string =>
  titles.slice(0, 3).map((t) => `« ${displayText(t)} »`).join(', ') + (titles.length > 3 ? ` et ${plural(titles.length - 3, 'autre', 'autres')}` : '');

/** Supprimé pour de bon dans l'autre suite, et encore ici : dit avant le choix. */
export const erasedLines = (titles: readonly string[]): string[] =>
  titles.length === 0 ? [] : [`Supprimé pour de bon dans cette copie : ${namedTitles(titles)}. ${titles.length === 1 ? 'Il disparaîtra aussi d’ici.' : 'Ils disparaîtront aussi d’ici.'}`];

/** Ce qui est attaché à un élément retiré et que le fichier ne porte pas, compté par table. */
const ATTACHED_WORDS: Readonly<Record<string, readonly [one: string, many: string]>> = {
  timesheets_entries: ['temps passé', 'temps passés'],
  timesheets_remaining: ['reste à faire en heures', 'restes à faire en heures'],
  resources_assignments: ['affectation de personne', 'affectations de personnes'],
  personal_reminders: ['rappel que vous avez posé', 'rappels que vous avez posés'],
  meeting_private_notes: ['note privée', 'notes privées'],
  recordings: ['enregistrement sonore', 'enregistrements sonores'],
  recording_transcripts: ['transcription', 'transcriptions'],
  links: ['lien avec un autre projet', 'liens avec d’autres projets'],
  meeting_minutes_drafts: ['brouillon de compte rendu tiré d’un enregistrement', 'brouillons de compte rendu tirés d’un enregistrement'],
  document_versions: ['version enregistrée d’un document', 'versions enregistrées de documents'],
  files: ['document ou pièce jointe, dont le fichier reste où il est', 'documents ou pièces jointes, dont les fichiers restent où ils sont'],
};
export const attachedWords = (counts: Readonly<Record<string, number>>): string[] => Object.entries(counts).map(([table, n]) => plural(n, ...ATTACHED_WORDS[table]!));

/** Retour d'un prêt : ce que seul ce poste garde des éléments supprimés pour de bon, et qui part avec eux. Trois genres par phrase. */
export function leavingLines(counts: Readonly<Record<string, number>>): string[] {
  const words = attachedWords(counts);
  return Array.from({ length: Math.ceil(words.length / 3) }, (_, i) => `Reprendre efface aussi de ce poste : ${words.slice(i * 3, i * 3 + 3).join(', ')}.`);
}

// Contrôles, direction d'écriture et séparateurs : un nom ne se fait jamais passer pour un autre (extension déguisée par un RLO).
const LISTABLE_FORBIDDEN = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069\\/:*?"<>|]/;
const TEMP_NAME_SUFFIX = '.project-os-tmp';

/**
 * Vrai si le nom d'une entrée du dossier réservé peut être lu comme un fichier du projet : nom portable sur tous les systèmes
 * (jamais de séparateur, de flux, de nom réservé de Windows, de point ou d'espace final), d'au plus 255 signes, suffixe
 * `.posprojet` (casse indifférente), jamais un temporaire d'écriture. Jamais d'ouverture « pour voir ».
 */
export function isListableName(name: string): boolean {
  if (name.length === 0 || name.length > 255) return false;
  if (!isCleanText(name) || LISTABLE_FORBIDDEN.test(name) || !isPortableSegment(name)) return false;
  const lower = name.toLowerCase();
  if (lower.endsWith(TEMP_NAME_SUFFIX) || !lower.endsWith(PROJECT_FILE_EXTENSION)) return false;
  // Le nom avant l'extension ne finit ni par un point ni par une espace (Windows les retire : deux noms s'y confondraient).
  const stem = name.slice(0, -PROJECT_FILE_EXTENSION.length);
  return stem !== '' && !/[. ]$/.test(stem);
}

/** État d'une entrée dont l'en-tête est lisible : taille de fichier exacte = en-tête + 1 + corps, sinon copie en cours ou coupée. */
export function listEntryState(headerBytes: number, header: ProjectFileHeader, size: number): Extract<ListEntryStatus, 'ok' | 'incomplete' | 'too-big'> {
  if (size > PROJECT_FILE_LIMITS.fileBytes || header.body.bytes > PROJECT_FILE_LIMITS.fileBytes) return 'too-big';
  return size === headerBytes + 1 + header.body.bytes ? 'ok' : 'incomplete';
}

/** État d'une entrée dont l'en-tête n'a pas pu être lu, d'après la famille de refus. */
export function listFailureState(reason: ProjectFileReason): Extract<ListEntryStatus, 'incomplete' | 'not-project-file' | 'too-new'> {
  return reason === 'too_new' ? 'too-new' : reason === 'truncated' ? 'incomplete' : 'not-project-file';
}
