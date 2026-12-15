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
 *
 * CF-FINALISATION E7-0 (note de conception de T7, § 4.4, faits corrigés de sa relecture) : deux genres lus par l'en-tête
 * `Content-Range` (`<début>-<fin>/<total>`), où la **fenêtre est demandée par le moteur** et toujours envoyée, dès la
 * première page (`firstPageUrl`) : `range-param` (`range=<début>-<fin>`) et `start-limit` (`start=<début>&limit=<taille>`).
 * Seul le **total** de l'en-tête décide de la suite (la fin de l'en-tête peut être calculée sur la limite : `0-99/99` est
 * lisible) ; le début rendu doit être celui demandé. Suivante si `début + pageSize < total` (jamais un début au-delà du
 * total) ; en-tête absent, illisible ou incohérent avec des enregistrements : motif, jamais « fin » ; total au-delà de
 * `CONNECTOR_MAX_ROWS` : motif dès la première page. Le statut **206** (réponse partielle, dernière page comprise) vaut 200
 * pour ces genres seulement (`acceptsPartialContent`). `MAX_PAGES` et l'anti-rebouclage s'appliquent tels quels.
 */
import { CONNECTOR_MAX_ROWS } from '../contracts/api/connectors';
import { formatCount } from '../imports/csv';
import { CONTENT_RANGE_KINDS, pointerGet, type DescriptorPagination } from './descriptor';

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

/** Genre lu par `Content-Range` (fenêtre posée par le moteur). */
const isContentRange = (p: Pick<DescriptorPagination, 'kind'>) => (CONTENT_RANGE_KINDS as readonly string[]).includes(p.kind);

/** Le statut 206 (réponse partielle) vaut 200 pour ce genre de pagination : les deux genres `Content-Range` seulement. */
export function acceptsPartialContent(p: DescriptorPagination): boolean {
  return isContentRange(p);
}

/** Adresse d'une fenêtre (`range-param`, `start-limit`) commençant à `start` ; tout autre paramètre de l'adresse est gardé. */
function windowUrl(p: DescriptorPagination, url: string, start: number): string {
  const u = new URL(url);
  if (p.kind === 'range-param') u.searchParams.set('range', `${start}-${start + p.pageSize - 1}`);
  else {
    u.searchParams.set('start', String(start));
    u.searchParams.set('limit', String(p.pageSize));
  }
  return u.toString();
}

/**
 * Adresse de la première page : pour un genre `Content-Range`, la fenêtre `0` est **toujours** posée (sans elle, l'outil
 * appliquerait sa propre taille de page, par exemple une préférence de la personne) ; tout autre genre : adresse inchangée.
 */
export function firstPageUrl(p: DescriptorPagination, url: string): string {
  return isContentRange(p) ? windowUrl(p, url, 0) : url;
}

/** Début de la fenêtre demandée, relu dans l'adresse de la page ; `null` si absent ou illisible. */
function requestedStart(p: DescriptorPagination, url: string): number | null {
  const q = new URL(url).searchParams;
  if (p.kind === 'range-param') {
    const m = /^(\d{1,15})-(\d{1,15})$/.exec(q.get('range') ?? '');
    return m ? Number(m[1]) : null;
  }
  const v = q.get('start') ?? '';
  return /^\d{1,15}$/.test(v) ? Number(v) : null;
}

/**
 * En-tête `Content-Range` d'une liste : `<début>-<fin>/<total>` en entiers décimaux (15 chiffres au plus, sans zéro de tête
 * superflu), début ≤ fin ; ou `0--1/0` (liste vide). Toute autre forme (unité, `*`, nombre négatif ou décimal) : `null`.
 */
export function parseContentRange(header: string | null): { start: number; end: number; total: number } | null {
  if (header === null) return null;
  const h = header.trim();
  if (h === '0--1/0') return { start: 0, end: -1, total: 0 };
  const m = /^(0|[1-9]\d{0,14})-(0|[1-9]\d{0,14})\/(0|[1-9]\d{0,14})$/.exec(h);
  if (!m) return null;
  const [start, end, total] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return start <= end ? { start, end, total } : null;
}

/** Page suivante d'un genre `Content-Range` (appelée avec au moins un enregistrement). */
function contentRangeNext(p: DescriptorPagination, page: PageView): { next: string | null; token: string | null } | { problem: string } {
  const start = requestedStart(p, page.url);
  if (start === null) return { problem: 'Fenêtre de la page lue illisible dans son adresse : lecture arrêtée, rien n’est conclu ni écrit.' };
  const cr = parseContentRange(page.headers.get('content-range'));
  if (cr === null) return { problem: 'En-tête « Content-Range » absent ou illisible dans la réponse de la source : lecture arrêtée, rien n’est conclu ni écrit.' };
  if (cr.start !== start || cr.start >= cr.total) return { problem: 'En-tête « Content-Range » incohérent avec la page demandée : lecture arrêtée, rien n’est conclu ni écrit.' };
  if (cr.total > CONNECTOR_MAX_ROWS) return { problem: `La source annonce ${formatCount(cr.total)} enregistrements : la limite est de ${formatCount(CONNECTOR_MAX_ROWS)}. Lecture arrêtée, rien n’est conclu ni écrit.` };
  // R4 (D-347) : une page plus courte que la fenêtre demandée (l'outil a pu plafonner sa réponse) n'est jamais une fin
  // ni un saut : le reste de la fenêtre serait perdu en silence.
  if (page.records < Math.min(p.pageSize, cr.total - start)) return { problem: 'La source a rendu moins d’enregistrements que la page demandée (plafond d’affichage de l’outil peut-être plus bas que la page, par exemple « list_limit_max » dans GLPI) : la lecture serait incomplète. Lecture arrêtée, rien n’est conclu ni écrit.' };
  const following = start + p.pageSize;
  if (following >= cr.total) return { next: null, token: null };
  return { next: windowUrl(p, page.url, following), token: String(following) };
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
    case 'range-param':
    case 'start-limit': {
      const r = contentRangeNext(p, page);
      if ('problem' in r) return { kind: 'problem', reason: r.problem };
      next = r.next;
      token = r.token;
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
