/**
 * Récents (T9a) : un projet compte comme « ouvert » quand sa page s'affiche, une seule fois par ouverture. L'écriture n'a
 * lieu **que si l'ordre change** (un projet déjà premier ne réécrit rien) et jamais quand l'enregistrement est impossible
 * (favoris et récents non lus). Rien n'est écrit dans le projet ni dans son Journal ; les récents ne changent aucun nombre.
 */
import { useEffect } from 'react';
import { touchRecent } from '../../../core/domain/project-marks';
import { projectMarksQueue } from './use-project-marks';

/** `opened` : la page a lu le projet (il existe, n'est pas supprimé). */
export function useRecordRecent(projectId: string, opened: boolean): void {
  useEffect(() => {
    if (!opened) return;
    void projectMarksQueue.update((cur) => {
      const recent = touchRecent(cur.recent, projectId);
      return recent === cur.recent ? cur : { ...cur, recent };
    }).catch(() => undefined); // une préférence qui ne s'écrit pas ne gêne jamais l'ouverture du projet
  }, [projectId, opened]);
}
