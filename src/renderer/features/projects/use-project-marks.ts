/**
 * Favoris et récents de la page « Projets » (T9a), gardés dans le document de préférences `projects` du module `ui`. Les favoris et
 * les récents partagent ce document : chaque écriture le relit juste avant et passe par une file unique, aucun geste ne se perd.
 */
import { useCallback, useMemo } from 'react';
import { addFavorite, createMarksQueue, EMPTY_MARKS, removeFavorite, type MarksIO } from '../../../core/domain/project-marks';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';

const DOC = { format: 'project-os/ui-projects', version: 1 } as const;

/** Entrées réelles : l'API du module `ui`. */
const apiIO: MarksIO = {
  async read() {
    const prefs = await call('ui.getPreferences', undefined);
    const entry = prefs.entries.find((e) => e.scope === 'projects');
    return entry && entry.scope === 'projects' ? { favorites: entry.data.favorites, recent: entry.data.recent } : EMPTY_MARKS;
  },
  async write(marks) {
    await call('ui.setPreferences', { scope: 'projects', data: { ...DOC, favorites: marks.favorites, recent: marks.recent } });
  },
};

/** File unique de l'application : la page des projets et la page d'un projet écrivent par elle. */
export const projectMarksQueue = createMarksQueue(apiIO);

export interface ProjectMarksState {
  loading: boolean;
  /** Vrai quand les favoris ont été lus. */
  canSave: boolean;
  /** Raison dite quand elle ne le peut pas. */
  cannotSaveReason: string | null;
  favorites: readonly string[];
  recent: readonly string[];
  isFavorite(id: string): boolean;
  /** Met en favori ou retire. `known` : identifiants que les listes montrent (pour libérer la place au 31e). */
  toggleFavorite(id: string, known: ReadonlySet<string>): Promise<'added' | 'removed' | 'full'>;
  clearRecent(): Promise<void>;
}

export const MARKS_UNREAD_REASON = 'Vos favoris n’ont pas pu être lus : ils ne peuvent pas être modifiés pour le moment.';

export function useProjectMarks(): ProjectMarksState {
  const q = useQuery(
    () => apiIO.read(),
    [],
    (n) => n.some((x) => x.entityKind.startsWith('ui_') || x.entityKind === 'workspace'),
  );
  const snap = q.data ?? null;
  const reload = q.reload;
  const favorites = snap?.favorites ?? EMPTY_MARKS.favorites;
  const recent = snap?.recent ?? EMPTY_MARKS.recent;
  const canSave = !!snap;
  const cannotSaveReason = snap || q.loading ? null : MARKS_UNREAD_REASON;

  const toggleFavorite = useCallback(
    async (id: string, known: ReadonlySet<string>) => {
      let outcome: 'added' | 'removed' | 'full' = 'added';
      await projectMarksQueue.update((cur) => {
        if (cur.favorites.includes(id)) {
          outcome = 'removed';
          return removeFavorite(cur, id);
        }
        const r = addFavorite(cur, id, known);
        outcome = r.ok ? 'added' : 'full';
        return r.marks;
      });
      reload();
      return outcome;
    },
    [reload],
  );
  const clearRecent = useCallback(async () => {
    await projectMarksQueue.update((cur) => (cur.recent.length === 0 ? cur : { ...cur, recent: [] }));
    reload();
  }, [reload]);

  return useMemo(
    () => ({
      loading: q.loading && !q.data,
      canSave,
      cannotSaveReason,
      favorites,
      recent,
      isFavorite: (id: string) => favorites.includes(id),
      toggleFavorite,
      clearRecent,
    }),
    [q.loading, q.data, canSave, cannotSaveReason, favorites, recent, toggleFavorite, clearRecent],
  );
}
