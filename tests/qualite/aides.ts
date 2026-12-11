/**
 * Chantier Q — aides des parcours exploratoires. Réutilise le lancement réel de `tests/e2e/app.ts` (aucune seconde
 * implémentation) ; ajoute seulement la création d'un espace, l'appel du pont et les dialogues natifs simulés.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { build } from 'esbuild';
import { spawn, type ChildProcess } from 'node:child_process';
import { basename, join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, type Sandbox } from '../e2e/app';
import { archiveInitiale } from '../e2e/helpers/archive-initiale';

export { launch, sandbox, type Sandbox };

/** Appel du pont de l'interface ; lève l'erreur du service. */
export async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Code local fictif des comptes d'essai (jamais un secret réel). */
export const CODE_QA = 'code-qa-fictif-D50';

/**
 * Choisit un compte sur ce poste par le chemin réel de D-50 : quand l'exigence de code est effective et que le compte
 * n'a pas encore de code, coffre utilisable (`ensureTestVault`), invitation émise par l'administrateur courant, puis prise du compte.
 * Aucune dérogation n'est posée ; sur un poste sans coffre, c'est la dérogation automatique du produit qui joue (tracée).
 */
export async function choisirCompte(page: Page, accountId: string): Promise<void> {
  const st = await api<{
    codeRequirement: { effective: boolean };
    currentAccount: { id: string } | null;
    selectableAccounts: { id: string; hasCode: boolean | null }[];
  }>(page, 'access.status', undefined);
  const compte = st.selectableAccounts.find((a) => a.id === accountId);
  if (st.codeRequirement.effective && compte?.hasCode === false) {
    await ensureTestVault(page);
    // Chemins réels de C5 (`setAccountCode` d'un autre compte est refusé) : le jeton du point confirmé de ce poste suffit au
    // titulaire du jeton (D-G, `claimAccount` sans invitation) ; sinon, un administrateur de ce poste émet l'invitation
    // (avec son propre code s'il en a un) et la personne prend le compte avec la valeur remise.
    const parJeton = await apiRaw(page, 'access.claimAccount', { accountId, secret: CODE_QA });
    if (parJeton.ok) return;
    if ((parJeton as { code?: string }).code !== 'VALIDATION' || !/invitation/i.test(parJeton.message ?? '')) throw new Error(`${parJeton.code}: ${parJeton.message}`);
    const admin = st.currentAccount ? st.selectableAccounts.find((a) => a.id === st.currentAccount!.id) : undefined;
    const issued = await api<{ invitation: string }>(page, 'access.issueInvitation', admin?.hasCode ? { accountId, secret: CODE_QA } : { accountId });
    await api(page, 'access.claimAccount', { accountId, invitationSecret: issued.invitation, secret: CODE_QA });
    return;
  }
  await api(page, 'access.selectAccount', compte?.hasCode ? { accountId, secret: CODE_QA } : { accountId });
}

/**
 * Poste d'origine : donne à un compte le seul droit de gérer les comptes (D-53 : « Modifier ou désactiver un compte »
 * suffit à inviter). Sur un second poste rejoint, aucun administrateur n'est choisi ; ce compte, une fois pris par le
 * jeton du point, y émet les invitations des autres comptes (`choisirCompte`).
 */
export async function donnerLeDroitDInviter(pa: Page, accountId: string): Promise<void> {
  const role = await api<{ id: string }>(pa, 'access.createRole', {
    name: 'Gestion des comptes',
    permissions: [{ grant: { kind: 'capability', method: 'access.updateAccount' }, scope: { kind: 'workspace' } }],
  });
  await api(pa, 'access.assign', { accountId, roleId: role.id, scope: { kind: 'workspace' } });
}

/** Appel du pont qui rend le résultat brut (réussite ou refus), pour prouver un refus. */
export async function apiRaw(page: Page, method: string, params: unknown): Promise<{ ok: boolean; code?: string; message?: string; data?: unknown }> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      return r.ok ? { ok: true, data: r.data } : { ok: false, code: r.error.code, message: r.error.message };
    },
    [method, params] as const,
  );
}

export async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

/** Crée un espace individuel depuis l'écran d'accueil. */
export async function createWorkspace(page: Page, s: Sandbox, name: string, user = 'Camille Qualité'): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, name));
  await page.getByLabel('Votre nom').fill(user);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

export function nav(page: Page) {
  return page.getByRole('navigation', { name: 'Navigation de l’espace' });
}

/**
 * Attend, après un redémarrage sur un espace déjà ouvert, que l'interface affiche l'espace rouvert (navigation de
 * l'espace, rendue seulement quand `workspace.current` est ouvert) avant tout appel à l'API (RW-Q-2 : sous Windows,
 * appel trop tôt, `WORKSPACE_NOT_OPEN`). Signal de l'interface, jamais un délai fixe.
 */
export async function espaceRouvert(page: Page): Promise<void> {
  await expect(nav(page)).toBeVisible({ timeout: 30_000 });
}

/**
 * Marque un test qui prouve une anomalie (`test.fail()`). `QA_PREUVE=1` le lance sans cette marque, pour lire l'échec
 * réel (preuve rejouable) : `QA_PREUVE=1 node scripts/run-e2e.mjs --config tests/qualite/playwright.config.ts -g QA-01`.
 */
export function anomalie(id: string, resume: string): void {
  if (process.env.QA_PREUVE) return;
  test.fail(true, `${id} : ${resume}`);
}

export async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

/**
 * Arrêt d'un processus lancé par Q, par son numéro : SIGTERM, puis SIGKILL de secours après 10 s (MC38-Q-4), et attente
 * de sa fin (MC55-Q-5 : sous Windows, un processus encore vivant peut tenir ses fichiers quand le dossier est retiré).
 */
export async function arreterProcessus(proc: ChildProcess): Promise<void> {
  if (proc.exitCode !== null || proc.signalCode !== null) return;
  const fin = new Promise((r) => proc.once('exit', r));
  proc.kill();
  const secours = setTimeout(() => proc.kill('SIGKILL'), 10_000);
  await fin;
  clearTimeout(secours);
}

/**
 * Lance l'application **sans le chargeur Electron de Playwright**, qui impose `--password-store=basic`
 * (`playwright-core/lib/server/electron/loader.js`) et rend le coffre du poste indisponible sous Linux quel que soit le
 * trousseau. Même binaire, mêmes variables que `tests/e2e/app.ts` (`launch`), connexion à l'interface par CDP.
 * Pas d'accès au processus principal (dialogues natifs non simulables) : réservé aux parcours qui n'en ont pas besoin.
 * `proc` : le processus Electron lancé (numéro, sortie) — pour attendre une fermeture applicative (variante N2 de L7 :
 * `page.close()` laisse l'application quitter d'elle-même et écrire son coffre, ce qu'un `kill` immédiat empêche).
 */
export async function launchAvecCoffre(s: Sandbox): Promise<{ page: Page; proc: ChildProcess; close: () => Promise<void> }> {
  const { spawn } = await import('node:child_process');
  const { chromium } = await import('@playwright/test');
  const electronPath = (await import('electron')).default as unknown as string;
  const proc = spawn(electronPath, ['--no-sandbox', '--remote-debugging-port=0', resolve('dist/main/main.js')], {
    env: { ...process.env, PROJECT_OS_USER_DATA: s.userData, PROJECT_OS_WORKSPACES_DIR: s.workspaces },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const arreter = () => arreterProcessus(proc);
  // Démarrage manqué (délai, arrêt, échec de `connectOverCDP` ou de la page) : Electron est arrêté et attendu avant de
  // propager l'erreur (MC36-P-5), sinon le processus lancé ici survivrait au test.
  let browser: Awaited<ReturnType<typeof chromium.connectOverCDP>> | undefined;
  let page: Page;
  try {
    const ws = await new Promise<string>((res, rej) => {
      let err = '';
      const t = setTimeout(() => rej(new Error(`application non démarrée : ${err}`)), 30_000);
      proc.stderr!.on('data', (b: Buffer) => {
        err += b.toString();
        const m = /DevTools listening on (ws:\/\/\S+)/.exec(err);
        if (m) {
          clearTimeout(t);
          res(m[1]!);
        }
      });
      proc.on('exit', (code) => {
        clearTimeout(t);
        rej(new Error(`application arrêtée (${code}) : ${err}`));
      });
    });
    browser = await chromium.connectOverCDP(ws);
    const context = browser.contexts()[0]!;
    page = context.pages().find((p) => !p.url().startsWith('devtools')) ?? (await context.waitForEvent('page'));
    page.on('pageerror', (e) => console.error('[renderer error]', e));
    await page.waitForLoadState('domcontentloaded');
  } catch (e) {
    await browser?.close().catch(() => undefined);
    await arreter();
    throw e;
  }
  return {
    page,
    proc,
    close: async () => {
      await browser!.close().catch(() => undefined);
      await arreter();
    },
  };
}

/**
 * Attend la fin naturelle d'un processus lancé (après `page.close()`, qui laisse l'application quitter d'elle-même) ;
 * rend `false` au-delà du délai — l'appelant décide alors de l'arrêt (`close()`, qui tue si besoin).
 */
export function attendreFin(proc: ChildProcess, ms = 30_000): Promise<boolean> {
  if (proc.exitCode !== null || proc.signalCode !== null) return Promise.resolve(true);
  return new Promise((r) => {
    const t = setTimeout(() => r(false), ms);
    proc.once('exit', () => {
      clearTimeout(t);
      r(true);
    });
  });
}

/** Jeton d'amorçage jetable du point de synchronisation des parcours de Q (aucun secret réel). */
export const BOOT = 'jeton-amorcage-qualite-0123456789-abcdef-jetable';

/**
 * Point de synchronisation réel : construit par esbuild depuis `src/backend/sync-server/main.ts` (sources jamais
 * modifiées), lancé en processus séparé sur la boucle locale, dossier `dir`, état initial = archive de sauvegarde.
 * `archive` absente : le dossier de données contient déjà l'espace du point (redémarrage, variante N1 de L7).
 * `opts.port` : port imposé (`POS_SYNC_PORT` fixe — redémarrage à la même adresse) ; défaut 0 : port libre.
 */
export async function startPoint(dir: string, archive?: string, opts: { port?: number } = {}): Promise<{ proc: ChildProcess; url: string; log: string[]; stop: () => Promise<void> }> {
  const entry = join(dir, 'point.cjs');
  await build({
    entryPoints: [resolve('src/backend/sync-server/main.ts')],
    outfile: entry,
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node22',
    external: ['electron'],
    logLevel: 'error',
  });
  const log: string[] = [];
  const proc = spawn(process.execPath, [entry], {
    env: { ...process.env, POS_SYNC_TOKEN: BOOT, POS_SYNC_HOST: '127.0.0.1', POS_SYNC_PORT: String(opts.port ?? 0), POS_SYNC_DATA: join(dir, 'donnees'), ...(archive === undefined ? {} : { POS_SYNC_ARCHIVE: archive }) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  // Point non démarré (délai de 30 s, arrêt) : le processus lancé ici est arrêté et attendu avant de propager l'erreur
  // (MC56-Q-1), sinon il survivrait au test (l'appelant n'en reçoit jamais le numéro).
  let port: number;
  try {
    port = await new Promise<number>((res, rej) => {
      const t = setTimeout(() => rej(new Error(`point non démarré : ${log.join('')}`)), 30_000);
      proc.stdout!.on('data', (b: Buffer) => {
        log.push(b.toString());
        const m = /LISTENING (\d+)/.exec(log.join(''));
        if (m) {
          clearTimeout(t);
          res(Number(m[1]));
        }
      });
      proc.stderr!.on('data', (b: Buffer) => log.push(b.toString()));
      proc.on('exit', (code) => {
        clearTimeout(t);
        rej(new Error(`point arrêté (${code}) : ${log.join('')}`));
      });
    });
  } catch (e) {
    await arreterProcessus(proc);
    throw e;
  }
  return { proc, url: `http://127.0.0.1:${port}`, log, stop: () => arreterProcessus(proc) };
}


export interface EquipeDeuxPostes {
  pa: Page;
  pb: Page;
  project: { id: string };
  camille: { id: string };
  lou: { id: string };
  obs: { id: string };
  /**
   * Point réel de l'équipe (processus séparé, dossier propre au test). `stop()` arrête le **processus** (coupure
   * réseau simulée par disparition du point, variante N1 de L7 — pas l'arrêt par l'écran) ; `restart()` relance un
   * point sur le MÊME dossier de données (`POS_SYNC_DATA`) et le MÊME port (`POS_SYNC_PORT` fixe) : même adresse,
   * état repris. Le processus relancé est arrêté à la fin du scénario comme le premier.
   */
  point: {
    /** Adresse du point (inchangée après `restart`). */
    readonly url: string;
    /** Dossier propre au point (`donnees/` : jetons et nœuds attribués — `jetons-des-comptes.json`, relu à chaque requête). */
    readonly dir: string;
    stop: () => Promise<void>;
    restart: () => Promise<void>;
  };
}

/**
 * Espace d'équipe à deux postes et un point réel : A (Camille, administrateur) crée l'espace, le projet « Alpha »
 * (méthode simple, ou `methode` importée), les comptes Lou (« Responsable de projet » sur Alpha) et Obs
 * (« Observateur » sur Alpha), s'inscrit ; B rejoint par `sync.join` sous Lou (dossier neuf, jamais une copie). Ignore
 * le test si le coffre du poste est indisponible (sans trousseau). Ferme tout à la fin, réussite ou échec.
 */
export async function equipeDeuxPostes(
  opts: { methode?: { key: string; version: string; definition: unknown } },
  corps: (e: EquipeDeuxPostes) => Promise<void>,
): Promise<void> {
  const sA = sandbox();
  const sB = sandbox();
  const pointDir = join(sA.root, '..', `${basename(sA.root)}-point`);
  const { mkdirSync } = await import('node:fs');
  mkdirSync(pointDir, { recursive: true });
  let point: Awaited<ReturnType<typeof startPoint>> | null = null;
  const A = await launchAvecCoffre(sA);
  // Second démarrage manqué : le premier poste est fermé avant de propager l'erreur (MC36-P-5).
  const B = await launchAvecCoffre(sB).catch(async (e: unknown) => {
    await A.close();
    throw e;
  });
  try {
    const pa = A.page;
    const pb = B.page;
    await createWorkspace(pa, sA, 'Équipe Q', 'Camille');
    if (opts.methode) await api(pa, 'methods.importDefinition', { definition: opts.methode.definition });
    const project = await api<{ id: string }>(pa, 'projects.create', opts.methode ? { name: 'Alpha', methodKey: opts.methode.key, methodVersion: opts.methode.version } : { name: 'Alpha', methodKey: 'builtin.simple' });
    const camille = (await api<{ currentAccount: { id: string } }>(pa, 'access.enableTeam', { confirm: true })).currentAccount;
    const lou = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Lou' });
    const obs = await api<{ id: string }>(pa, 'access.createAccount', { name: 'Obs' });
    const rw = await api<{ id: string }>(pa, 'access.createRole', { name: 'Responsable', fromPreset: 'responsable-projet' });
    const ro = await api<{ id: string }>(pa, 'access.createRole', { name: 'Lecture', fromPreset: 'observateur' });
    await api(pa, 'access.assign', { accountId: lou.id, roleId: rw.id, scope: { kind: 'project', projectId: project.id } });
    await api(pa, 'access.assign', { accountId: obs.id, roleId: ro.id, scope: { kind: 'project', projectId: project.id } });
    await donnerLeDroitDInviter(pa, lou.id);
    const archive = join(pointDir, 'etat-initial.zip');
    await archiveInitiale(pa, archive);
    point = await startPoint(pointDir, archive);
    await api(pa, 'sync.configure', { url: point.url, profile: 'poste' });
    const tokA = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: camille.id, bootstrapToken: BOOT });
    const stored = await apiRaw(pa, 'sync.setToken', { token: tokA.token });
    test.skip(!stored.ok && stored.code === 'UNSUPPORTED', `coffre du poste indisponible (${stored.message}) : lancer par tests/qualite/avec-trousseau.sh`);
    await api(pa, 'sync.register', undefined);
    const tokLou = await api<{ token: string }>(pa, 'sync.issueAccountToken', { accountId: lou.id, bootstrapToken: BOOT });
    await api(pb, 'sync.join', { url: point.url, profile: 'poste', token: tokLou.token, directory: join(sB.workspaces, 'Équipe Q') });
    await choisirCompte(pb, lou.id);
    await pb.reload();
    await expect(pb.locator('.sidebar-ws-name')).toHaveText('Équipe Q');
    const url = point.url;
    const controle = {
      url,
      dir: pointDir,
      stop: async () => {
        await point?.stop();
      },
      // Redémarrage à la même adresse : même dossier de données (l'espace du point y est déjà, aucune archive) et
      // port imposé (`point` réassigné : le finally arrête le processus courant, quel qu'il soit).
      restart: async () => {
        point = await startPoint(pointDir, undefined, { port: Number(new URL(url).port) });
      },
    };
    await corps({ pa, pb, project, camille, lou, obs, point: controle });
  } finally {
    await A.close();
    await B.close();
    await point?.stop();
  }
}
