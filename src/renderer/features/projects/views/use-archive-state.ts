/**
 * État de l'archive des cartes (T4a, UC-16, UC-37) : lecture des cartes archivées du projet (`board.getArchive`) et écriture
 * (jamais en lecture seule). Copie partielle : aucun appel. L'archive est un repère du tableau (D-66) : rien d'ici n'est lu par un calcul du projet.
 *
 * Sans `viewKey` : toutes les cartes archivées du projet (Liste, Calendrier, Planning). Avec : celles dont le type est dans ce
 * tableau (panneau), jointes à leur colonne d'origine.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BoardArchiveState, BoardArchivedCardRecord, BoardArchivedColumnRecord } from '../../../../core/contracts/api/boards';
import { hiddenIds } from '../../../../core/domain/board-archive';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';

export interface ArchiveUiState {
  /** Archiver, restaurer, déplacer et choisir la colonne d'accueil : projet modifiable, hors copie, archive lue. */
  canWrite: boolean;
  cards: BoardArchivedCardRecord[];
  /** T4b : colonnes archivées du tableau (avec les cartes qui y sont rangées). */
  columns: BoardArchivedColumnRecord[];
  /** T4b : colonne choisie pour recevoir les cartes nouvelles ; `null` : aucun réglage (la première colonne non archivée). */
  intakeId: string | null;
  /** Identifiants des colonnes archivées (vide tant que l'archive n'est pas lue). */
  archivedColumns: ReadonlySet<string>;
  /** Identifiants des cartes archivées une à une (vide tant que l'archive n'est pas lue). */
  archivedCards: ReadonlySet<string>;
  /** Identifiants des cartes masquées : archivées une à une ou rangées dans une colonne archivée (une seule définition, `hiddenIds`). */
  hidden: ReadonlySet<string>;
  ready: boolean;
  /** La lecture a échoué (la phrase est dite par le panneau). */
  failed: boolean;
  archive: (itemIds: string[]) => Promise<void>;
  restore: (cards: { itemId: string; columnId: string | null }[]) => Promise<void>;
  archiveColumn: (id: string) => Promise<void>;
  restoreColumn: (id: string) => Promise<void>;
  archiveColumnCards: (columnId: string, itemIds: string[]) => Promise<void>;
  moveAllCards: (fromId: string, toId: string, cards: { itemId: string; rank: string }[]) => Promise<void>;
  setIntake: (columnId: string, previousId: string | null, cardIds: string[]) => Promise<void>;
  reload: () => void;
}

const NO_CARDS: BoardArchivedCardRecord[] = [];
const NO_COLUMNS: BoardArchivedColumnRecord[] = [];
const NO_HIDDEN: ReadonlySet<string> = new Set();

export function useArchiveState(a: { projectId: string; viewKey?: string | undefined; readOnly: boolean; copy: boolean; skip?: boolean }): ArchiveUiState {
  const { projectId, viewKey, copy } = a;
  const skip = copy || a.skip === true;
  const q = useQuery(
    async (): Promise<BoardArchiveState | null> => (skip ? null : await call('board.getArchive', { projectId, ...(viewKey ? { viewKey } : {}) })),
    [projectId, viewKey, skip],
    (notices) => notices.some((n) => n.projectId === projectId || (n.entityKind === 'project' && n.entityId === projectId)),
  );
  // Un état rendu par un appel est adopté tout de suite ; une relecture plus récente le remplace.
  const [fresh, setFresh] = useState<BoardArchiveState | null>(null);
  useEffect(() => setFresh(null), [q.data]);
  const shown = skip ? null : (fresh ?? q.data ?? null);
  const cards = shown?.cards ?? NO_CARDS;
  const columns = shown?.columns ?? NO_COLUMNS;
  const archivedCards = useMemo(() => (cards.length === 0 ? NO_HIDDEN : new Set(cards.map((c) => c.itemId))), [cards]);
  const archivedColumns = useMemo(() => (columns.length === 0 ? NO_HIDDEN : new Set(columns.map((c) => c.columnId))), [columns]);
  const hidden = useMemo(() => (cards.length === 0 && columns.length === 0 ? NO_HIDDEN : hiddenIds(cards, columns)), [cards, columns]);

  const archive = useCallback(
    async (itemIds: string[]) => {
      if (!viewKey) throw new Error('Archiver se fait depuis un tableau.');
      setFresh(await call('board.archiveCards', { projectId, viewKey, itemIds }));
    },
    [projectId, viewKey],
  );
  const restore = useCallback(
    async (rows: { itemId: string; columnId: string | null }[]) => {
      if (!viewKey) throw new Error('Restaurer se fait depuis un tableau.');
      setFresh(await call('board.restoreCards', { projectId, viewKey, cards: rows }));
    },
    [projectId, viewKey],
  );

  const archiveColumn = useCallback(
    async (id: string) => {
      if (!viewKey) throw new Error('Archiver une colonne se fait depuis un tableau.');
      setFresh(await call('board.archiveColumn', { projectId, viewKey, id }));
    },
    [projectId, viewKey],
  );
  const restoreColumn = useCallback(
    async (id: string) => {
      if (!viewKey) throw new Error('Restaurer une colonne se fait depuis un tableau.');
      setFresh(await call('board.restoreColumn', { projectId, viewKey, id }));
    },
    [projectId, viewKey],
  );
  const archiveColumnCards = useCallback(
    async (columnId: string, itemIds: string[]) => {
      if (!viewKey) throw new Error('Archiver se fait depuis un tableau.');
      setFresh(await call('board.archiveColumnCards', { projectId, viewKey, columnId, itemIds }));
    },
    [projectId, viewKey],
  );
  const moveAllCards = useCallback(
    async (fromId: string, toId: string, rows: { itemId: string; rank: string }[]) => {
      if (!viewKey) throw new Error('Déplacer se fait depuis un tableau.');
      setFresh(await call('board.moveAllCards', { projectId, viewKey, fromId, toId, cards: rows }));
    },
    [projectId, viewKey],
  );

  const setIntake = useCallback(
    async (columnId: string, previousId: string | null, cardIds: string[]) => {
      if (!viewKey) throw new Error('Choisir la colonne des cartes nouvelles se fait depuis un tableau.');
      setFresh(await call('board.setIntakeColumn', { projectId, viewKey, columnId, previousId, cardIds }));
    },
    [projectId, viewKey],
  );

  return { canWrite: !a.readOnly && !skip && q.data !== undefined, intakeId: shown?.intakeColumnId ?? null, cards, columns, archivedCards, archivedColumns, hidden, ready: skip || q.data !== undefined || q.error !== null, failed: q.error !== null && q.data === undefined, archive, restore, archiveColumn, restoreColumn, archiveColumnCards, moveAllCards, setIntake, reload: q.reload };
}
