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
import type { BoardArchiveState, BoardArchivedCardRecord } from '../../../../core/contracts/api/boards';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { permissionFor, type Permission } from '../../../components/permissions';

export interface ArchiveAccess {
  /** Lecture refusée ou partielle : ni panneau, ni nombre, ni mention, ni masquage. */
  limited: boolean;
  /** Archiver et restaurer : projet actif, hors copie, droits acquis. */
  canWrite: boolean;
}

/** Lecture seule (copie partielle, projet clôturé, archivé ou supprimé) : l'archive se lit, jamais d'écriture. */
export function archiveAccess(a: { readOnly: boolean; read: Permission; archive: Permission; restore: Permission }): ArchiveAccess {
  const limited = a.read !== 'yes';
  return { limited, canWrite: !a.readOnly && !limited && a.archive === 'yes' && a.restore === 'yes' };
}

export interface ArchiveUiState extends ArchiveAccess {
  cards: BoardArchivedCardRecord[];
  /** Identifiants des cartes archivées (vide quand la lecture est limitée). */
  hidden: ReadonlySet<string>;
  ready: boolean;
  /** La lecture a échoué (la phrase est dite par le panneau). */
  failed: boolean;
  archive: (itemIds: string[]) => Promise<void>;
  restore: (cards: { itemId: string; columnId: string | null }[]) => Promise<void>;
  reload: () => void;
}

const NO_CARDS: BoardArchivedCardRecord[] = [];
const NO_HIDDEN: ReadonlySet<string> = new Set();

export function useArchiveState(a: { projectId: string; viewKey?: string | undefined; readOnly: boolean; copy: boolean; skip?: boolean }): ArchiveUiState {
  const { projectId, viewKey, copy } = a;
  const skip = copy || a.skip === true;
  const q = useQuery(
    async () => {
      if (skip) return { read: 'yes' as Permission, archive: 'no' as Permission, restore: 'no' as Permission, state: null as BoardArchiveState | null };
      const read = await permissionFor('board.getArchive', projectId);
      if (read !== 'yes') return { read, archive: 'no' as Permission, restore: 'no' as Permission, state: null as BoardArchiveState | null };
      const [archive, restore] = a.readOnly ? (['no', 'no'] as Permission[]) : await Promise.all([permissionFor('board.archiveCards', projectId), permissionFor('board.restoreCards', projectId)]);
      return { read, archive: archive!, restore: restore!, state: await call('board.getArchive', { projectId, ...(viewKey ? { viewKey } : {}) }) };
    },
    [projectId, viewKey, skip, a.readOnly],
    (notices) => notices.some((n) => n.projectId === projectId || n.entityKind.startsWith('access') || (n.entityKind === 'project' && n.entityId === projectId)),
  );
  // Un état rendu par un appel est adopté tout de suite ; une relecture plus récente le remplace.
  const [fresh, setFresh] = useState<BoardArchiveState | null>(null);
  useEffect(() => setFresh(null), [q.data]);
  const access = useMemo(() => archiveAccess({ readOnly: a.readOnly || skip, read: q.data?.read ?? 'yes', archive: q.data?.archive ?? 'no', restore: q.data?.restore ?? 'no' }), [a.readOnly, skip, q.data]);
  const cards = access.limited || skip ? NO_CARDS : (fresh ?? q.data?.state)?.cards ?? NO_CARDS;
  const hidden = useMemo(() => (cards.length === 0 ? NO_HIDDEN : new Set(cards.map((c) => c.itemId))), [cards]);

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

  return { ...access, cards, hidden, ready: skip || q.data !== undefined || q.error !== null, failed: q.error !== null && q.data === undefined, archive, restore, reload: q.reload };
}
