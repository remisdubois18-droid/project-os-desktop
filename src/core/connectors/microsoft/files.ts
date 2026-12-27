/**
 * Documents OneDrive et SharePoint par Microsoft Graph (D-358 ; US-039, constat INT-01) : lecture des réponses de Graph
 * (bibliothèques, sites, éléments d'un dossier) et contrôle du nom d'un fichier déposé. Fonctions pures, sans réseau.
 *
 * Une réponse inattendue n'est jamais devinée : un élément sans identifiant ou sans nom est écarté et compté.
 */
import { trimEndOf } from '../../domain/linear-text';

/** Taille maximale d'un fichier déposé ou repris (Graph accepte 250 Mo en un seul envoi ; le produit borne plus bas). */
export const M365_FILE_MAX_BYTES = 50 * 1024 * 1024;
/** Éléments lus au plus dans un dossier (pages de 200), et sites rendus au plus par une recherche. */
export const M365_FOLDER_MAX_ENTRIES = 2_000;
export const M365_FOLDER_PAGE = 200;
export const M365_SITES_MAX = 25;

export interface M365DriveRef {
  /** Identifiant opaque de la bibliothèque (drive) dans Graph. */
  driveId: string;
  /** Nom montré : « OneDrive » ou « <site> — <bibliothèque> ». */
  label: string;
  kind: 'onedrive' | 'sharepoint';
  /** Adresse de la bibliothèque dans le navigateur (https), `null` si absente ou refusée. */
  webUrl: string | null;
}

export interface M365DriveEntry {
  id: string;
  name: string;
  folder: boolean;
  /** Taille en octets ; `null` pour un dossier sans taille rendue. */
  size: number | null;
  modifiedAt: string | null;
  webUrl: string | null;
}

export interface M365Site {
  id: string;
  name: string;
  webUrl: string | null;
}

const text = (v: unknown, max = 1000): string | null => (typeof v === 'string' && v.trim() !== '' && v.length <= max ? v : null);

/** Adresse web montrée à la personne : https seulement, sans identifiant ; `null` sinon. */
export function safeWebUrl(v: unknown): string | null {
  const raw = text(v, 2048);
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:' && !u.username && !u.password ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Élément d'un dossier (`driveItem`) ; `null` s'il manque son identifiant ou son nom. */
export function readDriveEntry(raw: unknown): M365DriveEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const id = text(o.id, 500);
  const name = text(o.name, 400);
  if (!id || !name) return null;
  const size = typeof o.size === 'number' && Number.isFinite(o.size) && o.size >= 0 ? o.size : null;
  const modified = text(o.lastModifiedDateTime, 64);
  return { id, name, folder: !!o.folder && typeof o.folder === 'object', size, modifiedAt: modified && !Number.isNaN(Date.parse(modified)) ? modified : null, webUrl: safeWebUrl(o.webUrl) };
}

/** Dossiers d'abord, puis fichiers, chacun par nom (ordre du français, casse ignorée). */
export function sortDriveEntries(entries: readonly M365DriveEntry[]): M365DriveEntry[] {
  return [...entries].sort((a, b) => (a.folder === b.folder ? a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }) : a.folder ? -1 : 1));
}

/** Bibliothèque de documents (`drive`) d'un site ; `null` si son identifiant manque. */
export function readDrive(raw: unknown, siteName: string | null): M365DriveRef | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const driveId = text(o.id, 500);
  if (!driveId) return null;
  const own = text(o.name, 200) ?? 'Documents';
  return { driveId, label: siteName ? `${siteName} — ${own}` : own, kind: siteName ? 'sharepoint' : 'onedrive', webUrl: safeWebUrl(o.webUrl) };
}

export function readSite(raw: unknown): M365Site | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const id = text(o.id, 500);
  const name = text(o.displayName, 200) ?? text(o.name, 200);
  if (!id || !name) return null;
  return { id, name, webUrl: safeWebUrl(o.webUrl) };
}

/** Caractères refusés par OneDrive et SharePoint dans un nom de fichier, et noms réservés. */
const FORBIDDEN = /["*:<>?/\\|\u0000-\u001F]/;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d|desktop\.ini|\.lock|_vti_)$/i;

/** Problèmes d'un nom de fichier à déposer (aucun réseau) ; liste vide si le nom convient. */
export function driveFileNameProblems(name: string): string[] {
  const problems: string[] = [];
  if (!name.trim()) problems.push('Nom de fichier vide.');
  if (name !== name.trim()) problems.push('Le nom ne peut pas commencer ni finir par une espace.');
  if (FORBIDDEN.test(name)) problems.push('Le nom contient un caractère refusé par OneDrive et SharePoint (" * : < > ? / \\ |).');
  if (name.endsWith('.')) problems.push('Le nom ne peut pas finir par un point.');
  if (RESERVED.test(name.replace(/\.[^.]*$/, '')) || RESERVED.test(name) || name.includes('_vti_')) problems.push('Ce nom est réservé par SharePoint.');
  if (name.length > 255) problems.push('Nom trop long (255 caractères au plus).');
  return problems;
}

/**
 * Nom proposé pour le dépôt d'une version : le titre du document et l'extension du fichier de la version (le nom
 * interne de la version, « v1-DOC-1 … », ne sort pas), caractères refusés remplacés par une espace.
 */
export function depositFileName(title: string, versionFileName: string): string {
  const ext = /\.[A-Za-z0-9]{1,10}$/.exec(versionFileName)?.[0] ?? '';
  const named = title
    .replace(new RegExp(FORBIDDEN.source, 'g'), ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = trimEndOf(named, '.').slice(0, 200).trim();
  return base && driveFileNameProblems(`${base}${ext}`).length === 0 ? `${base}${ext}` : versionFileName;
}

/** Cible Graph de l'envoi d'un nouveau fichier dans un dossier, sans jamais remplacer un fichier existant. */
export function uploadTarget(driveId: string, folderId: string, fileName: string): string {
  return `drives/${encodeURIComponent(driveId)}/items/${encodeURIComponent(folderId)}:/${encodeURIComponent(fileName)}:/content?@microsoft.graph.conflictBehavior=fail`;
}

/** Cible Graph des éléments d'un dossier (`root` : racine de la bibliothèque). */
export function childrenTarget(driveId: string, folderId: string): string {
  const item = folderId === 'root' ? 'root' : `items/${encodeURIComponent(folderId)}`;
  return `drives/${encodeURIComponent(driveId)}/${item}/children?$select=id,name,size,folder,file,lastModifiedDateTime,webUrl&$top=${M365_FOLDER_PAGE}`;
}
