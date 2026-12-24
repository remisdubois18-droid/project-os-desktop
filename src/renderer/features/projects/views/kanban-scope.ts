/** Ce que les gestes du tableau Kanban lisent d'un rendu (RCI-10) : mêmes colonnes, mêmes cartes et mêmes droits pour tous. */
import type { BoardState } from '../../../../core/contracts/api/boards';
import type { Item } from '../../../../core/contracts/entities';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import type { StatusLayout } from '../../../../core/domain/board-status';
import type { useToast } from '../../../components/toast';
import type { ArchiveUiState } from './use-archive-state';
import type { BoardUiState, ViewColumn } from './use-board-state';

/** Colonne du tableau avec les cartes terminées du tableau (elles ne comptent pas dans la limite, D3). */
export type DoneColumn = ViewColumn & { done: ReadonlySet<string> };
/** `shown` : les cartes que le filtre garde, toutes tranches comprises. */
export type ShownColumn = DoneColumn & { shown: Item[] };

export interface BoardScope {
  projectId: string;
  view: ViewDef;
  def: MethodDefinition;
  /** Éléments du projet ; `items` : ceux du tableau, sans les cartes archivées. */
  allItems: Item[];
  /** Appartenance d'une carte au tableau (type, et étiquette d'un tableau ajouté). */
  inBoard: (card: Item) => boolean;
  items: Item[];
  board: BoardUiState;
  /** Le tableau sans ses colonnes archivées. */
  visibleBoard: BoardState | null;
  /** Colonnes visibles, dans leur ordre. */
  visibleIds: readonly string[];
  archive: ArchiveUiState;
  statusLayout: StatusLayout | null;
  columns: DoneColumn[];
  shownColumns: ShownColumn[];
  doneIds: ReadonlySet<string>;
  intakeKey: string | null;
  /** Lecture seule ou repli : rien ne se range. */
  moveLocked: boolean;
  toast: ReturnType<typeof useToast>;
  /** Annonce du lecteur d'écran. */
  setLive: (text: string) => void;
}
