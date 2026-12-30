/**
 * Transport réseau des connecteurs (lot P2) : le fichier d'échange d'une connexion (tableur CSV ou XLSX, agenda ICS)
 * placé sur un **serveur WebDAV** (RFC 4918 ; dont Nextcloud). Le moteur de synchronisation est inchangé : ce module
 * ne fait que lire et écrire des octets.
 *
 * - Lecture : `GET` → octets et `ETag` (404 : fichier absent). Taille bornée (limite des fichiers d'échange).
 * - Écriture : `PUT` **conditionnel** — `If-Match: <ETag lu>` (ou `If-None-Match: *` pour un fichier absent) — : une
 *   modification concurrente sur le serveur est refusée (412), jamais écrasée. Serveur sans `ETag` : le fichier est
 *   relu juste avant l'écriture et comparé (empreinte), fenêtre de concurrence réduite (limite écrite).
 * - Remise en état après un échec : `PUT` de la version précédente (ou `DELETE` d'un fichier créé), conditionnel
 *   (`If-Match` sur l'ETag écrit). Serveur sans `ETag` : le fichier est relu et comparé au contenu écrit juste avant ;
 *   s'il a changé, il n'est pas remis en état (une modification concurrente n'est jamais écrasée) et la cause est
 *   tracée. Limite écrite (m1) : sans ETag, une modification arrivée entre cette relecture et la remise en état n'est
 *   pas détectée (fenêtre réduite, non nulle).
 * - Test : `PROPFIND` (profondeur 0) du fichier, sinon du dossier parent.
 * - Redirections jamais suivies (un secret ne part jamais vers une autre adresse) ; délai maximal ; causes lisibles.
 * - Lecture coupée par le serveur sur une connexion gardée ouverte, avant toute réponse : une seule reprise, jamais
 *   pour une écriture ni au premier échange avec le serveur (voir `send`).
 */
import { PosError } from '../../../core/contracts/errors';
import { CONNECTOR_MAX_BYTES, type RemoteConfig } from '../../../core/contracts/api/connectors';
import { httpRefusal } from '../../../core/connectors/http-refusal';
import { keyTokenAuthorization } from '../../../core/connectors/key-token';
import { checkEndpoint, hostOf } from '../../../core/providers/endpoint';
import { TransportError, boundedFetch, type BoundedResponse } from '../../../core/providers/transport';
import { sha256 } from '../../util/hash';
import { isLinkRefusal, linkAdvice, linkCause } from '../../util/link-refusal';
import { outboundFetch } from '../../util/outbound';
import { caldavGet, caldavProbe, caldavProblems, caldavPut, caldavRestore, type CaldavSnapshot, type DavSend } from './caldav';

export const REMOTE_TIMEOUT_MS = 30_000;

export interface RemoteSnapshot {
  bytes: Uint8Array | null;
  etag: string | null;
}

/** Contrôle de l'adresse du fichier distant (http ou https, sans identifiant dans l'adresse, liaison chiffrée hors du poste). */
export function remoteProblems(remote: RemoteConfig): string[] {
  const c = checkEndpoint(remote.url, remote.allowInsecure ?? false);
  const problems = [...c.problems];
  if (c.url) {
    try {
      decodeURIComponent(new URL(remote.url.trim()).pathname);
    } catch {
      problems.push('Adresse invalide : un « % » doit être suivi de deux chiffres hexadécimaux (écrivez « %25 » pour le caractère « % » lui-même).');
    }
  }
  if (remote.kind === 'caldav') problems.push(...caldavProblems(remote));
  if (remote.auth === 'basic' && !remote.username?.trim()) problems.push('Saisissez l’identifiant du compte (mot de passe d’application gardé dans le coffre du poste).');
  if (remote.auth === 'oauth2' && !remote.username?.trim()) problems.push('Saisissez l’identifiant du client donné par l’administrateur de l’outil.');
  return problems;
}

function headers(remote: RemoteConfig, secret: string | null, tokenHeader?: string): Record<string, string> {
  if (remote.auth === 'basic') {
    // D-JT-4 (CONN-JT2) : une source REST en Basic garde un jeton d'accès ou une clé d'API, pas un mot de passe d'application.
    if (!secret) throw new PosError('VALIDATION', remote.kind === 'rest' ? 'Aucun jeton d’accès ni clé d’API enregistré dans le coffre du poste pour cette connexion.' : 'Aucun mot de passe d’application enregistré dans le coffre du poste pour cette connexion.');
    return { authorization: `Basic ${Buffer.from(`${remote.username ?? ''}:${secret}`, 'utf8').toString('base64')}` };
  }
  if (remote.auth === 'bearer') {
    if (!secret) throw new PosError('VALIDATION', 'Aucun jeton enregistré dans le coffre du poste pour cette connexion.');
    // Descripteur à en-tête de jeton : le jeton part dans cet en-tête **à la place** de `Authorization` ; une valeur sur
    // plusieurs lignes est refusée avant l'envoi (le message ne reprend jamais le jeton).
    if (tokenHeader) {
      if (/[\r\n]/.test(secret)) throw new PosError('VALIDATION', 'Le jeton enregistré dans le coffre du poste contient un retour à la ligne : il n’est pas envoyé. Ressaisissez-le. Rien n’est lu ni écrit.');
      return { [tokenHeader.toLowerCase()]: secret };
    }
    return { authorization: `Bearer ${secret}` };
  }
  // « Clé et jeton » (CONN-JT2) : les deux parties de la valeur du coffre, dans l'en-tête seulement ; refus lisible, sans
  // secret, si l'une manque ou ne peut pas être envoyée (`key-token.ts`).
  // Connexion par la page de l'outil (D-585) : le jeton d'accès en vigueur, rendu par `tool-login.ts`.
  if (remote.auth === 'oauth2') {
    if (!secret) throw new PosError('VALIDATION', 'Cette connexion n’est pas reliée à l’outil : connectez-vous d’abord. Rien n’est lu ni écrit.');
    return { authorization: `Bearer ${secret}` };
  }
  if (remote.auth === 'key-token') return { authorization: keyTokenAuthorization(secret) };
  return {};
}

/** Délai de tout l'échange d'une connexion (réglage, sinon valeur par défaut). */
const timeoutOf = (remote: RemoteConfig) => (remote.timeoutSeconds ? remote.timeoutSeconds * 1000 : REMOTE_TIMEOUT_MS);

/** Un échange WebDAV par le transport borné unique (CH-36) : délai sur l'échange entier, corps compris. */
/**
 * Adresse d'un échange (MC10-M-1) : l'adresse configurée, ou une adresse **de même origine** et **sous** la collection
 * CalDAV (ou sous le dossier du fichier WebDAV). Toute autre adresse — même rendue par le serveur — est refusée avant
 * l'envoi : le secret ne part jamais ailleurs, ni en clair si l'adresse configurée est chiffrée.
 */
export function allowedUrl(remote: RemoteConfig, url: string): string | null {
  let base: URL;
  let target: URL;
  try {
    base = new URL(remote.url.trim());
    target = new URL(url, base);
  } catch {
    return 'adresse illisible';
  }
  if (target.origin !== base.origin) return `autre serveur « ${target.origin} »`;
  if (target.username || target.password) return 'identifiant dans l’adresse';
  // Racine : la collection CalDAV ; pour une source REST (tranche CF1a, fiche `connecteurs-familles` §2.4), le chemin de
  // base **terminé par « / »** (ajouté s'il manque) : la comparaison se fait sur une limite de segment (`/api/v4evil/x`
  // n'est pas sous `/api/v4`) ; sinon le dossier du fichier WebDAV. `target.pathname` est lu après résolution de « .. »
  // et de « %2e%2e » par le parseur d'adresse.
  const root =
    remote.kind === 'caldav' ? base.pathname : remote.kind === 'rest' ? (base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`) : base.pathname.replace(/[^/]*$/, '');
  if (!target.pathname.startsWith(root)) return 'hors de la collection configurée';
  return null;
}

/**
 * Reprise d'une lecture sur une connexion gardée ouverte que le serveur ferme au moment où la requête part (recette
 * Windows 38948936384) : le client HTTP de Node (`fetch`, undici) réutilise une connexion inactive tant que son propre
 * délai de garde n'est pas écoulé ; un serveur (ou un intermédiaire) qui la ferme au même instant — ou plus tôt qu'il ne
 * l'annonce, ou alors que la boucle d'événements du processus était retenue par un travail synchrone — coupe la
 * requête avant toute réponse (`ECONNRESET`, `EPIPE`, ou « other side closed » de undici : `UND_ERR_SOCKET`). Mesuré
 * sous Node 24.21 (undici 7.29.1, celui d'Electron 44), serveur hors de la boucle du client, requête partie à l'instant
 * où il ferme : 13 échecs sur 300, dont 12 `UND_ERR_SOCKET`. RFC 9112 § 9.3.1 : une requête idempotente peut être
 * renvoyée après une telle fermeture. Règle retenue, au plus juste :
 * - **méthodes de lecture seulement** (`GET`, `HEAD`, `OPTIONS`, `PROPFIND` : sans effet sur le serveur) ; jamais une
 *   écriture (`PUT`, `DELETE`), même conditionnelle — une écriture coupée reste un échec dit, rien n'est renvoyé ;
 * - **une seule reprise**, dans le délai restant de l'échange (le délai couvre toujours l'échange entier) ;
 * - seulement pour une coupure **avant toute réponse** (le transport n'a rendu ni statut ni en-tête) ;
 * - **jamais au premier échange avec un serveur** : une connexion ne peut être réutilisée que si un échange avec la
 *   même origine a abouti dans ce processus il y a moins de `KEEP_ALIVE_MAX_MS` (garde maximale d'une connexion
 *   inactive par undici, 10 min). Limite écrite : la reprise peut alors s'appliquer à une connexion neuve ouverte
 *   parce que l'ancienne a été fermée entre-temps — sans effet de bord, puisqu'il s'agit d'une lecture.
 * Ni refus d'adresse, ni délai, ni serveur injoignable dès la connexion (`ECONNREFUSED`, nom inconnu…) ne sont repris.
 */
// `REPORT` (RFC 3253 § 3.6, sûre et idempotente) : lecture d'un agenda par période (D-586).
const RETRYABLE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'PROPFIND', 'REPORT']);
const RESET_CODES = new Set(['ECONNRESET', 'EPIPE', 'UND_ERR_SOCKET']);
const KEEP_ALIVE_MAX_MS = 600_000;
/** Dernier échange abouti par origine (horloge du poste, ms) : seule trace de ce qui peut rester gardé ouvert. */
const lastExchange = new Map<string, number>();

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null; // adresse illisible : `fetch` la refusera, jamais reprise
  }
}

function mayReuseConnection(origin: string | null, now: number): boolean {
  const last = origin === null ? undefined : lastExchange.get(origin);
  return last !== undefined && now - last < KEEP_ALIVE_MAX_MS;
}

/**
 * Échec d'un échange, **sans texte** (tranche CF1a, fiche `connecteurs-familles` §2.6) : genre de l'échec et ce qu'on sait
 * de l'envoi. `sent: 'no'` seulement si la requête n'a certainement pas quitté le poste (adresse refusée avant l'envoi ;
 * échec de connexion : `ECONNREFUSED`, `ENOTFOUND`, `EHOSTUNREACH` ; certificat du serveur refusé, D-617 ; proxy qui ne laisse pas passer, D-652) ; `'maybe'` pour un délai, une coupure ou une réponse
 * trop grosse : pour une écriture, l'issue est alors **inconnue**. Le statut HTTP reste dans la réponse.
 */
export interface ExchangeFailure {
  kind: 'refused-url' | 'unreachable' | 'refused-link' | 'timeout' | 'reset' | 'too-large';
  sent: 'no' | 'maybe';
  code: string | null;
}
export type TypedExchange = { ok: true; response: BoundedResponse } | { ok: false; failure: ExchangeFailure };
export interface ExchangeOptions {
  /** Taille maximale du corps de cette réponse (défaut : `CONNECTOR_MAX_BYTES`) ; une source passe son budget restant. */
  maxBytes?: number;
  /** Nom de l'en-tête qui porte le jeton (`auth: bearer`) à la place de `Authorization` : celui du descripteur d'une source. */
  tokenHeader?: string | undefined;
}
const NOT_SENT_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH']);

/**
 * Un échange borné (transport unique, CH-36), sans texte. Toute adresse autre que `remote.url` est contrôlée **avant
 * l'envoi** (`allowedUrl`) : refusée, aucune requête ne part et le secret non plus. Reprise unique d'une lecture coupée
 * avant toute réponse, sur une connexion qui a pu être réutilisée (voir `RETRYABLE_METHODS`) ; jamais pour une écriture.
 * Secret manquant : refus lisible (`PosError`) avant tout appel.
 */
export async function exchangeTyped(
  remote: RemoteConfig,
  secret: string | null,
  method: string,
  extra: Record<string, string> = {},
  body?: Uint8Array | string,
  url = remote.url,
  opts: ExchangeOptions = {},
): Promise<TypedExchange> {
  if (url !== remote.url && allowedUrl(remote, url)) return { ok: false, failure: { kind: 'refused-url', sent: 'no', code: null } };
  // Secret manquant : refus lisible avant tout appel.
  const auth = headers(remote, secret, opts.tokenHeader);
  const timeoutMs = timeoutOf(remote);
  const origin = originOf(url);
  const deadline = Date.now() + timeoutMs;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await boundedFetch(outboundFetch, { method, url, headers: { ...auth, ...extra }, body }, { timeoutMs: Math.max(1, deadline - Date.now()), maxBytes: opts.maxBytes ?? CONNECTOR_MAX_BYTES });
      if (origin !== null) lastExchange.set(origin, Date.now());
      return { ok: true, response: res };
    } catch (e) {
      if (!(e instanceof TransportError)) throw e;
      if (e.kind === 'timeout') return { ok: false, failure: { kind: 'timeout', sent: 'maybe', code: null } };
      if (e.kind === 'too_large') return { ok: false, failure: { kind: 'too-large', sent: 'maybe', code: null } };
      // Coupure avant toute réponse (`code` n'est relevé que lorsque `fetch` lui-même échoue) d'une lecture, sur une
      // connexion qui a pu être réutilisée : une reprise, une seule.
      const now = Date.now();
      if (attempt === 1 && e.code !== null && RESET_CODES.has(e.code) && RETRYABLE_METHODS.has(method.toUpperCase()) && mayReuseConnection(origin, now) && deadline - now > 0) continue;
      if (e.code !== null && NOT_SENT_CODES.has(e.code)) return { ok: false, failure: { kind: 'unreachable', sent: 'no', code: e.code } };
      if (isLinkRefusal(e.code)) return { ok: false, failure: { kind: 'refused-link', sent: 'no', code: e.code } };
      return { ok: false, failure: { kind: 'reset', sent: 'maybe', code: e.code } };
    }
  }
}

/**
 * Échange avec textes (WebDAV, CalDAV, lecture d'une source) : enveloppe d'`exchangeTyped` qui garde les messages
 * d'avant (« rien n'a été modifié »), vrais pour une lecture. Une écriture qui doit distinguer une issue inconnue appelle
 * `exchangeTyped`.
 */
export async function exchange(
  remote: RemoteConfig,
  secret: string | null,
  method: string,
  extra: Record<string, string> = {},
  body?: Uint8Array | string,
  url = remote.url,
  opts: ExchangeOptions = {},
): Promise<BoundedResponse> {
  const r = await exchangeTyped(remote, secret, method, extra, body, url, opts);
  if (r.ok) return r.response;
  const f = r.failure;
  if (f.kind === 'refused-url') throw new PosError('CONFLICT', `Le serveur désigne une adresse refusée (${allowedUrl(remote, url) ?? 'adresse refusée'}) : aucune requête n’y est envoyée, le secret non plus. Rien n’a été modifié.`);
  if (f.kind === 'timeout') throw new PosError('CONFLICT', `Le serveur « ${hostOf(url)} » n’a pas répondu entièrement dans le délai de ${Math.round(timeoutOf(remote) / 1000)} s : rien n’a été modifié. Relancez l’analyse.`);
  if (f.kind === 'too-large') throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${CONNECTOR_MAX_BYTES / 1024 / 1024} Mo pour un connecteur.`);
  if (f.kind === 'refused-link') throw new PosError('CONFLICT', `Serveur « ${hostOf(url)} » : ${linkCause(f.code)}.${linkAdvice(f.code)} Rien n’a été envoyé ni modifié.`);
  throw new PosError('CONFLICT', `Serveur « ${hostOf(url)} » injoignable${f.code ? ` (${f.code})` : ''} : vérifiez l’adresse et le réseau. Rien n’a été modifié.`);
}

/** Alias interne des échanges WebDAV et CalDAV (comportement et textes inchangés). */
const send = exchange;

/** Erreur HTTP lisible (jamais de secret ; le corps de la réponse n'est jamais repris). */
function httpProblem(res: { status: number }, what: string): PosError {
  const s = res.status;
  const refused = httpRefusal(s, 'le serveur', { login: 'Vérifiez l’identifiant et le secret enregistrés.', rights: 'Vérifiez les droits de ce compte à cette adresse.' });
  if (refused) return new PosError('CONFLICT', `${what} : ${refused} Rien n’a été modifié.`);
  if (s >= 300 && s < 400) return new PosError('CONFLICT', `${what} : le serveur répond par une redirection (${s}), jamais suivie automatiquement. Vérifiez l’adresse. Rien n’a été modifié.`);
  if (s === 409) return new PosError('NOT_FOUND', `${what} : le dossier du fichier n’existe pas sur le serveur (409). Rien n’a été modifié.`);
  if (s === 412) return new PosError('CONFLICT', `${what} : le fichier a été modifié sur le serveur depuis sa lecture (412). Rien n’a été modifié ; relancez l’analyse.`);
  if (s === 507) return new PosError('CONFLICT', `${what} : espace insuffisant sur le serveur (507). Rien n’a été modifié.`);
  if (s >= 500) return new PosError('CONFLICT', `${what} : erreur du serveur (${s}). Réessayez plus tard ; rien n’a été modifié.`);
  return new PosError('CONFLICT', `${what} : réponse inattendue du serveur (${s}). Rien n’a été modifié.`);
}

/** Échanges d'une connexion CalDAV (mêmes authentification, délai, taille et causes que WebDAV). */
const davSend = (remote: RemoteConfig, secret: string | null): DavSend => (method, extra, body, url) => send(remote, secret, method, extra, body, url);

/** Lecture du fichier distant : octets et ETag ; `bytes: null` si le fichier n'existe pas encore. CalDAV : collection assemblée. */
export async function remoteGet(remote: RemoteConfig, secret: string | null): Promise<RemoteSnapshot> {
  if (remote.kind === 'caldav') return caldavGet(remote, davSend(remote, secret), httpProblem);
  const res = await send(remote, secret, 'GET');
  if (res.status === 404) return { bytes: null, etag: null };
  if (res.status !== 200) throw httpProblem(res, 'Lecture du fichier distant');
  return { bytes: res.body, etag: res.headers.get('etag') };
}

/**
 * Écriture conditionnelle : échoue (CONFLICT) si le fichier distant n'est plus celui qui a été lu. Rend l'ETag écrit
 * (ou `null` si le serveur n'en donne pas).
 */
export async function remotePut(remote: RemoteConfig, secret: string | null, content: Uint8Array, expected: RemoteSnapshot): Promise<string | null> {
  if (remote.kind === 'caldav') return caldavPut(remote, davSend(remote, secret), httpProblem, content, expected as CaldavSnapshot);
  const conditions: Record<string, string> = {};
  if (!expected.bytes) conditions['if-none-match'] = '*';
  else if (expected.etag) conditions['if-match'] = expected.etag;
  else {
    // Serveur sans ETag : relecture et comparaison juste avant l'écriture.
    const now = await remoteGet(remote, secret);
    if (!now.bytes || sha256(now.bytes) !== sha256(expected.bytes)) {
      throw new PosError('CONFLICT', 'Le fichier distant a été modifié depuis sa lecture : rien n’a été modifié. Relancez l’analyse.');
    }
  }
  const res = await send(remote, secret, 'PUT', { 'content-type': 'application/octet-stream', ...conditions }, content);
  if (res.status === 412) throw httpProblem(res, 'Écriture du fichier distant');
  if (res.status !== 200 && res.status !== 201 && res.status !== 204) throw httpProblem(res, 'Écriture du fichier distant');
  return res.headers.get('etag');
}

/**
 * Remise en état après un échec : version précédente réécrite, ou fichier créé retiré, seulement si le fichier distant
 * est toujours celui que Project OS a écrit (`If-Match`, ou relecture sans ETag). `null` si c'est fait, sinon la cause.
 */
export async function remoteRestore(remote: RemoteConfig, secret: string | null, previous: RemoteSnapshot, written: Uint8Array, writtenEtag: string | null): Promise<string | null> {
  if (remote.kind === 'caldav') return caldavRestore(remote, davSend(remote, secret), previous as CaldavSnapshot, writtenEtag);
  try {
    if (!writtenEtag) {
      const now = await remoteGet(remote, secret);
      if (!now.bytes || sha256(now.bytes) !== sha256(written)) {
        return 'le fichier distant a été modifié depuis l’écriture : il n’a pas été remis en état, pour ne pas écraser cette modification';
      }
    }
    const cond: Record<string, string> = writtenEtag ? { 'if-match': writtenEtag } : {};
    const res = previous.bytes
      ? await send(remote, secret, 'PUT', { 'content-type': 'application/octet-stream', ...cond }, previous.bytes)
      : await send(remote, secret, 'DELETE', cond);
    if (res.status >= 200 && res.status < 300) return null;
    return `le serveur a refusé la remise en état (${res.status})`;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** Test explicite : accès, présence du fichier (ou de son dossier), aucune écriture. */
export async function remoteProbe(remote: RemoteConfig, secret: string | null): Promise<{ label: string; ok: boolean; detail: string }[]> {
  const steps: { label: string; ok: boolean; detail: string }[] = [];
  const problems = remoteProblems(remote);
  steps.push({ label: 'Adresse', ok: problems.length === 0, detail: problems.length ? problems.join(' ') : hostOf(remote.url) });
  if (problems.length) return steps;
  if (remote.kind === 'caldav') return [...steps, ...(await caldavProbe(remote, davSend(remote, secret), httpProblem))];
  const depth0 = { depth: '0', 'content-type': 'application/xml' };
  const body = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:getetag/><d:getcontentlength/></d:prop></d:propfind>';
  const res = await send(remote, secret, 'PROPFIND', depth0, body);
  if (res.status === 207) {
    steps.push({ label: 'Fichier', ok: true, detail: 'Présent sur le serveur (accès accordé).' });
    return steps;
  }
  if (res.status !== 404) {
    steps.push({ label: 'Fichier', ok: false, detail: httpProblem(res, 'Accès au fichier').message });
    return steps;
  }
  const parent = remote.url.replace(/[^/]+$/, '');
  const up = await send(remote, secret, 'PROPFIND', depth0, body, parent);
  steps.push(
    up.status === 207
      ? { label: 'Fichier', ok: true, detail: 'Absent : il sera créé à la première synchronisation confirmée (dossier accessible).' }
      : { label: 'Dossier', ok: false, detail: httpProblem(up, 'Accès au dossier').message },
  );
  return steps;
}
