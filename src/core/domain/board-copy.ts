/**
 * Copie d'un tableau libre (T9b, UC-04, UC-05, UC-37, UC-42) : **règles pures**, sans accès à la base ni à l'écran, sans texte d'écran
 * (les phrases de l'écran vivent dans `kanban-board-copy-messages.ts` ; ici seulement les refus du plan). Deux fonctions :
 *
 * - `boardContentFromSource` : d'après ce que l'écran a lu d'un tableau (colonnes, limites, étiquettes, modèles de carte, cartes), le
 *   **contenu** à copier (`board-model.ts`). Ce que l'on copie d'une carte est la recette de T5 (`copyRecipe`) : jamais une règle de copie propre
 *   à T9. Ne sont **pas** lus : cartes supprimées, cartes et colonnes archivées, modèles de carte archivés ou illisibles, commentaires,
 *   pièces jointes, marque « Terminé », historique, documents, réunions, code du projet, boutons et répétitions (T11).
 * - `planBoardCopy` : le **plan** d'écriture d'un contenu (source vivante ou modèle : le même plan), avec ses bornes, vérifié **avant toute
 *   écriture** : au-delà d'une borne, rien n'est créé. Les rangs sont calculés ici (valeurs absolues, ordre conservé).
 *
 * Aucune dépendance au jour ni à l'heure.
 */
import type { FieldValues } from '../contracts/entities';
import type { ObjectTypeDef } from '../contracts/method';
import { BOARD_CREATE_MAX, compareFreeColumns, cutColumnName } from './board';
import { intakeColumnId } from './board-archive';
import { boardContentProblem, type BoardContent, type ContentCard, type ContentColumn, type ContentLabel, type ContentTemplate } from './board-model';
import { copyRecipe, type CopyList } from './card-copy';
import { compareItemsByRank, rankFromIndex } from './rank';
import { hasScheduling, type TaskScheduling } from './task-constraint';

/** Borne [H] : cartes copiées d'un tableau vivant. */
export const BOARD_COPY_CARDS_MAX = 200;
export const PROJECT_NAME_MAX = 200;
export const COPY_PREFIX = 'Copie de ';

/**
 * Coupe un nom à `max` signes **sans séparer une paire de substitution ni un signe de ses accents décomposés**, espaces autour retirés.
 * **Idempotente** : `cutName(cutName(x, n), n) === cutName(x, n)`.
 */
export function cutName(name: string, max: number): string {
  const text = name.trim();
  if (text.length <= max) return text;
  let end = max;
  if (/[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end -= 1;
  while (end > 0 && /^\p{M}/u.test(text.slice(end))) {
    end -= 1;
    if (end > 0 && /[\uDC00-\uDFFF]/.test(text.charAt(end)) && /[\uD800-\uDBFF]/.test(text.charAt(end - 1))) end -= 1;
  }
  const cut = text.slice(0, end).trimEnd();
  return cut === '' ? text.slice(0, max).trim() : cut;
}

/** Nom proposé pour la copie d'un tableau : « Copie de X », 200 signes au plus (idempotent). */
export const copyBoardName = (name: string): string => cutName(`${COPY_PREFIX}${name}`, PROJECT_NAME_MAX);

/** Nom proposé pour un tableau créé depuis un modèle : le nom du modèle, tel quel (60 signes au plus par construction). */
export const boardNameFromModel = (modelName: string): string => cutName(modelName, PROJECT_NAME_MAX);

/* --------------------------------------------------------------------------------------------- Critère de « tableau libre » */

/** Un tableau libre = un projet de méthode fournie `builtin.board`, sans phase ni champ `reference` (choix 5). Prédicat unique. */
export function isFreeBoardProject(input: { methodKey: string; phases: number; types: readonly Pick<ObjectTypeDef, 'fields'>[] }): boolean {
  return input.methodKey === 'builtin.board' && input.phases === 0 && input.types.every((t) => t.fields.every((f) => f.type !== 'reference'));
}

/* --------------------------------------------------------------------------------------------- Lecture d'un tableau vivant */

export interface SourceInput {
  /** Cartes des types du tableau, **toutes** (supprimées comprises : elles sont écartées ici). */
  items: readonly { id: string; typeKey: string; title: string; fields: FieldValues; rank?: string | undefined; ref: string; deletedAt: string | null; scheduling?: TaskScheduling | undefined }[];
  types: readonly ObjectTypeDef[];
  columns: readonly { id: string; label: string; rank: string }[];
  placements: readonly { itemId: string; columnId: string }[];
  limits: readonly { columnKey: string; limit: number }[];
  archivedColumnIds: ReadonlySet<string>;
  archivedCardIds: ReadonlySet<string>;
  intakeId: string | null;
  labels: readonly { id: string; name: string; color: string }[];
  assignments: readonly { itemId: string; labelId: string }[];
  /** Modèles de carte : seuls les actifs et lisibles sont gardés. */
  templates: readonly { typeKey: string; title: string; usable: boolean; fields: Record<string, string | number | boolean | string[] | null>; labelNames: string[]; entries: string[]; archivedAt: string | null }[];
  /** Listes à cocher des cartes qui en ont (clé = identifiant de la carte). */
  listsOf: ReadonlyMap<string, readonly CopyList[]>;
  /** Types de carte du tableau (`ViewDef.typeKeys`). */
  typeKeys: readonly string[];
  withCards: boolean;
}

export type ContentResult = { ok: true; content: BoardContent; skipped: { templates: number } } | { ok: false; message: string };

export const REFERENCE_REFUSED = 'Une carte renvoie à une autre carte : ce tableau ne se copie pas avec ses cartes. Copiez seulement la structure.';
export const TOO_MANY_CARDS = (n: number): string => `Ce tableau compte ${n} cartes : on en copie ${BOARD_COPY_CARDS_MAX} au plus. Rien n’a été créé ; copiez seulement la structure.`;

const referenceKeys = (type: Pick<ObjectTypeDef, 'fields'> | undefined): Set<string> => new Set((type?.fields ?? []).filter((f) => f.type === 'reference').map((f) => f.key));

/** Le contenu à copier d'un tableau lu. Les cartes archivées ou supprimées, les colonnes archivées n'y sont jamais. */
export function boardContentFromSource(input: SourceInput): ContentResult {
  const visible = input.columns.filter((c) => !input.archivedColumnIds.has(c.id)).sort(compareFreeColumns);
  const columns: ContentColumn[] = visible.map((c) => ({ name: cutColumnName(c.label), limit: input.limits.find((l) => l.columnKey === c.id)?.limit ?? null }));
  const index = new Map(visible.map((c, i) => [c.id, i]));
  const chosen = visible.length > 0 ? intakeColumnId(visible, new Set(), input.intakeId) : null;
  const intake = chosen !== null && chosen !== visible[0]!.id ? (index.get(chosen) ?? null) : null;
  const labels: ContentLabel[] = input.labels.map((l) => ({ name: l.name, color: l.color }));
  const nameOf = new Map(input.labels.map((l) => [l.id, l.name]));
  const typeOf = (key: string): ObjectTypeDef | undefined => input.types.find((t) => t.key === key);
  const templates: ContentTemplate[] = [];
  let skipped = 0;
  for (const t of input.templates) {
    if (t.archivedAt !== null) continue;
    if (!t.usable || !input.typeKeys.includes(t.typeKey)) {
      skipped += 1;
      continue;
    }
    const refs = referenceKeys(typeOf(t.typeKey));
    if (Object.keys(t.fields).some((k) => refs.has(k))) return { ok: false, message: REFERENCE_REFUSED };
    templates.push({ typeKey: t.typeKey, title: t.title, fields: { ...t.fields }, labelNames: [...t.labelNames], entries: [...t.entries] });
  }
  const cards: ContentCard[] = [];
  if (input.withCards) {
    const intakeId = visible.length > 0 ? intakeColumnId(visible, new Set(), input.intakeId) : null;
    const placed = new Map(input.placements.map((p) => [p.itemId, p.columnId]));
    const columnOf = (id: string): number | null => {
      if (visible.length === 0) return null;
      const at = placed.get(id);
      return index.get(at !== undefined && index.has(at) ? at : intakeId!) ?? null;
    };
    const live = input.items.filter((i) => i.deletedAt === null && !input.archivedCardIds.has(i.id) && input.typeKeys.includes(i.typeKey));
    // Cartes rangées dans une colonne archivée : masquées avec elle, jamais copiées.
    const shown = live.filter((i) => {
      const at = placed.get(i.id);
      return at === undefined || !input.archivedColumnIds.has(at);
    });
    if (shown.length > BOARD_COPY_CARDS_MAX) return { ok: false, message: TOO_MANY_CARDS(shown.length) };
    const ordered = [...shown].sort((a, b) => {
      const ca = columnOf(a.id);
      const cb = columnOf(b.id);
      return (ca ?? -1) - (cb ?? -1) || compareItemsByRank(a, b);
    });
    for (const item of ordered) {
      const type = typeOf(item.typeKey);
      if (!type) return { ok: false, message: 'Une carte a un type que la méthode ne connaît plus : rien n’a été créé.' };
      const names = input.assignments.filter((a) => a.itemId === item.id).map((a) => nameOf.get(a.labelId)).filter((n): n is string => n !== undefined);
      const recipe = copyRecipe(item, type, names, [], input.listsOf.get(item.id));
      const refs = referenceKeys(type);
      if (Object.keys(recipe.fields).some((k) => refs.has(k))) return { ok: false, message: REFERENCE_REFUSED };
      cards.push({ column: columnOf(item.id), typeKey: recipe.typeKey, title: recipe.title, fields: recipe.fields as ContentCard['fields'], labelNames: recipe.labelNames, lists: recipe.lists.map((l) => ({ title: l.title, entries: [...l.entries] })), ...(item.scheduling && hasScheduling(item.scheduling) ? { scheduling: item.scheduling } : {}) });
    }
  }
  const content: BoardContent = { columns, intake, labels, templates, cards };
  const problem = boardContentProblem(content);
  return problem ? { ok: false, message: problem } : { ok: true, content, skipped: { templates: skipped } };
}

/* ----------------------------------------------------------------------------------------------------------------- Plan */

export interface PlanColumn {
  name: string;
  rank: string;
  limit: number | null;
}
export interface PlanCard extends Omit<ContentCard, 'column'> {
  /** Position dans `columns` ou `null` (tableau sans colonne). */
  column: number | null;
  rank: string;
}
export interface BoardCopyPlan {
  /** Colonnes par lots de `BOARD_CREATE_MAX` (un appel `board.createColumns` par lot). */
  columnBatches: PlanColumn[][];
  columns: PlanColumn[];
  intake: number | null;
  labels: ContentLabel[];
  templates: ContentTemplate[];
  cards: PlanCard[];
}

export type PlanResult = { ok: true; plan: BoardCopyPlan } | { ok: false; message: string };

/** Le plan d'écriture d'un contenu, vérifié en entier avant la première écriture. */
export function planBoardCopy(content: unknown, options: { maxCards?: number } = {}): PlanResult {
  const problem = boardContentProblem(content);
  if (problem) return { ok: false, message: problem };
  const c = content as BoardContent;
  const max = options.maxCards ?? BOARD_COPY_CARDS_MAX;
  if (c.cards.length > max) return { ok: false, message: TOO_MANY_CARDS(c.cards.length) };
  const columns: PlanColumn[] = c.columns.map((col, i) => ({ name: col.name, limit: col.limit, rank: rankFromIndex(i + 1) }));
  const columnBatches: PlanColumn[][] = [];
  for (let i = 0; i < columns.length; i += BOARD_CREATE_MAX) columnBatches.push(columns.slice(i, i + BOARD_CREATE_MAX));
  const seen = new Map<number | null, number>();
  const cards: PlanCard[] = c.cards.map((card) => {
    const n = (seen.get(card.column) ?? 0) + 1;
    seen.set(card.column, n);
    return { ...card, rank: rankFromIndex(n) };
  });
  return { ok: true, plan: { columnBatches, columns, intake: c.intake, labels: c.labels, templates: c.templates, cards } };
}

/** Lots d'étiquettes et de modèles, dans l'ordre d'écriture (pour la barre d'avancement : colonnes, limites, étiquettes, modèles, cartes, accueil). */
export function planSteps(plan: BoardCopyPlan): { columns: number; limits: number; labels: number; templates: number; cards: number } {
  return { columns: plan.columns.length, limits: plan.columns.filter((c) => c.limit !== null).length, labels: plan.labels.length, templates: plan.templates.length, cards: plan.cards.length };
}
