/**
 * Transport réseau des connecteurs (lot P2) : le fichier d'échange d'une connexion (tableur CSV ou XLSX, agenda ICS)
 * placé sur un **serveur WebDAV** (RFC 4918 ; dont Nextcloud). Le moteur de synchronisation est inchangé : ce module
 * ne fait que lire et écrire des octets.
 *
 * - Lecture : `GET` → octets et `ETag` (404 : fichier absent). Taille bornée (limite des fichiers d'échange).
 * - Écriture : `PUT` **conditionnel** — `If-Match: <ETag lu>` (ou `If-None-Match: *` pour un fichier absent) — : une
 *   modification concurrente sur le serveur est refusée (412), jamais écrasée. Serveur sans `ETag` : le fichier est
 *   relu juste avant l'écriture et comparé (empreinte), fenêtre de concurrence réduite (limite écrite).
 * - Remise en état après un échec : `PUT` de la version précédente (ou `DELETE` d'un fichier créé), conditionnel.
 * - Test : `PROPFIND` (profondeur 0) du fichier, sinon du dossier parent.
 * - Redirections jamais suivies (un secret ne part jamais vers une autre adresse) ; délai maximal ; causes lisibles.
 */
import { PosError } from '../../../core/contracts/errors';
import { CONNECTOR_MAX_BYTES, type RemoteConfig } from '../../../core/contracts/api/connectors';
import { checkEndpoint } from '../../../core/providers/endpoint';
import { sha256 } from '../../util/hash';

export const REMOTE_TIMEOUT_MS = 30_000;

export interface RemoteSnapshot {
  bytes: Uint8Array | null;
  etag: string | null;
}

/** Contrôle de l'adresse du fichier distant (http ou https, sans identifiant dans l'adresse, liaison chiffrée hors du poste). */
export function remoteProblems(remote: RemoteConfig): string[] {
  const c = checkEndpoint(remote.url, remote.allowInsecure ?? false);
  const problems = [...c.problems];
  if (remote.auth === 'basic' && !remote.username?.trim()) problems.push('Saisissez l’identifiant du compte (mot de passe d’application gardé dans le coffre du poste).');
  return problems;
}

function headers(remote: RemoteConfig, secret: string | null): Record<string, string> {
  if (remote.auth === 'basic') {
    if (!secret) throw new PosError('VALIDATION', 'Aucun mot de passe d’application enregistré dans le coffre du poste pour cette connexion.');
    return { authorization: `Basic ${Buffer.from(`${remote.username ?? ''}:${secret}`, 'utf8').toString('base64')}` };
  }
  if (remote.auth === 'bearer') {
    if (!secret) throw new PosError('VALIDATION', 'Aucun jeton enregistré dans le coffre du poste pour cette connexion.');
    return { authorization: `Bearer ${secret}` };
  }
  return {};
}

const host = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

async function send(remote: RemoteConfig, secret: string | null, method: string, extra: Record<string, string> = {}, body?: Uint8Array | string, url = remote.url): Promise<Response> {
  // Secret manquant : refus lisible avant tout appel.
  const auth = headers(remote, secret);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
  try {
    return await fetch(url, { method, headers: { ...auth, ...extra }, ...(body !== undefined ? { body } : {}), redirect: 'manual', signal: controller.signal });
  } catch (e) {
    if (controller.signal.aborted) throw new PosError('CONFLICT', `Le serveur « ${host(url)} » n’a pas répondu dans le délai de ${REMOTE_TIMEOUT_MS / 1000} s : rien n’a été modifié. Relancez l’analyse.`);
    const code = (e as { cause?: { code?: string } }).cause?.code;
    throw new PosError('CONFLICT', `Serveur « ${host(url)} » injoignable${code ? ` (${code})` : ''} : vérifiez l’adresse et le réseau. Rien n’a été modifié.`);
  } finally {
    clearTimeout(timer);
  }
}

/** Erreur HTTP lisible (jamais de secret). */
function httpProblem(res: Response, what: string): PosError {
  const s = res.status;
  if (s === 401 || s === 403) return new PosError('CONFLICT', `${what} : accès refusé par le serveur (${s}). Vérifiez l’identifiant et le secret enregistrés. Rien n’a été modifié.`);
  if (s >= 300 && s < 400) return new PosError('CONFLICT', `${what} : le serveur répond par une redirection (${s}), jamais suivie automatiquement. Vérifiez l’adresse. Rien n’a été modifié.`);
  if (s === 409) return new PosError('NOT_FOUND', `${what} : le dossier du fichier n’existe pas sur le serveur (409). Rien n’a été modifié.`);
  if (s === 412) return new PosError('CONFLICT', `${what} : le fichier a été modifié sur le serveur depuis sa lecture (412). Rien n’a été modifié ; relancez l’analyse.`);
  if (s === 507) return new PosError('CONFLICT', `${what} : espace insuffisant sur le serveur (507). Rien n’a été modifié.`);
  if (s >= 500) return new PosError('CONFLICT', `${what} : erreur du serveur (${s}). Réessayez plus tard ; rien n’a été modifié.`);
  return new PosError('CONFLICT', `${what} : réponse inattendue du serveur (${s}). Rien n’a été modifié.`);
}

async function readBody(res: Response): Promise<Uint8Array> {
  const reader = res.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > CONNECTOR_MAX_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale de ${CONNECTOR_MAX_BYTES / 1024 / 1024} Mo pour un connecteur.`);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

/** Lecture du fichier distant : octets et ETag ; `bytes: null` si le fichier n'existe pas encore. */
export async function remoteGet(remote: RemoteConfig, secret: string | null): Promise<RemoteSnapshot> {
  const res = await send(remote, secret, 'GET');
  if (res.status === 404) {
    await res.body?.cancel().catch(() => undefined);
    return { bytes: null, etag: null };
  }
  if (res.status !== 200) {
    await res.body?.cancel().catch(() => undefined);
    throw httpProblem(res, 'Lecture du fichier distant');
  }
  const bytes = await readBody(res);
  return { bytes, etag: res.headers.get('etag') };
}

/**
 * Écriture conditionnelle : échoue (CONFLICT) si le fichier distant n'est plus celui qui a été lu. Rend l'ETag écrit
 * (ou `null` si le serveur n'en donne pas).
 */
export async function remotePut(remote: RemoteConfig, secret: string | null, content: Uint8Array, expected: RemoteSnapshot): Promise<string | null> {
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
  await res.body?.cancel().catch(() => undefined);
  if (res.status === 412) throw httpProblem(res, 'Écriture du fichier distant');
  if (res.status !== 200 && res.status !== 201 && res.status !== 204) throw httpProblem(res, 'Écriture du fichier distant');
  return res.headers.get('etag');
}

/** Remise en état après un échec : version précédente réécrite, ou fichier créé retiré. `null` si c'est fait, sinon la cause. */
export async function remoteRestore(remote: RemoteConfig, secret: string | null, previous: RemoteSnapshot, writtenEtag: string | null): Promise<string | null> {
  try {
    const cond: Record<string, string> = writtenEtag ? { 'if-match': writtenEtag } : {};
    const res = previous.bytes
      ? await send(remote, secret, 'PUT', { 'content-type': 'application/octet-stream', ...cond }, previous.bytes)
      : await send(remote, secret, 'DELETE', cond);
    await res.body?.cancel().catch(() => undefined);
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
  steps.push({ label: 'Adresse', ok: problems.length === 0, detail: problems.length ? problems.join(' ') : host(remote.url) });
  if (problems.length) return steps;
  const depth0 = { depth: '0', 'content-type': 'application/xml' };
  const body = '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:getetag/><d:getcontentlength/></d:prop></d:propfind>';
  const res = await send(remote, secret, 'PROPFIND', depth0, body);
  await res.body?.cancel().catch(() => undefined);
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
  await up.body?.cancel().catch(() => undefined);
  steps.push(
    up.status === 207
      ? { label: 'Fichier', ok: true, detail: 'Absent : il sera créé à la première synchronisation confirmée (dossier accessible).' }
      : { label: 'Dossier', ok: false, detail: httpProblem(up, 'Accès au dossier').message },
  );
  return steps;
}
