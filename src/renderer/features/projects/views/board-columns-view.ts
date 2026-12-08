/**
 * Colonnes visibles d'un tableau, assemblées **une seule fois** pour le Planning (regrouper par colonne) et la section de répartition
 * du tableau de bord (T8, UC-16, UC-15) : exactement la suite de `KanbanView.tsx` (mode du tableau, lecture des colonnes et de
 * l'archive pour le `viewKey` du tableau, colonnes archivées retirées, colonne des cartes nouvelles, `buildColumns`). Même résultat
 * que le Kanban pour le même compte : une carte sans rangement va dans la colonne des cartes nouvelles, une colonne archivée et ses
 * cartes n'y sont pas, un tableau sans colonne a la colonne provisoire « Cartes », une lecture limitée en étapes fixes rend les
 * colonnes des étapes de la méthode. Aucune lecture n'est faite ici : tout passe par les crochets existants (droit lu sans trace).
 */
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ViewDef, WorkflowDef } from '../../../../core/contracts/method';
import { boardMode, type BoardMode } from '../../../../core/domain/board';
import { intakeColumnId, withoutArchived } from '../../../../core/domain/board-archive';
import type { ProjectContext } from '../../types';
import { isCopy } from '../copy-text';
import { useArchiveState } from './use-archive-state';
import { buildColumns, useBoardState, withoutArchivedColumns } from './use-board-state';
import { layoutFromBoard } from './use-status-follow';

/** État d'un tableau tel que `useBoardState` le rend (type repris de la fonction, sans importer le contrat de l'API). */
type BoardRead = Parameters<typeof withoutArchivedColumns>[0];

export interface VisibleColumn {
  id: string;
  label: string;
  cardIds: string[];
}

/** Pourquoi les colonnes ne peuvent pas servir à regrouper les éléments d'une vue (`none` : pas de tableau, `several`, `mixed`). */
export type ColumnsUnavailable = 'none' | 'several' | 'mixed';
export type ColumnsSource = { ok: true; view: ViewDef } | { ok: false; reason: ColumnsUnavailable };

/**
 * Le tableau dont les colonnes regroupent les éléments de `view` : le projet doit avoir **exactement une** vue Kanban dont les types
 * couvrent ceux de `view`, et ce tableau doit avoir un mode `fixed` ou `free`.
 */
export function columnsSource(def: MethodDefinition, view: Pick<ViewDef, 'typeKeys'>): ColumnsSource {
  const boards = def.views.filter((v) => v.kind === 'kanban');
  if (boards.length === 0) return { ok: false, reason: 'none' };
  if (boards.length > 1) return { ok: false, reason: 'several' };
  const board = boards[0]!;
  if (!view.typeKeys.every((k) => board.typeKeys.includes(k))) return { ok: false, reason: 'none' };
  return boardMode(def, board).mode === 'mixed' ? { ok: false, reason: 'mixed' } : { ok: true, view: board };
}

export interface AssembleArgs {
  mode: BoardMode;
  workflow: WorkflowDef | null;
  /** Éléments des types du tableau, avant archive. */
  items: readonly Item[];
  board: BoardRead;
  limited: boolean;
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
  // l3-6 (D-293) : en « Oui », la même règle d'affichage que le Kanban (`layoutFromBoard`, sauf en lecture limitée, comme `KanbanView`).
  const status = a.limited ? null : layoutFromBoard(a.board, a.archivedColumns);
  const built = buildColumns({ mode: a.mode, workflow: a.workflow, items, board: visibleBoard, limited: a.limited, intakeId: intakeKey, status });
  return { columns: built.columns.map((c) => ({ id: c.key, label: c.label, cardIds: c.cards.map((i) => i.id) })), items };
}

export interface BoardColumnsView {
  /** Faux tant que la première lecture n'est pas faite. */
  ready: boolean;
  /** Colonnes utilisables : un tableau `fixed` ou `free` existe et le compte n'est pas en copie partielle. */
  available: boolean;
  mode: BoardMode;
  columns: VisibleColumn[];
  /** Éléments du tableau, sans les cartes archivées (pour un compte qui lit l'archive). */
  items: Item[];
  /** Le compte lit les colonnes du tableau (sinon, en étapes fixes, ce sont les colonnes de la méthode). */
  columnsRead: boolean;
  /** Le compte lit l'archive : les cartes archivées ne sont alors pas comptées. */
  readsArchive: boolean;
}

/** Colonnes visibles de la vue Kanban `view` (`null` : pas de tableau, rien n'est lu). */
export function useBoardColumnsView(ctx: ProjectContext, view: ViewDef | null): BoardColumnsView {
  const def = ctx.method.definition;
  const copy = isCopy(ctx.project);
  const readOnly = copy || ctx.project.status !== 'active';
  const info = view ? boardMode(def, view) : ({ mode: 'mixed', workflow: null } as const);
  const board = useBoardState(ctx, view?.key ?? '', info.mode, readOnly);
  const archive = useArchiveState({ projectId: ctx.project.id, viewKey: view?.key, readOnly, copy, skip: view === null || info.mode === 'mixed' });
  const typed = view ? ctx.items.filter((i) => view.typeKeys.includes(i.typeKey)) : [];
  const built = assembleColumns({
    mode: info.mode,
    workflow: info.workflow,
    items: typed,
    board: board.board,
    limited: board.limited,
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
    columnsRead: available && !board.limited,
    readsArchive: available && !archive.limited,
  };
}
