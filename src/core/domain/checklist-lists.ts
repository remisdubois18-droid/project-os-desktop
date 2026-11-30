/**
 * Listes à cocher d'une carte (T7a) : règles pures, sans lecture ni écriture. Une carte porte jusqu'à 20 listes, chacune avec
 * un titre court ; la progression d'une carte additionne toutes ses listes. Cocher n'est jamais une règle de clôture.
 */
import { CONTROL_CHARS, DIRECTION_CHARS, hasInvisibleChar, isBlankText } from './text';

/** Nombre maximal de listes d'une carte. */
export const CHECKLIST_MAX_LISTS = 20;
/** Longueur maximale du titre d'une liste (un titre trop long est refusé, jamais coupé). */
export const CHECKLIST_LIST_TITLE_MAX = 100;
/** Titre de la liste créée pour les cases d'avant les listes (migration) ou pour une première case sans liste. */
export const DEFAULT_LIST_TITLE = 'Liste à cocher';
/** Acteur écrit dans les colonnes de la liste par défaut : constant, pour que deux postes obtiennent les mêmes lignes. */
export const DEFAULT_LIST_ACTOR = 'Liste à cocher';

export type ListTitleCheck = { ok: true; title: string } | { ok: false; message: string };

/**
 * Titre normalisé (blancs de bord retirés) ou refus en français : vide, caractère invisible ou trompeur (`hasInvisibleChar`, CH-12), trop
 * long (jamais coupé). Le titre déjà gardé (`kept`, comparé après `trim()`) n'est pas jugé de nouveau ; au rejeu (`replayed`), seuls
 * contrôles et marques de direction sont refusés (B2, B3 de D-274).
 */
export function normalizeListTitle(raw: string, { replayed = false, kept = null }: { replayed?: boolean; kept?: string | null } = {}): ListTitleCheck {
  const title = raw.trim();
  if (isBlankText(title)) return { ok: false, message: 'Le titre de la liste est obligatoire.' };
  if (title !== kept && (replayed ? CONTROL_CHARS.test(title) || DIRECTION_CHARS.test(title) : hasInvisibleChar(title))) return { ok: false, message: 'Le titre de la liste contient un caractère qui ne peut pas s’écrire.' };
  if (title.length > CHECKLIST_LIST_TITLE_MAX) return { ok: false, message: `Le titre d’une liste fait ${CHECKLIST_LIST_TITLE_MAX} signes au plus.` };
  return { ok: true, title };
}

export interface ListLike {
  id: string;
}
export interface EntryLike {
  listId: string;
  done: boolean;
}

/** Regroupe les cases par liste, dans l'ordre des listes puis des cases ; une case d'une liste inconnue est écartée. */
export function groupEntriesByList<L extends ListLike, E extends EntryLike>(lists: readonly L[], entries: readonly E[]): { list: L; entries: E[] }[] {
  return lists.map((list) => ({ list, entries: entries.filter((e) => e.listId === list.id) }));
}

export interface Progress {
  done: number;
  total: number;
}

export const progressOf = (entries: readonly { done: boolean }[]): Progress => ({ done: entries.filter((e) => e.done).length, total: entries.length });

/** Somme des progressions ; sans case, aucune progression (jamais « 0/0 »). */
export function sumProgress(parts: readonly Progress[]): Progress | null {
  const total = parts.reduce((n, p) => n + p.total, 0);
  if (total === 0) return null;
  return { done: parts.reduce((n, p) => n + p.done, 0), total };
}

/** Repère écrit sur la carte du tableau : « Cases 2/5 » ; rien quand la carte n'a pas de case. */
export function progressBadge(done: number, total: number): string | null {
  return total > 0 ? `Cases ${done}/${total}` : null;
}

/* -------------------------------------------------------------------------------------------- Liste déterministe */

function mix(text: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h ^= h >>> 15;
    h = Math.imul(h, 0x85ebca6b) >>> 0;
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Identifiant de la liste « par défaut » d'une carte : calculé de l'identifiant de la carte (synchrone, pur), pour que deux
 * postes qui créent la même liste au même moment, ou qui migrent la même base, obtiennent la même ligne. Forme d'un
 * identifiant ordinaire (UUID, version 8), donc jamais égal à l'identifiant d'une carte (version 7). **Une copie figée de
 * cette fonction sert à la migration `checklists.0002_lists` : ne la modifie jamais.**
 */
export function defaultListId(itemId: string): string {
  const words = [0x811c9dc5, 0x9e3779b1, 0x85ebca77, 0xc2b2ae3d].map((seed) => mix(itemId, seed));
  const hex = words.map((w) => w.toString(16).padStart(8, '0')).join('');
  const variant = ((parseInt(hex[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
