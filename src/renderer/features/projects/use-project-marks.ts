/**
 * Favoris et récents de la page « Projets » (T9a) : lus et écrits dans le document de préférences `projects` du module
 * `ui` (`ui.getPreferences`, `ui.setPreferences` ou `ui.setStationPreferences` selon la cible que l'espace indique).
 * Aucune méthode neuve, aucune table : le document ne porte que des identifiants de projet.
 *
 * - **Lecture sans trace** : `callIfAllowed` (jamais un appel qui peut être refusé).
 * - **Écriture** : `ui.setPreferences` remplace tout le document sans contrôle de révision ; les favoris (écrits par la
 *   page des projets) et les récents (écrits par la page d'un projet) partagent ce document. Chaque écriture **relit le
 *   document juste avant** et passe par **une file unique** : deux gestes rapprochés ne se perdent pas.
 * - Un compte sans clé (équipe, aucun compte choisi) ne peut rien écrire : l'étoile est inactive avec sa raison.
 */
import { useCallback, useMemo } from 'react';
import { addFavorite, EMPTY_MARKS, removeFavorite, type ProjectMarks } from '../../../core/domain/project-marks';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed } from '../../components/permissions';

export type MarksTarget = 'workspace' | 'station';

/** Ce que la file lit juste avant d'écrire. `null` : lecture non permise. */
export interface MarksSnapshot {
  marks: ProjectMarks;
  accountKey: string | null;
  writesTo: MarksTarget | null;
}

export interface MarksIO {
  read(): Promise<MarksSnapshot | null>;
  write(marks: ProjectMarks, target: MarksTarget): Promise<void>;
}

export type UpdateStatus = 'written' | 'unchanged' | 'impossible';

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => x === b[i]);
export const sameMarks = (a: ProjectMarks, b: ProjectMarks) => sameList(a.favorites, b.favorites) && sameList(a.recent, b.recent);

/**
 * File d'écritures : chaque mise à jour relit le document, applique `mutate`, n'écrit **que si le résultat diffère**
 * (un projet déjà premier des récents ne réécrit rien), puis laisse la place à la suivante. Une mise à jour qui échoue
 * ne bloque pas les suivantes.
 */
export function createMarksQueue(io: MarksIO) {
  let tail: Promise<unknown> = Promise.resolve();
  function update(mutate: (current: ProjectMarks) => ProjectMarks): Promise<UpdateStatus> {
    const run = async (): Promise<UpdateStatus> => {
      const snap = await io.read();
      if (!snap || snap.accountKey === null || snap.writesTo === null) return 'impossible';
      const next = mutate(snap.marks);
      if (sameMarks(next, snap.marks)) return 'unchanged';
      await io.write(next, snap.writesTo);
      return 'written';
    };
    const result = tail.then(run, run);
    tail = result.catch(() => undefined);
    return result;
  }
  return { update };
}

const DOC = { format: 'project-os/ui-projects', version: 1 } as const;

/** Entrées réelles : l'API du module `ui`. */
const apiIO: MarksIO = {
  async read() {
    const prefs = await callIfAllowed('ui.getPreferences', undefined);
    if (!prefs) return null;
    const entry = prefs.entries.find((e) => e.scope === 'projects');
    const marks = entry && entry.scope === 'projects' ? { favorites: entry.data.favorites, recent: entry.data.recent } : EMPTY_MARKS;
    return { marks, accountKey: prefs.accountKey, writesTo: prefs.writesTo };
  },
  async write(marks, target) {
    const data = { ...DOC, favorites: marks.favorites, recent: marks.recent };
    if (target === 'station') await call('ui.setStationPreferences', { scope: 'projects', data });
    else await call('ui.setPreferences', { scope: 'projects', data });
  },
};

/** File unique de l'application : la page des projets et la page d'un projet écrivent par elle. */
export const projectMarksQueue = createMarksQueue(apiIO);

export interface ProjectMarksState {
  loading: boolean;
  /** Vrai si la personne peut garder des favoris (droit acquis et compte choisi). */
  canSave: boolean;
  /** Raison dite quand elle ne le peut pas. */
  cannotSaveReason: string | null;
  favorites: readonly string[];
  recent: readonly string[];
  isFavorite(id: string): boolean;
  /** Met en favori ou retire. `known` : identifiants que les listes montrent (pour libérer la place au 31e). */
  toggleFavorite(id: string, known: ReadonlySet<string>): Promise<'added' | 'removed' | 'full' | 'impossible'>;
  clearRecent(): Promise<void>;
}

export const NO_ACCOUNT_REASON = 'Choisissez votre compte pour garder des favoris.';
export const NO_RIGHT_REASON = 'Votre compte ne peut pas encore garder de favoris dans cet espace.';

export function useProjectMarks(): ProjectMarksState {
  const q = useQuery(
    () => apiIO.read(),
    [],
    (n) => n.some((x) => x.entityKind.startsWith('ui_') || x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  const snap = q.data ?? null;
  const reload = q.reload;
  const favorites = snap?.marks.favorites ?? EMPTY_MARKS.favorites;
  const recent = snap?.marks.recent ?? EMPTY_MARKS.recent;
  const canSave = !!snap && snap.accountKey !== null && snap.writesTo !== null;
  const cannotSaveReason = !q.data && q.loading ? null : !snap ? NO_RIGHT_REASON : snap.accountKey === null ? NO_ACCOUNT_REASON : null;

  const toggleFavorite = useCallback(
    async (id: string, known: ReadonlySet<string>) => {
      let outcome: 'added' | 'removed' | 'full' = 'added';
      const status = await projectMarksQueue.update((cur) => {
        if (cur.favorites.includes(id)) {
          outcome = 'removed';
          return removeFavorite(cur, id);
        }
        const r = addFavorite(cur, id, known);
        outcome = r.ok ? 'added' : 'full';
        return r.marks;
      });
      reload();
      return status === 'impossible' ? ('impossible' as const) : outcome;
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
