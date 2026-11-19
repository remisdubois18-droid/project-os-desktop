/**
 * Pagination d'une source REST (fiche `connecteurs-familles` §2.5, tranche CF1a) : calcul pur de la page suivante.
 *
 * Cinq genres : `link-header` (en-tête `Link`, RFC 8288, plusieurs `rel` permis), `next-page-header` (`X-Next-Page`),
 * `offset-total` (décalage et total lu dans le corps), `body-cursor` (curseur lu dans le corps), `odata-next-link`
 * (`@odata.nextLink`). L'adresse suivante est rendue **telle que le serveur la donne**, résolue contre l'adresse de la
 * page, **sans contrôle** : elle passe par l'échange du service, qui refuse avant l'envoi une autre origine ou une adresse
 * hors du chemin de base (§2.4, « Deux couches »).
 *
 * Fin : page vide, absence de suivant, jeton ou adresse déjà vus (une source qui reboucle s'arrête). Borne : 50 pages ;
 * au-delà, motif rendu (liste incomplète : rien n'est conclu). Drapeau `fullPageIsNotEnd` du descripteur (CONN-JT2) : une
 * page qui atteint `pageSize` sans suivant est un motif (lecture peut-être incomplète), jamais une fin.
 */
import { formatCount } from '../imports/csv';
import { pointerGet, type DescriptorPagination } from './descriptor';

export const MAX_PAGES = 50;

/** Page lue : adresse, en-têtes, corps JSON lu et nombre d'enregistrements retenus. */
export interface PageView {
  url: string;
  headers: { get(name: string): string | null };
  body: unknown;
  records: number;
}

/** État de la lecture : jetons et adresses vus, pages déjà lues (celle-ci comprise). */
export interface PagingState {
  seen: Set<string>;
  pages: number;
}

export type PageStep = { kind: 'next'; url: string } | { kind: 'end' } | { kind: 'problem'; reason: string };

/** État initial : l'adresse de la première page est vue, aucune page lue. */
export function pagingState(firstUrl: string): PagingState {
  return { seen: new Set([`u:${firstUrl}`]), pages: 0 };
}

/** Adresse `rel="next"` d'un en-tête `Link` (RFC 8288) : plusieurs liens, plusieurs relations par lien. */
export function linkNext(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(/,(?=\s*<)/)) {
    const m = /^\s*<([^>]*)>(.*)$/s.exec(part);
    if (!m) continue;
    const rel = /;\s*rel\s*=\s*(?:"([^"]*)"|([^;,\s]+))/i.exec(m[2] ?? '');
    const rels = (rel?.[1] ?? rel?.[2] ?? '').toLowerCase().split(/\s+/);
    if (rels.includes('next')) return m[1]!;
  }
  return null;
}

function withParam(url: string, name: string, value: string): string {
  const u = new URL(url);
  u.searchParams.set(name, value);
  return u.toString();
}

/**
 * Total lu dans le corps (`offset-total`) : un nombre fini et positif, ou une chaîne de chiffres. Toute autre valeur
 * (`null`, `""`, `false`, `[]`, objet, texte) est illisible : `null`, donc un motif, jamais 0 ni la fin de la liste (§2.5 ;
 * relecture 2, défaut 1 : `Number(null)`, `Number("")`, `Number(false)` et `Number([])` valent 0).
 */
function totalOf(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v === 'string' && /^\d+$/.test(v.trim())) return Number(v.trim());
  return null;
}

const lastSegment = (ptr: string) => (ptr.split('/').pop() ?? 'cursor').replace(/~1/g, '/').replace(/~0/g, '~');

/** Page suivante, fin, ou motif (borne de pages, total illisible). */
export function nextPage(p: DescriptorPagination, page: PageView, state: PagingState): PageStep {
  if (page.records === 0) return { kind: 'end' };
  let next: string | null = null;
  let token: string | null = null;
  switch (p.kind) {
    case 'link-header': {
      const v = linkNext(page.headers.get('link'));
      if (v) next = new URL(v, page.url).toString();
      break;
    }
    case 'next-page-header': {
      const v = page.headers.get('x-next-page')?.trim();
      if (v) {
        token = v;
        next = withParam(page.url, 'page', v);
      }
      break;
    }
    case 'offset-total': {
      const total = totalOf(pointerGet(page.body, p.totalPointer ?? '/total'));
      if (total === null) return { kind: 'problem', reason: 'Total des enregistrements illisible dans la réponse de la source : lecture arrêtée, rien n’est conclu.' };
      const param = p.offsetParam ?? 'offset';
      const offset = (Number(new URL(page.url).searchParams.get(param) ?? '0') || 0) + page.records;
      if (offset < total) {
        token = String(offset);
        next = withParam(page.url, param, token);
      }
      break;
    }
    case 'body-cursor': {
      const c = pointerGet(page.body, p.cursorPointer ?? '/cursor');
      if (c !== undefined && c !== null && c !== '' && c !== false) {
        token = typeof c === 'string' ? c : JSON.stringify(c);
        next = withParam(page.url, p.cursorParam ?? lastSegment(p.cursorPointer ?? '/cursor'), token);
      }
      break;
    }
    case 'odata-next-link': {
      const v = pointerGet(page.body, p.nextLinkPointer ?? '/@odata.nextLink');
      if (typeof v === 'string' && v !== '') next = new URL(v, page.url).toString();
      break;
    }
  }
  if (next === null) {
    // CONN-JT2, relance 1 : avec le drapeau du descripteur, une réponse qui atteint le plafond sans annoncer de suite n'est
    // pas une fin sûre (l'outil a pu couper la liste) : motif, jamais « fin ». Sans le drapeau : fin, comme avant.
    if (p.fullPageIsNotEnd === true && page.records >= p.pageSize) {
      return { kind: 'problem', reason: `La source a rendu le plafond de ${formatCount(p.pageSize)} enregistrements sans annoncer de page suivante : la lecture est peut-être incomplète. Lecture arrêtée, rien n’est conclu ni écrit.` };
    }
    return { kind: 'end' };
  }
  const keys = [`u:${next}`, ...(token !== null ? [`t:${token}`] : [])];
  if (keys.some((k) => state.seen.has(k))) return { kind: 'end' };
  if (state.pages >= MAX_PAGES) return { kind: 'problem', reason: `La source compte plus de ${MAX_PAGES} pages : lecture arrêtée, rien n’est conclu ni écrit.` };
  for (const k of keys) state.seen.add(k);
  return { kind: 'next', url: next };
}
