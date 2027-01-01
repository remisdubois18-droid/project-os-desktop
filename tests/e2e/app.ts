/** Lancement de l'application Electron réelle avec un profil et des espaces isolés. */
import { _electron as electron, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import type { VaultStatusInfo } from '../../src/core/contracts/api/vault';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';

export interface Sandbox {
  root: string;
  userData: string;
  workspaces: string;
  /** Profil du poste simulé en empaqueté (CH-88) : USERPROFILE/HOME/APPDATA/LOCALAPPDATA y sont renvoyés. */
  profile: string;
}

export function sandbox(): Sandbox {
  const root = mkdtempSync(join(tmpdir(), 'pos-e2e-'));
  const s = {
    root,
    userData: join(root, 'userData'),
    workspaces: join(root, 'workspaces'),
    profile: join(root, 'profile'),
  };
  mkdirSync(s.workspaces, { recursive: true });
  if (process.env.PROJECT_OS_E2E_EXECUTABLE || commeInstalle()) {
    // CH-88 : en empaqueté, `PROJECT_OS_USER_DATA`/`PROJECT_OS_WORKSPACES_DIR` sont ignorés par conception
    // (SEC-A-1) ; l'isolement du poste passe par les variables de profil du système. Electron exige un
    // USERPROFILE existant (sinon arrêt immédiat 0x80000003 constaté) et `app.getPath('documents')` échoue
    // quand `%USERPROFILE%\Documents` est absent (les dossiers connus Windows sont des valeurs
    // `%USERPROFILE%\…` expansées par processus) : l'arborescence est créée ici.
    mkdirSync(join(s.profile, 'AppData', 'Roaming'), { recursive: true });
    mkdirSync(join(s.profile, 'AppData', 'Local'), { recursive: true });
    for (const d of ['Documents', 'Desktop', 'Downloads', 'Pictures', 'Music', 'Videos']) {
      mkdirSync(join(s.profile, d), { recursive: true });
    }
  }
  return s;
}

/**
 * Sources lancées dans les conditions d'essai de l'application installée pour les chemins (SEC-N11, SAP-03) :
 * `PROJECT_OS_E2E_COMME_INSTALLE=1` pose le profil simulé comme dossier personnel et l'aide des essais installés à la place de
 * l'aiguillage des sources. Sert à rejouer ici, en quelques minutes, les parcours refusés à une recette Windows.
 */
function commeInstalle(): boolean {
  return !process.env.PROJECT_OS_E2E_EXECUTABLE && process.env.PROJECT_OS_E2E_COMME_INSTALLE === '1';
}

/**
 * Dossier des espaces proposé par défaut à l'accueil et à la restauration : celui du bac à sable (`PROJECT_OS_WORKSPACES_DIR`)
 * sur les sources ; en empaqueté, cette variable est ignorée (SEC-A-1) et l'application propose « Documents\Project OS » du
 * profil simulé (D-373, recette Windows du 16/12/2026 : sav-6b attendait le dossier du bac à sable).
 */
export function defaultWorkspacesDir(s: Sandbox): string {
  return process.env.PROJECT_OS_E2E_EXECUTABLE ? join(s.profile, 'Documents', 'Project OS') : s.workspaces;
}

/**
 * Dossier des réglages du poste (`settings.json`, stockage de l'écran, sauvegarde programmée…) : celui du bac à sable
 * (`PROJECT_OS_USER_DATA`) sur les sources ; en empaqueté, cette variable est ignorée (SEC-A-1) et l'application écrit dans
 * `AppData\Roaming\Project OS` du profil simulé.
 */
export function reglagesDuPoste(s: Sandbox): string {
  return process.env.PROJECT_OS_E2E_EXECUTABLE ? join(s.profile, 'AppData', 'Roaming', 'Project OS') : s.userData;
}

/** Dossier du système, trop large pour être autorisé (D-461), qui existe sur le poste d'essai. */
export const DOSSIER_DU_SYSTEME = process.platform === 'win32' ? (process.env.SystemRoot ?? 'C:\\Windows') : '/etc';

/**
 * Options de lancement. `fakeMedia` (pré-câblage P3-3) : source audio simulée de Chromium
 * (`--use-fake-device-for-media-stream`), pour prouver la capture du micro sans micro réel ; la permission reste décidée
 * par l'application (micro accordé seulement pendant une capture armée par le module d'enregistrement).
 */
export interface LaunchOptions {
  fakeMedia?: boolean;
  /**
   * EFC-10 : `--no-sandbox` imposé même hors root, pour un parcours qui éprouve le cas « aucun environnement isolé vérifié »
   * (par défaut, le bac à sable de Chromium n'est coupé qu'en root, où il ne peut pas démarrer).
   */
  noSandbox?: boolean;
  /**
   * CH-87 : `PROJECT_OS_NO_KEYRING=1` — simule un poste sans trousseau système (coffre applicatif,
   * acceptation du risque) ; ignoré en empaqueté, aiguillage de développement seulement.
   */
  noKeyring?: boolean;
  /** CH-102 (revue zone 1 M-3) : `PROJECT_OS_SIMULATE_ACL_FAILURE=1` — durcissement NTFS des réglages simulé en échec. */
  simulateAclFailure?: boolean;
  /**
   * A1-MENU-SIMPLE : vrai par défaut. Le groupe « Plus » du menu et « Autres façons de commencer » de l'accueil sont des
   * éléments `details` repliés ; un petit script du harnais les ouvre dès qu'ils apparaissent, pour que les parcours
   * existants, qui cliquent une rubrique rangée sous « Plus », n'aient pas à changer. Le produit n'en sait rien (ni
   * variable d'environnement, ni réglage caché) ; seul `a1-menu-simple.spec.ts` lance avec `depliages: false` et prouve
   * le repliement réel. Chaque élément n'est ouvert qu'une fois : un parcours qui le referme le garde fermé.
   */
  depliages?: boolean;
  /**
   * D-885 : le menu de départ est « Groupes à ouvrir ». Les parcours cliquent les rubriques du menu complet : le harnais le montre
   * quand rien n'est choisi. `true` : le menu de départ du produit (`d815-menu-au-choix.spec.ts`).
   */
  menuDeDepart?: boolean;
  /** Profil laissé par une version d'avant : la reprise de ses préférences ouvre une page avant la fenêtre. */
  profilDAvant?: boolean;
  /** Arguments de lancement ajoutés (EP-14 : `--background`, lancement à l'ouverture de session). */
  args?: string[];
  /** Variables d'environnement ajoutées (essais seulement, ex. horloge décalée `helpers/horloge-decalee.cjs`). */
  env?: Record<string, string>;
  /**
   * SEC-N11 (D-425) : vrai par défaut. La partie locale ne lit ni n'écrit, pour l'écran, un chemin hors de l'espace qui n'a pas
   * été choisi dans une fenêtre du système. Beaucoup de parcours posent leurs fichiers par le pont, sans fenêtre : par défaut,
   * le harnais tient pour choisis les chemins du dossier temporaire du système et du dépôt (aiguillage
   * `PROJECT_OS_E2E_CHEMINS_CHOISIS`, sources seulement, ignoré en empaqueté). `false` : la règle du produit, entière
   * (`sec-n11-chemins-choisis.spec.ts`).
   */
  cheminsLibres?: boolean;
  /** Sources seulement : `dist/main/main.js` d'une autre version que celle du dossier de travail (`mise-a-jour-version.spec.ts`). */
  principal?: string;
}

/**
 * Script du harnais (texte : le projet TypeScript des essais n'a pas la bibliothèque DOM) : ouvre une fois chaque
 * `details` de classe `sidebar-more` ou `welcome-more` qui apparaît.
 */
const DEPLIER_LES_REPLIABLES = `(() => {
  const vus = new WeakSet();
  const ouvrir = () => {
    for (const d of Array.from(document.querySelectorAll('details.sidebar-more, details.welcome-more, details.studio-more, details.studio-reglages, details.studio-fold, details.templates-new, details.portfolio-details-panel, details.sharing-give, details.sharing-more, details.workdays-more, details.method-summary, details.wizard-more, details.search-more-criteria, details.studio-lecture-pli, details.library-older, details.documents-fold, details.section-fold, details.sheet-more'))) {
      if (vus.has(d)) continue;
      vus.add(d);
      d.open = true;
    }
  };
  const observer = new MutationObserver(ouvrir);
  const demarrer = () => {
    observer.observe(document.documentElement, { childList: true, subtree: true });
    ouvrir();
  };
  if (document.documentElement) demarrer();
  else document.addEventListener('DOMContentLoaded', demarrer, { once: true });
})();`;

/**
 * D-885 : menu complet quand rien n'est choisi ; l'événement prévient la page déjà affichée. Rien n'est écrit : une écriture de plus au
 * départ retarderait celles de l'application, que `mandat-b1-console.spec.ts` relit après un arrêt brutal.
 */
const LIRE_MENU_COMPLET = `(() => {
  if (globalThis.__menuComplet) return;
  globalThis.__menuComplet = true;
  const lire = Storage.prototype.getItem;
  Storage.prototype.getItem = function (cle) {
    return lire.call(this, cle) ?? (cle === 'projectos.ui.look.menu' ? 'full' : null);
  };
  dispatchEvent(new Event('storage'));
})();`;
export async function menuComplet(page: Page): Promise<void> {
  await page.context().addInitScript(LIRE_MENU_COMPLET);
  await page.evaluate(LIRE_MENU_COMPLET);
}

/**
 * RCI-03 : un encart « Une partie de cet écran n'a pas pu être chargée » qu'un parcours n'attendait pas se lit dans la sortie du
 * passage (« [lecture en échec] … »), même si le parcours réussit : un refus normal ne doit pas s'y montrer comme une panne.
 */
const SIGNAL_ENCART = '[lecture en échec]';
const SIGNALER_LES_ENCARTS = `(() => {
  const vus = new WeakSet();
  const observer = new MutationObserver(() => {
    for (const e of Array.from(document.querySelectorAll('[data-read-failures]'))) {
      if (vus.has(e)) continue;
      vus.add(e);
      const titre = document.querySelector('[role="dialog"] h2, main h1');
      console.warn('${SIGNAL_ENCART}', (titre ? titre.textContent : '?') + ' : ' + Array.from(e.querySelectorAll('div.small')).slice(1).map((d) => d.textContent).join(' | '));
    }
  });
  const demarrer = () => observer.observe(document.documentElement, { childList: true, subtree: true });
  if (document.documentElement) demarrer();
  else document.addEventListener('DOMContentLoaded', demarrer, { once: true });
})();`;

/**
 * SEC-N11 (D-425) : aiguillage d'essai des lanceurs du harnais (voir `LaunchOptions.cheminsLibres`) — chemins du dossier
 * temporaire du système et du dépôt tenus pour choisis dans une fenêtre du système. Sources seulement, ignoré en empaqueté.
 */
export function cheminsChoisisEnv(): Record<string, string> {
  return { PROJECT_OS_E2E_CHEMINS_CHOISIS: [tmpdir(), resolve('.')].join(delimiter) };
}

/**
 * Sources : moteur de transcription local tenu pour absent (dossier inexistant), sauf si l'essai désigne le sien par
 * `POS_STT_ENGINE_DIR`. Sans cela, un poste où l'installateur a déjà été construit (`build/engine` rempli par
 * `fetch-local-stt`) voyait le moteur « à préparer » au lieu de « non installé » (recette Windows du 18/12/2026 :
 * recordings, recordings-micro, mandat-b3-notes, ia-anon-voix). Un essai du vrai moteur passe `build/engine` lui-même.
 */
export function moteurLocalAbsentEnv(s: Sandbox): Record<string, string> {
  return process.env.POS_STT_ENGINE_DIR ? {} : { POS_STT_ENGINE_DIR: join(s.root, 'moteur-local-absent') };
}

/**
 * SEC-N11 (D-425), application **installée** (recette du 18/12/2026 : 94 parcours refusés « Ce chemin n'a pas été choisi
 * dans une fenêtre du système ») : l'aiguillage `PROJECT_OS_E2E_CHEMINS_CHOISIS` y est ignoré, la règle du produit reste
 * entière. Le harnais fait alors ce que ferait la personne : quand un appel de l'écran est refusé pour un chemin du dossier
 * temporaire ou du dépôt, il répond « Autoriser » à la confirmation du produit (`shell.confirmPath`) pour ce chemin et cet
 * accès, comme le fait `api/client.ts` pour un chemin tapé, puis rejoue l'appel. L'accord est celui du produit : noté par la
 * partie locale, oublié au changement d'espace et après son délai, d'où la confirmation refaite à chaque refus.
 *
 * Recette du 22/12/2026 (129 parcours refusés) : l'aide « choisissait » le dossier temporaire entier par `shell.chooseDirectory`.
 * Depuis SAP-03, un dossier choisi ne vaut que pour le geste annoncé, et un dossier qui contient le dossier personnel (ici le
 * profil simulé, sous le dossier temporaire) est trop large : l'accord porte donc sur le chemin refusé, jamais sur sa racine.
 *
 * Rien n'est lu ni écrit avant un refus de la garde : rejouer l'appel ne fait rien deux fois. Seul le harnais est touché
 * (gestionnaire du canal de l'écran remplacé dans le processus principal par le débogueur du paquet de recette) ;
 * `cheminsLibres: false` garde la règle sans aide. L'aide a son propre parcours sur les sources
 * (`harnais-chemins-installes.spec.ts`).
 */
export async function choisirRacinesEssaiEmpaquete(app: ElectronApplication): Promise<void> {
  const racines = cheminsChoisisEnv().PROJECT_OS_E2E_CHEMINS_CHOISIS!.split(delimiter);
  await app.evaluate(
    ({ ipcMain, dialog }, [roots, canal, windows]) => {
      type Handler = (event: unknown, payload: { method?: unknown; params?: unknown }) => Promise<unknown>;
      type Refus = { ok?: boolean; data?: { confirmed?: unknown }; error?: { details?: { reason?: unknown; path?: unknown; access?: unknown } } } | null;
      const handlers = (ipcMain as unknown as { _invokeHandlers?: Map<string, Handler> })._invokeHandlers;
      const original = handlers?.get(canal);
      if (!handlers || !original) throw new Error(`Harnais : gestionnaire du canal ${canal} introuvable (version d'Electron changée ?).`);
      const forme = (p: string) => {
        const t = p.replace(/[\\/]+$/, '');
        return windows ? t.replace(/\//g, '\\').toLowerCase() : t;
      };
      const separateur = windows ? '\\' : '/';
      const dansUneRacine = (path: string) => roots.some((r) => forme(path) === forme(r) || forme(path).startsWith(forme(r) + separateur));
      const d = dialog as unknown as Record<string, unknown>;
      // Une confirmation à la fois : le produit refuse la seconde tant que la première est ouverte.
      let tour: Promise<unknown> = Promise.resolve();
      const autoriser = async (event: unknown, path: string, access: unknown): Promise<boolean> => {
        const avant = d.showMessageBox;
        d.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
        try {
          const r = (await original(event, { method: 'shell.confirmPath', params: { path, access } })) as Refus;
          return r?.ok === true && r.data?.confirmed === true;
        } finally {
          d.showMessageBox = avant;
        }
      };
      handlers.set(canal, async (event, payload) => {
        // Un appel peut porter plusieurs chemins, refusés l'un après l'autre ; le même chemin refusé deux fois arrête l'aide.
        const vus = new Set<string>();
        for (;;) {
          const res = await original(event, payload);
          const refus = res as Refus;
          const details = refus?.error?.details;
          if (refus?.ok !== false || details?.reason !== 'path_not_chosen' || typeof details.path !== 'string') return res;
          const { path, access } = details;
          const cle = `${String(access)} ${path}`;
          if (vus.has(cle) || !dansUneRacine(path)) return res;
          vus.add(cle);
          const accord = tour.catch(() => undefined).then(() => autoriser(event, path, access));
          tour = accord;
          if (!(await accord)) return res;
        }
      });
    },
    [racines, IPC_INVOKE_CHANNEL, process.platform === 'win32'] as const,
  );
}

/** Application de chaque fenêtre lancée par `launch` : `choisirFichier` en a besoin pour remplacer le dialogue du système. */
const APPS = new WeakMap<Page, ElectronApplication>();

/**
 * US-046 (D-340) : un fichier ne se tape plus au clavier, il se choisit par le dialogue du système. L'essai remplace ce
 * dialogue (ouverture ou enregistrement) par une réponse fixe, puis clique « Choisir le fichier… » dans `scope`.
 */
export async function choisirFichier(scope: Locator, path: string, mode: 'open' | 'save'): Promise<void> {
  const app = APPS.get(scope.page());
  if (!app) throw new Error('choisirFichier : fenêtre non lancée par launch().');
  await app.evaluate(
    ({ dialog }, [p, m]) => {
      const d = dialog as unknown as Record<string, unknown>;
      if (m === 'open') d.showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
      else d.showSaveDialog = async () => ({ canceled: false, filePath: p });
    },
    [path, mode] as const,
  );
  await scope.getByRole('button', { name: 'Choisir le fichier…' }).click();
}

/** Fenêtre de l'interface : sur un profil d'une version d'avant, la page sans fenêtre de la reprise (`interface-storage.ts`) vient avant elle. */
async function fenetreInterface(app: ElectronApplication): Promise<Page> {
  for (let i = 0; i < 300; i++) {
    const page = app.windows().find((w) => !w.isClosed() && w.url() === 'app://project-os/index.html');
    if (page) return page;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('La fenêtre de l’interface ne s’est pas ouverte en 30 s.');
}

/**
 * Windows : Ctrl + Alt + T tenu par un autre programme au lancement (relevé deux fois le 1/01/2027, dans la longue série seulement). Écrit au journal,
 * avec les Project OS encore ouverts : le premier parcours qui le dit suit celui qui a laissé quelque chose derrière lui. N'échoue jamais.
 */
async function direRaccourciPris(app: ElectronApplication): Promise<void> {
  const tenu = await app.evaluate(({ globalShortcut }) => globalShortcut.isRegistered('Ctrl+Alt+T')).catch(() => true);
  if (tenu) return;
  const liste = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Get-CimInstance Win32_Process | Where-Object { $_.Name -in 'Project OS.exe','electron.exe' -and $_.CommandLine -notmatch '--type=' } | ForEach-Object { "$($_.ProcessId) $($_.CreationDate.ToString('HH:mm:ss'))" }`], { encoding: 'utf8', timeout: 30_000, windowsHide: true });
  console.error(`[raccourci pris] ${test.info().file.split(/[\\/]/).pop()} › ${test.info().title} ; ici ${app.process().pid} ; ouverts : ${liste.stdout.trim().replace(/\s*\r?\n/g, ', ')}`);
}

export async function launch(s: Sandbox, opts: LaunchOptions = {}): Promise<{ app: ElectronApplication; page: Page }> {
  // PROJECT_OS_E2E_EXECUTABLE : tester l'application empaquetée plutôt que les sources construites.
  const executablePath = process.env.PROJECT_OS_E2E_EXECUTABLE;
  const args = executablePath ? [] : [resolve(opts.principal ?? 'dist/main/main.js')];
  // EFC-10 (audit du 21/12/2026) : bac à sable de Chromium gardé hors compte root (ouvriers GitHub : AppArmor réglé par
  // scripts/ci/preparer-linux.sh), comme sur le poste ; Chromium refuse de démarrer en root sans `--no-sandbox`.
  if (process.platform === 'linux' && (opts.noSandbox || process.getuid?.() === 0)) args.unshift('--no-sandbox');
  if (opts.fakeMedia) args.unshift('--use-fake-device-for-media-stream');
  if (opts.args) args.push(...opts.args);
  const app = await electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args,
    env: {
      ...process.env,
      PROJECT_OS_USER_DATA: s.userData,
      PROJECT_OS_WORKSPACES_DIR: s.workspaces,
      ...(opts.noKeyring ? { PROJECT_OS_NO_KEYRING: '1' } : {}),
      ...(opts.simulateAclFailure ? { PROJECT_OS_SIMULATE_ACL_FAILURE: '1' } : {}),
      ...(opts.cheminsLibres === false || commeInstalle() ? {} : cheminsChoisisEnv()),
      ...(executablePath ? {} : moteurLocalAbsentEnv(s)),
      ...(commeInstalle() ? { HOME: s.profile, USERPROFILE: s.profile } : {}),
      ...(opts.env ?? {}),
      // CH-88 : en empaqueté, l'application utilise `app.getPath('userData')` (APPDATA) et les dossiers connus
      // du poste (`documents`, `desktop`…), résolus via les valeurs `%USERPROFILE%\…` expansées par processus ;
      // chaque bac à sable devient ainsi un poste distinct — un second « poste » ne rouvre ni les réglages ni
      // les espaces du premier.
      ...(executablePath
        ? {
            USERPROFILE: s.profile,
            HOME: s.profile,
            APPDATA: join(s.profile, 'AppData', 'Roaming'),
            LOCALAPPDATA: join(s.profile, 'AppData', 'Local'),
          }
        : {}),
    },
  });
  const page = opts.profilDAvant ? await fenetreInterface(app) : await app.firstWindow();
  if (process.platform === 'win32') await direRaccourciPris(app);
  if (opts.depliages !== false) {
    await page.context().addInitScript(DEPLIER_LES_REPLIABLES);
    await page.evaluate(DEPLIER_LES_REPLIABLES);
  }
  if (!opts.menuDeDepart) await menuComplet(page);
  page.on('pageerror', (e) => console.error('[renderer error]', e));
  page.on('console', (m) => {
    if (m.type() === 'error') console.error('[renderer console]', m.text());
    if (m.text().startsWith(SIGNAL_ENCART)) console.error(m.text(), `(${test.info().file.split(/[\\/]/).pop()})`);
  });
  await page.context().addInitScript(SIGNALER_LES_ENCARTS);
  await page.evaluate(SIGNALER_LES_ENCARTS);
  await page.waitForLoadState('domcontentloaded');
  // Une horloge reculée vieillit l'espace : sans cela, les points des fonctions nouvelles (D-1415) seraient dans les menus et sur les images.
  if (opts.env?.POS_E2E_CLOCK_FILE) await page.evaluate(() => (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } }).localStorage.setItem('projectos.ui.new', JSON.stringify({ base: '99.0.0', seen: [] })));
  APPS.set(page, app);
  if ((executablePath || commeInstalle()) && opts.cheminsLibres !== false) await choisirRacinesEssaiEmpaquete(app);
  if (process.env.POS_E2E_CAPTURE_FERMETURE === '1') captureALaFermeture(app, page);
  return { app, page };
}

/**
 * Recette Windows (D-453) : capture de la fenêtre juste avant `app.close()`, dans le dossier du parcours. Un parcours en
 * échec ferme l'application dans son `finally` aussitôt après l'attente manquée : l'image montre l'écran au moment de
 * l'échec (espace pas ouvert 10 s après « Créer l'espace », par exemple). `scripts/windows/etat-echecs.mjs` ne garde que
 * celles des parcours en échec. Jamais bloquante : une capture impossible laisse la fermeture se faire.
 */
function captureALaFermeture(app: ElectronApplication, page: Page): void {
  const fermer = app.close.bind(app);
  app.close = async () => {
    try {
      await page.screenshot({ path: test.info().outputPath('ecran-a-la-fermeture.png'), timeout: 5_000 });
    } catch {
      // Hors d'un parcours, fenêtre déjà fermée ou figée : rien à capturer.
    }
    return fermer();
  };
}

/**
 * Capture d'écran du guide (`test-results/screens/<name>.png`). Les notifications éphémères (`.toasts`) sont masquées sur la
 * seule image, sans être fermées ni attendues (demande S-3, MC33-S-5) : celles des étapes précédentes s'empilent et couvrent
 * l'écran. `hideNotifications: false` les montre, quand une notification est le sujet de la capture.
 */
export async function shot(page: Page, name: string, options: { hideNotifications?: boolean } = {}): Promise<void> {
  await page.screenshot({
    path: `test-results/screens/${name}.png`,
    fullPage: false,
    // Entrée d'un écran ou d'une fenêtre menée à son terme : sinon l'image est prise en plein mouvement, floue.
    animations: 'disabled',
    ...((options.hideNotifications ?? true) ? { style: '.toasts { visibility: hidden !important; }' } : {}),
  });
}

export function isoToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Précondition explicite des seuls scénarios qui ont besoin de secrets, sans accepter de stockage en clair. */
export async function ensureTestVault(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const first = await bridge.invoke('vault.status', undefined);
    if (!first.ok) throw new Error(first.error.message);
    const password = 'mot-de-passe-coffre-fictif-QA-004';
    if ((first.data as VaultStatusInfo).status === 'none') {
      const created = await bridge.invoke('vault.create', { password });
      if (!created.ok) throw new Error(created.error.message);
    } else if ((first.data as VaultStatusInfo).status === 'app-vault-locked') {
      const unlocked = await bridge.invoke('vault.unlock', { password });
      if (!unlocked.ok) throw new Error(unlocked.error.message);
    }
    const ready = await bridge.invoke('vault.status', undefined);
    if (!ready.ok) throw new Error(ready.error.message);
    if (!['os-keyring', 'app-vault-unlocked'].includes((ready.data as VaultStatusInfo).status)) throw new Error('Le scénario exige un coffre chiffré utilisable.');
  });
}

/**
 * Règle le tableau du projet sur « Non » : déplacer une carte la range sans changer son statut (D-321).
 * Depuis D-321, un projet sans réponse suit le statut des colonnes ; les essais écrits pour le rangement libre
 * (K-LIBRE, D-66) le demandent donc explicitement. Sans statuts communs (tableau libre), il n'y a rien à régler.
 */
export async function kanbanSansStatut(page: Page, project: string | { name: string }): Promise<void> {
  await page.evaluate(async (p) => {
    const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    let id = typeof p === 'string' ? p : '';
    if (typeof p !== 'string') {
      const list = await bridge.invoke('projects.list', {} as never);
      if (!list.ok) throw new Error(list.error.message);
      const found = (list.data as { id: string; name: string }[]).find((x) => x.name === p.name);
      if (!found) throw new Error(`Projet introuvable : ${p.name}`);
      id = found.id;
    }
    const r = await bridge.invoke('board.setStatusChoice', { projectId: id, followsStatus: false });
    if (!r.ok && !r.error.message.includes('pas de statuts communs')) throw new Error(r.error.message);
  }, project);
}

/**
 * Arrêt brutal de l'application (panne : aucune fermeture propre), puis attente de sa fin.
 * Sous Windows, `kill('SIGKILL')` ne termine que le processus principal : ses processus d'Electron (GPU, rendu, utilitaires)
 * lui survivent un moment et le relancement immédiat échouait (« WebSocket error: read ECONNRESET », recette Windows du
 * 2026-12-13). Un plantage réel emporte toute l'application : l'arbre entier est donc terminé (`taskkill /T /F`).
 */
export async function arretBrutal(app: ElectronApplication): Promise<void> {
  // Sous Windows, la clé du poste est scellée par safeStorage (DPAPI), dont la clé est rangée par Chromium dans « Local
  // State » quelques secondes après sa création seulement. Un arrêt brutal plus tôt la perd : au lancement suivant, la clé du
  // poste ne s'ouvre plus et le mot de passe de l'espace est redemandé (recette Windows du 2026-12-16, limite écrite dans
  // docs/STATUS.md). Les parcours d'arrêt brutal éprouvent autre chose : ils attendent que la clé soit rangée.
  if (process.platform === 'win32') {
    const userData = await app.evaluate(({ app: a }) => a.getPath('userData'));
    const localState = join(userData, 'Local State');
    const deadline = Date.now() + 30_000;
    while (Date.now() < deadline && !(existsSync(localState) && readFileSync(localState, 'utf8').includes('encrypted_key'))) await new Promise((r) => setTimeout(r, 250));
  }
  const child = app.process();
  if (process.platform === 'win32' && child.pid !== undefined) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill('SIGKILL');
  await app.waitForEvent('close').catch(() => undefined);
}

/**
 * Réglages des rappels de ce poste écrits par l'application (`shell.setReminderSettings`). EP-14 : par défaut, la croix cache la
 * fenêtre (arrière-plan) et le rappel part chaque jour à 9 h ; les parcours qui éprouvent la garde de fermeture ou le rappel « au
 * lancement » le disent ici explicitement.
 */
export async function reglerRappels(page: Page, patch: { enabled?: boolean; frequency?: 'launch' | 'daily'; hour?: number; background?: boolean }): Promise<void> {
  await page.evaluate(async (p) => {
    const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await bridge.invoke('shell.setReminderSettings', p);
    if (!r.ok) throw new Error(r.error.message);
  }, patch);
}

/**
 * D-350 (US-056) : un espace neuf refuse toute extension non signée. Les parcours qui installent une extension de test
 * non signée lèvent cette exigence explicitement, comme le ferait la personne dans « Politique de signature de l’espace ».
 * À appeler une fois l'espace ouvert.
 */
export async function autoriserExtensionsNonSignees(page: Page): Promise<void> {
  await page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' }).waitFor();
  await page.evaluate(async () => {
    const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await bridge.invoke('extensions.setPolicy', { requireSignature: false, approvedPublishers: [] });
    if (!r.ok) throw new Error(r.error.message);
  });
}

/**
 * S1 (D-431) : ouvre « Changer l’emplacement » de la création d'un espace s'il est replié (essais lancés avec
 * `depliages: false`, où le harnais ne déplie rien) ; sans effet s'il est déjà ouvert.
 */
export async function optionsCreation(page: Page): Promise<void> {
  const options = page.locator('details[data-create-options]');
  await options.waitFor({ state: 'attached' });
  if (!(await options.evaluate((d) => (d as unknown as { open: boolean }).open))) await options.locator('summary').click();
}

/**
 * Remplace d'un coup un réglage du poste que l'application ouverte peut relire à tout moment, comme elle l'écrit elle-même. Une écriture
 * sur place laisse un instant un fichier vide : lu à ce moment, il est jugé illisible et mis de côté (`sav4-bandeau`, 22/12/2026).
 */
export function remplacerReglage(fichier: string, donnees: unknown): void {
  const voisin = `${fichier}.essai`;
  writeFileSync(voisin, JSON.stringify(donnees));
  renameSync(voisin, fichier);
}
