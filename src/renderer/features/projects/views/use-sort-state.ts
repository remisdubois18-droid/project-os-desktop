/**
 * État d'écran du tri d'une colonne (T6b, UC-16, UC-37) : fenêtre ouverte, message « Annuler » et lecture fraîche de la colonne avant
 * d'envoyer. Tout est rangé avec le tableau où il est né : un état du tableau précédent n'est jamais lu (leçon 6 : une instance d'écran
 * est réutilisée d'un tableau à l'autre). Le droit de trier est lu **sans trace** (`permissionFor`, jamais un appel pour voir).
 */
import { useState } from 'react';
import type { MethodDefinition } from '../../../../core/contracts/method';
import { compareFreeColumns } from '../../../../core/domain/board';
import { intakeColumnId } from '../../../../core/domain/board-archive';
import { findType, roleDate } from '../../../../core/domain/method-model';
import type { SortCard, SortCriterion } from '../../../../core/domain/board-sort';
import { wholeProjectReadable } from '../../../../core/finance/earned-value';
import { accountOfStatus, call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { capabilitiesFor, permissionFor } from '../../../components/permissions';

/**
 * **Aide commune des écrans : « le compte lit chaque élément du projet »** (EQUIPE-DROITS, relance 1 de l'étape 1b, décision (f) de la
 * coordination, D-274 ; CH-12 : aucune autre aide). Depuis 1b, une liste ne rend que ce que le compte lit : un écran qui compte, copie,
 * trie ou applique un geste à « toutes » les cartes ne le fait comme pour tout le projet que si cette aide répond oui.
 * Lu **sans trace** dans l'aperçu des droits (`access.status`, puis `access.myPermissions` du projet par `capabilitiesFor`, D-235) et jugé
 * par le prédicat unique du noyau, `wholeProjectReadable` (décisions entières sur `items.list` **et** `items.get`), le même que la valeur
 * acquise. Hors équipe : oui. Une copie reçue ne porte qu'une partie des éléments : non.
 * Rangée ici faute d'un fichier propre attribué (demande 1b-R1-D2) ; `analyses/data.ts` (`readsAllItems`) la réemploie.
 */
export async function readsEachItem(project: { id: string; copy?: true | undefined }): Promise<boolean> {
  if (project.copy) return false;
  const status = await call('access.status');
  if (!status.team) return true;
  const capabilities = await capabilitiesFor(accountOfStatus(status), project.id);
  return wholeProjectReadable({ account: true, capabilities });
}

/**
 * La même, pour un écran : `null` tant que la lecture n'est pas faite (l'écran ne dit alors aucun nombre comme complet et n'offre aucun
 * geste sur « tout ») ; une lecture en échec vaut non (au plus prudent). Relue quand les comptes ou les droits changent.
 */
export function useReadsEachItem(project: { id: string; copy?: true | undefined }): boolean | null {
  const q = useQuery(
    () => readsEachItem({ id: project.id, copy: project.copy }),
    [project.id, project.copy === true],
    (notices) => notices.some((n) => n.entityKind.startsWith('access') || n.entityKind === 'workspace'),
  );
  if (q.error) return false;
  return q.data ?? null;
}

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
  return items
    .filter((i) => typeKeys.includes(i.typeKey) && !i.deletedAt && !archivedCards.has(i.id))
    .filter((i) => {
      const at = placed.get(i.id);
      return (at !== undefined && known.has(at) ? at : intake) === columnId;
    })
    .map((i) => ({ id: i.id, ref: i.ref, typeKey: i.typeKey, title: i.title, rank: i.rank, createdAt: i.createdAt, due: roleDate(findType(def, i.typeKey), i.fields, 'due', 'date') }));
}
