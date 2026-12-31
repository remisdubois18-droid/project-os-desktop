/**
 * État du tableau Kanban (D1B, K-LIBRE, UC-16, UC-42) : lecture des colonnes de ce projet (`board.get`) et
 * construction des colonnes affichées. Les colonnes sont libres sur tous les projets, quelle que soit la méthode : elles se lisent
 * du tableau, jamais des étapes de la méthode ; l'étape d'une carte n'est qu'un texte sur la carte. Fonctions pures séparées du
 * hook pour l'essai.
 *
 * Repli en lecture seule (copie partielle) : `board.get` n'existe pas pour ce projet ; l'écran n'appelle donc pas et se replie : les cartes à étapes sont rangées par étape (colonnes d'après les étapes de la méthode,
 * sans réglage), les autres dans la colonne provisoire « Cartes ». Aucune commande de colonne, aucun déplacement.
 */
import type { BoardState } from '../../../../core/contracts/api/boards';
import type { Item } from '../../../../core/contracts/entities';
import type { StateCategory, WorkflowDef } from '../../../../core/contracts/method';
import { visibleColumns } from '../../../../core/domain/board-archive';
import { cutColumnName, fixedBoardColumns, freeBoardColumns, validateColumnLabel, type BoardMode } from '../../../../core/domain/board';
import { effectivePlacements, type StatusLayout } from '../../../../core/domain/board-status';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { orderColumn } from './kanban-order';
import { stepNote } from './kanban-columns-messages';
import { hasTeamRight } from '../../../../core/domain/project-writable';

/** Colonne telle que le tableau l'affiche. */
export interface ViewColumn {
  /** Identifiant de la colonne du tableau (`''` : colonne provisoire) ; dans le repli, clé de l'étape qu'elle montre. */
  key: string;
  label: string;
  cards: Item[];
  /** Repli seulement : catégorie de l'étape montrée. */
  category?: StateCategory;
  /** Colonne provisoire d'un tableau sans colonne. */
  provisional?: boolean;
  /** Limite de cartes de la colonne (D2a) ; absente : aucune. Jamais pour la colonne provisoire. */
  limit?: number;
  /** Champ de la fiche du projet d'où vient cette limite (D-1497) ; absent : elle est écrite sur la colonne. */
  limitFrom?: string;
}

export interface BuiltColumns {
  columns: ViewColumn[];
  /** Nom de chaque étape de la méthode (clé d'étape → nom), pour le texte de l'étape sur la carte ; vide sans étapes. */
  stateLabels: Record<string, string>;
}

/** Mention de l'étape d'une carte, en texte : `null` pour une carte sans étape. */
export function stepMention(card: Pick<Item, 'state'>, stateLabels: Readonly<Record<string, string>>): string | null {
  if (card.state === null) return null;
  return stepNote(stateLabels[card.state] ?? card.state);
}

/** Plafond de colonnes créées d'un coup (D1B, `BOARD_CREATE_MAX`) : « Commencer avec les étapes » au-delà est refusé en un coup. */
const START_MAX = 10;

/**
 * Noms des colonnes de l'invitation « Commencer avec les étapes de la méthode » : un par étape, coupés à 60 signes de façon
 * idempotente. `null` : pas d'invitation (pas d'étape, plus de 10 étapes, ou un nom que la règle des noms refuserait).
 */
export function stepColumnNames(workflow: WorkflowDef | null): string[] | null {
  if (!workflow || workflow.states.length === 0 || workflow.states.length > START_MAX) return null;
  const names = workflow.states.map((st) => cutColumnName(st.label));
  return names.every((n) => validateColumnLabel(n).ok) ? names : null;
}

/**
 * T4b : le tableau sans ses colonnes archivées. `board.get` rend toujours les colonnes archivées (`board_columns` n'est pas modifiée) ;
 * c'est ici qu'elles sont écartées, pour tous les consommateurs (colonnes affichées, fenêtre « Colonnes », ajout rapide, menus). Les
 * rangements restent : une carte rangée dans une colonne archivée est masquée avec elle (`hiddenIds`), jamais déplacée.
 */
export function withoutArchivedColumns(board: BoardState | null, archived: ReadonlySet<string>): BoardState | null {
  if (!board || archived.size === 0) return board;
  const columns = visibleColumns(board.columns, archived);
  return {
    ...board,
    columns,
    ...(board.limits ? { limits: board.limits.filter((l) => !archived.has(l.columnKey)) } : {}),
    // l3-6 : une colonne-statut archivée ne reçoit plus de cartes par statut.
    ...(board.statusColumns ? { statusColumns: board.statusColumns.filter((c) => !archived.has(c.columnId)) } : {}),
  };
}

/** Limite de la colonne `key` d'après l'état du tableau (tableau non lu : aucune). */
const limitOf = (board: BoardState | null, key: string): Pick<ViewColumn, 'limit' | 'limitFrom'> => {
  const found = board?.limits?.find((l) => l.columnKey === key);
  return found ? { limit: found.limit, ...(found.fromProject ? { limitFrom: found.fromProject } : {}) } : {};
};

/**
 * Colonnes affichées. `items` : les éléments des types de la vue. Tableau lu : ses colonnes, ses rangements, ses limites ; une carte
 * sans rangement est dans la première colonne ; sans colonne, une colonne provisoire « Cartes » porte toutes les cartes. Repli
 * (tableau non lu) : voir l'en-tête.
 */
export function buildColumns(args: { mode: BoardMode; workflow: WorkflowDef | null; items: readonly Item[]; board: BoardState | null; intakeId?: string | null; status?: StatusLayout | null }): BuiltColumns {
  const { items, board } = args;
  const stateLabels = args.workflow ? Object.fromEntries(args.workflow.states.map((st) => [st.key, st.label])) : {};
  if (!board && args.mode === 'fixed' && args.workflow) {
    const fixed = fixedBoardColumns(args.workflow, []);
    const columns = fixed.shown.map((c): ViewColumn => ({
      key: c.key,
      label: c.label,
      category: c.category,
      cards: orderColumn(items.filter((i) => i.state !== null && c.stateKeys.includes(i.state))),
    }));
    return { columns, stateLabels };
  }
  // l3-6 (D-293) : en mode « Oui », les rangements effectifs de la règle unique du noyau (la même que le service) ; sinon les rangements lus.
  const placements = !board ? [] : args.status?.follows ? effectivePlacements(items, board.placements, args.status) : board.placements;
  const free = freeBoardColumns(board ? board.columns : [], items, placements, undefined, board ? (args.intakeId ?? null) : null);
  const byId = new Map(items.map((i) => [i.id, i]));
  const columns = free.columns.map(
    (c): ViewColumn => ({
      key: c.id,
      label: c.label,
      ...(c.provisional ? { provisional: true } : limitOf(board, c.id)),
      cards: orderColumn(c.cardIds.map((id) => byId.get(id)).filter((i): i is Item => !!i)),
    }),
  );
  return { columns, stateLabels };
}

export interface BoardUiState {
  /** Colonnes, rangements et limites lus ; `null` : copie partielle, vue mélangée ou lecture en échec. */
  board: BoardState | null;
  /** Repli en lecture seule d'une copie partielle (aucune colonne lue, aucun déplacement). */
  fallback: boolean;
  /** Régler colonnes, limites et choix du statut : projet modifiable, hors copie, tableau lu. */
  canArrange: boolean;
  /** Faux jusqu'à la première lecture : l'écran n'affiche pas un tableau sans réglages qui se corrigerait aussitôt. */
  ready: boolean;
  reload: () => void;
}

export function useBoardState(ctx: ProjectContext, viewKey: string, mode: BoardMode, readOnly: boolean): BoardUiState {
  const projectId = ctx.project.id;
  const copy = isCopy(ctx.project);
  const skip = copy || mode === 'mixed';
  // Une seule lecture : l'état du tableau. Relue quand le tableau change, ou la fiche du projet, qui peut donner une limite (D-1497).
  const q = useQuery(
    async (): Promise<BoardState | null> => (skip ? null : await call('board.get', { projectId, viewKey })),
    [projectId, viewKey, mode, skip],
    (notices) => notices.some((n) => (n.entityKind === 'board' || n.entityKind === 'project') && n.projectId === projectId),
  );
  // Prêt dès la première lecture (réussie ou non : une erreur de lecture se replie sur les colonnes de la méthode).
  const ready = skip || q.data !== undefined || q.failed;
  return { board: q.data ?? null, fallback: copy, canArrange: !readOnly && hasTeamRight(ctx.project, 'pilotage') && !skip && q.data !== undefined, ready, reload: q.reload };
}
