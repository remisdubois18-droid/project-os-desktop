/** Événements de l'historique lus ensemble (`entityIds`, D-666) et page par page (`beforeSeq`) : la borne par défaut de l'historique (200) ne coupe rien. */
import type { HistoryEvent } from '../../core/contracts/entities';
import { call } from './client';

/** Borne d'une page de l'historique (le contrat accepte au plus 1000). */
export const HISTORY_PAGE = 1000;

/** Éléments demandés en une lecture (borne du contrat). */
const ITEMS_PER_READ = 5000;

/** `kind` à `project` : l'historique du projet lui-même (dates de ses étapes), son seul identifiant. */
export async function loadEvents(projectId: string, kind: 'item' | 'project', ids: readonly string[]): Promise<HistoryEvent[]> {
  const out: HistoryEvent[] = [];
  for (let from = 0; from < ids.length; from += ITEMS_PER_READ) {
    const entityIds = ids.slice(from, from + ITEMS_PER_READ);
    let beforeSeq: number | undefined;
    for (;;) {
      const page = await call('history.list', { projectId, entityIds, kinds: [kind], limit: HISTORY_PAGE, ...(beforeSeq !== undefined ? { beforeSeq } : {}) });
      out.push(...page);
      if (page.length < HISTORY_PAGE) break;
      beforeSeq = page.at(-1)!.seq;
    }
  }
  return out;
}
