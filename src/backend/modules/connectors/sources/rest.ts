/**
 * Source REST décrite, en lecture seule (fiche `connecteurs-familles` §2.3 à §2.6, tranche CF1a).
 *
 * `readRest` lit toutes les pages par l'échange borné unique (`exchange` de `remote.ts` : jamais `fetch` ici), en `GET`
 * seulement, avec `accept: application/json` et les en-têtes fixes du descripteur :
 * - **une seule borne d'octets** : chaque échange reçoit `maxBytes` = budget restant (10 Mio pour toute la lecture) ;
 *   l'échange s'arrête dès que la page dépasse ce reste, sans la lire au-delà ; la somme des corps lus sert seulement à
 *   calculer ce reste ;
 * - chaque page est convertie aussitôt en lignes (`recordsOfPage`) ; le corps brut n'est pas gardé ; les cellules des
 *   colonnes reliées coupées à `SOURCE_CELL_MAX` caractères sont comptées (`cut`), et l'analyse le signale ;
 * - plus de 5 000 enregistrements : lecture arrêtée avec son motif (avant de demander la page suivante) ;
 * - pagination par `nextPage` (50 pages au plus ; adresse suivante contrôlée par l'échange avant l'envoi) ;
 * - quota : une seule attente si elle tient en 10 s et dans le budget de temps, sinon arrêt (`rateDecision`) ;
 * - toute lecture incomplète (borne, échec en route, page coupée) est un refus : rien n'est conclu, aucune disparition.
 * Rend le tableau dans l'ordre canonique et la forme canonique (identifiant et colonnes reliées), dont l'empreinte est
 * celle de la source. Jamais un en-tête envoyé, ni le secret, dans un motif.
 *
 * `probeRest` (test de connexion) : un `GET` de la première page, jamais `PROPFIND`.
 *
 * Lecture en deux temps (`resource.linkedIds`, D-585 : GLPI 11) : la liste des numéros liés au projet, puis les enregistrements
 * par paquets, dans le même budget.
 *
 * Source à session (E7-1, D-347 : GLPI) : la lecture et le test ont lieu dans une session ouverte avec la clé d'accès du
 * coffre et fermée ensuite, échec compris (`session-key.ts`) ; la fenêtre des paginations `Content-Range` est posée dès la
 * première page (`firstPageUrl`) et le statut 206 vaut 200 pour elles seulement.
 */
import { CONNECTOR_MAX_ROWS } from '../../../../core/contracts/api/connectors';
import { PosError } from '../../../../core/contracts/errors';
import { descriptorHeaders, pointerGet, recordsOfPage, resourceUrl, sourceTable, type RestSourceDescriptor, type SourceUnread } from '../../../../core/connectors/descriptor';
import { acceptsPartialContent, firstPageUrl, nextPage, pagingState } from '../../../../core/connectors/paging';
import { httpRefusal } from '../../../../core/connectors/http-refusal';
import { quotaOf, rateDecision } from '../../../../core/connectors/rate-limit';
import { countText } from '../../../../core/connectors/spreadsheet';
import { hostOf } from '../../../../core/providers/endpoint';
import type { BoundedResponse } from '../../../../core/providers/transport';
import { sha256 } from '../../../util/hash';
import { exchange, remoteProblems } from '../remote';
import { knownErrorMessage, withSession } from '../session-key';
import type { ProbeStep, SourceModule, SourceReadContext, SourceReading } from './index';
import { plural } from '../../../../core/domain/text';

const NOTHING = 'rien n’est conclu ni écrit.';

/** En-têtes d'une requête de lecture : JSON attendu, puis les en-têtes fixes du descripteur (jamais l'authentification). */
function requestHeaders(d: RestSourceDescriptor): Record<string, string> {
  return { accept: 'application/json', ...Object.fromEntries(Object.entries(d.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])) };
}

/** Paramètre de version d'API du descripteur (requête ou filtre), quel que soit l'outil : clé « api-version » ou « api_version ». */
const API_VERSION_KEY = /^api[-_]?version$/i;

/** Ce que l'on dit d'une réponse 400 quand la requête porte une version d'API : elle est peut-être la cause, et où la changer. */
function apiVersionHint(ctx: Pick<SourceReadContext, 'descriptor' | 'values'>): string {
  const d = ctx.descriptor;
  const filter = (d.resource.filters ?? []).find((f) => API_VERSION_KEY.test(f.key));
  const key = filter?.key ?? Object.keys(d.resource.query ?? {}).find((k) => API_VERSION_KEY.test(k));
  if (!key) return '';
  const version = ctx.values.filters?.[key] || d.resource.query?.[key];
  const where = filter ? `changez-la dans le champ « ${filter.label.split(' (')[0]} » de la connexion (Modifier)` : 'elle n’est pas modifiable dans cette connexion';
  return ` La version d’API demandée${version ? ` (« ${version} »)` : ''} est peut-être refusée par l’outil : ${where}.`;
}

/** Motif d'une réponse autre que 200 (le corps et les en-têtes ne sont jamais repris). */
function statusProblem(status: number, host: string, ctx?: Pick<SourceReadContext, 'descriptor' | 'values'>): string {
  const api = 'Le refus peut aussi venir d’un accès par API non activé côté outil : demandez à l’administrateur de l’outil';
  const refused = httpRefusal(status, 'l’outil', { login: `Vérifiez le jeton ou le mot de passe enregistré. ${api}.`, rights: `Vérifiez les droits de ce compte dans l’outil. ${api}.` });
  if (refused) return `Lecture de la source « ${host} » : ${refused.replace(/\.$/, '')} ; ${NOTHING}`;
  if (status === 404) return `Lecture de la source « ${host} » : ressource introuvable (404). Vérifiez l’adresse de base et les paramètres ; ${NOTHING}`;
  if (status >= 300 && status < 400) return `Lecture de la source « ${host} » : l’outil répond par une redirection (${status}), jamais suivie automatiquement. Vérifiez l’adresse ; ${NOTHING}`;
  if (status >= 500) return `Lecture de la source « ${host} » : erreur de l’outil (${status}). Réessayez plus tard ; ${NOTHING}`;
  const hint = status === 400 && ctx ? apiVersionHint(ctx) : '';
  return hint
    ? `Lecture de la source « ${host} » : réponse inattendue de l’outil (${status}).${hint} Rien n’est conclu ni écrit.`
    : `Lecture de la source « ${host} » : réponse inattendue de l’outil (${status}) ; ${NOTHING}`;
}

function jsonOf(res: BoundedResponse, host: string): unknown {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(res.body));
  } catch {
    throw new PosError('VALIDATION', `Lecture de la source « ${host} » : réponse illisible (JSON attendu) ; ${NOTHING}`);
  }
}

/** Réponse de liste acceptée : 200, ou 206 (réponse partielle) pour une pagination `Content-Range` seulement (E7-1). */
const listOk = (d: RestSourceDescriptor, status: number) => status === 200 || (status === 206 && acceptsPartialContent(d.pagination));

/** Motif d'une réponse de liste en échec : texte du descripteur pour un code d'erreur connu de l'outil, sinon par statut. */
function listProblem(res: BoundedResponse, host: string, ctx: Pick<SourceReadContext, 'descriptor' | 'values'>): string {
  const known = knownErrorMessage(ctx.descriptor, res);
  return known ? `Lecture de la source « ${host} » refusée (${res.status}) : ${known} Rien n’est conclu ni écrit.` : statusProblem(res.status, host, ctx);
}

/**
 * Secret passé à l'échange : aucun pour une source à session (la clé ne part qu'à l'ouverture, `session-key.ts`) ; le
 * secret du coffre sinon.
 */
const exchangeSecret = (ctx: SourceReadContext) => (ctx.descriptor.session ? null : ctx.secret);

/** Refus du jeton : 401, ou ce que l'outil répond à la place (`oauth.tokenRefused`, GLPI 11). */
function tokenRefused(d: RestSourceDescriptor, res: BoundedResponse): boolean {
  const other = d.oauth?.tokenRefused;
  if (res.status === 401) return true;
  if (!other || res.status !== other.status) return false;
  try {
    return pointerGet(JSON.parse(new TextDecoder('utf-8').decode(res.body)), other.pointer) === other.value;
  } catch {
    return false;
  }
}

/**
 * Échanges d'une lecture ou d'un test. Connexion par la page de l'outil (D-1267) : un jeton refusé est remplacé une fois, et la même
 * demande repart ; refusé encore, la personne se reconnecte.
 */
function sourceExchange(ctx: SourceReadContext) {
  let secret = exchangeSecret(ctx);
  let renewed = false;
  return async (url: string, access: Record<string, string>, maxBytes: number): Promise<BoundedResponse> => {
    const ask = () => exchange(ctx.remote, secret, 'GET', { ...requestHeaders(ctx.descriptor), ...access }, undefined, url, { maxBytes, tokenHeader: ctx.descriptor.tokenHeader });
    const res = await ask();
    if (!ctx.renew || secret === null || !tokenRefused(ctx.descriptor, res)) return res;
    if (!renewed) {
      renewed = true;
      secret = await ctx.renew(secret);
      const again = await ask();
      if (!tokenRefused(ctx.descriptor, again)) return again;
    }
    throw new PosError('CONFLICT', `Lecture de la source « ${hostOf(ctx.remote.url)} » : l’outil refuse la connexion, même après un nouveau jeton. Déconnectez-vous puis reconnectez-vous dans « Accès à l’outil » ; ${NOTHING}`);
  };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function readRest(ctx: SourceReadContext): Promise<SourceReading> {
  // Source à session (E7-1, D-347) : session ouverte avant la première page, fermée après, échec compris.
  return withSession(ctx, (access) => readPages(ctx, access));
}

async function readPages(ctx: SourceReadContext, access: Record<string, string>): Promise<SourceReading> {
  const d = ctx.descriptor;
  const host = hostOf(ctx.remote.url);
  const rows: string[][] = [];
  let left = ctx.budget.maxBytes;
  let waited = false;
  let quotaRemaining: number | null = null;
  let cut = 0;
  let pages = 0;
  const ask = sourceExchange(ctx);
  /** Toutes les pages d'une liste, la première à `first` ; `take` rend le nombre d'enregistrements de la page. */
  const walk = async (first: string, take: (body: unknown) => number): Promise<void> => {
    let url = firstPageUrl(d.pagination, first);
    const state = pagingState(url);
    for (;;) {
      if (Date.now() >= ctx.budget.deadline) throw new PosError('CONFLICT', `Lecture de la source « ${host} » : temps de lecture épuisé ; ${NOTHING}`);
      const res = await ask(url, access, left);
      const quota = quotaOf(res.status, res.headers, Date.now());
      if (quota.remaining !== null) quotaRemaining = quota.remaining;
      if (quota.limited) {
        const decision = rateDecision(quota, ctx.budget.deadline - Date.now());
        if (decision.kind === 'wait' && !waited) {
          waited = true;
          await sleep(decision.ms);
          continue;
        }
        throw new PosError('CONFLICT', decision.kind === 'stop' ? decision.reason : `Quota de l’outil atteint de nouveau après une attente : lecture arrêtée, ${NOTHING} Réessayez plus tard.`);
      }
      if (!listOk(d, res.status)) throw new PosError('CONFLICT', listProblem(res, host, ctx));
      left -= res.body.length;
      const body = jsonOf(res, host);
      const records = take(body);
      state.pages++;
      pages++;
      if (rows.length > CONNECTOR_MAX_ROWS) {
        throw new PosError('VALIDATION', `La source compte plus de ${countText(CONNECTOR_MAX_ROWS)} enregistrements : lecture arrêtée, ${NOTHING}`);
      }
      const step = nextPage(d.pagination, { url, headers: res.headers, body, records }, state);
      if (step.kind === 'problem') throw new PosError('VALIDATION', step.reason);
      if (step.kind === 'end') return;
      url = step.url;
    }
  };
  const unread: SourceUnread[] = [];
  const takeRecords = (body: unknown) => {
    const before = unread.length;
    const page = recordsOfPage(d, body, ctx.linked, (u) => unread.push(u));
    rows.push(...page.rows);
    cut += page.cut;
    // Les illisibles comptent dans la page : la pagination suit ce que l'outil a rendu, pas ce qui a été lu.
    return page.rows.length + page.skipped + (unread.length - before);
  };
  const first = resourceUrl(ctx.remote.url, d, ctx.values);
  const linked = d.resource.linkedIds;
  if (!linked) await walk(first, takeRecords);
  else {
    // Lecture en deux temps (D-585) : les numéros liés au projet, puis les enregistrements par paquets.
    const ids = new Set<string>();
    await walk(linkedIdsUrl(ctx), (body) => {
      const found = linkedIdsOf(linked, body);
      for (const id of found) if (id !== null) ids.add(id);
      else unread.push({ title: '' });
      return found.length;
    });
    const all = [...ids];
    for (let i = 0; i < all.length; i += d.pagination.pageSize) {
      const url = new URL(first);
      url.searchParams.set(linked.param, linked.template.replace('{ids}', all.slice(i, i + d.pagination.pageSize).join(',')));
      await walk(url.toString(), takeRecords);
    }
  }
  // Aucun enregistrement lisible : l'outil ne répond pas comme prévu, rien n'en est conclu.
  if (rows.length === 0 && unread.length > 0) throw new PosError('VALIDATION', `Réponse de la source inattendue : aucun enregistrement n’a d’identifiant lisible ; ${NOTHING}`);
  // Un enregistrement glisse d'une page à l'autre quand l'outil en reçoit un pendant la lecture : rendu deux fois à l'identique,
  // il ne compte qu'une fois (D-852). Deux versions différentes restent un doublon, que l'analyse refuse.
  const once = [...new Map(rows.map((r) => [JSON.stringify(r), r])).values()];
  const { table, canonical } = sourceTable(descriptorHeaders(d), once, ctx.linked);
  const bytes = new TextEncoder().encode(canonical);
  return { table, canonical, sha256: sha256(bytes), size: bytes.length, pages, records: once.length, quotaRemaining, cut, unread };
}

/** Adresse de la liste des liens d'une lecture en deux temps. */
const linkedIdsUrl = (ctx: SourceReadContext) => resourceUrl(ctx.remote.url, { resource: { path: ctx.descriptor.resource.linkedIds!.path, params: ctx.descriptor.resource.params, query: {} } }, ctx.values);

/** Numéros liés d'une page ; `null` : un lien sans numéro entier, laissé de côté (rien ne passe dans le filtre de l'outil). */
function linkedIdsOf(linked: NonNullable<RestSourceDescriptor['resource']['linkedIds']>, body: unknown): (string | null)[] {
  const list = pointerGet(body, linked.at);
  if (!Array.isArray(list)) throw new PosError('VALIDATION', `Réponse de la source inattendue : aucune liste de liens ; ${NOTHING}`);
  return list.map((x) => {
    const id = pointerGet(x, linked.id);
    return typeof id === 'number' && Number.isSafeInteger(id) && id >= 0 ? String(id) : null;
  });
}

/** Test de connexion : adresse, puis un `GET` de la première page (accès, réponse lisible). Aucune écriture. */
export async function probeRest(ctx: SourceReadContext): Promise<ProbeStep[]> {
  const steps: ProbeStep[] = [];
  const problems = remoteProblems(ctx.remote);
  steps.push({ label: 'Adresse', ok: problems.length === 0, detail: problems.length ? problems.join(' ') : hostOf(ctx.remote.url) });
  if (problems.length) return steps;
  const host = hostOf(ctx.remote.url);
  if (!ctx.descriptor.session) return [...steps, ...(await probeFirstPage(ctx, host, {}))];
  // Source à session : l'ouverture est une étape du test ; la session est fermée après la première page.
  let opened = false;
  try {
    return await withSession(ctx, async (access) => {
      opened = true;
      steps.push({ label: 'Session', ok: true, detail: 'Session ouverte avec la clé d’accès du coffre ; elle est fermée après le test.' });
      return [...steps, ...(await probeFirstPage(ctx, host, access))];
    });
  } catch (e) {
    if (opened) throw e;
    steps.push({ label: 'Session', ok: false, detail: e instanceof Error ? e.message : String(e) });
    return steps;
  }
}

/** Rien trouvé (D-1267) : un numéro faux donne la même réponse qu'un projet vide. */
function nothingFound({ descriptor: d }: SourceReadContext): string {
  const asked = d.resource.params.map((p) => `« ${p.label.split(' (')[0]} »`);
  return asked.length ? ` Rien n’a été trouvé : si ce n’est pas attendu, vérifiez ${asked.join(' et ')}.` : '';
}

async function probeFirstPage(ctx: SourceReadContext, host: string, access: Record<string, string>): Promise<ProbeStep[]> {
  const steps: ProbeStep[] = [];
  const linked = ctx.descriptor.resource.linkedIds;
  const res = await sourceExchange(ctx)(firstPageUrl(ctx.descriptor.pagination, linked ? linkedIdsUrl(ctx) : resourceUrl(ctx.remote.url, ctx.descriptor, ctx.values)), access, ctx.budget.maxBytes);
  const quota = quotaOf(res.status, res.headers, Date.now());
  if (quota.limited) {
    const d = rateDecision(quota, Number.POSITIVE_INFINITY);
    steps.push({ label: 'Source', ok: false, detail: d.kind === 'stop' ? d.reason : 'Quota de l’outil atteint : réessayez dans quelques secondes.' });
    return steps;
  }
  if (!listOk(ctx.descriptor, res.status)) {
    steps.push({ label: 'Source', ok: false, detail: listProblem(res, host, ctx) });
    return steps;
  }
  try {
    const body = jsonOf(res, host);
    const unread: SourceUnread[] = [];
    const ids = linked ? linkedIdsOf(linked, body) : null;
    const page = ids ? null : recordsOfPage(ctx.descriptor, body, ctx.linked, (u) => unread.push(u));
    const count = ids ? ids.filter((x) => x !== null).length : page!.rows.length;
    const aside = ids ? ids.length - count : unread.length;
    const found = count + aside + (page?.skipped ?? 0);
    if (count === 0 && aside > 0) throw new PosError('VALIDATION', `Réponse de la source inattendue : aucun enregistrement n’a d’identifiant lisible ; ${NOTHING}`);
    const left = quota.remaining === null ? 'quota restant inconnu' : `quota restant annoncé : ${quota.remaining}`;
    steps.push({ label: 'Source', ok: true, detail: `Accès accordé, lecture seule : ${plural(count, 'enregistrement', 'enregistrements')} sur la première page (${left}).${found === 0 ? nothingFound(ctx) : ''}${aside ? ` ${plural(aside, 'enregistrement illisible, laissé de côté', 'enregistrements illisibles, laissés de côté')}.` : ''}` });
  } catch (e) {
    steps.push({ label: 'Source', ok: false, detail: e instanceof Error ? e.message : String(e) });
  }
  return steps;
}

export const restSource: SourceModule = {
  capabilities: { implemented: true, writes: false },
  read: readRest,
  probe: probeRest,
};
