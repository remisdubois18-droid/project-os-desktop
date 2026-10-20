/**
 * Pagination d'une source REST (fiche `connecteurs-familles` §2.5, tranche CF1a), essai R-4 a : trois pages assemblées
 * pour chacun des cinq genres ; jeton ou adresse déjà vus : fin ; page vide : fin ; 51e page : motif. La boucle de lecture
 * est jouée ici contre un serveur en mémoire (le moteur réel, `readRest`, est essayé dans `connectors-rest.test.ts`).
 */
import { describe, expect, it } from 'vitest';
import type { DescriptorPagination } from '../../src/core/connectors/descriptor';
import { MAX_PAGES, linkNext, nextPage, pagingState, type PageStep } from '../../src/core/connectors/paging';

type Served = { headers?: Record<string, string>; body: unknown; records: number };
const H = (h: Record<string, string> = {}) => ({ get: (n: string) => h[n.toLowerCase()] ?? null });

/** Lit les pages comme le moteur : rend les adresses demandées et la dernière décision. */
function drive(p: DescriptorPagination, first: string, serve: (url: URL) => Served): { urls: string[]; last: PageStep } {
  const state = pagingState(first);
  const urls = [first];
  let url = first;
  for (;;) {
    const page = serve(new URL(url));
    state.pages++;
    const step = nextPage(p, { url, headers: H(page.headers), body: page.body, records: page.records }, state);
    if (step.kind !== 'next') return { urls, last: step };
    url = step.url;
    urls.push(url);
    if (urls.length > MAX_PAGES + 5) throw new Error('boucle sans fin');
  }
}

const FIRST = 'https://outil.exemple.test/api/items?state=all';
const pageOf = (u: URL, name = 'page') => Number(u.searchParams.get(name) ?? '1');

describe('R-4 a : trois pages assemblées, pour chacun des cinq genres', () => {
  it('`link-header` (RFC 8288, plusieurs `rel`)', () => {
    const r = drive({ kind: 'link-header', pageSize: 2 }, FIRST, (u) => {
      const n = pageOf(u);
      const next = new URL(u);
      next.searchParams.set('page', String(n + 1));
      return { records: 2, body: [], headers: n < 3 ? { link: `<${FIRST}>; rel="first", <${next}>; rel="next last"` } : { link: `<${FIRST}>; rel="first"` } };
    });
    expect(r.urls.map((x) => pageOf(new URL(x)))).toEqual([1, 2, 3]);
    expect(r.last).toEqual({ kind: 'end' });
  });

  it('`next-page-header` (`X-Next-Page`)', () => {
    const r = drive({ kind: 'next-page-header', pageSize: 2 }, FIRST, (u) => ({ records: 2, body: [], headers: { 'x-next-page': pageOf(u) < 3 ? String(pageOf(u) + 1) : '' } }));
    expect(r.urls.map((x) => pageOf(new URL(x)))).toEqual([1, 2, 3]);
    expect(r.last).toEqual({ kind: 'end' });
  });

  it('`offset-total` (décalage et total lus dans le corps)', () => {
    const r = drive({ kind: 'offset-total', pageSize: 10, totalPointer: '/total', offsetParam: 'startAt' }, FIRST, () => ({ records: 10, body: { total: 30 } }));
    expect(r.urls.map((x) => new URL(x).searchParams.get('startAt'))).toEqual([null, '10', '20']);
    expect(r.last).toEqual({ kind: 'end' });
  });

  it('`body-cursor` (curseur lu dans le corps)', () => {
    const cursors: Record<string, string | null> = { '': 'c2', c2: 'c3', c3: null };
    const r = drive({ kind: 'body-cursor', pageSize: 2, cursorPointer: '/nextPageToken' }, FIRST, (u) => ({ records: 2, body: { nextPageToken: cursors[u.searchParams.get('nextPageToken') ?? ''] } }));
    expect(r.urls.map((x) => new URL(x).searchParams.get('nextPageToken'))).toEqual([null, 'c2', 'c3']);
    expect(r.last).toEqual({ kind: 'end' });
  });

  it('`odata-next-link` (`@odata.nextLink`)', () => {
    const r = drive({ kind: 'odata-next-link', pageSize: 2 }, FIRST, (u) => ({ records: 2, body: { '@odata.nextLink': pageOf(u, 'skip') < 3 ? `${FIRST}&skip=${pageOf(u, 'skip') + 1}` : undefined } }));
    expect(r.urls).toHaveLength(3);
    expect(r.last).toEqual({ kind: 'end' });
  });
});

describe('R-4 a : fins et borne', () => {
  it('jeton déjà vu : fin (une source qui rend toujours le même curseur s’arrête à la deuxième page)', () => {
    const r = drive({ kind: 'body-cursor', pageSize: 2, cursorPointer: '/next' }, FIRST, () => ({ records: 2, body: { next: 'toujours-le-meme' } }));
    expect(r.urls).toHaveLength(2);
    expect(r.last).toEqual({ kind: 'end' });
  });

  it('adresse déjà vue : fin (lien suivant vers la première page)', () => {
    const r = drive({ kind: 'link-header', pageSize: 2 }, FIRST, () => ({ records: 2, body: [], headers: { link: `<${FIRST}>; rel="next"` } }));
    expect(r.urls).toEqual([FIRST]);
    expect(r.last).toEqual({ kind: 'end' });
  });

  it('page vide : fin, même si un suivant est annoncé', () => {
    const r = drive({ kind: 'next-page-header', pageSize: 2 }, FIRST, () => ({ records: 0, body: [], headers: { 'x-next-page': '2' } }));
    expect(r.urls).toEqual([FIRST]);
    expect(r.last).toEqual({ kind: 'end' });
  });

  it('51e page : motif (liste incomplète, rien n’est conclu), 50 pages demandées', () => {
    const r = drive({ kind: 'next-page-header', pageSize: 2 }, FIRST, (u) => ({ records: 2, body: [], headers: { 'x-next-page': String(pageOf(u) + 1) } }));
    expect(r.urls).toHaveLength(MAX_PAGES);
    expect(r.last).toEqual({ kind: 'problem', reason: 'La source compte plus de 50 pages : lecture arrêtée, rien n’est conclu ni écrit.' });
  });

  // Relecture 2, défaut 1 : `Number(total)` lisait `null`, `""`, `false` et `[]` comme 0, donc comme la fin de la liste.
  const ILLEGIBLE = { kind: 'problem', reason: 'Total des enregistrements illisible dans la réponse de la source : lecture arrêtée, rien n’est conclu.' };
  for (const total of [null, '', false, [], undefined, 'abc', {}, -1, '1e3']) {
    it(`\`offset-total\`, total illisible (${JSON.stringify(total) ?? 'absent'}) → motif, jamais la fin (relecture 2, défaut 1)`, () => {
      const r = drive({ kind: 'offset-total', pageSize: 10, totalPointer: '/total' }, FIRST, () => ({ records: 10, body: { total } }));
      expect(r.urls).toEqual([FIRST]);
      expect(r.last).toEqual(ILLEGIBLE);
    });
  }

  it('`offset-total`, total en chaîne de chiffres (« 30 ») : lu comme 30, trois pages', () => {
    const r = drive({ kind: 'offset-total', pageSize: 10, totalPointer: '/total' }, FIRST, () => ({ records: 10, body: { total: '30' } }));
    expect(r.urls.map((x) => new URL(x).searchParams.get('offset'))).toEqual([null, '10', '20']);
    expect(r.last).toEqual({ kind: 'end' });
  });

  it('adresse suivante rendue telle que le serveur la donne (autre origine comprise : contrôlée par l’échange, pas ici)', () => {
    expect(linkNext('<https://ailleurs.exemple.test/x>; rel="next"')).toBe('https://ailleurs.exemple.test/x');
    expect(linkNext('<a>; rel=prev, <b>; rel=next')).toBe('b');
    expect(linkNext(null)).toBeNull();
  });
});
