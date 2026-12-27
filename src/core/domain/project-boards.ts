/**
 * Tableaux ajoutés à un projet (D-606, UC-16), en plus de ceux de sa méthode : un nom, des types, et une étiquette facultative qui dit
 * quelles cartes y sont. Un tableau ajouté se comporte comme une vue Kanban de la méthode ; la méthode elle-même n'est jamais modifiée.
 */
import type { ProjectBoard } from '../contracts/entities';
import type { MethodDefinition, ObjectTypeDef, ViewDef } from '../contracts/method';
import { boardMode } from './board';
import { findType } from './method-model';
import { foldText, rejectsText } from './text';

/** Longueur d'une étiquette : celle d'un tableau porte son nom. */
export const PROJECT_BOARD_NAME_MAX = 40;
/** Tableaux ajoutés en service, par projet. */
export const PROJECT_BOARDS_MAX = 10;

/** Vue d'un tableau ajouté ; une vue de la méthode n'a pas `own`. */
export type BoardView = ViewDef & { own?: { id: string; labelId: string | null } };

/** Le tableau ajouté derrière une vue, ou `null` pour un tableau de la méthode. */
export const ownBoardOf = (view: ViewDef): { id: string; labelId: string | null } | null => (view as BoardView).own ?? null;

const ADDED_BOARD = /^tableau_([0-9a-f]{8})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{4})([0-9a-f]{12})$/;
/** Le tableau ajouté que nomme une clé de vue, ou `null` ; des méthodes ont aussi des vues en « tableau_ ». */
export const addedBoardId = (view: string): string | null => ADDED_BOARD.exec(view)?.slice(1).join('-') ?? null;

/** Étiquette qui réunit les cartes du tableau ; `null` : toutes les cartes de ses types. */
export const boardLabelOf = (view: ViewDef): string | null => ownBoardOf(view)?.labelId ?? null;

/** Types qui peuvent aller dans un tableau ajouté : ceux qui ont des statuts, et ceux déjà présents dans un tableau de la méthode. */
export function boardTypes(def: MethodDefinition): ObjectTypeDef[] {
  const onBoard = new Set(def.views.flatMap((v) => (v.kind === 'kanban' && !ownBoardOf(v) ? v.typeKeys : [])));
  return def.objectTypes.filter((t) => t.workflow !== undefined || onBoard.has(t.key));
}

export const BOARD_TYPES_MIXED = 'Ces éléments n’ont pas les mêmes statuts : ils ne vont pas dans le même tableau.';
export const BOARD_TYPES_GONE = 'Ses éléments n’existent plus dans la méthode.';
export const PROJECT_BOARDS_FULL = `Un projet garde ${PROJECT_BOARDS_MAX} tableaux ajoutés au plus : retirez-en un d’abord.`;
export const BOARD_TYPES_UNKNOWN = 'Choisissez au moins un type d’élément qui va dans un tableau.';

/** Phrase de refus des types choisis, ou `null`. */
export function boardTypesIssue(def: MethodDefinition, typeKeys: readonly string[]): string | null {
  const allowed = new Set(boardTypes(def).map((t) => t.key));
  if (typeKeys.length === 0 || typeKeys.some((k) => !allowed.has(k))) return BOARD_TYPES_UNKNOWN;
  return boardMode(def, { typeKeys: [...typeKeys] }).mode === 'mixed' ? BOARD_TYPES_MIXED : null;
}

/** La méthode du projet avec ses tableaux ajoutés en service, juste après les siens. Un type disparu de la méthode est écarté. */
export function withProjectBoards(def: MethodDefinition, boards: readonly ProjectBoard[]): MethodDefinition {
  const keys = new Set(def.views.map((v) => v.key));
  const added = boards.flatMap((b): BoardView[] => {
    const typeKeys = b.typeKeys.filter((k) => findType(def, k));
    if (b.retiredAt !== null || typeKeys.length === 0 || keys.has(b.viewKey)) return [];
    keys.add(b.viewKey);
    return [{ key: b.viewKey, label: b.name, kind: 'kanban', typeKeys, own: { id: b.id, labelId: b.labelId } }];
  });
  if (added.length === 0) return def;
  const after = def.views.map((v) => v.kind).lastIndexOf('kanban') + 1 || def.views.length;
  return { ...def, views: [...def.views.slice(0, after), ...added, ...def.views.slice(after)] };
}

/** Tableaux ajoutés qui s'ouvrent avec la méthode `from` et ne s'ouvriraient plus avec `to`, et pourquoi. */
export function boardsStoppedBy(from: MethodDefinition, to: MethodDefinition, boards: readonly ProjectBoard[]): (ProjectBoard & { why: string })[] {
  const modes = (def: MethodDefinition) => new Map(withProjectBoards(def, boards).views.flatMap((v) => (ownBoardOf(v) ? [[ownBoardOf(v)!.id, boardMode(def, v).mode] as const] : [])));
  const [before, after] = [modes(from), modes(to)];
  return boards.flatMap((b) => {
    const [old, next] = [before.get(b.id), after.get(b.id)];
    if (old === undefined || old === 'mixed' || (next !== undefined && next !== 'mixed')) return [];
    return [{ ...b, why: next === undefined ? BOARD_TYPES_GONE : BOARD_TYPES_MIXED }];
  });
}

/**
 * Tableaux ajoutés en service que cette méthode ne montre plus : aucun de leurs types d'élément n'y existe (studio-5). `def` peut être la
 * méthode du projet, ou une version où il pourrait passer. Ils comptent parmi les dix et tiennent leur étiquette tant qu'ils ne sont pas retirés.
 */
export const boardsWithoutType = (def: MethodDefinition, boards: readonly ProjectBoard[]): ProjectBoard[] => boards.filter((b) => b.retiredAt === null && lacksTypes(def, b));
export const lacksTypes = (def: MethodDefinition, board: Pick<ProjectBoard, 'typeKeys'>): boolean => !board.typeKeys.some((k) => findType(def, k));

/** Règle unique d'appartenance : le bon type, et l'étiquette du tableau s'il en a une. `labelled` : cartes qui la portent. */
export function boardHolds(view: ViewDef, labelled: ReadonlySet<string>): (card: { id: string; typeKey: string }) => boolean {
  const types = new Set(view.typeKeys);
  const byLabel = boardLabelOf(view) !== null;
  return (card) => types.has(card.typeKey) && (!byLabel || labelled.has(card.id));
}

/** Cartes qui portent l'étiquette du tableau ; vide pour un tableau sans étiquette. */
export function labelledCards(view: ViewDef, assignments: readonly { itemId: string; labelId: string }[]): Set<string> {
  const label = boardLabelOf(view);
  return new Set(label === null ? [] : assignments.filter((a) => a.labelId === label).map((a) => a.itemId));
}

/** Nom d'un tableau ajouté : unique parmi `others` (tableaux de la méthode et du projet). */
export function validateBoardName(raw: string, others: readonly string[]): { ok: true; name: string } | { ok: false; message: string } {
  const name = raw.trim().replace(/ +/g, ' ');
  if (name === '') return { ok: false, message: 'Donnez un nom à ce tableau.' };
  if (name.length > PROJECT_BOARD_NAME_MAX) return { ok: false, message: `Le nom compte ${PROJECT_BOARD_NAME_MAX} caractères au plus.` };
  if (rejectsText(name)) return { ok: false, message: 'Le nom contient un caractère invisible ou de contrôle : retapez-le.' };
  if (others.some((o) => foldText(o) === foldText(name))) return { ok: false, message: `Une rubrique s’appelle déjà « ${name} ».` };
  return { ok: true, name };
}

export const boardAddedSummary = (name: string): string => `Tableau « ${name} » ajouté au projet`;
export const boardChangedSummary = (before: string, after: string): string => (before === after ? `Tableau « ${after} » modifié` : `Tableau « ${before} » renommé « ${after} »`);
export const boardRetiredSummary = (name: string): string => `Tableau « ${name} » retiré du menu`;
export const boardRestoredSummary = (name: string): string => `Tableau « ${name} » remis dans le menu`;
export const labelHoldsBoard = (label: string, board: string): string => `L’étiquette « ${label} » réunit les cartes du tableau « ${board} » : retirez d’abord ce tableau.`;
