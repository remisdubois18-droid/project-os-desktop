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
 * Nettoyage du disque, une fois la reprise close (V-01, vérification du 22/12/2026). Une valeur retirée du stockage reste écrite, en
 * clair, dans les fichiers de Chromium (`Local Storage/leveldb`) : une note de réunion laissée par une version précédente s'y lisait
 * encore après sa reprise dans l'espace chiffré. Seul l'effacement de tout le stockage fait réécrire ces fichiers. Une fois par profil :
 * 1. tant qu'une copie de secours en clair attend (projet clôturé, réunion annulée, espace pas encore rouvert), rien n'est fait :
 *    elle est la seule trace d'une saisie, et l'effacement est global ; revu à chaque lancement ;
 * 2. sinon les valeurs de l'interface, sans aucun texte de réunion, sont écrites à part (`interface-preferences.json`, tout ou
 *    rien), le stockage est vidé, l'absence de copie dans ses fichiers est contrôlée, et les valeurs y reviennent avec un repère ;
 * 3. au lancement suivant, le repère relu prouve qu'elles sont revenues sur le disque : le fichier à part est retiré, et
 *    `interface-origin.json` note le nettoyage fait. Repère absent (arrêt entre-temps) : elles sont remises, puis tout est refait.
 * Une version d'avant relancée avant la fin du nettoyage a laissé des valeurs chez elle : la reprise est rejouée, puis tout le nettoyage.
 * Échec : `INTERFACE_CLEANUP_DEFERRED` au journal technique, sans contenu, et nouvel essai au lancement suivant. Limites :
 * - une copie que plus rien ne peut reprendre (réunion, projet ou espace supprimé) fait attendre le nettoyage de tout le profil,
 *   jusqu'à ce que la personne la supprime (`components/old-meeting-notes.ts`, encadré en tête d'écran) ;
 * - délai dépassé pendant l'effacement : il peut finir après l'ouverture de l'interface ; les valeurs gardées à part reviennent au
 *   lancement suivant, une préférence changée entre-temps peut être perdue (jamais une saisie : aucune copie n'attend alors) ;
 * - le disque lui-même peut garder d'anciens blocs d'un fichier effacé (comme pour tout fichier) ; l'application n'y a pas accès.
 *
 * L'ancienne origine est rouverte sans lire aucun fichier du poste : le temps de la reprise, toute adresse `file:` ou `app:` rend
 * la même page vide, servie depuis la mémoire (vaut aussi quand le fusible `GrantFileProtocolExtraPrivileges` est coupé).
 * L'adresse ouverte est celle qu'avait l'interface, car Chromium garde le zoom d'une page `file:` à son adresse entière.
 */
import { createHash } from 'node:crypto';
import { closeSync, existsSync, fsyncSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { WebContentsView, type Session, type WebContents } from 'electron';
import { errorFieldsOf, logTech } from '../backend/app/tech-log';
import { renameWithRetrySync } from '../backend/util/files';
import { INTERFACE_HOST, INTERFACE_SCHEME } from './interface-protocol';

export const ORIGIN_STATE_FILE = 'interface-origin.json';
/** Valeurs de l'interface gardées à part pendant le nettoyage : préférences seulement, jamais un texte de réunion. */
export const KEPT_FILE = 'interface-preferences.json';
/** Repère du nettoyage (empreinte des valeurs remises), dans le stockage : retiré quand il a été relu du disque. */
export const CLEANED_MARK = 'project-os.nettoyage';
/** Repère de la copie (empreinte des valeurs lues), dans le stockage de la nouvelle origine : retiré à la fin de la reprise. */
export const COPIED_MARK = 'project-os.reprise-origine';
/** Copies de secours en clair d'une version précédente (même valeur que `LEGACY_LOCAL_PREFIX`, `components/old-meeting-notes.ts`). */
export const RECOVERY_PREFIX = 'project-os.meetings.unsaved.';
/** Fin du préfixe, cherchée dans les fichiers : LevelDB n'écrit pas le début qu'une clé partage avec la précédente. */
const KEY_END = 'unsaved.';
/** Délai au plus, pour la reprise puis pour le nettoyage : bloqués, ils sont abandonnés pour ce lancement (rien n'est perdu). */
const ADOPTION_TIMEOUT_MS = 5_000;

const codeOf = (e: unknown): string | undefined => (e as NodeJS.ErrnoException).code;

const EMPTY_PAGE = '<!doctype html><meta charset="utf-8"><title>Reprise</title>';

type State = { reprise: 'terminee' | 'a-refaire'; nettoyage?: 'fait' };

function readState(userData: string): Partial<Record<keyof State, unknown>> {
  try {
    return (JSON.parse(readFileSync(join(userData, ORIGIN_STATE_FILE), 'utf8')) as Partial<State> | null) ?? {};
  } catch {
    return {};
  }
}

/** Vrai si la reprise est close (faite, ou sans objet) dans ce profil. */
export const adoptionDone = (userData: string): boolean => readState(userData).reprise === 'terminee';
/** Vrai si les fichiers du stockage ont été réécrits sans les anciennes copies (ou n'en ont jamais porté). */
export const cleanupDone = (userData: string): boolean => adoptionDone(userData) && readState(userData).nettoyage === 'fait';

/** Écriture tout ou rien, sur le disque quand elle rend la main. */
function writeWhole(file: string, text: string): void {
  const fd = openSync(`${file}.tmp`, 'w', 0o600);
  try {
    writeFileSync(fd, text);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameWithRetrySync(`${file}.tmp`, file);
}

/** Un échec fait seulement refaire l'étape au lancement suivant. */
function mark(userData: string, state: State): void {
  try {
    writeWhole(join(userData, ORIGIN_STATE_FILE), JSON.stringify(state));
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

type Entries = [string, string][];

const digestOf = (entries: Entries): string => createHash('sha256').update(JSON.stringify(entries)).digest('hex');

/** Valeurs de la page ouverte, triées par clé. */
async function readEntries(page: StoragePage): Promise<Entries> {
  const raw = await page.run('JSON.stringify(Object.entries(localStorage))');
  if (typeof raw !== 'string') throw new Error('stockage illisible');
  return (JSON.parse(raw) as Entries).sort(([a], [b]) => (a < b ? -1 : 1));
}

/** Une étape de la reprise ; rend vrai quand elle est close. Voir l'en-tête du fichier pour l'ordre des écritures. */
export async function adoptStep(page: StoragePage): Promise<boolean> {
  const mark = JSON.stringify(COPIED_MARK);
  await page.open('nouvelle');
  const copied = await page.run(`localStorage.getItem(${mark})`);
  await page.open('ancienne');
  const old = await readEntries(page);
  const digest = digestOf(old);
  if (copied === digest) {
    await page.run('localStorage.clear()');
    if (page.zoom() !== 0) page.setZoom(0);
    await page.open('nouvelle');
    await page.run(`localStorage.removeItem(${mark})`);
    return true;
  }
  const zoom = page.zoom();
  await page.open('nouvelle');
  if (zoom !== 0 && page.zoom() === 0) page.setZoom(zoom);
  await page.run(`for (const [k, v] of ${JSON.stringify(old)}) if (localStorage.getItem(k) === null || k.startsWith('${RECOVERY_PREFIX}')) localStorage.setItem(k, v); localStorage.setItem(${mark}, '${digest}')`);
  return false;
}

/** Ce que le nettoyage emploie en plus d'une page (port, pour l'essai sans Electron). */
export interface CleanupPort {
  /** Vide le stockage de toutes les origines ; ses fichiers sont réécrits. */
  clearAll(): Promise<void>;
  /** Vrai si un fichier du stockage porte encore la clé d'une ancienne copie, ou ne peut pas être lu (rien n'est alors prouvé). */
  leftOnDisk(): boolean;
  /** Fichier à part des valeurs gardées ; `null` : absent ou abîmé. Retenu un instant par un autre programme : lève. */
  kept: { read(): Entries | null; write(entries: Entries): void; remove(): void };
}

/**
 * Une étape du nettoyage, reprise close. `attend` : une ancienne copie est encore la seule trace d'une saisie ; `reprendre` : l'ancienne
 * origine a de nouveau des valeurs ; `a-prouver` : fait, à confirmer au lancement suivant ; `fait` : confirmé. Voir l'en-tête.
 */
export async function cleanupStep(page: StoragePage, port: CleanupPort): Promise<'attend' | 'reprendre' | 'a-prouver' | 'fait'> {
  const markKey = JSON.stringify(CLEANED_MARK);
  await page.open('ancienne');
  const again = (await readEntries(page)).length > 0;
  await page.open('nouvelle');
  const kept = port.kept.read();
  const proven = kept !== null && (await page.run(`localStorage.getItem(${markKey})`)) === digestOf(kept);
  if (proven) {
    await page.run(`localStorage.removeItem(${markKey})`);
    port.kept.remove();
  } else if (kept !== null) {
    // Arrêt entre l'effacement et la réécriture : les valeurs reviennent, jamais par-dessus une valeur choisie depuis.
    await page.run(putBack(kept));
  }
  // Repère et fichier à part sont déjà retirés : ce que la version d'avant vient de laisser passera, lui aussi, par un nettoyage entier.
  if (again) return 'reprendre';
  if (proven) return 'fait';
  const now = (await readEntries(page)).filter(([k]) => k !== CLEANED_MARK);
  if (now.some(([k]) => k.startsWith(RECOVERY_PREFIX))) return 'attend';
  port.kept.write(now);
  await port.clearAll();
  const left = port.leftOnDisk();
  await page.open('nouvelle');
  // Texte encore là (Chromium n'aurait pas réécrit ses fichiers) : les valeurs reviennent sans repère, et tout est refait ensuite.
  await page.run(`${putBack(now)}${left ? '' : `; localStorage.setItem(${markKey}, '${digestOf(now)}')`}`);
  if (left) throw new Error('fichiers du stockage non réécrits');
  return 'a-prouver';
}

const putBack = (entries: Entries): string => `for (const [k, v] of ${JSON.stringify(entries)}) if (localStorage.getItem(k) === null) localStorage.setItem(k, v)`;

/** Le nettoyage dans ce profil : fichier à part, fichiers du stockage. */
export function cleanupPort(userData: string, clearAll: () => Promise<void>): CleanupPort {
  const file = join(userData, KEPT_FILE);
  const storage = join(userData, 'Local Storage');
  return {
    clearAll,
    leftOnDisk() {
      for (const name of existsSync(storage) ? readdirSync(storage, { recursive: true, encoding: 'utf8' }) : []) {
        let bytes: Buffer;
        try {
          bytes = readFileSync(join(storage, name));
        } catch (e) {
          // Dossier, ou fichier de verrou tenu par Chromium (Windows) : aucun texte dedans.
          if (codeOf(e) === 'EISDIR' || basename(name) === 'LOCK' || statSync(join(storage, name), { throwIfNoEntry: false })?.isFile() !== true) continue;
          return true;
        }
        if (bytes.includes(Buffer.from(KEY_END, 'latin1')) || bytes.includes(Buffer.from(KEY_END, 'utf16le'))) return true;
      }
      return false;
    },
    kept: {
      read() {
        let text: string;
        try {
          text = readFileSync(file, 'utf8');
        } catch (e) {
          if (codeOf(e) === 'ENOENT') return null;
          throw e; // peut-être la seule trace des préférences : jamais prise pour absente, donc jamais remplacée
        }
        try {
          const v = JSON.parse(text) as unknown;
          return Array.isArray(v) && v.every((e) => Array.isArray(e) && e.length === 2 && e.every((x) => typeof x === 'string')) ? (v as Entries) : null;
        } catch {
          return null;
        }
      },
      write: (entries) => writeWhole(file, JSON.stringify(entries)),
      remove: () => rmSync(file, { force: true }),
    },
  };
}

/**
 * Reprend l'ancien stockage si ce profil en a un, puis nettoie ses fichiers. À appeler dans la session de la fenêtre principale **avant** d'y servir
 * l'interface et d'y poser son filtre : les deux protocoles y sont tenus le temps de la reprise, puis rendus. `interfaceDir` :
 * dossier d'où l'interface était ouverte ; `hadStorage` : voir `hasBrowserStorage`.
 */
export async function adoptFileStorage(ses: Session, userData: string, interfaceDir: string, hadStorage: boolean): Promise<void> {
  if (cleanupDone(userData)) return;
  // Profil neuf : rien n'a jamais été gardé par l'interface.
  if (!hadStorage) return mark(userData, { reprise: 'terminee', nettoyage: 'fait' });
  const pages = { ancienne: pathToFileURL(join(interfaceDir, 'index.html')).href, nouvelle: `${INTERFACE_SCHEME}://${INTERFACE_HOST}/reprise` };
  const emptyPage = () => new Response(EMPTY_PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'" } });
  const held: string[] = [];
  let wc: WebContents | null = null;
  const timers: NodeJS.Timeout[] = [];
  let cleaning = false;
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
    const gone = new Promise<never>((_, reject) => {
      contents.once('render-process-gone', (_e, details) => reject(new Error(`page arrêtée (${details.reason})`)));
    });
    const limited = <T>(work: Promise<T>): Promise<T> =>
      Promise.race([work, gone, new Promise<never>((_, reject) => timers.push(setTimeout(() => reject(new Error('délai dépassé')), ADOPTION_TIMEOUT_MS)))]);
    const page: StoragePage = {
      open: (origin) => contents.loadURL(pages[origin]),
      // Par le cadre, pas par `wc.executeJavaScript` : celui-ci attend une réponse du code d'Electron dans la page, qui ne vient
      // parfois jamais quand un outil d'essai s'y attache (relevé : un parcours sur trois sous Playwright, aucun lancement sur vingt sans lui).
      run: (script) => contents.mainFrame.executeJavaScript(script),
      zoom: () => contents.getZoomLevel(),
      setZoom: (level) => contents.setZoomLevel(level),
    };
    let adopted = adoptionDone(userData);
    if (!adopted) {
      adopted = await limited(adoptStep(page));
      ses.flushStorageData();
      if (adopted) mark(userData, { reprise: 'terminee' });
    }
    if (adopted) {
      cleaning = true;
      const step = await limited(cleanupStep(page, cleanupPort(userData, () => ses.clearStorageData({ storages: ['localstorage'] }))));
      if (step === 'reprendre') {
        mark(userData, { reprise: 'a-refaire' });
        await limited(adoptStep(page));
      }
      ses.flushStorageData();
      if (step === 'fait') mark(userData, { reprise: 'terminee', nettoyage: 'fait' });
    }
  } catch (e) {
    logTech({ code: cleaning ? 'INTERFACE_CLEANUP_DEFERRED' : 'INTERFACE_STORAGE_DEFERRED', ...errorFieldsOf(e) });
    console.warn(`[interface] ${cleaning ? 'nettoyage du stockage' : 'reprise des préférences'} du poste remis${cleaning ? '' : 'e'} au prochain lancement : ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    for (const t of timers) clearTimeout(t);
    if (wc && !wc.isDestroyed()) wc.close();
    for (const scheme of held) ses.protocol.unhandle(scheme);
  }
}

/** Vrai si le profil porte déjà un stockage du navigateur : à lire avant qu'aucune session ne soit ouverte. */
export const hasBrowserStorage = (userData: string): boolean => existsSync(join(userData, 'Local Storage'));
