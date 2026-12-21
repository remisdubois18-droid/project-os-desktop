/**
 * R3 (D-481) : une réunion qui se répète « jusqu'à la fermeture du projet » (série sans fin) se complète **toute seule**, sans rien
 * demander : à l'ouverture de l'application (tous les projets de l'espace) et à l'ouverture d'un projet, en plus de l'ouverture de
 * l'espace des réunions. La partie locale crée les séances par tranches, au moins jusqu'à la date de fin prévue du projet, et rien
 * pour un projet clôturé, archivé ou supprimé. Geste discret : une erreur n'interrompt pas l'ouverture (l'espace des réunions la
 * dit, lui, quand on l'ouvre).
 */
import { toIsoDate } from '../../../core/domain/dates';
import { call } from '../../api/client';

/** Complète les séries sans fin du projet (ou de tout l'espace) ; rend le nombre de séances créées, 0 en cas d'échec. */
export async function extendEndlessSeries(projectId?: string): Promise<number> {
  try {
    const r = await call('meetings.extendSeries', { ...(projectId ? { projectId } : {}), from: toIsoDate(new Date()) });
    return r.added;
  } catch {
    return 0;
  }
}
