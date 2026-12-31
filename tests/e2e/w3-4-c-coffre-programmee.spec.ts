/**
 * W3-4 (vague 3 de l’audit avant diffusion, D-220), moment C — coffre verrouillé puis déverrouillé, sauvegarde programmée, relance.
 * Poste sans trousseau système (`PROJECT_OS_NO_KEYRING`, aiguillage de développement : le coffre applicatif est créé par l’écran).
 *  1. coffre créé, sauvegarde programmée réglée, « Sauvegarder maintenant » : un fichier chiffré dans le dossier ;
 *  2. coffre verrouillé par l’écran : la programmation dit vrai (rubrique « Protection et mots de passe » nommée comme dans le menu),
 *     « Sauvegarder maintenant » est inactif, les copies déjà écrites ne sont pas déclarées « illisibles », une sauvegarde
 *     manuelle (mot de passe propre) reste possible ;
 *  3. l’application est relancée coffre verrouillé : la bannière le dit encore ; faux mot de passe refusé, Échap rend le focus,
 *     bon mot de passe : la bannière disparaît, « Sauvegarder maintenant » reprend et écrit un second fichier.
 * Dit : ni Windows (clé USB, trousseau, antivirus), ni personne devant l’écran ; le minuteur de 5 minutes est éprouvé en
 * intégration (horloge injectée), le passage est ici forcé par « Sauvegarder maintenant ».
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { controlerEcran } from './helpers/w3-4-controles';
import { rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
const PW = 'mot-de-passe-coffre-w34';
const PWP = 'mot-de-passe-programme-w34';
const PWM = 'mot-de-passe-manuel-w34';
const nav = (page: Page, name: string) => rubrique(page, name);
const copiesProgrammees = (dossier: string) => readdirSync(dossier).filter((n) => n.endsWith('(programmée).posbackup'));

test('coffre verrouillé puis déverrouillé : sauvegarde programmée honnête, reprise au déverrouillage, relance au milieu', async () => {
  // `PROJECT_OS_NO_KEYRING` est un aiguillage de développement ignoré en empaqueté (CH-88) : en empaqueté le trousseau du système
  // sert de coffre, il n’y a pas de bannière à cliquer (revue g47 `essais-e2e-456-1`).
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage PROJECT_OS_NO_KEYRING ignoré en empaqueté (CH-88)');
  test.setTimeout(300_000);
  const s = sandbox();
  const cle = join(s.root, 'cle-usb');
  const manuelles = join(s.root, 'manuelles');
  mkdirSync(cle, { recursive: true });
  mkdirSync(manuelles, { recursive: true });

  // ---------------------------------------------------------------- 1. Coffre, programmation, premier fichier
  let { app, page } = await launch(s, { noKeyring: true });
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace de travail C');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace de travail C'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace de travail C');
  // US-045 (D-340) : aucune bannière « aucun coffre » d'avance ; le coffre est proposé quand la programmation doit garder
  // son mot de passe, puis l'enregistrement reprend de lui-même.
  await expect(page.locator('.vault-banner')).toHaveCount(0);
  await nav(page, 'Sauvegarde et restauration');
  await autresGestes(page);
  const carte = page.getByTestId('backup-schedule');
  await carte.getByLabel('Dossier des sauvegardes').fill(cle);
  await carte.getByLabel('Mot de passe de la programmation', { exact: true }).fill(PWP);
  await carte.getByLabel('Confirmer le mot de passe de la programmation').fill(PWP);
  await carte.getByRole('button', { name: 'Enregistrer la programmation' }).click();
  const coffre = page.getByRole('dialog', { name: 'Créer le coffre à mots de passe' });
  await expect(coffre.getByTestId('vault-setup-intro')).toContainText('Pour garder ce mot de passe ou cette clé');
  await coffre.getByLabel(/^Mot de passe du coffre/).fill(PW);
  await coffre.getByLabel('Confirmer le mot de passe du coffre').fill(PW);
  await coffre.getByRole('button', { name: 'Créer le coffre' }).click();
  // Le coffre créé, la fenêtre se ferme d'elle-même et la programmation est enregistrée par le rejeu.
  await expect(coffre).toBeHidden();
  await expect(page.locator('.vault-banner')).toHaveCount(0);
  await expect(carte.getByTestId('backup-schedule-state')).toContainText('chaque vendredi à 12:00');
  await carte.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
  await expect(carte.getByTestId('backup-schedule-last')).toContainText('(programmée).posbackup');
  expect(copiesProgrammees(cle)).toHaveLength(1);
  await controlerEcran(page, 'programmation réglée');

  // ---------------------------------------------------------------- 2. Coffre verrouillé par l’écran
  await nav(page, 'Protection et mots de passe');
  await page.getByRole('button', { name: 'Verrouiller', exact: true }).click();
  await expect(page.locator('.vault-banner')).toContainText('Coffre applicatif verrouillé');
  await nav(page, 'Sauvegarde et restauration');
  await autresGestes(page);
  const verrouille = page.getByTestId('backup-schedule');
  await expect(verrouille).toContainText('Le coffre du poste est verrouillé : déverrouillez-le (« Protection et mots de passe »).');
  await expect(verrouille).toContainText('Aucune sauvegarde programmée n’est faite tant qu’il l’est ; elle reprend dès son déverrouillage.');
  await expect(verrouille.getByRole('button', { name: 'Sauvegarder maintenant' })).toBeDisabled();
  // La rubrique citée existe bien dans le menu, sous ce nom.
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' }).getByRole('button', { name: 'Protection et mots de passe', exact: true })).toBeVisible();
  // Les copies déjà écrites ne sont pas dites illisibles parce que le coffre est verrouillé.
  // Seules les phrases d’avertissement sur le mot de passe (« sans ce mot de passe … illisible ») disent « illisible ».
  const texte = await page.evaluate<string>('document.body.innerText');
  for (const ligne of texte.split('\n').filter((l) => /illisible/i.test(l))) expect(ligne).toMatch(/sans ce mot de passe/i);
  await expect(verrouille.getByTestId('backup-schedule-last')).toContainText('(programmée).posbackup');
  await controlerEcran(page, 'programmation, coffre verrouillé');
  // Une sauvegarde manuelle (mot de passe propre) reste possible coffre verrouillé.
  const manuelle = join(manuelles, 'Espace C.posbackup');
  await app.evaluate(({ dialog }, f) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: f });
  }, manuelle);
  const carteManuelle = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Sauvegarder cet Espace de travail' }) });
  await carteManuelle.getByLabel('Mot de passe de la sauvegarde').fill(PWM);
  await carteManuelle.getByLabel('Confirmation').fill(PWM);
  await carteManuelle.getByRole('button', { name: 'Créer une sauvegarde…' }).click();
  await expect(page.getByRole('heading', { name: 'Sauvegarde créée et vérifiée' })).toBeVisible();
  expect(readdirSync(manuelles)).toEqual(['Espace C.posbackup']);
  await app.close();

  // ---------------------------------------------------------------- 3. Relance coffre verrouillé, puis déverrouillage
  ({ app, page } = await launch(s, { noKeyring: true }));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace de travail C');
  const bandeau = page.locator('.vault-banner');
  await expect(bandeau).toContainText('Coffre applicatif verrouillé');
  await bandeau.getByRole('button', { name: 'Déverrouiller…' }).click();
  const dlg = page.getByRole('dialog');
  await controlerEcran(page, 'déverrouillage du coffre');
  // Échap ferme la fenêtre et rend le focus ; on la rouvre.
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();
  await expect(bandeau.getByRole('button', { name: 'Déverrouiller…' })).toBeFocused();
  await bandeau.getByRole('button', { name: 'Déverrouiller…' }).click();
  await dlg.getByLabel('Mot de passe du coffre').fill('mot-de-passe-faux');
  await dlg.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
  await expect(dlg.getByRole('alert')).toBeVisible();
  await page.waitForTimeout(1200); // attente voulue : temporisation anti-force-brute du coffre après un échec (CH-95)
  await dlg.getByLabel('Mot de passe du coffre').fill(PW);
  await dlg.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
  await expect(bandeau).toHaveCount(0);

  await nav(page, 'Sauvegarde et restauration');
  await autresGestes(page);
  const reprise = page.getByTestId('backup-schedule');
  await expect(reprise).not.toContainText('Le coffre du poste est verrouillé');
  await expect(reprise.getByRole('button', { name: 'Sauvegarder maintenant' })).toBeEnabled();
  await reprise.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
  await expect.poll(() => copiesProgrammees(cle).length).toBe(2);
  await controlerEcran(page, 'programmation reprise');
  await app.close();
});
