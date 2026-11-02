/**
 * État de l'archive des cartes (T4a, UC-16, UC-37) : lecture des cartes archivées du projet (`board.getArchive`) et des droits,
 * écriture. Même repli que la case « Terminé » : `board.getArchive` vise le projet entier, donc un compte à lecture limitée y est
 * refusé (voulu) ; l'écran lit le droit **sans trace** (`permissionFor`) avant tout appel et ne montre alors ni panneau, ni nombre,
 * ni mention. Copie partielle : aucun appel. L'archive est un repère du tableau (D-66) : rien d'ici n'est lu par un calcul du projet.
 *
 * Sans `viewKey` : toutes les cartes archivées du projet (Liste, Calendrier, Planning). Avec : celles dont le type est dans ce
 * tableau (panneau), jointes à leur colonne d'origine.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BoardArchiveState, BoardArchivedCardRecord, BoardArchivedColumnRecord } from '../../../../core/contracts/api/boards';
import { hiddenIds } from '../../../../core/domain/board-archive';
import { call, callFor } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { decisionFor, permissionFor, type Permission } from '../../../components/permissions';

export interface ArchiveAccess {
  /** Lecture refusée ou partielle : ni panneau, ni nombre, ni mention, ni masquage. */
  limited: boolean;
  /** Archiver et restaurer : projet actif, hors copie, droits acquis. */
  canWrite: boolean;
  /** T4b : archiver et restaurer une colonne (groupe « Projets ») : projet actif, hors copie, droits acquis. */
  canColumns: boolean;
  /** T4b : archiver toutes les cartes d'une colonne (et annuler : restaurer) : droits acquis. */
  canArchiveAll: boolean;
  /** T4b : déplacer toutes les cartes d'une colonne : droit acquis. */
  canMoveAll: boolean;
  /** T4b : choisir la colonne qui reçoit les cartes nouvelles (réglage du tableau, groupe « Projets ») : droit acquis. */
  canIntake: boolean;
}

/** Lecture seule (copie partielle, projet clôturé, archivé ou supprimé) : l'archive se lit, jamais d'écriture. */
export function archiveAccess(a: {
  readOnly: boolean;
  read: Permission;
  archive: Permission;
  restore: Permission;
  archiveColumn?: Permission;
  restoreColumn?: Permission;
  bulk?: Permission;
  move?: Permission;
  intake?: Permission;
}): ArchiveAccess {
  const limited = a.read !== 'yes';
  const open = !a.readOnly && !limited;
  return {
    limited,
    canWrite: open && a.archive === 'yes' && a.restore === 'yes',
    canColumns: open && a.archiveColumn === 'yes' && a.restoreColumn === 'yes',
    canArchiveAll: open && a.bulk === 'yes' && a.restore === 'yes',
    canMoveAll: open && a.move === 'yes',
    canIntake: open && a.intake === 'yes',
  };
}

export interface ArchiveUiState extends ArchiveAccess {
  cards: BoardArchivedCardRecord[];
  /** T4b : colonnes archivées du tableau (avec les cartes qui y sont rangées). */
  columns: BoardArchivedColumnRecord[];
  /** T4b : colonne choisie pour recevoir les cartes nouvelles ; `null` : aucun réglage (la première colonne non archivée). */
  intakeId: string | null;
  /** Identifiants des colonnes archivées (vide quand la lecture est limitée). */
  archivedColumns: ReadonlySet<string>;
  /** Identifiants des cartes archivées une à une (vide quand la lecture est limitée). */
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
const NO_RIGHTS = { archive: 'no' as Permission, restore: 'no' as Permission, archiveColumn: 'no' as Permission, restoreColumn: 'no' as Permission, bulk: 'no' as Permission, move: 'no' as Permission, intake: 'no' as Permission };

export function useArchiveState(a: { projectId: string; viewKey?: string | undefined; readOnly: boolean; copy: boolean; skip?: boolean }): ArchiveUiState {
  const { projectId, viewKey, copy } = a;
  const skip = copy || a.skip === true;
  const q = useQuery(
    async () => {
      if (skip) return { read: 'yes' as Permission, ...NO_RIGHTS, state: null as BoardArchiveState | null };
      const decided = await decisionFor('board.getArchive', projectId);
      const read = decided.permission;
      if (read !== 'yes') return { read, ...NO_RIGHTS, state: null as BoardArchiveState | null };
      // Droits lus sans trace (jamais un appel pour voir) : cartes, colonnes, « tout archiver » et « tout déplacer ».
      const rights = a.readOnly
        ? NO_RIGHTS
        : await (async () => {
            const [archive, restore, archiveColumn, restoreColumn, bulk, move, intake] = await Promise.all(
              ['board.archiveCards', 'board.restoreCards', 'board.archiveColumn', 'board.restoreColumn', 'board.archiveColumnCards', 'board.moveAllCards', 'board.setIntakeColumn'].map((m) => permissionFor(m, projectId)),
            );
            return { archive: archive!, restore: restore!, archiveColumn: archiveColumn!, restoreColumn: restoreColumn!, bulk: bulk!, move: move!, intake: intake! };
          })();
      return { read, ...rights, state: await callFor(decided.account, 'board.getArchive', { projectId, ...(viewKey ? { viewKey } : {}) }) };
    },
    [projectId, viewKey, skip, a.readOnly],
    (notices) => notices.some((n) => n.projectId === projectId || n.entityKind.startsWith('access') || (n.entityKind === 'project' && n.entityId === projectId)),
  );
  // Un état rendu par un appel est adopté tout de suite ; une relecture plus récente le remplace.
  const [fresh, setFresh] = useState<BoardArchiveState | null>(null);
  useEffect(() => setFresh(null), [q.data]);
  const access = useMemo(
    () =>
      archiveAccess({
        readOnly: a.readOnly || skip,
        read: q.data?.read ?? 'yes',
        archive: q.data?.archive ?? 'no',
        restore: q.data?.restore ?? 'no',
        archiveColumn: q.data?.archiveColumn ?? 'no',
        restoreColumn: q.data?.restoreColumn ?? 'no',
        bulk: q.data?.bulk ?? 'no',
        move: q.data?.move ?? 'no',
        intake: q.data?.intake ?? 'no',
      }),
    [a.readOnly, skip, q.data],
  );
  const shown = access.limited || skip ? null : (fresh ?? q.data?.state) ?? null;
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

  return { ...access, intakeId: shown?.intakeColumnId ?? null, cards, columns, archivedCards, archivedColumns, hidden, ready: skip || q.data !== undefined || q.error !== null, failed: q.error !== null && q.data === undefined, archive, restore, archiveColumn, restoreColumn, archiveColumnCards, moveAllCards, setIntake, reload: q.reload };
}
