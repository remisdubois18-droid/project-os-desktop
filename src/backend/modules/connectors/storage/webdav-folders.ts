/**
 * Dossier Nextcloud ou WebDAV comme emplacement de documents (D-587). Transport : celui des connecteurs WebDAV
 * (`remote.ts`), donc même serveur et même dossier, redirection jamais suivie, délai et taille bornés.
 *
 * Jamais de remplacement : le nom est cherché avant l'envoi, puis `PUT` part avec `If-None-Match: *` (RFC 9110). La page
 * WebDAV de Nextcloud (https://docs.nextcloud.com/server/stable/developer_manual/client_apis/WebDAV/basic.html, lue le
 * 2026-12-24) ne parle pas de cette condition. Un serveur qui l'ignorerait répondrait 204 ou 200 : c'est dit à la personne.
 */
import type { RemoteConfig } from '../../../../core/contracts/api/connectors';
import { PosError } from '../../../../core/contracts/errors';
import { plural } from '../../../../core/domain/text';
import { STORAGE_FILE_MAX_BYTES, STORAGE_FOLDER_MAX_ENTRIES, STORAGE_ROOT, sortStorageEntries } from '../../../../core/connectors/storage/files';
import { PROPFIND_BODY, elementUrl, folderAddress, lastName, parentOf, readListing, type WebdavListing } from '../../../../core/connectors/storage/webdav';
import { scrubSecrets, type BoundedResponse } from '../../../../core/providers/transport';
import { linkCause } from '../../../util/link-refusal';
import { exchangeTyped } from '../remote';
import { StorageOutcomeUnknown, nameTakenError, tooBig, type StorageAdapter } from './adapter';

const PLACE = 'dossier';
const LIST_MAX_BYTES = 16 * 1024 * 1024;

export interface WebdavAccount {
  id: string;
  label: string;
  url: string;
  username: string;
}

function refused(res: { status: number }, what: string): PosError {
  const s = res.status;
  if (s === 401) return new PosError('CONFLICT', `${what} : identifiant ou mot de passe d’application refusé par le serveur.`);
  if (s === 403) return new PosError('FORBIDDEN', `${what} : le serveur ne le permet pas dans ce dossier.`);
  if (s === 429) return new PosError('CONFLICT', `${what} : trop d’essais ou de demandes en peu de temps (429). Attendez une demi-heure, puis réessayez.`);
  if (s === 404 || s === 409) return new PosError('NOT_FOUND', `${what} : introuvable sur le serveur.`);
  if (s >= 300 && s < 400) return new PosError('CONFLICT', `${what} : le serveur renvoie vers une autre adresse, jamais suivie. Vérifiez l’adresse du dossier.`);
  if (s === 423) return new PosError('CONFLICT', `${what} : élément verrouillé sur le serveur.`);
  if (s === 507) return new PosError('CONFLICT', `${what} : place insuffisante sur le serveur.`);
  return new PosError('CONFLICT', `${what} : réponse ${s} du serveur.`);
}

export function webdavStore(account: WebdavAccount, password: string): StorageAdapter {
  const base = folderAddress(account.url);
  const remote = (timeoutSeconds: number): RemoteConfig => ({ kind: 'webdav', url: base, auth: 'basic', username: account.username, timeoutSeconds });

  const urlOf = (id: string): string => {
    const url = elementUrl(base, id);
    if (url === null) throw new PosError('VALIDATION', 'Emplacement ou nom de fichier refusé. Rien n’a été lu ni envoyé.');
    return url;
  };
  const check = (placeId: string) => {
    if (placeId !== PLACE) throw new PosError('VALIDATION', 'Emplacement inconnu. Rien n’a été lu ni envoyé.');
  };
  const folderIdOf = (id: string) => (id === STORAGE_ROOT || id.endsWith('/') ? id : `${id}/`);

  const ask = async (method: string, url: string, headers: Record<string, string>, body: string | Uint8Array | undefined, what: string, transfer = false): Promise<BoundedResponse> => {
    const r = await exchangeTyped(remote(transfer ? 300 : 30), password, method, headers, body, url, { maxBytes: transfer ? STORAGE_FILE_MAX_BYTES : LIST_MAX_BYTES });
    if (r.ok) return r.response;
    const cause = { 'refused-url': 'adresse refusée', unreachable: 'serveur injoignable', 'refused-link': linkCause(r.failure.code), timeout: 'pas de réponse dans le délai', reset: 'liaison coupée', 'too-large': 'réponse trop grosse' }[r.failure.kind];
    if (method === 'PUT' && r.failure.sent === 'maybe') throw new StorageOutcomeUnknown(`${what} : ${cause}.`);
    throw new PosError('CONFLICT', `${what} : ${cause}. Rien n’a été ${method === 'PUT' ? 'envoyé' : 'lu'}.`);
  };

  /** Propriétés d'un élément (profondeur 0) ou d'un dossier et de son contenu (profondeur 1) ; `null` : absent. */
  const list = async (id: string, depth: '0' | '1', what: string): Promise<{ listing: WebdavListing; size: number | null } | null> => {
    const url = urlOf(id);
    const res = await ask('PROPFIND', url, { depth, 'content-type': 'application/xml; charset=utf-8' }, PROPFIND_BODY, what);
    if (res.status === 404) return null;
    if (res.status !== 207) throw refused(res, what);
    const xml = new TextDecoder().decode(res.body);
    const listing = readListing(xml, base, url);
    if (listing.self === null) throw new PosError('CONFLICT', `${what} : réponse inattendue du serveur. Est-ce bien l’adresse d’un dossier WebDAV ?`);
    const size = Number(/<(?:[\w.-]+:)?getcontentlength(?:\s[^>]*)?>\s*(\d{1,15})\s*</i.exec(xml)?.[1] ?? NaN);
    return { listing, size: Number.isFinite(size) ? size : null };
  };
  const folderAt = async (folderId: string, depth: '0' | '1'): Promise<{ id: string; name: string; listing: WebdavListing }> => {
    const id = folderIdOf(folderId);
    const found = await list(id, depth, 'Lecture du dossier');
    if (!found) throw new PosError('NOT_FOUND', 'Ce dossier n’existe pas sur le serveur. Vérifiez son adresse.');
    if (found.listing.self !== 'folder') throw new PosError('VALIDATION', 'Cet élément n’est pas un dossier. Rien n’a été lu ni envoyé.');
    return { id, name: id === STORAGE_ROOT ? account.label : lastName(id), listing: found.listing };
  };
  const childId = (folderId: string, fileName: string) => `${folderId === STORAGE_ROOT ? '' : folderIdOf(folderId)}${fileName}`;

  return {
    label: 'Dossier WebDAV',
    destination: new URL(base).host,
    from: account.username,
    identity: [account.id, base, account.username],

    places: () => Promise.resolve({ places: [{ id: PLACE, label: account.label }], problems: [] }),

    async folder(placeId, folderId) {
      check(placeId);
      const f = await folderAt(folderId, '1');
      const problems: string[] = [];
      if (f.listing.rejected) problems.push(`${plural(f.listing.rejected, 'élément illisible écarté', 'éléments illisibles écartés')}.`);
      if (f.listing.entries.length > STORAGE_FOLDER_MAX_ENTRIES) problems.push(`Dossier de plus de ${STORAGE_FOLDER_MAX_ENTRIES} éléments : les autres ne sont pas montrés.`);
      return { id: f.id, name: f.name, parentId: parentOf(f.id), depositable: true, entries: sortStorageEntries(f.listing.entries).slice(0, STORAGE_FOLDER_MAX_ENTRIES), problems };
    },

    async target(placeId, folderId, fileName) {
      check(placeId);
      const f = await folderAt(folderId, '0');
      return { folderId: f.id, folderName: f.name, nameTaken: (await list(childId(f.id, fileName), '0', 'Lecture du dossier')) !== null };
    },

    async put(placeId, folderId, fileName, bytes) {
      check(placeId);
      const id = childId(folderId, fileName);
      const what = 'Dépôt du document';
      const res = await ask('PUT', urlOf(id), { 'content-type': 'application/octet-stream', 'if-none-match': '*' }, bytes, what, true);
      if (res.status === 412) throw nameTakenError(fileName);
      if (res.status >= 500 && res.status !== 507) throw new StorageOutcomeUnknown(refused(res, what).message);
      if (res.status !== 200 && res.status !== 201 && res.status !== 204) throw new PosError('CONFLICT', `${refused(res, what).message} Rien n’a été envoyé.`);
      // Seul 201 dit qu'un fichier a été créé : le nom, libre à l'instant, a pu être pris entre-temps.
      return { itemId: id, webUrl: null, warning: res.status === 201 ? null : 'Le serveur dit avoir modifié un fichier au lieu d’en créer un. Vérifiez ce fichier et ses versions sur le serveur.' };
    },

    async read(placeId, itemId, format) {
      check(placeId);
      if (format) throw new PosError('VALIDATION', 'Ce fichier se reprend tel quel, sans changer de format. Rien n’a été écrit.');
      const what = 'Lecture du fichier';
      const found = await list(itemId, '0', what);
      if (!found) throw new PosError('NOT_FOUND', 'Ce fichier n’est plus sur le serveur. Rien n’a été écrit.');
      if (found.listing.self !== 'file') throw new PosError('VALIDATION', 'Cet élément est un dossier : choisissez un fichier. Rien n’a été écrit.');
      if (found.size !== null && found.size > STORAGE_FILE_MAX_BYTES) throw tooBig(found.size, STORAGE_FILE_MAX_BYTES, 'une reprise');
      const res = await ask('GET', urlOf(itemId), {}, undefined, what, true);
      if (res.status !== 200) throw refused(res, what);
      return { name: lastName(itemId), bytes: res.body };
    },

    scrub: (message) => scrubSecrets(message, [password, Buffer.from(`${account.username}:${password}`, 'utf8').toString('base64')]),
  };
}
