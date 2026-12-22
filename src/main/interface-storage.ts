/**
 * Reprise de ce que l'interface gardait sur le poste quand elle était servie par `file:` (SAP-11) : le navigateur range ces
 * valeurs par origine, et l'interface en a changé (`app://project-os`). Thème, volets repliés, avis masqués, repères de séance,
 * et surtout copies de secours d'une saisie laissées par une version précédente (`project-os.meetings.unsaved.*`) : tout est
 * recopié, avec le niveau de zoom, avant la première fenêtre. Seul `localStorage` est employé par l'interface (ni IndexedDB,
 * ni témoins, ni caches).
 *
 * Aucune perte possible, en deux lancements :
 * 1. les anciennes valeurs sont copiées (jamais par-dessus une valeur déjà présente, sauf les copies de secours d'une saisie, que
 *    cette version n'écrit plus : celle de l'ancien stockage est la plus récente), puis un repère, l'empreinte de ce qui a été
 *    lu, est posé **dans le même stockage**, même quand rien n'a été lu ; les anciennes valeurs restent ;
 * 2. au lancement suivant, le repère relu du disque prouve que la copie y est et que le stockage s'écrit : si les anciennes
 *    valeurs ont encore cette empreinte, elles sont effacées (elles peuvent porter du texte saisi) et le fichier
 *    `interface-origin.json` clôt la reprise. Sinon (version d'avant relancée entre-temps, ou stockage tenu par un autre programme
 *    et donc lu vide au premier passage), la copie est refaite et la clôture attend le lancement d'après.
 * Un arrêt ou un échec à n'importe quel moment laisse les anciennes valeurs en place et la reprise est refaite au lancement
 * suivant, avec une ligne `INTERFACE_STORAGE_DEFERRED` au journal technique ; elle n'empêche jamais l'application de démarrer.
 * Limites : une version d'avant relancée **après** la clôture garde ses valeurs chez elle, sans nouvelle reprise. Electron ne
 * dit pas quand un effacement a atteint le disque : une coupure de courant juste après la clôture peut y laisser les anciennes
 * valeurs ; rien n'est perdu, et l'interface ne les relit pas.
 *
 * L'ancienne origine est rouverte sans lire aucun fichier du poste : le temps de la reprise, toute adresse `file:` ou `app:` rend
 * la même page vide, servie depuis la mémoire (vaut aussi quand le fusible `GrantFileProtocolExtraPrivileges` est coupé).
 * L'adresse ouverte est celle qu'avait l'interface, car Chromium garde le zoom d'une page `file:` à son adresse entière.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebContentsView, type Session, type WebContents } from 'electron';
import { errorFieldsOf, logTech } from '../backend/app/tech-log';
import { INTERFACE_HOST, INTERFACE_SCHEME } from './interface-protocol';

export const ORIGIN_STATE_FILE = 'interface-origin.json';
/** Repère de la copie (empreinte des valeurs lues), dans le stockage de la nouvelle origine : retiré à la fin de la reprise. */
export const COPIED_MARK = 'project-os.reprise-origine';
/** Copies de secours en clair d'une version précédente (même valeur que `LEGACY_LOCAL_PREFIX`, `features/meetings/common.ts`). */
export const RECOVERY_PREFIX = 'project-os.meetings.unsaved.';
/** Délai au plus : une reprise bloquée est abandonnée pour ce lancement (rien n'est effacé). */
const ADOPTION_TIMEOUT_MS = 5_000;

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

/** Valeurs de l'ancienne page ouverte, triées par clé, et leur empreinte. */
async function readEntries(page: StoragePage): Promise<{ json: string; digest: string }> {
  const raw = await page.run('JSON.stringify(Object.entries(localStorage))');
  if (typeof raw !== 'string') throw new Error('ancien stockage illisible');
  const entries = (JSON.parse(raw) as [string, string][]).sort(([a], [b]) => (a < b ? -1 : 1));
  const json = JSON.stringify(entries);
  return { json, digest: createHash('sha256').update(json).digest('hex') };
}

/** Une étape de la reprise ; rend vrai quand elle est close. Voir l'en-tête du fichier pour l'ordre des écritures. */
export async function adoptStep(page: StoragePage): Promise<boolean> {
  const mark = JSON.stringify(COPIED_MARK);
  await page.open('nouvelle');
  const copied = await page.run(`localStorage.getItem(${mark})`);
  await page.open('ancienne');
  const old = await readEntries(page);
  if (copied === old.digest) {
    await page.run('localStorage.clear()');
    if (page.zoom() !== 0) page.setZoom(0);
    await page.open('nouvelle');
    await page.run(`localStorage.removeItem(${mark})`);
    return true;
  }
  const zoom = page.zoom();
  await page.open('nouvelle');
  if (zoom !== 0 && page.zoom() === 0) page.setZoom(zoom);
  await page.run(`for (const [k, v] of ${old.json}) if (localStorage.getItem(k) === null || k.startsWith('${RECOVERY_PREFIX}')) localStorage.setItem(k, v); localStorage.setItem(${mark}, '${old.digest}')`);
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
  let wc: WebContents | null = null;
  let timer: NodeJS.Timeout | undefined;
  try {
    for (const scheme of ['file', INTERFACE_SCHEME]) {
      ses.protocol.handle(scheme, emptyPage);
      held.push(scheme);
    }
    // Vue sans fenêtre : sa fermeture ne compte pas comme « dernière fenêtre fermée », qui quitterait l'application.
    // `webSecurity: false`, ici seulement : le fusible `GrantFileProtocolExtraPrivileges` coupé refuse sinon à une page `file:`
    // son propre `localStorage` (relevé sur le paquet, Electron 44.13.3). Rien d'autre que la page vide ci-dessus n'y est chargé.
    const view = new WebContentsView({
      webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: false, spellcheck: false, devTools: false, navigateOnDragDrop: false, safeDialogs: true },
    });
    const contents = (wc = view.webContents);
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('délai dépassé')), ADOPTION_TIMEOUT_MS);
      contents.once('render-process-gone', (_e, details) => reject(new Error(`page arrêtée (${details.reason})`)));
    });
    const done = await Promise.race([
      adoptStep({
        open: (origin) => contents.loadURL(pages[origin]),
        // Par le cadre, pas par `wc.executeJavaScript` : celui-ci attend une réponse du code d'Electron dans la page, qui ne vient
        // parfois jamais quand un outil d'essai s'y attache (relevé : un parcours sur trois sous Playwright, aucun lancement sur vingt sans lui).
        run: (script) => contents.mainFrame.executeJavaScript(script),
        zoom: () => contents.getZoomLevel(),
        setZoom: (level) => contents.setZoomLevel(level),
      }),
      limit,
    ]);
    ses.flushStorageData();
    if (done) markDone(userData);
  } catch (e) {
    logTech({ code: 'INTERFACE_STORAGE_DEFERRED', ...errorFieldsOf(e) });
    console.warn(`[interface] reprise des préférences du poste remise au prochain lancement : ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    if (timer) clearTimeout(timer);
    if (wc && !wc.isDestroyed()) wc.close();
    for (const scheme of held) ses.protocol.unhandle(scheme);
  }
}

/** Vrai si le profil porte déjà un stockage du navigateur : à lire avant qu'aucune session ne soit ouverte. */
export const hasBrowserStorage = (userData: string): boolean => existsSync(join(userData, 'Local Storage'));
