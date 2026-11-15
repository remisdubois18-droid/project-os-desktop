/** Lancement de l'application Electron réelle avec un profil et des espaces isolés. */
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import type { VaultStatusInfo } from '../../src/core/contracts/api/vault';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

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
  if (process.env.PROJECT_OS_E2E_EXECUTABLE) {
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
 * Options de lancement. `fakeMedia` (pré-câblage P3-3) : source audio simulée de Chromium
 * (`--use-fake-device-for-media-stream`), pour prouver la capture du micro sans micro réel ; la permission reste décidée
 * par l'application (micro accordé seulement pendant une capture armée par le module d'enregistrement).
 */
export interface LaunchOptions {
  fakeMedia?: boolean;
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
}

/**
 * Script du harnais (texte : le projet TypeScript des essais n'a pas la bibliothèque DOM) : ouvre une fois chaque
 * `details` de classe `sidebar-more` ou `welcome-more` qui apparaît.
 */
const DEPLIER_LES_REPLIABLES = `(() => {
  const vus = new WeakSet();
  const ouvrir = () => {
    for (const d of Array.from(document.querySelectorAll('details.sidebar-more, details.welcome-more, details.studio-more, details.studio-reglages'))) {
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

export async function launch(s: Sandbox, opts: LaunchOptions = {}): Promise<{ app: ElectronApplication; page: Page }> {
  // PROJECT_OS_E2E_EXECUTABLE : tester l'application empaquetée plutôt que les sources construites.
  const executablePath = process.env.PROJECT_OS_E2E_EXECUTABLE;
  const args = executablePath ? [] : [resolve('dist/main/main.js')];
  if (process.platform === 'linux') args.unshift('--no-sandbox');
  if (opts.fakeMedia) args.unshift('--use-fake-device-for-media-stream');
  const app = await electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args,
    env: {
      ...process.env,
      PROJECT_OS_USER_DATA: s.userData,
      PROJECT_OS_WORKSPACES_DIR: s.workspaces,
      ...(opts.noKeyring ? { PROJECT_OS_NO_KEYRING: '1' } : {}),
      ...(opts.simulateAclFailure ? { PROJECT_OS_SIMULATE_ACL_FAILURE: '1' } : {}),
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
  const page = await app.firstWindow();
  if (opts.depliages !== false) {
    await page.context().addInitScript(DEPLIER_LES_REPLIABLES);
    await page.evaluate(DEPLIER_LES_REPLIABLES);
  }
  page.on('pageerror', (e) => console.error('[renderer error]', e));
  page.on('console', (m) => {
    if (m.type() === 'error') console.error('[renderer console]', m.text());
  });
  await page.waitForLoadState('domcontentloaded');
  return { app, page };
}

/**
 * Capture d'écran du guide (`test-results/screens/<name>.png`). `hideNotifications` : les notifications éphémères
 * (`.toasts`) sont masquées sur la seule image, sans être fermées ni attendues (demande S-3, MC33-S-5 : notifications
 * empilées d'étapes précédentes qui couvrent l'écran). Par défaut, l'image montre l'écran tel quel (une notification
 * peut être le sujet de la capture).
 */
export async function shot(page: Page, name: string, options: { hideNotifications?: boolean } = {}): Promise<void> {
  await page.screenshot({
    path: `test-results/screens/${name}.png`,
    fullPage: false,
    ...(options.hideNotifications ? { style: '.toasts { visibility: hidden !important; }' } : {}),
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

/** Vrai si le poste a un coffre chiffré utilisable maintenant (trousseau du système, ou coffre applicatif déverrouillé). */
export async function coffreUtilisable(page: Page): Promise<boolean> {
  const status = await page.evaluate(async () => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('vault.status', undefined);
    if (!r.ok) throw new Error(`vault.status : ${r.error.message}`);
    return (r.data as VaultStatusInfo).status;
  });
  return status === 'os-keyring' || status === 'app-vault-unlocked';
}

/**
 * Comptes sans code sur ce poste, pour les parcours de droits qui changent de compte sans code (D-226). En équipe, le produit
 * exige un code par compte dès que le poste a un coffre utilisable (UC-36, D-50) : c'est le cas de tout poste Windows
 * (trousseau DPAPI). Sur un poste sans coffre (cas Linux des e2e), `access.enableTeam` pose de lui-même la dérogation tracée
 * (D-52 O4) et cet appel ne change rien (`setStationPolicy` rend l'état sans rien écrire). Ailleurs, la même dérogation est
 * posée par le chemin du produit : avertissement reconnu, raison écrite au Journal, compte administrateur sans code encore
 * défini sur ce poste. Aucune règle de sécurité n'est contournée ; les parcours du code lui-même ne l'appellent pas.
 */
export async function sansCodeSurCePoste(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await bridge.invoke('access.setStationPolicy', { requireCode: false, acknowledged: true, reason: 'Parcours d’essai : comptes sans code sur ce poste' });
    if (!r.ok) throw new Error(`access.setStationPolicy : ${r.error.message}`);
  });
}

/**
 * Passage en équipe depuis « Membres et rôles » (UC-36, code par défaut en équipe, D-50/D-52). Sans `code` : chemin de la
 * dérogation tracée que le produit prévoit pour un poste sans coffre (cas Linux des e2e) — case obligatoire cochée, bandeau
 * « Sans code sur ce poste » attendu. Avec `code` : coffre de test garanti (`ensureTestVault`), puis code du compte posé et
 * confirmé au passage. L'application n'est pas modifiée ; aucune règle de sécurité n'est contournée.
 */
export async function passerEnEquipe(page: Page, options: { code?: string } = {}): Promise<void> {
  if (options.code !== undefined) await ensureTestVault(page);
  else if (await coffreUtilisable(page)) {
    // D-226 : poste à coffre utilisable (tout poste Windows : trousseau DPAPI) — l'écran n'y propose pas « Passer sans code »
    // (un code y est demandé, D-50) ; le parcours prend alors le chemin du produit qui y mène : passage en équipe, puis
    // retrait tracé de l'exigence sur ce poste (`sansCodeSurCePoste`). Même bandeau attendu que sur un poste sans coffre.
    // Revue adverse de D-226 : ce passage n'est PAS joué à l'écran sur un tel poste ; l'annotation le dit au rapport, pour
    // qu'aucun parcours « tout à l'écran » ne soit compté comme prouvé sous Windows sur ce point.
    test.info().annotations.push({ type: 'D-226', description: 'poste à coffre : passage en équipe sans code fait par le pont (access.enableTeam puis access.setStationPolicy), pas à l’écran' });
    await page.evaluate(async () => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('access.enableTeam', { confirm: true });
      if (!r.ok) throw new Error(`access.enableTeam : ${r.error.message}`);
    });
    await sansCodeSurCePoste(page);
    await expect(page.getByTestId('code-waiver-banner')).toContainText('Sans code sur ce poste');
    await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
    return;
  }
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  const dialog = page.getByRole('dialog');
  if (options.code !== undefined) {
    await dialog.getByLabel('Code de votre compte').fill(options.code);
    await dialog.getByLabel('Confirmer le code').fill(options.code);
    await dialog.getByRole('button', { name: 'Passer en équipe', exact: true }).click();
    await reporterLaCleDeRecuperation(page);
  } else {
    await dialog.getByRole('button', { name: 'Passer sans code, en connaissance de cause…' }).click();
    await dialog.getByLabel('Je comprends que n’importe quel utilisateur de ce poste pourra agir sous le nom d’un compte sans code.').check();
    await dialog.getByRole('button', { name: 'Passer en équipe sans code' }).click();
    await expect(page.getByTestId('code-waiver-banner')).toContainText('Sans code sur ce poste');
  }
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();
}

/**
 * Passage en équipe **avec un code** : l'étape « Votre clé de récupération » (C6, D-52 O5, D-E) s'ouvre ensuite. Les parcours qui
 * ne la testent pas la reportent par « Plus tard » (permis par le produit ; le bandeau « Aucune clé de récupération pour ce
 * poste » le rappelle). Sur un poste en dérogation (sans code), l'étape est sautée : rien à reporter.
 */
export async function reporterLaCleDeRecuperation(page: Page): Promise<void> {
  const cle = page.getByRole('dialog', { name: 'Votre clé de récupération' });
  await cle.waitFor({ state: 'visible', timeout: 20_000 });
  await cle.getByRole('button', { name: 'Plus tard' }).click();
  await expect(cle).toBeHidden();
}

/**
 * Prise d'un compte d'équipe sur ce poste par le chemin réel du produit (C5, D-53) : `access.claimAccount` pose le premier
 * code du compte (6 caractères au moins) et le choisit. Sans `invitationSecret`, le produit n'accepte que le jeton du point
 * confirmé de ce poste (poste rejoint puis inscrit, titulaire du jeton = le compte pris) ; avec, la valeur d'invitation
 * remise par un administrateur de ce poste (`access.issueInvitation`). Aucune règle n'est contournée : un refus du produit
 * fait échouer le parcours d'essai.
 */
export async function prendreCompte(page: Page, nom: string, code: string, options: { invitationSecret?: string } = {}): Promise<string> {
  return page.evaluate(
    async ([accountName, secret, invitationSecret]) => {
      const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const call = async <T>(method: string, params: unknown): Promise<T> => {
        const r = await bridge.invoke(method as never, params as never);
        if (!r.ok) throw new Error(`${method} → ${r.error.code} : ${r.error.message}`);
        return r.data as T;
      };
      const status = await call<{ selectableAccounts: { id: string; name: string }[] }>('access.status', undefined);
      const account = status.selectableAccounts.find((a) => a.name === accountName);
      if (!account) throw new Error(`Compte « ${accountName} » introuvable parmi les comptes choisissables.`);
      await call('access.claimAccount', invitationSecret === undefined ? { accountId: account.id, secret } : { accountId: account.id, secret, invitationSecret });
      return account.id;
    },
    [nom, code, options.invitationSecret] as const,
  );
}

/**
 * Crée un compte depuis l'onglet « Comptes » (UC-36, C5b). La case « Remettre une invitation pour ce poste » est cochée par
 * défaut (D-53) : cochée, elle ouvre le dialogue de l'invitation, qui n'est pas l'objet des parcours qui créent seulement un
 * compte. Par défaut elle est donc décochée ici ; `invitation: true` la laisse cochée (le dialogue s'ouvre alors).
 */
export async function creerCompte(page: Page, nom: string, options: { invitation?: boolean } = {}): Promise<void> {
  await page.getByLabel('Nouveau compte').fill(nom);
  const inviter = page.getByLabel('Remettre une invitation pour ce poste');
  await inviter.waitFor({ state: 'visible', timeout: 15_000 });
  if (options.invitation) await inviter.check();
  else await inviter.uncheck();
  await page.getByRole('button', { name: 'Créer le compte' }).click();
}
