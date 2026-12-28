/**
 * Interface servie par son propre protocole, `app://project-os/` (SAP-11 de l'audit du 21/12/2026, D-465) : la page n'est plus
 * un fichier du poste (`file:`), dont Chromium élargit les droits. Elle a sa propre origine, et `'self'` dans sa règle de contenu
 * ne désigne plus que cette origine.
 *
 * - Seuls les fichiers du dossier de l'interface (`dist/renderer`, dans app.asar une fois installée) sont servis, à des noms
 *   simples : tout caractère encodé, barre inverse, segment caché ou remontée est refusé avant de toucher au disque.
 * - Une session ne sert qu'**une** page : `index.html` pour la fenêtre principale, `public.html` pour l'écran public,
 *   `quick-add.html` pour la petite fenêtre d'ajout (D-747).
 * - Lecture par `fs` (qui lit l'archive), jamais par `net.fetch('file:…')` : le fusible `GrantFileProtocolExtraPrivileges`
 *   coupé retire à Chromium la lecture de l'archive par `file:`.
 * - `protocol.handle` et non `protocol.registerSource` (Electron 44) : ce dernier est encore marqué expérimental.
 */
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

export const INTERFACE_SCHEME = 'app';
export const INTERFACE_HOST = 'project-os';
/** Pages de l'interface : la fenêtre principale, l'écran public de la séance et la petite fenêtre d'ajout. */
export type InterfacePage = 'index.html' | 'public.html' | 'quick-add.html';

export const interfaceUrl = (page: InterfacePage): string => `${INTERFACE_SCHEME}://${INTERFACE_HOST}/${page}`;

/**
 * Droits du protocole, à déclarer une seule fois et avant `ready` (`protocol.registerSchemesAsPrivileged`) : `standard`
 * (origine propre, adresses relatives, stockage du navigateur) et `secure` (micro, chiffrement du navigateur). Rien d'autre :
 * ni `bypassCSP`, ni `fetch`, ni travailleurs de service. `codeCache` reste coupé exprès : le code compilé serait gardé dans le
 * profil, modifiable par tout programme du compte, hors du contrôle d'intégrité d'app.asar.
 */
export const INTERFACE_SCHEME_PRIVILEGES = { scheme: INTERFACE_SCHEME, privileges: { standard: true, secure: true } } as const;

/**
 * Règle de contenu envoyée avec **chaque** réponse : celle des pages (`src/renderer/*.html`, égalité tenue par un essai) et
 * l'interdiction d'être mise dans un cadre, qu'une balise `meta` ne sait pas dire. L'en-tête couvre aussi les travailleurs
 * (pdf.js), que la balise de la page ne couvre pas.
 */
export const INTERFACE_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

/** Vrai si `raw` est une adresse de l'interface : protocole et hôte exacts, sans identifiant ni port. */
export function isInterfaceUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  return url.protocol === `${INTERFACE_SCHEME}:` && url.host === INTERFACE_HOST && url.username === '' && url.password === '';
}

/** Chemin servi : segments simples (lettres, chiffres, `_`, `.`, `-`) qui ne commencent ni par un point ni par un tiret. */
const SERVED_PATH = /^(?:\/[A-Za-z0-9_][A-Za-z0-9_.-]*)+$/;

/** Fichier du dossier `root` désigné par `raw`, ou `null` si l'adresse n'est pas servie dans cette session (`page` : sa seule page). */
export function interfaceFileOf(raw: string, root: string, page: InterfacePage): string | null {
  if (!isInterfaceUrl(raw)) return null;
  const { pathname } = new URL(raw);
  if (!SERVED_PATH.test(pathname)) return null;
  if (extname(pathname).toLowerCase() === '.html' && pathname !== `/${page}`) return null;
  return join(root, ...pathname.slice(1).split('/'));
}

const headersOf = (type: string) => ({ 'content-type': type, 'content-security-policy': INTERFACE_CSP, 'x-content-type-options': 'nosniff' });
const notServed = () => new Response('', { status: 404, headers: headersOf('text/plain; charset=utf-8') });

/** Réponse à une requête `app:` : le fichier de l'interface, sinon « introuvable » (jamais le motif ni un chemin du poste). */
export async function serveInterface(request: { url: string; method: string }, root: string, page: InterfacePage): Promise<Response> {
  const file = request.method === 'GET' ? interfaceFileOf(request.url, root, page) : null;
  if (file === null) return notServed();
  try {
    return new Response(new Uint8Array(await readFile(file)), { headers: headersOf(CONTENT_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream') });
  } catch {
    return notServed();
  }
}

/** Partie de la session Electron employée ici (port, pour l'essai sans Electron). */
export interface InterfaceSession {
  protocol: {
    isProtocolHandled(scheme: string): boolean;
    handle(scheme: string, handler: (request: Request) => Promise<Response>): void;
  };
}

/** Sert l'interface dans `ses` (une seule fois par session : l'écran public rouvre la sienne). */
export function handleInterface(ses: InterfaceSession, root: string, page: InterfacePage): void {
  if (ses.protocol.isProtocolHandled(INTERFACE_SCHEME)) return;
  ses.protocol.handle(INTERFACE_SCHEME, (request) => serveInterface(request, root, page));
}
