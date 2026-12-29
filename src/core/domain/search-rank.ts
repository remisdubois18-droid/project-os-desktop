/**
 * Classement des résultats de la recherche globale (T10, choix 4). Pur : aucune lecture de l'heure ni du jour ; l'ordre entre
 * deux lignes **ne dépend d'aucune autre ligne** (retirer une ligne ne change pas l'ordre des
 * autres).
 *
 * `rankLines` est appelée sur toutes les lignes trouvées, avant toute
 * coupe : elle (1) ne garde une ligne que si l'union des mots trouvés dans ses champs couvre **tous** les mots de la requête,
 * (2) calcule le score et choisit l'extrait parmi ces champs, (3) trie, (4) `cutPage` coupe ensuite.
 *
 * Score (chiffres de poids, justifiés) : pour chaque mot de la requête, on garde la **meilleure** contribution parmi les champs
 * où il est trouvé ; contribution = poids du champ × poids de la correspondance ; le score est la somme sur les mots.
 * - champ : titre ou nom 40 ; référence ou code 30 ; description, champ court (`field`), responsable ou type 20 ; note, titre d'un
 *   point de l'ordre du jour (`agenda`), commentaire, case ou texte d'une version de document (`content`, mandat D-288 X-S) 10.
 *   Raison : ce que la personne a choisi pour nommer l'objet passe avant ce qu'elle a écrit à son sujet, et un texte long
 *   (note, commentaire) trouve plus facilement un mot par hasard.
 * - correspondance : mot entier 3 ; début de mot 2 ; morceau de mot 1. Raison : « réunion » est plus sûr que « réuni », qui l'est
 *   plus que « union » dans « réunion ».
 * Un mot entier dans une description (20 × 3 = 60) passe donc avant un morceau dans le titre (40 × 1 = 40) mais après un début
 * de mot dans le titre (80) : voulu, écrit dans l'essai `t10-recherche-tri`.
 */
import type { MatchKind } from './search-text';

/**
 * `description` et `note` sont des textes longs (description et autres champs `longtext`, notes d'une réunion) ; un champ court d'une
 * fiche est `field`, le titre d'un point de l'ordre du jour `agenda` : l'assistant « Tous les projets » ne joint que les premiers.
 */
export type SearchField = 'title' | 'name' | 'ref' | 'code' | 'description' | 'field' | 'assignee' | 'type' | 'note' | 'agenda' | 'comment' | 'case' | 'content';

export const FIELD_WEIGHT: Record<SearchField, number> = {
  title: 40,
  name: 40,
  ref: 30,
  code: 30,
  description: 20,
  field: 20,
  assignee: 20,
  type: 20,
  note: 10,
  agenda: 10,
  comment: 10,
  case: 10,
  /** Texte d'une version d'un document (X-S) : un texte long, comme une note. */
  content: 10,
};

export const KIND_WEIGHT: Record<MatchKind, number> = { word: 3, prefix: 2, part: 1 };

export type SearchSort = 'relevance' | 'recent' | 'project' | 'title' | 'due';
export const SEARCH_SORTS = ['relevance', 'recent', 'project', 'title', 'due'] as const satisfies readonly SearchSort[];

/** Ce qu'un champ d'une ligne apporte : mots trouvés (indices de la requête) et extrait de ce champ. */
export interface FieldHits {
  field: SearchField;
  hits: { word: number; kind: MatchKind }[];
  snippet: string;
}

export interface RankInput {
  /** Identifiant stable de la ligne (départage final). */
  id: string;
  /** Date de modification ; `''` quand elle est neutralisée (projet lu en résumé). */
  updatedAt: string;
  projectName: string;
  title: string;
  fields: FieldHits[];
  /** Échéance (AAAA-MM-JJ), pour l'ordre « par échéance » : sans date, en dernier. */
  due?: string | null;
}

export interface Ranked<T extends RankInput> {
  line: T;
  score: number;
  /** Champ dont vient l'extrait, et l'extrait (parmi les seuls champs fournis). */
  snippetField: SearchField | null;
  snippet: string;
}

/** Comparaison par code, jamais par ordre de la langue (instable d'un poste à l'autre : leçon de T6). */
export function byCode(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sortKey(s: string): string {
  // Pliage minimal pour un tri sans accent ni casse : même fonction des deux côtés, indépendante de la langue.
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function scoreOf(fields: readonly FieldHits[], wordCount: number): { score: number; covered: boolean; snippetField: SearchField | null; snippet: string } {
  const best: number[] = new Array<number>(wordCount).fill(0);
  let snippetField: SearchField | null = null;
  let snippet = '';
  let snippetWeight = -1;
  for (const f of fields) {
    let fieldBest = 0;
    for (const h of f.hits) {
      if (h.word < 0 || h.word >= wordCount) continue;
      const c = FIELD_WEIGHT[f.field] * KIND_WEIGHT[h.kind];
      if (c > best[h.word]!) best[h.word] = c;
      if (c > fieldBest) fieldBest = c;
    }
    // Extrait : champ le plus lourd parmi ceux qui ont un texte à montrer (sinon, le plus lourd) ; à poids égal, le premier de la liste (ordre fourni par la ligne).
    const shows = f.snippet !== '';
    if (f.hits.length > 0 && (shows === (snippet !== '') ? fieldBest > snippetWeight : shows)) {
      snippetWeight = fieldBest;
      snippetField = f.field;
      snippet = f.snippet;
    }
  }
  const covered = best.every((c) => c > 0);
  return { score: best.reduce((a, b) => a + b, 0), covered, snippetField, snippet };
}

function compare<T extends RankInput>(sort: SearchSort, a: Ranked<T>, b: Ranked<T>): number {
  const tail = (): number =>
    byCode(b.line.updatedAt, a.line.updatedAt) || byCode(sortKey(a.line.title), sortKey(b.line.title)) || byCode(a.line.id, b.line.id);
  switch (sort) {
    case 'relevance':
      return b.score - a.score || tail();
    case 'due':
      return byCode(a.line.due ?? '9999', b.line.due ?? '9999') || tail();
    case 'recent':
      return tail();
    case 'project':
      return byCode(sortKey(a.line.projectName), sortKey(b.line.projectName)) || byCode(sortKey(a.line.title), sortKey(b.line.title)) || byCode(a.line.id, b.line.id);
    case 'title':
      return byCode(sortKey(a.line.title), sortKey(b.line.title)) || byCode(a.line.id, b.line.id);
  }
}

/** Garde les lignes dont les champs couvrent tous les mots, calcule score et extrait, trie. Ne coupe pas. */
export function rankLines<T extends RankInput>(lines: readonly T[], wordCount: number, sort: SearchSort): Ranked<T>[] {
  const out: Ranked<T>[] = [];
  for (const line of lines) {
    const s = scoreOf(line.fields, wordCount);
    if (!s.covered) continue;
    out.push({ line, score: s.score, snippetField: s.snippetField, snippet: s.snippet });
  }
  return out.sort((a, b) => compare(sort, a, b));
}

/** Coupe une liste déjà filtrée et triée : `total` est celui des lignes conservées, jamais d'autres. */
export function cutPage<T>(ranked: readonly T[], offset: number, limit: number): { page: T[]; total: number; more: boolean } {
  const total = ranked.length;
  const page = ranked.slice(offset, offset + limit);
  return { page, total, more: offset + page.length < total };
}

export const SEARCH_PAGE_DEFAULT = 50;
export const SEARCH_PAGE_MAX = 100;
/** Plafond de lignes brutes gardées avant le classement (hypothèse de départ, à confirmer par la mesure). */
export const SEARCH_RAW_MAX = 5000;
