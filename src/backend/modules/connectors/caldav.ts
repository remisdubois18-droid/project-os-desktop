/**
 * Transport CalDAV (RFC 4791 ; mission 4 (b)) de l'agenda sortant : la connexion désigne une **collection d'agenda**
 * (adresse terminée par « / ») ; chaque événement exporté par Project OS y est **une ressource** `<UID>.ics` (un
 * VCALENDAR, un VEVENT). Le moteur d'agenda est inchangé : ce module lit la collection et l'assemble en un agenda
 * (« fichier virtuel »), puis écrit la différence.
 *
 * - Lecture : `PROPFIND` (profondeur 1 ; `getetag`, `resourcetype`) puis `GET` de chaque ressource `.ics` ; nombre et
 *   taille bornés. Les événements d'autres sources (UID sans `@project-os`) sont lus pour le rapport, **jamais
 *   modifiés ni supprimés**.
 * - Écriture : pour chaque événement de Project OS nouveau, modifié ou retiré : `PUT` conditionnel (`If-None-Match: *`
 *   pour une création, `If-Match: <ETag lu>` pour une modification) ou `DELETE` conditionnel (`If-Match`). Une
 *   modification concurrente (412) arrête l'écriture ; ce qui a déjà été écrit dans ce passage est **défait** (même
 *   conditions), puis l'erreur est rendue : rien n'est modifié, ou la cause de la remise en état incomplète est dite.
 * - Serveur sans ETag : refusé (une écriture non conditionnelle pourrait écraser une modification) — limite écrite.
 * - Redirections jamais suivies, délai sur chaque échange, causes lisibles (transport borné unique, CH-36).
 * - Heures (mandat D-288, heures) : l'en-tête de l'agenda (`VTIMEZONE` des fuseaux employés) est repris dans chaque ressource ;
 *   un changement d'heure ou de fuseau seul suffit à réécrire l'événement (`If-Match`), même `UID`, `SEQUENCE` montée.
 * - Limite écrite : la collection doit être réservée à la connexion ; un événement d'une autre connexion de Project OS
 *   (autre espace) dans la même collection serait retiré s'il ne fait plus partie de l'export.
 */
import { PosError } from '../../../core/contracts/errors';
import { CONNECTOR_MAX_BYTES, type RemoteConfig } from '../../../core/contracts/api/connectors';
import { ICS_MAX_EVENTS, parseIcs, seriesStateOf, type ParsedEvent } from '../../../core/connectors/ics';
import { hostOf } from '../../../core/providers/endpoint';
import type { RemoteSnapshot } from './remote';
import { plural } from '../../../core/domain/text';

/** Suffixe des identifiants d'événements écrits par Project OS (`calendar.ts`). */
export const OWN_UID_SUFFIX = '@project-os';

export interface CaldavResource {
  href: string;
  etag: string | null;
  uid: string | null;
  text: string;
}

export interface CaldavSnapshot extends RemoteSnapshot {
  caldav: { resources: CaldavResource[] };
}

/** Échange élémentaire (fourni par `remote.ts` : authentification, délai, taille, erreurs lisibles). */
export type DavSend = (method: string, extra: Record<string, string>, body?: Uint8Array | string, url?: string) => Promise<{ status: number; headers: { get(name: string): string | null }; body: Uint8Array }>;
export type DavProblem = (res: { status: number }, what: string) => PosError;

const decoder = new TextDecoder();
const encoder = new TextEncoder();

function xmlText(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (all, n: string) => (Number(n) <= 0x10ffff ? String.fromCodePoint(Number(n)) : all))
    .replace(/&amp;/g, '&')
    .trim();
}

/** Réponses d'un `multistatus` (préfixes d'espace de noms quelconques). */
export function parseMultistatus(xml: string): { href: string; etag: string | null; collection: boolean; calendar: boolean; ok: boolean }[] {
  const tag = (name: string) => new RegExp(`<(?:[A-Za-z0-9_-]+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:[A-Za-z0-9_-]+:)?${name}>`, 'i');
  const out: { href: string; etag: string | null; collection: boolean; calendar: boolean; ok: boolean }[] = [];
  const re = /<(?:[A-Za-z0-9_-]+:)?response\b[^>]*>([\s\S]*?)<\/(?:[A-Za-z0-9_-]+:)?response>/gi;
  for (let m = re.exec(xml); m; m = re.exec(xml)) {
    const block = m[1]!;
    const href = tag('href').exec(block)?.[1];
    if (!href) continue;
    const type = tag('resourcetype').exec(block)?.[1] ?? '';
    const status = tag('status').exec(block)?.[1] ?? 'HTTP/1.1 200 OK';
    out.push({
      href: xmlText(href),
      etag: (() => {
        const e = tag('getetag').exec(block)?.[1];
        return e ? xmlText(e) : null;
      })(),
      collection: /<(?:[A-Za-z0-9_-]+:)?collection\b/i.test(type),
      calendar: /<(?:[A-Za-z0-9_-]+:)?calendar\b/i.test(type),
      ok: / 2\d\d /.test(` ${status.trim()} `),
    });
  }
  return out;
}

/** Contrôles propres à CalDAV (en plus de ceux de l'adresse). */
export function caldavProblems(remote: RemoteConfig): string[] {
  let path = '';
  try {
    path = new URL(remote.url.trim()).pathname;
  } catch {
    return [];
  }
  return path.endsWith('/') ? [] : ['Adresse CalDAV : indiquez la collection d’agenda (adresse terminée par « / »), pas un fichier.'];
}

/** Adresse absolue d'une ressource de la collection (`href` relatif au serveur). */
function absolute(remote: RemoteConfig, href: string): string {
  return new URL(href, remote.url.trim()).toString();
}

/** Nom de ressource d'un événement de Project OS (stable, sans caractère réservé). */
export function resourceName(uid: string): string {
  return `${encodeURIComponent(uid).replace(/%40/g, '@')}.ics`;
}

/** Un VCALENDAR avec un seul VEVENT (lignes déjà repliées, CRLF). */
function singleEventIcs(headerLines: string[], eventLines: string[]): string {
  return [...headerLines, ...eventLines, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}

/** Découpe d'un agenda écrit par `buildIcs` : en-tête et blocs VEVENT par UID (lignes physiques, repli conservé). */
export function splitEvents(ics: string): { header: string[]; events: Map<string, string[]> } {
  const lines = ics.split('\r\n').filter((l) => l !== '');
  const header: string[] = [];
  const events = new Map<string, string[]>();
  let cur: string[] | null = null;
  for (const l of lines) {
    if (l === 'BEGIN:VEVENT') cur = [l];
    else if (cur) {
      cur.push(l);
      if (l === 'END:VEVENT') {
        const uid = cur.find((x) => x.startsWith('UID:'))?.slice(4) ?? '';
        // R2 (D-480) : une série et ses séances modifiées seules partagent l'UID ; elles voyagent dans la même ressource.
        events.set(uid, [...(events.get(uid) ?? []), ...cur]);
        cur = null;
      }
    } else if (l !== 'END:VCALENDAR') header.push(l);
  }
  return { header, events };
}

/** Assemblage des ressources lues en un agenda (ordre des adresses) : base de l'analyse et de la copie de sauvegarde. */
function assemble(resources: CaldavResource[]): Uint8Array | null {
  if (!resources.length) return null;
  const blocks: string[] = [];
  for (const r of [...resources].sort((a, b) => (a.href < b.href ? -1 : a.href > b.href ? 1 : 0))) {
    const unfolded = r.text.replace(/\r?\n[ \t]/g, '');
    const m = unfolded.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/g) ?? [];
    blocks.push(...m.map((b) => b.split(/\r?\n/).join('\r\n')));
  }
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Project OS//Lecture CalDAV//FR', ...blocks, 'END:VCALENDAR'].join('\r\n') + '\r\n';
  return encoder.encode(text);
}

/** Lecture de la collection : ressources `.ics`, ETag, UID ; `bytes: null` si la collection est vide. */
export async function caldavGet(remote: RemoteConfig, send: DavSend, problem: DavProblem): Promise<CaldavSnapshot> {
  const body = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:getetag/><d:resourcetype/></d:prop></d:propfind>';
  const res = await send('PROPFIND', { depth: '1', 'content-type': 'application/xml; charset=utf-8' }, body);
  if (res.status === 404) throw new PosError('NOT_FOUND', `Collection d’agenda absente sur « ${hostOf(remote.url)} » (404) : créez-la sur le serveur (Project OS ne crée pas d’agenda). Rien n’a été modifié.`);
  if (res.status !== 207) throw problem(res, 'Lecture de l’agenda CalDAV');
  const self = new URL(remote.url.trim()).pathname;
  const decoded = (href: string): string | null => {
    try {
      return decodeURIComponent(new URL(href, remote.url.trim()).pathname);
    } catch {
      return null;
    }
  };
  const all = parseMultistatus(decoder.decode(res.body));
  const unreadable = all.filter((e) => decoded(e.href) === null);
  if (unreadable.length) throw new PosError('CONFLICT', `Réponse du serveur illisible (${plural(unreadable.length, 'adresse de ressource mal formée', 'adresses de ressource mal formées')}) : rien n’a été modifié.`);
  const entries = all.filter((e) => e.ok && !e.collection && decoded(e.href) !== decodeURIComponent(self));
  const ics = entries.filter((e) => /\.ics$/i.test(new URL(e.href, remote.url.trim()).pathname));
  if (ics.length > ICS_MAX_EVENTS) throw new PosError('VALIDATION', `La collection contient plus de ${ICS_MAX_EVENTS} événements : lecture refusée.`);
  const resources: CaldavResource[] = [];
  let total = 0;
  for (const e of ics) {
    const g = await send('GET', {}, undefined, absolute(remote, e.href));
    if (g.status === 404) continue; // retirée entre la liste et la lecture
    if (g.status !== 200) throw problem(g, 'Lecture d’un événement CalDAV');
    total += g.body.length;
    if (total > CONNECTOR_MAX_BYTES) throw new PosError('VALIDATION', `L’agenda dépasse la taille maximale de ${CONNECTOR_MAX_BYTES / 1024 / 1024} Mo pour un connecteur.`);
    const text = decoder.decode(g.body);
    const etag = g.headers.get('etag') ?? e.etag;
    if (!etag) throw new PosError('CONFLICT', `Le serveur « ${hostOf(remote.url)} » ne donne pas d’ETag : une écriture ne pourrait pas être conditionnelle, la connexion CalDAV est refusée. Rien n’a été modifié.`);
    resources.push({ href: new URL(e.href, remote.url.trim()).pathname, etag, uid: parseIcs(text).events[0]?.uid ?? null, text });
  }
  return { bytes: assemble(resources), etag: null, caldav: { resources } };
}

interface Op {
  kind: 'create' | 'update' | 'delete';
  href: string;
  /** ETag de la ressource après l'opération (création, modification) ; `null` pour une suppression. */
  etag: string | null;
  /** Texte d'avant (modification, suppression), pour défaire. */
  before: CaldavResource | null;
}

async function undo(remote: RemoteConfig, send: DavSend, ops: Op[]): Promise<string | null> {
  const causes: string[] = [];
  for (const op of [...ops].reverse()) {
    try {
      const url = absolute(remote, op.href);
      const res =
        op.kind === 'create'
          ? await send('DELETE', op.etag ? { 'if-match': op.etag } : {}, undefined, url)
          : op.kind === 'update'
            ? await send('PUT', { 'content-type': 'text/calendar; charset=utf-8', ...(op.etag ? { 'if-match': op.etag } : {}) }, op.before!.text, url)
            : await send('PUT', { 'content-type': 'text/calendar; charset=utf-8', 'if-none-match': '*' }, op.before!.text, url);
      if (res.status < 200 || res.status >= 300) causes.push(`${op.href} : le serveur a refusé la remise en état (${res.status})`);
    } catch (e) {
      causes.push(`${op.href} : ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return causes.length ? causes.join(' ; ') : null;
}

/**
 * Écriture de la différence entre l'agenda lu (`expected`) et l'agenda à publier (`content`, écrit par `buildIcs`).
 * Rend un ETag composite (opérations faites, JSON) qui permet de les défaire (`caldavRestore`).
 */
export async function caldavPut(remote: RemoteConfig, send: DavSend, problem: DavProblem, content: Uint8Array, expected: CaldavSnapshot): Promise<string> {
  const { header, events } = splitEvents(decoder.decode(content));
  const byUid = new Map(expected.caldav.resources.filter((r) => r.uid?.endsWith(OWN_UID_SUFFIX)).map((r) => [r.uid!, r]));
  const wanted = parseIcs(decoder.decode(content)).events;
  const current = new Map(parseIcs(decoder.decode(assemble([...byUid.values()]) ?? new Uint8Array())).events.map((e) => [e.uid, e]));
  // Mandat D-288, heures : l'horaire et le fuseau comptent (début et fin) ; une réunion déplacée d'une heure est réécrite.
  type Compared = Pick<ParsedEvent, 'date' | 'time' | 'timeZone' | 'endDate' | 'endTime' | 'endTimeZone' | 'summary' | 'description' | 'categories' | 'sequence' | 'rrules' | 'exdates' | 'overrides'>;
  const same = (a: Compared | undefined, b: Compared | undefined) =>
    !!a &&
    !!b &&
    a.date === b.date &&
    a.time === b.time &&
    a.timeZone === b.timeZone &&
    a.endDate === b.endDate &&
    a.endTime === b.endTime &&
    a.endTimeZone === b.endTimeZone &&
    a.summary === b.summary &&
    a.description === b.description &&
    a.sequence === b.sequence &&
    a.categories.join('\u0000') === b.categories.join('\u0000') &&
    JSON.stringify(seriesStateOf(a)) === JSON.stringify(seriesStateOf(b));
  const ops: Op[] = [];
  try {
    for (const e of wanted) {
      const lines = events.get(e.uid);
      if (!lines) continue;
      const existing = byUid.get(e.uid);
      if (existing && same(current.get(e.uid), e)) continue;
      const href = existing?.href ?? new URL(resourceName(e.uid), remote.url.trim()).pathname;
      const cond: Record<string, string> = existing ? { 'if-match': existing.etag! } : { 'if-none-match': '*' };
      const res = await send('PUT', { 'content-type': 'text/calendar; charset=utf-8', ...cond }, singleEventIcs(header, lines), absolute(remote, href));
      if (res.status !== 200 && res.status !== 201 && res.status !== 204) throw problem(res, `Écriture de l’événement « ${e.summary} »`);
      ops.push({ kind: existing ? 'update' : 'create', href, etag: res.headers.get('etag'), before: existing ?? null });
    }
    const keep = new Set(wanted.map((e) => e.uid));
    for (const [uid, r] of byUid) {
      if (keep.has(uid)) continue;
      const res = await send('DELETE', { 'if-match': r.etag! }, undefined, absolute(remote, r.href));
      if (res.status !== 200 && res.status !== 204 && res.status !== 404) throw problem(res, 'Retrait d’un événement de l’agenda');
      ops.push({ kind: 'delete', href: r.href, etag: null, before: r });
    }
  } catch (e) {
    const why = ops.length ? await undo(remote, send, ops) : null;
    if (why) {
      throw new PosError('CONFLICT', `${e instanceof Error ? e.message : String(e)} ; ${plural(ops.length, 'événement déjà écrit n’a pas pu être remis en état', 'événements déjà écrits n’ont pas tous pu être remis en état')} : ${why}.`);
    }
    throw e;
  }
  return JSON.stringify({ caldav: ops.map(({ kind, href, etag }) => ({ kind, href, etag })) });
}

/** Remise en état après un échec : opérations du passage défaites (conditions sur les ETag écrits). `null` si c'est fait. */
export async function caldavRestore(remote: RemoteConfig, send: DavSend, previous: CaldavSnapshot, writtenEtag: string | null): Promise<string | null> {
  if (!writtenEtag) return 'opérations écrites inconnues : l’agenda n’a pas été remis en état';
  let listed: { kind: Op['kind']; href: string; etag: string | null }[] = [];
  try {
    listed = (JSON.parse(writtenEtag) as { caldav: typeof listed }).caldav;
  } catch {
    return 'opérations écrites illisibles : l’agenda n’a pas été remis en état';
  }
  const before = new Map(previous.caldav.resources.map((r) => [r.href, r]));
  return undo(
    remote,
    send,
    listed.map((o) => ({ ...o, before: before.get(o.href) ?? null })),
  );
}

/** Test explicite : accès à la collection, collection d'agenda, aucune écriture. */
export async function caldavProbe(_remote: RemoteConfig, send: DavSend, problem: DavProblem): Promise<{ label: string; ok: boolean; detail: string }[]> {
  const body = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getetag/></d:prop></d:propfind>';
  const res = await send('PROPFIND', { depth: '0', 'content-type': 'application/xml; charset=utf-8' }, body);
  if (res.status === 404) return [{ label: 'Agenda', ok: false, detail: 'Collection d’agenda absente (404) : créez-la sur le serveur ; Project OS ne crée pas d’agenda.' }];
  if (res.status !== 207) return [{ label: 'Agenda', ok: false, detail: problem(res, 'Accès à l’agenda').message }];
  const self = parseMultistatus(decoder.decode(res.body))[0];
  if (!self?.calendar) return [{ label: 'Agenda', ok: false, detail: 'L’adresse répond, mais ce n’est pas une collection d’agenda CalDAV (propriété « calendar » absente).' }];
  return [{ label: 'Agenda', ok: true, detail: 'Collection d’agenda accessible (aucune écriture pendant le test).' }];
}
