/**
 * D-1425, application construite : un installateur demande à Project OS de se fermer (messages de Windows, ici simulés par l'événement
 * `session-end` d'Electron, raison « close-app »).
 * - une saisie en cours est mise à l'abri, l'application se ferme sans question, le texte est proposé à la réouverture ;
 * - une saisie qu'on ne sait pas garder : la question ordinaire est posée ; « Continuer la saisie » garde tout, puis une nouvelle demande
 *   ferme l'application une fois la saisie enregistrée ;
 * - avec le vrai installateur, sur l'application installée (recette Windows, part « installation », POS_INSTALLATEUR) : même résultat.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot, type Sandbox } from './app';
import { nouveauProjet, rubrique } from './helpers/espaces';
import { INSTALLEE, lancerInstallateur } from './helpers/mise-a-jour';

const TITRE = 'Titre écrit avant l’installation 3T8N';

async function espace(page: Page, s: Sandbox, name: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, name));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

const demande = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => {
    for (const w of BrowserWindow.getAllWindows()) (w as unknown as { emit(n: string, e: unknown): boolean }).emit('session-end', { reasons: ['close-app'] });
  });

/** Application ouverte sur une nouvelle action, titre tapé et pas enregistré. */
async function saisir(s: Sandbox): Promise<ElectronApplication> {
  const { app, page } = await launch(s);
  await espace(page, s, 'Installation');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Salle des fêtes');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  await page.getByRole('dialog').getByLabel('Titre').fill(TITRE);
  return app;
}
async function retrouver(s: Sandbox): Promise<void> {
  const { app, page } = await launch(s);
  try {
    const copy = page.locator('[data-unsaved-copy]');
    await expect(copy).toHaveCount(1);
    await expect(copy).toContainText(TITRE);
    await shot(page, 'd1425-01-saisie-proposee');
  } finally {
    await app.close();
  }
}

test('saisie en cours : application fermée sans question, texte proposé à la réouverture', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const app = await saisir(s);
  const closed = app.waitForEvent('close', { timeout: 40_000 });
  await demande(app);
  await closed;
  await retrouver(s);
});

test('vrai installateur lancé pendant une saisie : application fermée d’elle-même, texte proposé à la réouverture', async () => {
  const installateur = process.env.POS_INSTALLATEUR;
  test.skip(!installateur || !INSTALLEE, 'POS_INSTALLATEUR (vrai installateur) et application installée : recette Windows seulement');
  test.setTimeout(10 * 60_000);
  const s = sandbox();
  const app = await saisir(s);
  const programme = app.process();
  // La clé du poste n'est rangée sur le disque que quelques secondes après le premier lancement.
  await app.evaluate(() => new Promise((fait) => setTimeout(fait, 10_000)));
  await Promise.all([lancerInstallateur(installateur!, 6 * 60_000, () => 'application ouverte, saisie en cours'), app.waitForEvent('close', { timeout: 6 * 60_000 })]);
  expect(programme.exitCode, 'arrêtée par l’installateur, elle rendrait 1').toBe(0);
  await retrouver(s);
});

test('saisie impossible à garder : la question est posée, la personne garde la main', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s, 'Question');
  await rubrique(page, 'Mes jours de travail');
  const off = page.getByTestId('workdays-off');
  await off.getByRole('button', { name: 'Ajouter une ligne' }).click();
  await off.getByLabel('Jours non travaillés : début 1').fill('2027-03-01');
  await demande(app);
  const ask = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await expect(ask).toBeVisible();
  await shot(page, 'd1425-02-question');
  await ask.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(off.getByLabel('Jours non travaillés : début 1')).toHaveValue('2027-03-01');
  // Rien ne parle de verrouillage : l'application allait se fermer.
  await expect(page.locator('[data-lock-failed]')).toHaveCount(0);
  await off.getByLabel('Jours non travaillés : fin 1').fill('2027-03-02');
  await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
  await expect(page.getByTestId('workdays-saved')).toBeVisible();
  const closed = app.waitForEvent('close', { timeout: 40_000 });
  await demande(app);
  await closed;
});
