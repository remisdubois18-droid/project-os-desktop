/**
 * Google Drive comme emplacement de documents (D-587).
 *
 * - Usage `own` (portée `drive.file`) : Google ne montre à Project OS que les fichiers qu'il a déposés. Pas de dossiers à
 *   parcourir : une liste, et un dépôt à la racine de « Mon Drive ».
 * - Usage `all` (portée restreinte `drive`) : « Mon Drive » et les Drive partagés. « Partagés avec moi » n'est pas couvert.
 * - Un nom n'est pas unique dans un dossier Drive : créer ne remplace jamais. Le nom est cherché avant l'envoi, pour ne pas
 *   poser un doublon ; deux dépôts au même instant peuvent encore en laisser un.
 *
 * Documentation lue le 2026-12-24 : https://developers.google.com/workspace/drive/api/guides/manage-uploads,
 * https://developers.google.com/workspace/drive/api/guides/manage-downloads,
 * https://developers.google.com/workspace/drive/api/guides/search-files et
 * https://developers.google.com/workspace/drive/api/guides/enable-shareddrives.
 */
import { DRIVE_EXPORT_MIME, DRIVE_FILE_FIELDS, DRIVE_FOLDER, DRIVE_ID, driveExports, driveQuoted, readDriveFile } from '../../../../core/connectors/google/drive';
import { safeWebUrl } from '../../../../core/connectors/microsoft/files';
import { STORAGE_EXPORT_LABELS, STORAGE_FILE_MAX_BYTES, STORAGE_FOLDER_MAX_ENTRIES, STORAGE_ROOT, sortStorageEntries, type StorageEntry } from '../../../../core/connectors/storage/files';
import { PosError } from '../../../../core/contracts/errors';
import { plural } from '../../../../core/domain/text';
import { scrubSecrets, type BoundedResponse } from '../../../../core/providers/transport';
import { StorageOutcomeUnknown, tooBig, type StorageAdapter } from '../storage/adapter';
import type { GoogleAccountService } from './account';
import { GoogleTransportFailure, googleEndpoints, googleJson, type GoogleRequest } from './api';

const FILES = '/drive/v3/files';
const MINE = 'mon-drive';
const OWN = 'deposes';
const PLACES: Record<string, string> = { [MINE]: 'Mon Drive', [OWN]: 'Fichiers déposés par Project OS' };
const MAX_PAGES = 50;

/** Compte vérifié (connecté, à soi, usage Drive accordé), puis emplacement. */
export async function googleDriveStore(accounts: GoogleAccountService, id: string): Promise<StorageAdapter> {
  const account = await accounts.using(id, 'drive');
  const all = accounts.usesOf(account).drive === 'all';

  const send = async (req: GoogleRequest, what: string): Promise<BoundedResponse> => {
    const res = await accounts.request(id, req);
    if (res.status !== 200) throw accounts.problem(id, res, what);
    return res;
  };
  const read = async (path: string, query: Record<string, string>, what: string) => googleJson(await send({ method: 'GET', target: `${path}?${new URLSearchParams(query).toString()}` }, what));

  /** Liste paginée, bornée à `max` éléments (jamais coupée sans le dire). */
  const readAll = async (path: string, key: string, query: Record<string, string>, what: string, max: number): Promise<{ values: unknown[]; truncated: boolean }> => {
    const values: unknown[] = [];
    let pageToken: string | null = null;
    let incomplete = false;
    for (let page = 0; ; page++) {
      const body = await read(path, { ...query, ...(pageToken ? { pageToken } : {}) }, what);
      if (!Array.isArray(body[key])) throw new PosError('CONFLICT', `${what} : réponse inattendue de Google. Rien n’a été lu.`);
      values.push(...(body[key] as unknown[]));
      incomplete ||= body.incompleteSearch === true;
      pageToken = typeof body.nextPageToken === 'string' && body.nextPageToken ? body.nextPageToken : null;
      if (!pageToken || values.length >= max || page + 1 >= MAX_PAGES) return { values: values.slice(0, max), truncated: incomplete || !!pageToken || values.length > max };
    }
  };

  const driveId = (v: string): string => {
    if (!DRIVE_ID.test(v)) throw new PosError('VALIDATION', 'Emplacement ou élément Google Drive invalide. Rien n’a été lu ni envoyé.');
    return v;
  };
  /** Emplacement permis par l'usage du compte ; rend le Drive partagé, ou `null` pour « Mon Drive » et la liste déposée. */
  const sharedOf = (placeId: string): string | null => {
    if (placeId === (all ? MINE : OWN)) return null;
    if (!all || placeId in PLACES) throw new PosError('VALIDATION', 'Cet emplacement ne correspond pas à l’usage Drive de ce compte. Rien n’a été lu ni envoyé.');
    return driveId(placeId);
  };
  /** Portée d'une recherche : un Drive partagé se cherche seul et explicitement. */
  const corpus = (shared: string | null): Record<string, string> => (shared ? { corpora: 'drive', driveId: shared, includeItemsFromAllDrives: 'true', supportsAllDrives: 'true' } : {});

  /** Élément relu, refusé s'il n'est pas dans l'emplacement choisi ou s'il est à la corbeille. */
  const meta = async (placeId: string, itemId: string, what: string): Promise<Record<string, unknown>> => {
    const shared = sharedOf(placeId);
    const m = await read(`${FILES}/${driveId(itemId)}`, { fields: DRIVE_FILE_FIELDS, supportsAllDrives: 'true' }, what);
    if ((typeof m.driveId === 'string' ? m.driveId : null) !== shared || m.trashed === true || typeof m.id !== 'string' || !DRIVE_ID.test(m.id)) throw new PosError('NOT_FOUND', `${what} : cet élément n’est plus dans cet emplacement. Rien n’a été lu ni envoyé.`);
    return m;
  };

  interface FolderMeta {
    id: string;
    name: string;
    parentId: string | null;
    depositable: boolean;
  }
  const folderMeta = async (placeId: string, folderId: string): Promise<FolderMeta> => {
    const shared = sharedOf(placeId);
    if (!all) {
      if (folderId !== STORAGE_ROOT) throw new PosError('VALIDATION', 'Ce compte ne voit que les fichiers déposés par Project OS : il n’y a pas de dossier à ouvrir.');
      return { id: STORAGE_ROOT, name: PLACES[OWN]!, parentId: null, depositable: true };
    }
    const canAdd = (m: Record<string, unknown>) => (m.capabilities as Record<string, unknown> | undefined)?.canAddChildren !== false;
    if (shared && (folderId === STORAGE_ROOT || folderId === shared)) {
      const m = await read(`/drive/v3/drives/${shared}`, { fields: 'id,name,capabilities(canAddChildren)' }, 'Lecture du Drive partagé');
      return { id: shared, name: typeof m.name === 'string' && m.name ? m.name : 'Drive partagé', parentId: null, depositable: canAdd(m) };
    }
    const m = await meta(placeId, folderId, 'Lecture du dossier');
    if (m.mimeType !== DRIVE_FOLDER) throw new PosError('VALIDATION', 'Cet élément n’est pas un dossier. Rien n’a été lu ni envoyé.');
    const parent: unknown = Array.isArray(m.parents) ? m.parents[0] : null;
    const parentId = typeof parent === 'string' && DRIVE_ID.test(parent) ? parent : null;
    return { id: m.id as string, name: parentId ? String(m.name ?? 'Dossier') : PLACES[MINE]!, parentId, depositable: canAdd(m) };
  };

  const labelOf = (m: FolderMeta) => (all ? m.name : 'Mon Drive');

  return {
    label: 'Google Drive',
    destination: new URL(googleEndpoints().api).host,
    from: account.username ?? account.label,
    identity: [account.id, account.client_id, account.username, account.uses],

    async places() {
      if (!all) return { places: [{ id: OWN, label: PLACES[OWN]! }], problems: ['Google ne montre ici que les fichiers déposés par Project OS. Vos autres fichiers restent invisibles pour lui.'] };
      const drives = await readAll('/drive/v3/drives', 'drives', { pageSize: '100', fields: 'nextPageToken,drives(id,name)' }, 'Lecture des Drive partagés', 500);
      const places = [{ id: MINE, label: PLACES[MINE]! }];
      for (const raw of drives.values) {
        const d = (raw ?? {}) as Record<string, unknown>;
        if (typeof d.id === 'string' && DRIVE_ID.test(d.id) && typeof d.name === 'string' && d.name) places.push({ id: d.id, label: `Drive partagé « ${d.name.slice(0, 200)} »` });
      }
      return { places, problems: drives.truncated ? ['Plus de 500 Drive partagés : les suivants ne sont pas montrés.'] : [] };
    },

    async folder(placeId, folderId) {
      const m = await folderMeta(placeId, folderId);
      const shared = sharedOf(placeId);
      const q = `${all ? `${driveQuoted(m.id)} in parents and ` : `mimeType != '${DRIVE_FOLDER}' and `}trashed = false`;
      const found = await readAll(FILES, 'files', { q, pageSize: '1000', fields: `nextPageToken,incompleteSearch,files(${DRIVE_FILE_FIELDS})`, ...corpus(shared) }, 'Lecture du dossier', STORAGE_FOLDER_MAX_ENTRIES);
      const entries = found.values.map(readDriveFile).filter((x): x is StorageEntry => !!x);
      const problems: string[] = [];
      const unreadable = found.values.length - entries.length;
      if (unreadable) problems.push(`${plural(unreadable, 'élément illisible écarté', 'éléments illisibles écartés')}.`);
      if (found.truncated) problems.push(`Google n’a pas rendu toute la liste, ou elle dépasse ${STORAGE_FOLDER_MAX_ENTRIES} éléments : elle est incomplète.`);
      return { id: m.id, name: m.name, parentId: m.parentId, depositable: m.depositable, entries: sortStorageEntries(entries), problems };
    },

    async target(placeId, folderId, fileName) {
      const m = await folderMeta(placeId, folderId);
      if (!m.depositable) throw new PosError('FORBIDDEN', `Google ne permet pas d’ajouter un fichier dans « ${m.name} ». Rien n’a été envoyé.`);
      // Usage `own` : la recherche ne voit que les fichiers déposés par Project OS.
      const q = `name = ${driveQuoted(fileName)} and ${all ? `${driveQuoted(m.id)} in parents and ` : ''}trashed = false`;
      const same = await readAll(FILES, 'files', { q, pageSize: '10', fields: 'nextPageToken,incompleteSearch,files(id)', ...corpus(sharedOf(placeId)) }, 'Lecture du dossier', 1);
      return { folderId: m.id, folderName: labelOf(m), nameTaken: same.values.length > 0 };
    },

    async put(placeId, folderId, fileName, bytes) {
      const shared = sharedOf(placeId);
      const what = 'Dépôt du document';
      try {
        // Demande d'envoi : rien n'existe dans Drive avant la fin du second échange.
        const opened = await accounts.request(id, {
          method: 'POST',
          target: `/upload/drive/v3/files?${new URLSearchParams({ uploadType: 'resumable', fields: 'id,webViewLink', ...(shared ? { supportsAllDrives: 'true' } : {}) }).toString()}`,
          headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'application/octet-stream', 'x-upload-content-length': String(bytes.byteLength) },
          body: JSON.stringify({ name: fileName, ...(all ? { parents: [driveId(folderId)] } : {}) }),
        });
        if (opened.status !== 200) throw accounts.problem(id, opened, what);
        const session = opened.headers.get('location');
        if (!session || !session.includes('/upload/drive/v3/files?')) throw new PosError('CONFLICT', 'Google n’a pas rendu d’adresse d’envoi. Rien n’a été envoyé.');
        let res: BoundedResponse;
        try {
          res = await accounts.request(id, { method: 'PUT', target: session, headers: { 'content-type': 'application/octet-stream' }, body: bytes, long: true });
        } catch (e) {
          if (e instanceof GoogleTransportFailure && e.sent === 'maybe') throw new StorageOutcomeUnknown(e.message);
          throw e;
        }
        if (res.status >= 500) throw new StorageOutcomeUnknown(accounts.problem(id, res, what).message);
        if (res.status !== 200 && res.status !== 201) throw accounts.problem(id, res, what);
        const body = googleJson(res);
        return { itemId: typeof body.id === 'string' ? body.id.slice(0, 500) : null, webUrl: safeWebUrl(body.webViewLink), warning: null };
      } catch (e) {
        if (e instanceof GoogleTransportFailure) throw new PosError('CONFLICT', `${e.message} Rien n’a été envoyé.`);
        throw e;
      }
    },

    async read(placeId, itemId, format) {
      const m = await meta(placeId, itemId, 'Lecture du fichier');
      const name = typeof m.name === 'string' && m.name ? m.name : 'fichier';
      if (m.mimeType === DRIVE_FOLDER) throw new PosError('VALIDATION', 'Cet élément est un dossier : choisissez un fichier. Rien n’a été écrit.');
      const exports = driveExports(String(m.mimeType));
      if (exports) {
        if (!exports.length) throw new PosError('VALIDATION', 'Ce document Google ne peut pas être repris sur ce poste. Rien n’a été écrit.');
        if (!format || !exports.includes(format)) throw new PosError('VALIDATION', `Choisissez le format de reprise : ${exports.map((f) => STORAGE_EXPORT_LABELS[f]).join(' ou ')}. Rien n’a été écrit.`);
        const res = await send({ method: 'GET', target: `${FILES}/${driveId(itemId)}/export?${new URLSearchParams({ mimeType: DRIVE_EXPORT_MIME[format] }).toString()}`, headers: { accept: '*/*' }, long: true, maxBytes: STORAGE_FILE_MAX_BYTES }, 'Export du document (10 Mo au plus chez Google)');
        return { name: `${name}.${format}`, bytes: res.body };
      }
      if (format) throw new PosError('VALIDATION', 'Ce fichier se reprend tel quel, sans changer de format. Rien n’a été écrit.');
      const size = Number(m.size ?? 0);
      if (size > STORAGE_FILE_MAX_BYTES) throw tooBig(size, STORAGE_FILE_MAX_BYTES, 'une reprise');
      const res = await send({ method: 'GET', target: `${FILES}/${driveId(itemId)}?alt=media&supportsAllDrives=true`, headers: { accept: '*/*' }, long: true, maxBytes: STORAGE_FILE_MAX_BYTES }, 'Reprise du fichier');
      return { name, bytes: res.body };
    },

    scrub: (message) => scrubSecrets(message, accounts.secretsOf(id)),
  };
}

