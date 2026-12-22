/**
 * FDP-04 (audit du 2026-12-21, D-465) sur l'application construite : l'espace se verrouille tout seul, sans perdre la saisie.
 * - session de l'ordinateur verrouillée pendant une saisie : espace fermé, mot de passe demandé, texte retrouvé à la réouverture,
 *   en clair nulle part sur le disque ;
 * - inactivité réglée : même verrouillage, réglage gardé d'un lancement à l'autre ;
 * - espace dont le poste se souvient du mot de passe : aucun verrouillage, le réglage le dit ;
 * - saisie qu'on ne sait pas mettre à l'abri : l'espace reste ouvert et l'écran le dit.
 * Le verrouillage de l'ordinateur, la veille et l'inactivité sont simulés par `powerMonitor` : aucun poste réel n'est verrouillé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot, type Sandbox } from './app';
import { nouveauProjet, ouvrirProjet, rubrique } from './helpers/espaces';

const WS_PW = 'essai-chiffrement';
const TITRE = 'Titre jamais enregistré 7Q2X';
const DESCRIPTION = 'Première ligne écrite avant de partir 9K4Z';

/** Fichiers sous `dir` qui contiennent `mark` en clair (UTF-8 ou UTF-16). */
function filesContaining(dir: string, mark: string): string[] {
  const forms = [Buffer.from(mark, 'utf8'), Buffer.from(mark, 'utf16le')];
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((n) => join(dir, n))
    .filter((p) => statSync(p, { throwIfNoEntry: false })?.isFile())
    .filter((p) => {
      const b = readFileSync(p);
      return forms.some((f) => b.includes(f));
    });
}

async function createWorkspace(page: Page, s: Sandbox, name: string, remember = false): Promise<string> {
  const dir = join(s.workspaces, name);
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.locator('#ws-password').fill(WS_PW);
  await page.locator('#ws-password2').fill(WS_PW);
  if (remember) await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  return dir;
}

async function createProject(page: Page, name: string): Promise<void> {
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('button', { name: '+ Action' })).toBeVisible();
}

const power = (app: ElectronApplication, event: 'lock-screen' | 'unlock-screen' | 'suspend' | 'resume') =>
  app.evaluate(({ powerMonitor }, name) => void (powerMonitor as unknown as { emit(n: string): boolean }).emit(name), event);

async function reopen(page: Page, name: string): Promise<void> {
  await page.locator('[data-workspace-key-prompt] input[type="password"]').first().fill(WS_PW);
  await page.locator('[data-workspace-key-prompt]').getByRole('button', { name: /Ouvrir/ }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
}

test('ordinateur verrouillé pendant une saisie : espace fermé, texte retrouvé après le mot de passe, rien en clair sur le disque', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    const dir = await createWorkspace(page, s, 'Verrou');
    await createProject(page, 'Salle des fêtes');
    await page.getByRole('button', { name: '+ Action' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Titre').fill(TITRE);
    await dialog.getByRole('textbox', { name: 'Description' }).fill(DESCRIPTION);

    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toContainText('en même temps que votre session de l’ordinateur');
    await expect(page.getByRole('heading', { name: '« Verrou » est verrouillé' })).toBeVisible();
    // Rien ne reste à l'écran, ni en clair sur le disque.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await page.content()).not.toContain(TITRE);
    for (const mark of [TITRE, DESCRIPTION]) {
      expect(filesContaining(s.userData, mark)).toEqual([]);
      expect(filesContaining(dir, mark)).toEqual([]);
    }
    await shot(page, 'fdp04-01-espace-verrouille');

    await reopen(page, 'Verrou');
    const copy = page.locator('[data-unsaved-copy]');
    await expect(copy).toHaveCount(1);
    await expect(copy).toContainText(TITRE);
    await expect(copy).toContainText(DESCRIPTION);
    await shot(page, 'fdp04-02-saisie-retrouvee');
    // Rien n'a été créé à la place de la personne ; la saisie part quand elle le demande.
    await ouvrirProjet(page, 'Salle des fêtes');
    await expect(page.getByRole('button', { name: TITRE })).toHaveCount(0);
    await copy.getByRole('button', { name: 'Supprimer cette saisie…' }).click();
    await page.getByRole('dialog', { name: 'Supprimer cette saisie ?' }).getByRole('button', { name: 'Supprimer' }).click();
    await expect(copy).toHaveCount(0);

    // Sans saisie en cours : la veille verrouille aussi, et rien n'est proposé au retour.
    await power(app, 'suspend');
    await expect(page.locator('[data-workspace-locked]')).toContainText('à la mise en veille');
    await reopen(page, 'Verrou');
    await expect(copy).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('inactivité : réglage de la durée, verrouillage, réglage gardé au lancement suivant', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Pause');
    await rubrique(page, 'Coffre à mots de passe');
    const after = page.locator('#lock-after');
    await expect(after).toHaveValue('15');
    await after.selectOption('5');
    await expect(after).toHaveValue('5');
    await shot(page, 'fdp04-03-reglage');
    // Six minutes passent pour le poste et pour l'application.
    await app.evaluate(({ powerMonitor }) => {
      const real = Date.now;
      Date.now = () => real() + 6 * 60_000;
      (powerMonitor as unknown as { getSystemIdleTime: () => number }).getSystemIdleTime = () => 6 * 60;
    });
    await expect(page.locator('[data-workspace-locked]')).toContainText('après un moment sans activité', { timeout: 40_000 });
    await app.close();
    ({ app, page } = await launch(s));
    await reopen(page, 'Pause');
    await rubrique(page, 'Coffre à mots de passe');
    await expect(page.locator('#lock-after')).toHaveValue('5');
  } finally {
    await app.close();
  }
});

test('mot de passe retenu sur ce poste : aucun verrouillage, le réglage l’explique', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Retenu', true);
    await rubrique(page, 'Coffre à mots de passe');
    await expect(page.locator('[data-lock-after]')).toContainText('Sans effet pour cet espace');
    await power(app, 'lock-screen');
    await page.waitForTimeout(1500);
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Retenu');
    await expect(page.locator('[data-workspace-locked]')).toHaveCount(0);
  } finally {
    await app.close();
  }
});

test('saisie impossible à mettre à l’abri : l’espace reste ouvert, la saisie aussi, et l’écran le dit', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await createWorkspace(page, s, 'Refus');
    await rubrique(page, 'Mes jours de travail');
    const off = page.getByTestId('workdays-off');
    await off.getByRole('button', { name: 'Ajouter une ligne' }).click();
    await off.getByLabel('Jours non travaillés : début 1').fill('2027-03-01');
    await power(app, 'lock-screen');
    await expect(page.locator('[data-lock-failed]')).toContainText('L’espace ne s’est pas verrouillé.');
    await expect(off.getByLabel('Jours non travaillés : début 1')).toHaveValue('2027-03-01');
    await shot(page, 'fdp04-04-reste-ouvert');
    // La personne revient, enregistre : le verrouillage suivant se fait.
    await power(app, 'unlock-screen');
    await page.locator('[data-lock-failed]').getByRole('button', { name: 'J’ai compris' }).click();
    await off.getByLabel('Jours non travaillés : fin 1').fill('2027-03-02');
    await page.getByRole('button', { name: 'Enregistrer les jours' }).click();
    await expect(page.getByTestId('workdays-saved')).toBeVisible();
    await power(app, 'lock-screen');
    await expect(page.locator('[data-workspace-locked]')).toBeVisible();
  } finally {
    await app.close();
  }
});
