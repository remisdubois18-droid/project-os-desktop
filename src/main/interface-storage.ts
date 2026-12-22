/**
 * Reprise de ce que l'interface gardait sur le poste quand elle était servie par `file:` (SAP-11) : le navigateur range ces
 * valeurs par origine, et l'interface en a changé (`app://project-os`). Thème, volets repliés, avis masqués, repères de séance,
 * et surtout copies de secours d'une saisie laissées par une version précédente (`project-os.meetings.unsaved.*`) : tout est
 * recopié, avec le niveau de zoom, avant la première fenêtre. Seul `localStorage` est employé par l'interface (ni IndexedDB,
 * ni témoins, ni caches).
 *
 * Aucune perte possible, en deux lancements :
 * 1. les anciennes valeurs sont copiées (jamais par-dessus une valeur déjà présente), puis un repère est posé **dans le même
 *    stockage** ; les anciennes valeurs restent ;
 * 2. au lancement suivant, le repère relu du disque prouve que la copie y est : les anciennes valeurs, qui peuvent porter du
 *    texte saisi, sont effacées et le fichier `interface-origin.json` clôt la reprise.
 * Un arrêt ou un échec à n'importe quel moment laisse les anciennes valeurs en place et la reprise est refaite au lancement
 * suivant ; elle n'empêche jamais l'application de démarrer.
 *
 * L'ancienne origine est rouverte sans lire aucun fichier du poste : le temps de la reprise, toute adresse `file:` ou `app:` rend
 * la même page vide, servie depuis la mémoire (vaut aussi quand le fusible `GrantFileProtocolExtraPrivileges` est coupé).
 * L'adresse ouverte est celle qu'avait l'interface, car Chromium garde le zoom d'une page `file:` à son adresse entière.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebContentsView, type Session } from 'electron';
import { INTERFACE_HOST, INTERFACE_SCHEME } from './interface-protocol';

export const ORIGIN_STATE_FILE = 'interface-origin.json';
/** Repère de la copie, dans le stockage de la nouvelle origine : retiré à la fin de la reprise. */
export const COPIED_MARK = 'project-os.reprise-origine';
/** Délai au plus : une reprise bloquée est abandonnée pour ce lancement (rien n'est effacé). */
const ADOPTION_TIMEOUT_MS = 10_000;

const EMPTY_PAGE = '<!doctype html><meta charset="utf-8"><title>Reprise</title>';

/** Vrai si la reprise est close (faite, ou sans objet) dans ce profil. */
export function adoptionDone(userData: string): boolean {
  try {
    return (JSON.parse(readFileSync(join(userData, ORIGIN_STATE_FILE), 'utf8')) as { reprise?: unknown }).reprise === 'terminee';
  } catch {
    return false;
  }
}

/** Écriture tout ou rien ; un échec fait seulement refaire la reprise au lancement suivant. */
function markDone(userData: string): void {
  const file = join(userData, ORIGIN_STATE_FILE);
  try {
    writeFileSync(`${file}.tmp`, JSON.stringify({ reprise: 'terminee' }), { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
  } catch {
    /* refaite au prochain lancement */
  }
}

/** Page ouverte sur une des deux origines : ce que la reprise en emploie (port, pour l'essai sans Electron). */
export interface StoragePage {
  open(origin: 'ancienne' | 'nouvelle'): Promise<void>;
  /** Exécute `script` dans la page ouverte. */
  run(script: string): Promise<unknown>;
  zoom(): number;
  setZoom(level: number): void;
}

/** Une étape de la reprise ; rend vrai quand elle est close. Voir l'en-tête du fichier pour l'ordre des écritures. */
export async function adoptStep(page: StoragePage): Promise<boolean> {
  const mark = JSON.stringify(COPIED_MARK);
  await page.open('nouvelle');
  if ((await page.run(`localStorage.getItem(${mark})`)) !== null) {
    await page.open('ancienne');
    await page.run('localStorage.clear()');
    await page.open('nouvelle');
    await page.run(`localStorage.removeItem(${mark})`);
    return true;
  }
  await page.open('ancienne');
  const zoom = page.zoom();
  const entries: unknown = await page.run('JSON.stringify(Object.entries(localStorage))');
  if (typeof entries !== 'string') throw new Error('ancien stockage illisible');
  if (entries === '[]' && zoom === 0) return true;
  await page.open('nouvelle');
  if (zoom !== 0) page.setZoom(zoom);
  await page.run(`for (const [k, v] of ${entries}) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); localStorage.setItem(${mark}, '1')`);
  return false;
}

/**
 * Reprend l'ancien stockage si ce profil en a un. À appeler dans la session de la fenêtre principale **avant** d'y servir
 * l'interface et d'y poser son filtre : les deux protocoles y sont tenus le temps de la reprise, puis rendus. `interfaceDir` :
 * dossier d'où l'interface était ouverte ; `hadStorage` : voir `hasBrowserStorage`.
 */
export async function adoptFileStorage(ses: Session, userData: string, interfaceDir: string, hadStorage: boolean): Promise<void> {
  if (adoptionDone(userData)) return;
  // Profil neuf : rien n'a jamais été gardé par l'interface.
  if (!hadStorage) return markDone(userData);
  const pages = { ancienne: pathToFileURL(join(interfaceDir, 'index.html')).href, nouvelle: `${INTERFACE_SCHEME}://${INTERFACE_HOST}/reprise` };
  const emptyPage = () => new Response(EMPTY_PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'" } });
  const held: string[] = [];
  let view: WebContentsView | null = null;
  let timer: NodeJS.Timeout | undefined;
  try {
    for (const scheme of ['file', INTERFACE_SCHEME]) {
      ses.protocol.handle(scheme, emptyPage);
      held.push(scheme);
    }
    // Vue sans fenêtre : sa fermeture ne compte pas comme « dernière fenêtre fermée », qui quitterait l'application.
    // `webSecurity: false`, ici seulement : le fusible `GrantFileProtocolExtraPrivileges` coupé refuse sinon à une page `file:`
    // son propre `localStorage` (relevé sur le paquet, Electron 44.13.3). Rien d'autre que la page vide ci-dessus n'y est chargé.
    view = new WebContentsView({
      webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: false, spellcheck: false, devTools: false, navigateOnDragDrop: false, safeDialogs: true },
    });
    const wc = view.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('délai dépassé')), ADOPTION_TIMEOUT_MS);
      wc.once('render-process-gone', (_e, details) => reject(new Error(`page arrêtée (${details.reason})`)));
    });
    const done = await Promise.race([
      adoptStep({
        open: (origin) => wc.loadURL(pages[origin]),
        run: (script) => wc.executeJavaScript(script),
        zoom: () => wc.getZoomLevel(),
        setZoom: (level) => wc.setZoomLevel(level),
      }),
      limit,
    ]);
    ses.flushStorageData();
    if (done) markDone(userData);
  } catch (e) {
    console.warn(`[interface] reprise des préférences du poste remise au prochain lancement : ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    if (timer) clearTimeout(timer);
    if (view && !view.webContents.isDestroyed()) view.webContents.close();
    for (const scheme of held) ses.protocol.unhandle(scheme);
  }
}

/** Vrai si le profil porte déjà un stockage du navigateur : à lire avant qu'aucune session ne soit ouverte. */
export const hasBrowserStorage = (userData: string): boolean => existsSync(join(userData, 'Local Storage'));
