/**
 * Recherches enregistrées (D-600), gardées dans les préférences de la personne (`ui.setPreferences`, portée `searches`). Chaque écriture relit la
 * liste juste avant et passe par une file unique : deux gestes rapprochés ne se perdent pas.
 */
import { useCallback } from 'react';
import { putSearch, removeSearch, type SavedSearch, type SaveCheck } from '../../../core/domain/saved-searches';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { neverChanges } from '../../api/refresh';

async function read(): Promise<SavedSearch[]> {
  const prefs = await call('ui.getPreferences', undefined);
  const entry = prefs.entries.find((e) => e.scope === 'searches');
  return entry && entry.scope === 'searches' ? entry.data.searches : [];
}
const write = (searches: SavedSearch[]) => call('ui.setPreferences', { scope: 'searches', data: { format: 'project-os/ui-searches', version: 1, searches } });

let tail: Promise<unknown> = Promise.resolve();
function change(next: (current: SavedSearch[]) => SaveCheck): Promise<SaveCheck> {
  const run = async () => {
    const result = next(await read());
    if (result.ok) await write(result.list);
    return result;
  };
  const done = tail.then(run, run);
  tail = done.catch(() => undefined);
  return done;
}

export interface SavedSearchesState {
  list: readonly SavedSearch[];
  /** Vrai quand la liste a été lue : sans lecture, enregistrer pourrait effacer ce qui existe. */
  ready: boolean;
  failed: boolean;
  /** Rend la raison d'un refus (nom déjà pris…), ou `null` une fois écrit. */
  put(search: SavedSearch): Promise<string | null>;
  remove(id: string): Promise<void>;
}

export function useSavedSearches(): SavedSearchesState {
  const q = useQuery(read, [], neverChanges);
  const reload = q.reload;
  const put = useCallback(
    async (search: SavedSearch) => {
      const r = await change((cur) => putSearch(cur, search));
      reload();
      return r.ok ? null : r.message;
    },
    [reload],
  );
  const remove = useCallback(
    async (id: string) => {
      await change((cur) => ({ ok: true, list: removeSearch(cur, id) }));
      reload();
    },
    [reload],
  );
  return { list: q.data ?? [], ready: !!q.data, failed: q.failed && !q.data, put, remove };
}
