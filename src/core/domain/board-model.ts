/**
 * Contenu d'un tableau, tel que le gardent un **modèle de tableau** et un plan de copie (T9b, UC-04, UC-05, UC-37, UC-42) : fonctions
 * pures, sans accès à la base ni à l'écran, sans texte d'écran. Un contenu ne porte **que des noms et des valeurs, jamais un identifiant**
 * (rien à imposer au rejeu, aucun identifiant à forger) : colonnes (nom, limite), étiquettes (nom, couleur de la palette), modèles de carte
 * (par noms) et cartes d'exemple (recette de la copie d'une carte, T5). La même forme sert à copier un tableau vivant et à créer un tableau
 * depuis un modèle : un seul plan (`board-copy.ts`), un seul moteur d'écran.
 *
 * `validateBoardContent` est **stricte** : clé inconnue, type inattendu, borne dépassée ou texte hostile (caractère de contrôle, nom trop long)
 * refusent le contenu **en entier** ; elle ne corrige rien. Les modèles fournis (galerie) sont des constantes du noyau, sans ligne en base,
 * sans règle de méthode ni vocabulaire métier.
 */
import { validateColumnLabel, BOARD_MAX_COLUMNS } from './board';
import { fieldsProblem, TEMPLATE_ENTRIES_MAX, TEMPLATE_ENTRY_MAX, TEMPLATE_LABELS_MAX, TEMPLATE_TITLE_MAX, TEMPLATES_MAX } from './board-templates';
import { CHECKLIST_LIST_TITLE_MAX, CHECKLIST_MAX_LISTS } from './checklist-lists';
import { isLabelColor, LABEL_NAME_MAX, LABELS_PER_PROJECT_MAX } from './labels';
import { BOARD_LIMIT_MAX, BOARD_LIMIT_MIN } from './board-limits';
import { checkScheduling, CONSTRAINT_TYPES, type TaskScheduling } from './task-constraint';
import { isBlankText } from './text';

/** Bornes [H]. */
export const MODEL_NAME_MAX = 60;
export const MODEL_CARDS_MAX = 50;
export const MODEL_CONTENT_MAX_BYTES = 256 * 1024;
export const MODELS_MAX = 200;
export const MODEL_COLUMNS_MAX = BOARD_MAX_COLUMNS;
export const MODEL_LABELS_MAX = LABELS_PER_PROJECT_MAX;
export const MODEL_TEMPLATES_MAX = TEMPLATES_MAX;
export const MODEL_CARD_TYPE_MAX = 100;

export interface ContentList {
  title: string;
  entries: string[];
}

export interface ContentColumn {
  name: string;
  /** Limite de cartes (1 à 999) ou `null` : pas de limite. */
  limit: number | null;
}

export interface ContentLabel {
  name: string;
  color: string;
}

export interface ContentTemplate {
  typeKey: string;
  title: string;
  fields: Record<string, string | number | boolean | string[] | null>;
  labelNames: string[];
  entries: string[];
}

export interface ContentCard {
  /** Position dans `columns` ; `null` seulement quand le tableau n'a aucune colonne. */
  column: number | null;
  typeKey: string;
  title: string;
  fields: Record<string, string | number | boolean | string[] | null>;
  labelNames: string[];
  lists: ContentList[];
  /** Contrainte de date et date limite (D-555) ; absent : aucune (les modèles gardés avant n'en ont pas). */
  scheduling?: TaskScheduling;
}

export interface BoardContent {
  columns: ContentColumn[];
  /** Position (dans `columns`) de la colonne qui reçoit les cartes nouvelles, ou `null` : la première. */
  intake: number | null;
  labels: ContentLabel[];
  templates: ContentTemplate[];
  /** Dans l'ordre d'affichage : colonne par colonne, puis dans l'ordre de la colonne. */
  cards: ContentCard[];
}

export const EMPTY_CONTENT: BoardContent = { columns: [], intake: null, labels: [], templates: [], cards: [] };

const CONTROL = /[\p{Cc}\p{Zl}\p{Zp}]/u;
const KEYS_CONTENT = ['columns', 'intake', 'labels', 'templates', 'cards'];
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const onlyKeys = (v: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(v).every((k) => keys.includes(k)) && keys.every((k) => k in v);
const isText = (v: unknown, max: number): v is string => typeof v === 'string' && v.length >= 1 && v.length <= max && v === v.trim() && !isBlankText(v) && !CONTROL.test(v);
const isTextList = (v: unknown, max: number, itemMax: number): v is string[] => Array.isArray(v) && v.length <= max && v.every((t) => isText(t, itemMax));

/** Contrainte et date limite lisibles : mêmes règles que `items.setScheduling`. */
function isScheduling(v: unknown): boolean {
  const dateOrNull = (d: unknown): boolean => d === null || typeof d === 'string';
  if (!isObject(v)) return false;
  const { halves: h, pauses: p, ...dates } = v;
  if (h !== undefined && !(isObject(h) && onlyKeys(h, ['start', 'end']) && typeof h.start === 'boolean' && typeof h.end === 'boolean')) return false;
  if (p !== undefined && !(Array.isArray(p) && p.every((x) => isObject(x) && onlyKeys(x, ['from', 'to']) && typeof x.from === 'string' && typeof x.to === 'string'))) return false;
  if (!onlyKeys(dates, ['constraint', 'deadline']) || !dateOrNull(v.deadline)) return false;
  const c = v.constraint;
  if (c !== null && !(isObject(c) && onlyKeys(c, ['type', 'date']) && (CONSTRAINT_TYPES as readonly unknown[]).includes(c.type) && dateOrNull(c.date))) return false;
  return checkScheduling(v as unknown as TaskScheduling).ok;
}

export const CONTENT_INVALID = 'Le contenu de ce tableau n’est pas lisible : rien n’est enregistré.';

/** Problème d'un contenu (message en clair), ou `null` si le contenu est valide. Jamais d'exception. */
export function boardContentProblem(content: unknown): string | null {
  if (!isObject(content) || !onlyKeys(content, KEYS_CONTENT)) return CONTENT_INVALID;
  const { columns, intake, labels, templates, cards } = content;
  if (!Array.isArray(columns) || !Array.isArray(labels) || !Array.isArray(templates) || !Array.isArray(cards)) return CONTENT_INVALID;
  if (columns.length > MODEL_COLUMNS_MAX) return `Un tableau compte ${MODEL_COLUMNS_MAX} colonnes au plus.`;
  if (labels.length > MODEL_LABELS_MAX) return `Un tableau compte ${MODEL_LABELS_MAX} étiquettes au plus.`;
  if (templates.length > MODEL_TEMPLATES_MAX) return `Un tableau garde ${MODEL_TEMPLATES_MAX} modèles de carte au plus.`;
  for (const c of columns) {
    if (!isObject(c) || !onlyKeys(c, ['name', 'limit'])) return CONTENT_INVALID;
    if (typeof c.name !== 'string') return CONTENT_INVALID;
    const check = validateColumnLabel(c.name);
    if (!check.ok || check.label !== c.name) return 'Le nom d’une colonne est vide, trop long (60 signes au plus) ou contient un caractère de contrôle.';
    if (c.limit !== null && !(typeof c.limit === 'number' && Number.isInteger(c.limit) && c.limit >= BOARD_LIMIT_MIN && c.limit <= BOARD_LIMIT_MAX)) return 'Une limite de cartes doit être un nombre entier de 1 à 999.';
  }
  if (!(intake === null || (typeof intake === 'number' && Number.isInteger(intake) && intake >= 0 && intake < columns.length))) return CONTENT_INVALID;
  const names = new Set<string>();
  for (const l of labels) {
    if (!isObject(l) || !onlyKeys(l, ['name', 'color'])) return CONTENT_INVALID;
    if (!isText(l.name, LABEL_NAME_MAX)) return `Un nom d’étiquette est vide, trop long (${LABEL_NAME_MAX} signes au plus) ou contient un caractère de contrôle.`;
    if (typeof l.color !== 'string' || !isLabelColor(l.color)) return 'Une couleur d’étiquette n’est pas dans la palette.';
    if (names.has(l.name)) return 'Une étiquette est citée deux fois.';
    names.add(l.name);
  }
  const labelNamesOk = (v: unknown): v is string[] => isTextList(v, TEMPLATE_LABELS_MAX, LABEL_NAME_MAX) && new Set(v).size === v.length;
  for (const t of templates) {
    if (!isObject(t) || !onlyKeys(t, ['typeKey', 'title', 'fields', 'labelNames', 'entries'])) return CONTENT_INVALID;
    if (!isText(t.typeKey, MODEL_CARD_TYPE_MAX) || !isText(t.title, TEMPLATE_TITLE_MAX)) return 'Un modèle de carte a un titre ou un type illisible.';
    if (fieldsProblem(t.fields) !== null) return 'Les champs d’un modèle de carte ne sont pas lisibles.';
    if (!labelNamesOk(t.labelNames) || !isTextList(t.entries, TEMPLATE_ENTRIES_MAX, TEMPLATE_ENTRY_MAX)) return 'Les étiquettes ou les cases d’un modèle de carte ne sont pas lisibles.';
  }
  for (const c of cards) {
    if (!isObject(c)) return CONTENT_INVALID;
    const { scheduling, ...card } = c;
    if (!onlyKeys(card, ['column', 'typeKey', 'title', 'fields', 'labelNames', 'lists']) || (scheduling !== undefined && !isScheduling(scheduling))) return CONTENT_INVALID;
    if (!(c.column === null ? columns.length === 0 : typeof c.column === 'number' && Number.isInteger(c.column) && c.column >= 0 && c.column < columns.length)) return CONTENT_INVALID;
    if (!isText(c.typeKey, MODEL_CARD_TYPE_MAX) || !isText(c.title, TEMPLATE_TITLE_MAX)) return 'Une carte a un titre ou un type que la copie ne peut pas reprendre.';
    if (fieldsProblem(c.fields) !== null) return 'Les champs d’une carte ne sont pas lisibles.';
    if (!labelNamesOk(c.labelNames)) return 'Les étiquettes d’une carte ne sont pas lisibles.';
    if (!Array.isArray(c.lists) || c.lists.length > CHECKLIST_MAX_LISTS) return 'Les listes à cocher d’une carte ne sont pas lisibles.';
    for (const l of c.lists) {
      if (!isObject(l) || !onlyKeys(l, ['title', 'entries'])) return CONTENT_INVALID;
      if (!isText(l.title, CHECKLIST_LIST_TITLE_MAX) || !isTextList(l.entries, TEMPLATE_ENTRIES_MAX, TEMPLATE_ENTRY_MAX)) return 'Une liste à cocher d’une carte n’est pas lisible.';
    }
    // Une étiquette citée par une carte ou un modèle de carte existe dans le contenu (sinon elle ne serait pas posée).
    for (const n of c.labelNames as string[]) if (!names.has(n)) return 'Une carte cite une étiquette que le tableau ne garde pas.';
  }
  for (const t of templates) for (const n of (t as ContentTemplate).labelNames) if (!names.has(n)) return 'Un modèle de carte cite une étiquette que le tableau ne garde pas.';
  return null;
}

/** Un modèle garde au plus `MODEL_CARDS_MAX` cartes d'exemple (la copie d'un tableau vivant en accepte 200, `board-copy.ts`). */
export function modelContentProblem(content: unknown): string | null {
  const problem = boardContentProblem(content);
  if (problem) return problem;
  if ((content as BoardContent).cards.length > MODEL_CARDS_MAX) return `Un modèle garde ${MODEL_CARDS_MAX} cartes d’exemple au plus.`;
  return null;
}

/** Taille du JSON d'un contenu (octets, UTF-8) : bornée à `MODEL_CONTENT_MAX_BYTES`. */
export function contentBytes(content: unknown): number {
  return new TextEncoder().encode(JSON.stringify(content)).length;
}

/** Nom d'un modèle : texte rogné, 60 signes au plus, sans caractère de contrôle ; sinon `null`. */
export function modelNameProblem(name: unknown): string | null {
  if (typeof name !== 'string' || name !== name.trim() || isBlankText(name)) return 'Donnez un nom au modèle.';
  if (name.length > MODEL_NAME_MAX) return `Le nom d’un modèle tient en ${MODEL_NAME_MAX} signes au plus.`;
  if (CONTROL.test(name)) return 'Le nom d’un modèle ne peut pas contenir de saut de ligne ni de caractère de contrôle.';
  return null;
}

/* ------------------------------------------------------------------------------------------------- Modèles fournis (galerie) */

export interface ProvidedModel {
  /** Clé fixe (jamais un identifiant de base). */
  key: 'simple' | 'ideas' | 'week';
  name: string;
  content: BoardContent;
}

const columnsOf = (names: readonly string[]): ContentColumn[] => names.map((name) => ({ name, limit: null }));

/** Trois modèles fournis, volontairement neutres : des colonnes seulement, aucune règle de méthode. Constantes immuables. */
export const PROVIDED_MODELS: readonly ProvidedModel[] = Object.freeze([
  Object.freeze({ key: 'simple', name: 'Suivi simple', content: Object.freeze({ columns: columnsOf(['À faire', 'En cours', 'Fait']), intake: null, labels: [], templates: [], cards: [] }) as BoardContent }),
  Object.freeze({ key: 'ideas', name: 'Idées à trier', content: Object.freeze({ columns: columnsOf(['Idées', 'À étudier', 'Retenues']), intake: null, labels: [], templates: [], cards: [] }) as BoardContent }),
  Object.freeze({ key: 'week', name: 'Cinq jours', content: Object.freeze({ columns: columnsOf(['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi']), intake: null, labels: [], templates: [], cards: [] }) as BoardContent }),
]) as readonly ProvidedModel[];

/** Un résumé court du contenu (pour une liste) : nombres, jamais de texte. */
export function contentCounts(content: BoardContent): { columns: number; labels: number; templates: number; cards: number } {
  return { columns: content.columns.length, labels: content.labels.length, templates: content.templates.length, cards: content.cards.length };
}
