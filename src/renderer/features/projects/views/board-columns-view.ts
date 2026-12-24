/**
 * Colonnes visibles d'un tableau, assemblées **une seule fois** pour le Planning (regrouper par colonne) et la section de répartition
 * du tableau de bord (T8, UC-16, UC-15) : exactement la suite de `KanbanView.tsx` (mode du tableau, lecture des colonnes et de
 * l'archive pour le `viewKey` du tableau, colonnes archivées retirées, colonne des cartes nouvelles, `buildColumns`). Même résultat
 * que le Kanban : une carte sans rangement va dans la colonne des cartes nouvelles, une colonne archivée et ses
 * cartes n'y sont pas, un tableau sans colonne a la colonne provisoire « Cartes », un tableau non lu en étapes fixes rend les
 * colonnes des étapes de la méthode. Aucune lecture n'est faite ici : tout passe par les crochets existants.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ViewDef, WorkflowDef } from '../../../../core/contracts/method';
import { boardMode, type BoardMode } from '../../../../core/domain/board';
import { ownBoardOf } from '../../../../core/domain/project-boards';
import { intakeColumnId, withoutArchived } from '../../../../core/domain/board-archive';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { useArchiveState } from './use-archive-state';
import { buildColumns, useBoardState, withoutArchivedColumns } from './use-board-state';
import { layoutFromBoard } from './use-status-follow';
import { projectWritable } from '../../../../core/domain/project-writable';

/** État d'un tableau tel que `useBoardState` le rend (type repris de la fonction, sans importer le contrat de l'API). */
type BoardRead = Parameters<typeof withoutArchivedColumns>[0];

export interface VisibleColumn {
  id: string;
  label: string;
  cardIds: string[];
}

/** Pourquoi les colonnes ne peuvent pas servir à regrouper les éléments d'une vue : aucun tableau, seulement des tableaux ajoutés
 * au projet (`added`), plusieurs, ou aucun tableau commun à ces éléments. */
export type ColumnsUnavailable = 'none' | 'added' | 'several' | 'mixed';
export type ColumnsSource = { ok: true; view: ViewDef } | { ok: false; reason: ColumnsUnavailable };

/**
 * Le tableau dont les colonnes regroupent les éléments de `view` : le projet doit avoir **exactement une** vue Kanban (les tableaux ajoutés au
 * projet ne comptent pas, D-606), avec au moins un type de `view` et un mode `fixed` ou `free`. Les éléments d'un autre type vont « Dans aucune
 * colonne » (`groupCards`) : un Planning montre souvent des jalons que le tableau n'a pas.
 */
export function columnsSource(def: MethodDefinition, view: Pick<ViewDef, 'typeKeys'>): ColumnsSource {
  const boards = def.views.filter((v) => v.kind === 'kanban' && ownBoardOf(v) === null);
  if (boards.length === 0) return { ok: false, reason: def.views.some((v) => v.kind === 'kanban') ? 'added' : 'none' };
  if (boards.length > 1) return { ok: false, reason: 'several' };
  const board = boards[0]!;
  const shared = view.typeKeys.some((k) => board.typeKeys.includes(k));
  return !shared || boardMode(def, board).mode === 'mixed' ? { ok: false, reason: 'mixed' } : { ok: true, view: board };
}

export interface AssembleArgs {
  mode: BoardMode;
  workflow: WorkflowDef | null;
  /** Éléments des types du tableau, avant archive. */
  items: readonly Item[];
  board: BoardRead;
  archivedColumns: ReadonlySet<string>;
  /** Cartes archivées (une à une ou rangées dans une colonne archivée). */
  hidden: ReadonlySet<string>;
  intakeId: string | null;
}

/** La suite de `KanbanView.tsx` (l. 105 et 287-288) : fonction pure, comparée au Kanban par les essais d'égalité. */
export function assembleColumns(a: AssembleArgs): { columns: VisibleColumn[]; items: Item[] } {
  const items = withoutArchived([...a.items], a.hidden);
  const visibleBoard = withoutArchivedColumns(a.board, a.archivedColumns);
  const intakeKey = intakeColumnId(visibleBoard?.columns ?? [], new Set(), a.intakeId);
  // l3-6 (D-293) : en « Oui », la même règle d'affichage que le Kanban (`layoutFromBoard`).
  const status = layoutFromBoard(a.board, a.archivedColumns);
  const built = buildColumns({ mode: a.mode, workflow: a.workflow, items, board: visibleBoard, intakeId: intakeKey, status });
  return { columns: built.columns.map((c) => ({ id: c.key, label: c.label, cardIds: c.cards.map((i) => i.id) })), items };
}

export interface BoardColumnsView {
  /** Faux tant que la première lecture n'est pas faite. */
  ready: boolean;
  /** Colonnes utilisables : un tableau `fixed` ou `free` existe et le projet n'est pas une copie partielle. */
  available: boolean;
  mode: BoardMode;
  columns: VisibleColumn[];
  /** Éléments du tableau, sans les cartes archivées. */
  items: Item[];
  /** Colonnes du tableau lues (sinon, en étapes fixes, ce sont les colonnes de la méthode). */
  columnsRead: boolean;
  /** Faux si la lecture de l'archive a échoué : les cartes archivées sont alors comptées. */
  readsArchive: boolean;
}

/** Colonnes visibles de la vue Kanban `view` (`null` : pas de tableau, rien n'est lu). */
export function useBoardColumnsView(ctx: ProjectContext, view: ViewDef | null): BoardColumnsView {
  const def = ctx.method.definition;
  const copy = isCopy(ctx.project);
  const readOnly = !projectWritable(ctx.project);
  const info = view ? boardMode(def, view) : ({ mode: 'mixed', workflow: null } as const);
  const board = useBoardState(ctx, view?.key ?? '', info.mode, readOnly);
  const archive = useArchiveState({ projectId: ctx.project.id, viewKey: view?.key, readOnly, copy, skip: view === null || info.mode === 'mixed' });
  const typed = view ? ctx.items.filter((i) => view.typeKeys.includes(i.typeKey)) : [];
  const built = assembleColumns({
    mode: info.mode,
    workflow: info.workflow,
    items: typed,
    board: board.board,
    archivedColumns: archive.archivedColumns,
    hidden: archive.hidden,
    intakeId: archive.intakeId,
  });
  const available = view !== null && info.mode !== 'mixed' && !copy;
  return {
    ready: !available || (board.ready && archive.ready),
    available,
    mode: info.mode,
    columns: available ? built.columns : [],
    items: built.items,
    columnsRead: available && board.board !== null,
    readsArchive: available && !archive.failed,
  };
}
