/**
 * W3-5 (vague 3 de l’audit avant diffusion, D-220) — « équipe sur deux postes, point local » : le parcours d’une vraie personne,
 * joué **par l’écran** sur **deux applications Electron réelles** (deux bacs à sable = deux postes) et un **vrai point en
 * processus séparé** (lancé par l’écran « Point sur ce poste » du poste A).
 *
 * Parcours : espace, projet, passage en équipe, point sur ce poste, comptes, accès en lecture / en modification sur un seul
 * projet, mise en place du poste A, jonction du poste B (assistant « Rejoindre une équipe »), saisies croisées, conflit et
 * arbitrage, fichier joint, compte rendu, départ du poste B, réinscription.
 *
 * Seul le décor impossible à l’écran passe par l’API, et il est dit à chaque endroit : coffre de l’application
 * (`ensureTestVault`, Linux sans trousseau) et prise du compte sur B (`prendreCompte`).
 * Limites dites : Linux, une seule machine, point en boucle locale (HTTP), personne n’a vu ces écrans, pas de Windows.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ensureTestVault, launch, passerEnEquipe, sandbox, shot, creerCompte, type Sandbox } from './app';

test.describe.configure({ mode: 'serial' });

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
const step = (page: Page, n: number) => page.getByRole('region', { name: new RegExp(`^Étape ${n} :`) });

/** Aucun défilement horizontal à 1366 × 768 (consigne de la vague 3). */
async function sansDefilementHorizontal(page: Page, ou: string) {
  await page.setViewportSize({ width: 1366, height: 768 });
  const ecart = await page.evaluate(() => {
    const d = (globalThis as unknown as { document: { documentElement: { scrollWidth: number; clientWidth: number } } }).document.documentElement;
    return d.scrollWidth - d.clientWidth;
  });
  expect(ecart, `défilement horizontal sur « ${ou} »`).toBeLessThanOrEqual(0);
}

/** Mots interdits à l’écran d’une personne non informaticienne. */
async function motsDeLaPersonne(page: Page, ou: string) {
  // Connu et laissé (D-219) : le tableau « Mes permissions » (`PermissionsTable.tsx`, « accordée(s) », textes du catalogue des droits,
  // dont « dérogation tracée ») relève de la grille des droits, en pause : il n'est pas relu ici.
  const texte = await page.evaluate(() => {
    interface Noeud {
      cloneNode(profond: boolean): Noeud;
      querySelectorAll(selecteur: string): { forEach(f: (e: { remove(): void }) => void): void };
      textContent: string | null;
    }
    const doc = (globalThis as unknown as { document: { body: Noeud } }).document;
    const copie = doc.body.cloneNode(true);
    copie.querySelectorAll('.access-effective').forEach((e) => e.remove());
    return copie.textContent ?? '';
  });
  for (const [nom, motif] of [['« (s) »', /.{0,60}\(s\).{0,40}/], ['« dérogation »', /.{0,60}dérogation.{0,40}/i], ['apostrophe droite', /.{0,40}\b[a-zàâçéèêëîïôûù]'[a-zàâçéèêëîïôûù].{0,40}/i]] as const) {
    expect(motif.exec(texte)?.[0], `${nom} sur « ${ou} »`).toBeUndefined();
  }
}

let sA: Sandbox;
let sB: Sandbox;
let appA: ElectronApplication | null = null;
let appB: ElectronApplication | null = null;
let pageA: Page;
let pageB: Page;
let urlPoint = '';
let jetonAmorcage = '';

test.beforeAll(() => {
  execFileSync(process.execPath, ['scripts/build-point.mjs'], { stdio: 'pipe' });
  sA = sandbox();
  sB = sandbox();
});

test.afterAll(async () => {
  await appB?.close().catch(() => undefined);
  await appA?.close().catch(() => undefined);
});

test('1 · poste A : espace, projets, passage en équipe, point sur ce poste', async () => {
  test.setTimeout(300_000);
  const a = await launch(sA);
  appA = a.app;
  pageA = a.page;
  await pageA.setViewportSize({ width: 1366, height: 768 });
  await pageA.getByLabel('Nom de l’espace').fill('Équipe Test');
  await pageA.getByLabel('Dossier de l’espace').fill(join(sA.workspaces, 'Equipe'));
  await pageA.getByLabel('Votre nom').fill('Camille Test');
  await pageA.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(pageA.locator('.sidebar-ws-name')).toHaveText('Équipe Test');

  for (const nom of ['Alpha', 'Bravo']) {
    await nav(pageA, 'Projets');
    await pageA.getByRole('button', { name: 'Nouveau projet' }).click();
    await pageA.getByRole('radio', { name: /Méthode simple/ }).check();
    await pageA.getByRole('button', { name: 'Continuer' }).click();
    await pageA.getByLabel('Nom du projet').fill(nom);
    await pageA.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(pageA.getByRole('heading', { name: new RegExp(nom) })).toBeVisible();
  }

  await nav(pageA, 'Membres et rôles');
  await ensureTestVault(pageA); // décor : pas de trousseau sous Linux, coffre de l’application créé par l’API
  await passerEnEquipe(pageA, { code: 'code-camille' });
  await sansDefilementHorizontal(pageA, 'Membres et rôles');
  await motsDeLaPersonne(pageA, 'Membres et rôles');

  // Point sur ce poste, lancé par l’application (processus séparé).
  await nav(pageA, 'Point sur ce poste');
  await sansDefilementHorizontal(pageA, 'Point sur ce poste');
  await pageA.getByLabel('Dossier du point').fill(join(sA.root, 'point'));
  await pageA.getByRole('checkbox', { name: /hébergera les données de l’équipe sous ma responsabilité/ }).check();
  await pageA.getByRole('button', { name: 'Créer et démarrer le point' }).click();
  const carte = pageA.getByRole('region', { name: 'Jeton d’amorçage du point' });
  await expect(carte).toBeVisible({ timeout: 60_000 });
  jetonAmorcage = await carte.getByLabel('Jeton d’amorçage').inputValue();
  await expect(pageA.getByText('en marche', { exact: true })).toBeVisible();
  const point = pageA.getByRole('region', { name: 'Point de ce poste' });
  urlPoint = /http:\/\/127\.0\.0\.1:\d+/.exec((await point.textContent()) ?? '')![0];
  await shot(pageA, 'w3-5-01-point');
  await motsDeLaPersonne(pageA, 'Point sur ce poste');
});
