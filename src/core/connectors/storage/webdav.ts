/**
 * Dossier WebDAV (Nextcloud, RFC 4918) (D-587) : adresse d'un élément et lecture d'une réponse `PROPFIND`. Fonctions pures.
 *
 * Un élément est désigné par son chemin **décodé**, relatif au dossier déclaré, sans barre initiale ; un dossier finit par
 * « / ». Aucun segment vide, « . » ni « .. » : une adresse construite reste toujours sous le dossier déclaré.
 *
 * Documentation lue le 2026-12-24 : https://docs.nextcloud.com/server/stable/developer_manual/client_apis/WebDAV/basic.html
 * (adresse `/remote.php/dav/files/<utilisateur>/`, propriétés, mot de passe d'application avec la double authentification).
 */
import { checkEndpoint } from '../../providers/endpoint';
import { STORAGE_ROOT, type StorageEntry } from './files';

export const PROPFIND_BODY =
  '<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getcontentlength/><d:getlastmodified/></d:prop></d:propfind>';

/** Adresse du dossier, terminée par « / ». */
export const folderAddress = (raw: string): string => `${raw.trim().replace(/\/+$/, '')}/`;

export function webdavFolderProblems(c: { url: string; username: string }): string[] {
  const problems = [...checkEndpoint(c.url, false).problems.map((p) => (p.startsWith('Liaison non chiffrée') ? 'Adresse non chiffrée (http) : le mot de passe circulerait en clair. Utilisez une adresse https.' : p))];
  if (!problems.length) {
    try {
      decodeURIComponent(new URL(c.url).pathname);
    } catch {
      problems.push('Adresse invalide : un « % » doit être suivi de deux chiffres hexadécimaux.');
    }
  }
  if (!c.username.trim() || c.username.includes(':')) problems.push('Saisissez l’identifiant du compte, sans « : ».');
  return problems;
}

/** Chemin relatif sûr (`''` : le dossier déclaré), `null` sinon. */
export function relativePath(id: string): string | null {
  if (id === STORAGE_ROOT || id === '') return '';
  const parts = (id.endsWith('/') ? id.slice(0, -1) : id).split('/');
  return parts.every((p) => p !== '' && p !== '.' && p !== '..' && !/[\u0000-\u001F\u007F\\]/.test(p)) ? id : null;
}

/** Adresse d'un élément sous le dossier déclaré ; `null` si le chemin est refusé. */
export function elementUrl(base: string, id: string): string | null {
  const rel = relativePath(id);
  return rel === null ? null : `${folderAddress(base)}${rel.split('/').map(encodeURIComponent).join('/')}`;
}

/** Dossier parent (`root` : le dossier déclaré), `null` pour le dossier déclaré lui-même. */
export function parentOf(id: string): string | null {
  const rel = relativePath(id);
  if (!rel) return null;
  const cut = rel.replace(/\/$/, '').lastIndexOf('/');
  return cut < 0 ? STORAGE_ROOT : rel.slice(0, cut + 1);
}

export const lastName = (id: string): string => id.replace(/\/$/, '').split('/').at(-1) ?? id;

const xmlText = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]{1,6});|&#(\d{1,7});|&(lt|gt|quot|apos|amp);/gi, (all, hex: string | undefined, dec: string | undefined, name: string | undefined) => {
      if (name) return { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[name.toLowerCase()] ?? all;
      const n = hex ? parseInt(hex, 16) : Number(dec);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
    })
    .trim();

const block = (name: string, flags = 'i') => new RegExp(`<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?(?<!/)>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}\\s*>`, flags);

export interface WebdavListing {
  /** Le dossier demandé figure dans la réponse ; `null` : absent ; sinon dossier ou fichier. */
  self: 'folder' | 'file' | null;
  entries: StorageEntry[];
  /** Éléments illisibles ou hors du dossier demandé, écartés. */
  rejected: number;
}

/** Contenu d'un dossier (`PROPFIND` de profondeur 1). `requested` : adresse demandée. */
export function readListing(xml: string, base: string, requested: string): WebdavListing {
  const root = new URL(folderAddress(base));
  const rootPath = decodeURIComponent(root.pathname);
  const asked = decodeURIComponent(new URL(requested).pathname).replace(/\/$/, '');
  const out: WebdavListing = { self: null, entries: [], rejected: 0 };
  for (const m of xml.matchAll(block('response', 'gi'))) {
    const body = m[1]!;
    const href = block('href').exec(body)?.[1];
    let path: string;
    try {
      const u = new URL(xmlText(href ?? ''), requested);
      if (!href || u.origin !== root.origin) throw new Error('hors du serveur');
      path = decodeURIComponent(u.pathname);
    } catch {
      out.rejected += 1;
      continue;
    }
    // Propriétés trouvées seulement : un bloc 404 liste celles que le serveur ne connaît pas.
    const props = [...body.matchAll(block('propstat', 'gi'))].map((p) => p[1]!).filter((p) => / 2\d\d(\s|$)/.test(` ${xmlText(block('status').exec(p)?.[1] ?? 'HTTP/1.1 200')}`)).join('');
    const folder = /<(?:[\w.-]+:)?collection[\s/>]/i.test(block('resourcetype').exec(props)?.[1] ?? '');
    if (path.replace(/\/$/, '') === asked) {
      out.self = folder ? 'folder' : 'file';
      continue;
    }
    const inside = path.startsWith(`${asked}/`) ? path.slice(asked.length + 1).replace(/\/$/, '') : '';
    const id = path.startsWith(rootPath) ? path.slice(rootPath.length).replace(/\/$/, '') : '';
    if (!inside || inside.includes('/') || !id || relativePath(id) === null) {
      out.rejected += 1;
      continue;
    }
    const size = Number(xmlText(block('getcontentlength').exec(props)?.[1] ?? ''));
    const modified = Date.parse(xmlText(block('getlastmodified').exec(props)?.[1] ?? ''));
    out.entries.push({ id: folder ? `${id}/` : id, name: inside, folder, size: folder || !block('getcontentlength').test(props) || !Number.isFinite(size) ? null : size, modifiedAt: Number.isNaN(modified) ? null : new Date(modified).toISOString(), webUrl: null, exports: null });
  }
  return out;
}
