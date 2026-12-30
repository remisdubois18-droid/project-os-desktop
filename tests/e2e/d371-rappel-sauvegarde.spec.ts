/**
 * D-371 (rouvre D-251 ; constat DATA-N03 de l'audit du 16/12/2026, fiche B5) — application de bureau assemblée :
 * 1) à la création d'un espace, « Où garder une copie de cet espace ? » règle la sauvegarde programmée en deux clics
 *    (bouton + choix du dossier), protégée par le mot de passe de l'espace qui vient d'être saisi ; « Plus tard » la retire ;
 * 2) sans programmation ni sauvegarde, après 7 jours : « Cet espace n’a jamais été sauvegardé » une fois, en tête de
 *    l'écran ; « Me le rappeler dans 30 jours » le masque 30 jours ; « Sauvegarder maintenant » mène à la carte de
 *    sauvegarde, et une sauvegarde chiffrée faite à la main l'éteint sans recharger ;
 * 3) D-376 : la proposition ne se montre qu'une fois, sur l'écran où elle paraît ; elle ne suit pas sur un autre écran et ne
 *    revient pas au lancement suivant (le rappel discret des 7 jours prend le relais).
 * 4) S1 (D-431) : la proposition attend le premier projet (un espace vide n'a qu'un bouton, « Créer mon premier projet »).
 * Horloge décalée (sources seulement) : `helpers/horloge-decalee.cjs` dans la partie locale.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, type Sandbox } from './app';

const WS_PW = 'essai-chiffrement';
const DAY = 86_400_000;

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

async function creerEspace(page: Page, s: Sandbox, nom: string, seSouvenir = true): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill(WS_PW);
  await page.locator('#ws-password2').fill(WS_PW);
  if (seSouvenir) await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
  // S1 (D-431) : espace vide, un seul bouton ; la proposition de copie attend le premier projet.
  await expect(page.getByRole('button', { name: 'Créer mon premier projet' })).toBeVisible();
  await expect(proposition(page)).toHaveCount(0);
  await api(page, 'projects.create', { name: 'Premier projet', methodKey: 'builtin.simple' });
}

/** Le dialogue « Choisir un dossier » du système rend `dir`. */
async function dossierChoisi(app: ElectronApplication, dir: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, dir);
}

const proposition = (page: Page) => page.locator('[data-module-banners]').getByRole('region', { name: 'Où garder une copie de cet Espace de travail ?' });
const rappel = (page: Page) => page.locator('[data-module-banners]').getByTestId('backup-unscheduled-banner');

test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : l’horloge des essais ne peut pas y être décalée (aiguillage d’essai ignoré)');

test('création : copie programmée en deux clics avec le mot de passe de l’espace, relisible avec lui', async () => {
  const s = sandbox();
  const cle = join(s.root, 'cle-usb');
  mkdirSync(cle, { recursive: true });
  const { app, page } = await launch(s);
  try {
    await ensureTestVault(page);
    await creerEspace(page, s, 'Espace copie');
    await expect(proposition(page)).toBeVisible();
    await expect(proposition(page)).toContainText('protégée par le mot de passe actuel de l’Espace de travail, que vous venez de choisir');
    await expect(proposition(page)).toContainText('Les 10 dernières copies sont gardées : à chaque nouvelle, la plus ancienne est effacée.');
    // Aucun champ de mot de passe : rien à ressaisir.
    await expect(proposition(page).locator('input[type="password"]')).toHaveCount(0);
    await dossierChoisi(app, cle);
    await proposition(page).getByRole('button', { name: 'Choisir le dossier de la copie…' }).click();
    await expect(proposition(page)).toHaveCount(0);
    const view = await api<{ settings: { destination: string; rhythm: unknown } | null; passwordSet: boolean }>(page, 'backup.scheduleGet');
    // Nouveau réglage : les 10 dernières copies gardées (décision du propriétaire du 21/12/2026, audit FSE-02 b).
    expect(view.settings).toMatchObject({ destination: cle, rhythm: { kind: 'weekly', day: 5, time: '12:00' }, keep: 10 });
    expect(view.passwordSet).toBe(true);
    // La copie se relit avec le mot de passe de l'espace.
    const run = await api<{ lastError: unknown; lastFileName: string | null }>(page, 'backup.scheduleRunNow');
    expect(run.lastError).toBeNull();
    const copie = join(cle, run.lastFileName!);
    await expect(api(page, 'backup.inspect', { path: copie, password: 'un-autre-mot-de-passe' })).rejects.toThrow();
    expect(await api(page, 'backup.inspect', { path: copie, password: WS_PW })).toBeTruthy();
    // Programmation réglée : ni proposition ni rappel sans programmation, même plus tard.
    await expect(rappel(page)).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('« Plus tard », puis rappel après 7 jours, report de 30 jours, « Sauvegarder maintenant » qui l’éteint', async () => {
  const s = sandbox();
  const clockFile = join(s.root, 'decalage-horloge.txt');
  writeFileSync(clockFile, '0');
  const env = { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: clockFile };
  const avancer = async (days: number) => {
    writeFileSync(clockFile, String(days * DAY));
    await new Promise((r) => setTimeout(r, 300));
  };
  let { app, page } = await launch(s, { env });
  try {
    await creerEspace(page, s, 'Espace rappel');
    await proposition(page).getByRole('button', { name: 'Plus tard' }).click();
    await expect(proposition(page)).toHaveCount(0);
    await expect(rappel(page)).toHaveCount(0);
    await app.close();

    // Après un redémarrage, la proposition ne revient pas (réponse gardée sur le poste) ; 8 jours plus tard, le rappel.
    await avancer(8);
    ({ app, page } = await launch(s, { env }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace rappel');
    await expect(rappel(page)).toHaveCount(1);
    await expect(rappel(page)).toContainText('Cet Espace de travail n’a jamais été sauvegardé.');
    await expect(rappel(page)).toContainText('Il existe depuis 8 jours');
    await expect(rappel(page)).toHaveAttribute('role', 'status');
    await expect(proposition(page)).toHaveCount(0);

    // Report : masqué, et toujours masqué 29 jours plus tard ; de retour au-delà de 30 jours.
    await rappel(page).getByRole('button', { name: 'Me le rappeler dans 30 jours' }).click();
    await expect(rappel(page)).toHaveCount(0);
    await app.close();
    await avancer(8 + 29);
    ({ app, page } = await launch(s, { env }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace rappel');
    await page.waitForTimeout(500); // attente voulue : vérification négative : le rappel reporté ne revient pas
    await expect(rappel(page)).toHaveCount(0);
    await app.close();
    await avancer(8 + 31);
    ({ app, page } = await launch(s, { env }));
    await expect(rappel(page)).toContainText('Il existe depuis 39 jours');

    // « Sauvegarder maintenant » : écran de sauvegarde, carte « Sauvegarder cet espace » en focus.
    await rappel(page).getByRole('button', { name: 'Sauvegarder maintenant' }).click();
    await expect(page.getByRole('heading', { name: 'Sauvegarder cet Espace de travail' })).toBeVisible();
    await expect(page.locator('[data-anchor="backup-save"]')).toBeFocused();
    // Sauvegarde chiffrée faite à la main : le rappel s'éteint sans recharger.
    await api(page, 'backup.create', { destination: join(s.root, 'main.posbackup'), password: 'mot-de-passe-sauvegarde' });
    await expect(rappel(page)).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('proposition montrée une seule fois (D-376) ; « Programmer » du rappel mène à la carte de la programmation', async () => {
  const s = sandbox();
  const clockFile = join(s.root, 'decalage-horloge.txt');
  writeFileSync(clockFile, '0');
  const env = { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'horloge-decalee.cjs'), POS_E2E_CLOCK_FILE: clockFile };
  let { app, page } = await launch(s, { env });
  try {
    await creerEspace(page, s, 'Espace sans réponse');
    await expect(proposition(page)).toBeVisible();
    // Un autre écran : la proposition ne le suit pas.
    await page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Paramètres', exact: true }).click();
    await expect(proposition(page)).toHaveCount(0);
    await app.close();
    // Lancement suivant, sans réponse : elle ne revient pas, et aucun rappel avant 7 jours.
    ({ app, page } = await launch(s, { env }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace sans réponse');
    await expect(proposition(page)).toHaveCount(0);
    await expect(rappel(page)).toHaveCount(0);
    await app.close();

    writeFileSync(clockFile, String(7 * DAY));
    ({ app, page } = await launch(s, { env }));
    await expect(proposition(page)).toHaveCount(0);
    await expect(rappel(page)).toContainText('Cet Espace de travail n’a jamais été sauvegardé.');
    await rappel(page).getByRole('button', { name: 'Programmer' }).click();
    await expect(page.locator('[data-anchor="backup-schedule"]')).toBeFocused();
  } finally {
    await app.close();
  }
});

test('« Se souvenir sur ce poste » décoché : le mot de passe de l’espace ne sert pas à la copie, un mot de passe propre est demandé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await creerEspace(page, s, 'Espace poste prete', false);
    await expect(proposition(page)).toBeVisible();
    await expect(proposition(page)).not.toContainText('mot de passe actuel de l’Espace de travail');
    // D-1189 : une phrase d'abord ; le mot de passe n'est demandé qu'après « Garder une copie… ».
    await expect(proposition(page).locator('input')).toHaveCount(0);
    await proposition(page).getByRole('button', { name: 'Garder une copie…' }).click();
    await expect(proposition(page).getByLabel('Mot de passe de la copie', { exact: true })).toBeVisible();
    await expect(proposition(page).getByRole('button', { name: 'Choisir le dossier de la copie…' })).toBeDisabled();
    await proposition(page).getByRole('button', { name: 'Plus tard' }).click();
    await expect(proposition(page)).toHaveCount(0);
  } finally {
    await app.close();
  }
});
