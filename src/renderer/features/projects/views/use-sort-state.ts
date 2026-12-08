/**
 * État d'écran du tri d'une colonne (T6b, UC-16, UC-37) : fenêtre ouverte, message « Annuler » et lecture fraîche de la colonne avant
 * d'envoyer. Tout est rangé avec le tableau où il est né : un état du tableau précédent n'est jamais lu (leçon 6 : une instance d'écran
 * est réutilisée d'un tableau à l'autre). Le droit de trier est lu **sans trace** (`permissionFor`, jamais un appel pour voir).
 */
import { useState } from 'react';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { compareFreeColumns } from '../../../../core/domain/board';
import { intakeColumnId } from '../../../../core/domain/board-archive';
import { effectivePlacement } from '../../../../core/domain/board-status';
import { findType, roleDate } from '../../../../core/domain/method-model';
import type { SortCard, SortCriterion } from '../../../../core/domain/board-sort';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { permissionFor } from '../../../components/permissions';
import { readsEachItem } from '../reads-each-item';
import { layoutFromBoard } from './use-status-follow';

/** Phrase d'un tableau dont le compte ne lit pas chaque carte (décision (f)) : ce qui n'est pas proposé, et pourquoi. */
export const BOARD_PARTIAL_READ =
  'Votre compte ne lit pas chaque élément de ce projet : le tri d’une colonne, les boutons de colonne, la copie du tableau et son enregistrement comme modèle ne sont pas proposés (ils ne porteraient que sur les cartes que vous lisez).';

/**
 * Droits de trier (`board.sortColumn`) et de copier une colonne (`board.copyColumn`), lus sans trace ; relus quand les comptes ou les droits changent.
 * Décision (f) : le tri n'est offert qu'à un compte qui lit chaque élément (`readsEachItem`) — trier les seules cartes lues changerait le rang
 * des autres sans les voir ; `partial` dit que c'est la seule raison (l'écran affiche alors `BOARD_PARTIAL_READ`).
 */
export function useSortRights(projectId: string, skip: boolean): { sort: boolean; copy: boolean; partial: boolean } {
  const q = useQuery(
    async (): Promise<{ sort: boolean; copy: boolean; partial: boolean }> => {
      if (skip) return { sort: false, copy: false, partial: false };
      const [sort, copy] = await Promise.all(['board.sortColumn', 'board.copyColumn'].map((m) => permissionFor(m, projectId)));
      const full = await readsEachItem({ id: projectId });
      return { sort: sort === 'yes' && full, copy: copy === 'yes', partial: !full };
    },
    [projectId, skip],
    (notices) => notices.some((n) => n.entityKind.startsWith('access')),
  );
  return q.data ?? { sort: false, copy: false, partial: false };
}

export interface SortUndo {
  columnId: string;
  label: string;
  criterion: SortCriterion;
  /** Ordre d'avant et rangs d'avant (`''` : sans rang), dans l'ordre d'affichage d'avant. */
  before: { itemId: string; rank: string }[];
}

interface Raw {
  viewKey: string;
  columnId: string | null;
  /** Colonne dont la fenêtre « Copier la colonne » est ouverte. */
  copyId: string | null;
  undo: SortUndo | null;
}

export interface SortState {
  /** Colonne dont la fenêtre « Trier » est ouverte. */
  columnId: string | null;
  copyId: string | null;
  undo: SortUndo | null;
  openFor(columnId: string): void;
  close(): void;
  openCopy(columnId: string): void;
  closeCopy(): void;
  setUndo(undo: SortUndo | null): void;
  reset(): void;
}

export function useSortState(viewKey: string): SortState {
  const [state, setState] = useState<Raw>({ viewKey, columnId: null, copyId: null, undo: null });
  const current: Raw = state.viewKey === viewKey ? state : { viewKey, columnId: null, copyId: null, undo: null };
  // Mises à jour fonctionnelles : deux changements dans le même geste (message « Annuler » puis fermeture de la fenêtre) ne s'écrasent pas.
  const patch = (change: Partial<Pick<Raw, 'columnId' | 'copyId' | 'undo'>>) =>
    setState((prev) => ({ ...(prev.viewKey === viewKey ? prev : { viewKey, columnId: null, copyId: null, undo: null }), viewKey, ...change }));
  return {
    columnId: current.columnId,
    copyId: current.copyId,
    undo: current.undo,
    openFor: (columnId) => patch({ columnId }),
    close: () => patch({ columnId: null }),
    openCopy: (columnId) => patch({ copyId: columnId }),
    closeCopy: () => patch({ copyId: null }),
    setUndo: (undo) => patch({ undo }),
    reset: () => setState({ viewKey, columnId: null, copyId: null, undo: null }),
  };
}

/**
 * Cartes que le tableau affiche dans la colonne, lues de nouveau (tableau, archive, cartes) : types de la vue, ni supprimées ni archivées,
 * rangées ici ou — sans rangement — dans la colonne des cartes nouvelles. Le filtre n'y est pour rien (toutes les cartes de la colonne).
 * l3-6 (D-293) : quand le projet suit les statuts, la colonne affichée est celle de la règle unique (`effectivePlacement`), la même que
 * les contrôles du service ; en « Non », les rangements lus, comme avant.
 */
export interface ArchiveView {
  archivedColumns: ReadonlySet<string>;
  archivedCards: ReadonlySet<string>;
  intakeId: string | null;
}

export async function readColumn(projectId: string, viewKey: string, columnId: string, def: MethodDefinition, typeKeys: readonly string[], archive: ArchiveView): Promise<SortCard[]> {
  const [board, items] = await Promise.all([call('board.get', { projectId, viewKey }), call('items.list', { projectId })]);
  const archivedColumns = archive.archivedColumns;
  const archivedCards = archive.archivedCards;
  const columns = [...board.columns].sort(compareFreeColumns);
  const known = new Set(columns.map((c) => c.id));
  const intake = intakeColumnId(columns, archivedColumns, archive.intakeId);
  const placed = new Map(board.placements.map((p) => [p.itemId, p.columnId]));
  const layout = layoutFromBoard(board, archivedColumns);
  return items
    .filter((i) => typeKeys.includes(i.typeKey) && !i.deletedAt && !archivedCards.has(i.id))
    .filter((i) => {
      const at = layout?.follows ? effectivePlacement({ ...layout, raw: placed.get(i.id), state: i.state }) : placed.get(i.id);
      return (at !== undefined && known.has(at) ? at : intake) === columnId;
    })
    .map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, rank: i.rank, createdAt: i.createdAt, due: roleDate(findType(def, i.typeKey), i.fields, 'due', 'date') }));
}
