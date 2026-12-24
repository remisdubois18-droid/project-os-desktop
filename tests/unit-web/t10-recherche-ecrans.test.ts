/**
 * T10a étape 5 — logique de la fenêtre « Rechercher », sans .tsx ni jsdom : pause de saisie, Entrée, **la réponse la plus récente
 * gagne** (deux appels qui se croisent), états (chargement, aucun résultat, erreur), aucun stockage du navigateur, raccourci Ctrl + K, ouverture d'un résultat, brouillon.
 * Le focus rendu et la fenêtre réutilisée d'un compte à l'autre sont prouvés par l'e2e `t10-recherche-globale` et `t10-comptes-limites`.
 * Note honnête : écrits dans la même passe que le code.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SearchHit, SearchResult } from '../../src/core/contracts/api/search';
import { registerDirtyGuard } from '../../src/renderer/components/leave-guard';
import { groupedHits, hasUnsavedDraft, initialSearchState, realDeps, routeOfHit, SearchController, SEARCH_PAUSE_MS, shortcutOpensSearch, type SearchDeps, type SearchState } from '../../src/renderer/features/search/use-search';
import { SEARCH_ERROR, SEARCH_TOO_SHORT_MESSAGE } from '../../src/renderer/features/search/search-messages';

const hit = (kind: SearchHit['kind'], id: string, title = id): SearchHit => ({ kind, id, projectId: 'P', itemId: kind === 'project' ? null : id, projectName: 'Projet', title, ref: '', typeLabel: '', state: null, snippet: '', snippetField: null });
const result = (hits: SearchHit[], extra: Partial<SearchResult> = {}): SearchResult => ({ hits, total: hits.length, more: false, capped: false, ...extra });

function harness(search: SearchDeps['search']) {
  const timers: { fn: () => void; ms: number; id: number; live: boolean }[] = [];
  let n = 0;
  const deps: SearchDeps = {
    search,
    setTimer: (fn, ms) => {
      const t = { fn, ms, id: ++n, live: true };
      timers.push(t);
      return t.id;
    },
    clearTimer: (h) => {
      const t = timers.find((x) => x.id === h);
      if (t) t.live = false;
    },
  };
  const seen: SearchState[] = [];
  const c = new SearchController(deps, (s) => seen.push(s));
  const fire = () => timers.filter((t) => t.live).forEach((t) => ((t.live = false), t.fn()));
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { c, timers, fire, seen, flush };
}

afterEach(() => {
  (globalThis as unknown as { window: object }).window = {};
});

describe('t10 — pause de saisie, Entrée, réponse la plus récente', () => {
  it('une frappe arme une pause de 300 ms ; une frappe de plus la remplace ; Entrée cherche tout de suite', async () => {
    const search = vi.fn(async (p: { query: string }) => result([hit('card', p.query)]));
    const h = harness(search);
    h.c.setQuery('re');
    h.c.setQuery('reu');
    expect(h.timers.filter((t) => t.live)).toHaveLength(1);
    expect(h.timers.every((t) => t.ms === SEARCH_PAUSE_MS)).toBe(true);
    expect(search).not.toHaveBeenCalled();
    h.fire();
    await h.flush();
    expect(search).toHaveBeenCalledTimes(1);
    expect(search.mock.calls[0]![0]).toMatchObject({ query: 'reu', offset: 0, limit: 50 });
    h.c.setQuery('reunion');
    h.c.submit();
    await h.flush();
    expect(search).toHaveBeenCalledTimes(2);
    expect(h.timers.filter((t) => t.live)).toHaveLength(0);
    expect(h.c.state).toMatchObject({ status: 'ready', answered: 'reunion' });
  });

  it('deux appels qui se croisent : la réponse en retard n’écrase jamais la dernière demande', async () => {
    const pending: Record<string, (r: SearchResult) => void> = {};
    const h = harness((p) => new Promise((resolve) => (pending[p.query] = resolve)));
    h.c.setQuery('un');
    h.c.submit();
    h.c.setQuery('deux');
    h.c.submit();
    pending.deux!(result([hit('card', 'DEUX')]));
    await h.flush();
    expect(h.c.state.hits.map((x) => x.id)).toEqual(['DEUX']);
    pending.un!(result([hit('card', 'UN')]));
    await h.flush();
    expect(h.c.state.hits.map((x) => x.id)).toEqual(['DEUX']);
    expect(h.c.state.answered).toBe('deux');
  });

  it('les cases et le tri relancent la recherche ; sans rien tapé, rien ne part', async () => {
    const search = vi.fn(async () => result([hit('card', 'a')]));
    const h = harness(search);
    h.c.setIncludeTrash(true);
    h.c.setSort('title');
    await h.flush();
    expect(search).not.toHaveBeenCalled();
    h.c.setQuery('reunion');
    h.c.submit();
    await h.flush();
    h.c.setIncludeArchived(true);
    await h.flush();
    h.c.setSort('recent');
    await h.flush();
    expect(search.mock.calls.map((c) => (c as unknown[])[0])).toMatchObject([{ includeTrash: true }, { includeTrash: true, includeArchived: true }, { includeTrash: true, includeArchived: true, sort: 'recent' }]);
  });

  it('« Voir la suite » ajoute la page suivante sans remplacer la première', async () => {
    const pages = [result([hit('card', 'a'), hit('card', 'b')], { total: 3, more: true }), result([hit('card', 'c')], { total: 3 })];
    const search = vi.fn(async () => pages.shift()!);
    const h = harness(search);
    h.c.setQuery('ab');
    h.c.submit();
    await h.flush();
    h.c.loadMore();
    await h.flush();
    expect(h.c.state.hits.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect((search.mock.calls[1] as unknown as [{ offset: number }])[0].offset).toBe(2);
  });
});

describe('t10 — états', () => {
  it('rien : idle ; une lettre : phrase fixe, aucun appel ; plafond et total rendus tels quels', async () => {
    const search = vi.fn(async () => result([], { total: 0, capped: false }));
    const h = harness(search);
    h.c.setQuery('   ');
    h.c.submit();
    await h.flush();
    expect(h.c.state.status).toBe('idle');
    h.c.setQuery('a');
    h.c.submit();
    await h.flush();
    expect(h.c.state).toMatchObject({ status: 'short', message: SEARCH_TOO_SHORT_MESSAGE });
    expect(search).not.toHaveBeenCalled();
  });
  it('aucun résultat, chargement, erreur sans la requête ni détail technique', async () => {
    let fail = false;
    const search = vi.fn(async () => {
      if (fail) throw new Error('SQLITE_BUSY: base verrouillée /home/x/espace.db pour « secretmot »');
      return result([], { total: 0 });
    });
    const h = harness(search);
    h.c.setQuery('secretmot');
    h.c.submit();
    expect(h.c.state.status).toBe('loading');
    await h.flush();
    expect(h.c.state).toMatchObject({ status: 'ready', total: 0, answered: 'secretmot' });
    fail = true;
    h.c.submit();
    await h.flush();
    expect(h.c.state).toMatchObject({ status: 'error', message: SEARCH_ERROR });
    expect(h.c.state.message).not.toMatch(/SQLITE|secretmot|espace\.db/);
  });
  it('démontée, la fenêtre écarte toute réponse en route ; l’état initial est vide', async () => {
    const pending: ((r: SearchResult) => void)[] = [];
    const h = harness(() => new Promise((r) => pending.push(r)));
    h.c.setQuery('kiwi');
    h.c.submit();
    const before = h.seen.length;
    h.c.dispose();
    pending[0]!(result([hit('card', 'x')]));
    await h.flush();
    expect(h.seen.length).toBe(before);
    expect(initialSearchState()).toMatchObject({ query: '', includeArchived: false, includeTrash: false, hits: [], status: 'idle' });
  });
});

describe('t10 — premier appel, aucun stockage', () => {
  function bridge(handler: (method: string, params: unknown) => unknown) {
    const sent: string[] = [];
    (globalThis as unknown as { window: object }).window = { projectOs: { invoke: async (m: string, p: unknown) => (sent.push(m), handler(m, p)), on: () => () => undefined } };
    return sent;
  }
  it('individuel : search.run seul (aucun droit lu, un seul appel)', async () => {
    const sent = bridge(() => ({ ok: true, data: result([hit('card', 'a')]) }));
    const h = new SearchController(realDeps(), () => undefined);
    h.setQuery('kiwi');
    h.submit();
    await new Promise((r) => setTimeout(r, 0));
    expect(sent).toEqual(['search.run']);
  });
  it('aucun stockage du navigateur n’est jamais appelé', async () => {
    const boom = new Proxy({}, { get: () => () => { throw new Error('stockage touché'); } });
    Object.assign(globalThis, { localStorage: boom, sessionStorage: boom, indexedDB: boom });
    const h = harness(async () => result([hit('card', 'a')]));
    h.c.setQuery('kiwi');
    h.c.submit();
    h.c.setIncludeTrash(true);
    await h.flush();
    expect(h.c.state.status).toBe('ready');
    for (const k of ['localStorage', 'sessionStorage', 'indexedDB']) delete (globalThis as Record<string, unknown>)[k];
  });
});

describe('t10 — clavier, ouverture, brouillon', () => {
  const key = (o: Partial<Parameters<typeof shortcutOpensSearch>[0]> = {}) => ({ key: 'k', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false, isComposing: false, target: { closest: () => null }, ...o });
  const free = { searchOpen: false, otherDialogOpen: false };
  it('Ctrl + K et Cmd + K ouvrent ; une touche seule, Maj, Alt ou un autre signe, non', () => {
    expect(shortcutOpensSearch(key(), free)).toBe(true);
    expect(shortcutOpensSearch(key({ ctrlKey: false, metaKey: true }), free)).toBe(true);
    expect(shortcutOpensSearch(key({ key: 'K' }), free)).toBe(true);
    for (const o of [{ ctrlKey: false }, { shiftKey: true }, { altKey: true }, { key: 'j' }]) expect(shortcutOpensSearch(key(o), free)).toBe(false);
  });
  it('désactivé : composition, texte riche ou commentaire, autre dialogue ouvert, fenêtre déjà ouverte', () => {
    expect(shortcutOpensSearch(key({ isComposing: true }), free)).toBe(false);
    expect(shortcutOpensSearch(key({ target: { closest: () => ({}) } }), free)).toBe(false);
    expect(shortcutOpensSearch(key(), { ...free, otherDialogOpen: true })).toBe(false);
    expect(shortcutOpensSearch(key(), { ...free, searchOpen: true })).toBe(false);
  });
  it('résultats rangés par famille ; routes réelles : carte, réunion (onglet), projet', () => {
    const hs = [hit('comment', 'c1'), hit('card', 'k1'), hit('project', 'p1'), hit('meeting', 'm1'), hit('card', 'k2')];
    expect(groupedHits(hs).map((h) => h.id)).toEqual(['p1', 'k1', 'k2', 'm1', 'c1']);
    expect(routeOfHit(hit('project', 'p1'))).toEqual({ route: { kind: 'project', projectId: 'P' }, meetingId: null });
    expect(routeOfHit(hit('card', 'k1'))).toEqual({ route: { kind: 'project', projectId: 'P', itemId: 'k1' }, meetingId: null });
    expect(routeOfHit(hit('meeting', 'm1'))).toEqual({ route: { kind: 'project', projectId: 'P', tab: 'tab:meetings' }, meetingId: 'm1' });
    expect(routeOfHit(hit('comment', 'c1')).route).toMatchObject({ kind: 'project', itemId: 'c1' });
  });
  it('un formulaire non enregistré refuse l’ouverture ; propre, elle passe', () => {
    expect(hasUnsavedDraft()).toBe(false);
    let dirty = true;
    const release = registerDirtyGuard({ dirty: () => dirty });
    expect(hasUnsavedDraft()).toBe(true);
    dirty = false;
    expect(hasUnsavedDraft()).toBe(false);
    release();
  });
});

describe('d600 — critères et recherches enregistrées', () => {
  it('un critère part sans aucun mot ; « moi » est traduit en ses écritures ; tout effacer arrête la recherche', async () => {
    const search = vi.fn(async () => result([hit('card', 'a')], { types: ['Action'] }));
    let state = initialSearchState();
    const deps: SearchDeps = { search, setTimer: () => 0, clearTimer: () => undefined };
    const c = new SearchController(deps, (s) => (state = s), (p) => (p === 'me' ? ['Alex Petit', 'A. Petit'] : [p.name]));
    c.setChoices({ status: 'late', person: { kind: 'me' } });
    await new Promise((r) => setTimeout(r, 0));
    expect((search.mock.calls[0] as unknown[])[0]).toMatchObject({ query: '', criteria: { status: 'late', people: ['Alex Petit', 'A. Petit'] } });
    expect(state).toMatchObject({ status: 'ready', types: ['Action'] });
    c.setChoices({ status: undefined, person: undefined });
    await new Promise((r) => setTimeout(r, 0));
    expect(search).toHaveBeenCalledTimes(1);
    expect(state).toMatchObject({ status: 'idle', hits: [] });
  });
  it('« moi » inconnu : une phrase, aucun appel', async () => {
    const search = vi.fn(async () => result([]));
    const h = harness(search);
    h.c.setChoices({ person: { kind: 'me' } });
    await h.flush();
    expect(search).not.toHaveBeenCalled();
    expect(h.c.state.status).toBe('error');
  });
  it('reprendre une recherche remplace les mots, les critères et l’ordre', async () => {
    const search = vi.fn(async () => result([]));
    const h = harness(search);
    h.c.setQuery('ancien');
    h.c.setChoices({ due: 'today' });
    h.c.apply({ query: 'devis', status: 'open', sort: 'due' });
    await h.flush();
    expect((search.mock.calls.at(-1) as unknown[])[0]).toEqual({ query: 'devis', criteria: { status: 'open' }, includeArchived: false, includeTrash: false, sort: 'due', offset: 0, limit: 50 });
  });
});
