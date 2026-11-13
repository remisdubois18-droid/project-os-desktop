/**
 * g46 (intégration des audits, Demande D-1 d'AUD-3) — une erreur au chargement de « Voir la suite » ne vide plus la
 * liste déjà affichée : les résultats restent, l'erreur est dite, et « Voir la suite » se relance.
 */
import { describe, expect, it, vi } from 'vitest';
import type { SearchHit, SearchResult } from '../../src/core/contracts/api/search';
import { SearchController, type SearchDeps } from '../../src/renderer/features/search/use-search';
import { SEARCH_ERROR } from '../../src/renderer/features/search/search-messages';

const hit = (id: string): SearchHit => ({ kind: 'card', id, projectId: 'P', itemId: id, projectName: 'Projet', title: id, ref: '', typeLabel: '', state: null, snippet: '', snippetField: null });
const page = (ids: string[], extra: Partial<SearchResult> = {}): SearchResult => ({ hits: ids.map(hit), total: 3, more: false, capped: false, ...extra });
const flush = () => new Promise((r) => setTimeout(r, 0));

function controller(search: SearchDeps['search']) {
  const deps: SearchDeps = { search, accountChosen: async () => true, setTimer: () => 0, clearTimer: () => undefined };
  return new SearchController(deps, () => undefined);
}

describe('g46 — « Voir la suite » en erreur', () => {
  it('garde les résultats affichés, dit l’erreur, et la suite se relance', async () => {
    let fail = true;
    const search = vi.fn(async (p: { offset: number }) => {
      if (p.offset === 0) return page(['a', 'b'], { more: true });
      if (fail) throw new Error('SQLITE_BUSY');
      return page(['c']);
    });
    const c = controller(search);
    c.setQuery('ab');
    c.submit();
    await flush();
    expect(c.state.hits.map((h) => h.id)).toEqual(['a', 'b']);
    c.loadMore();
    await flush();
    expect(c.state.hits.map((h) => h.id)).toEqual(['a', 'b']);
    expect(c.state.message).toBe(SEARCH_ERROR);
    expect(c.state.more).toBe(true);
    fail = false;
    c.loadMore();
    await flush();
    expect(search).toHaveBeenCalledTimes(3);
    expect(c.state.hits.map((h) => h.id)).toEqual(['a', 'b', 'c']);
    expect(c.state).toMatchObject({ status: 'ready', message: '', more: false });
  });

  it('une erreur de la première page vide toujours la liste (comportement inchangé)', async () => {
    const c = controller(async () => {
      throw new Error('x');
    });
    c.setQuery('ab');
    c.submit();
    await flush();
    expect(c.state).toMatchObject({ status: 'error', hits: [], message: SEARCH_ERROR });
  });
});
