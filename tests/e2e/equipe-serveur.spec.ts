/**
 * D-541 : deux applications assemblées et un vrai petit serveur, sans rien simuler. Créer l'équipe avec l'adresse et son code, faire entrer un
 * second ordinateur avec l'adresse que l'application montre, partager un projet et le lire de l'autre côté.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { ServeurEssai } from '../helpers/equipe-serveur';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

async function ouvrir(nom: string): Promise<{ app: ElectronApplication; page: Page }> {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(15_000);
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
  // Les clés de l'équipe vivent au coffre : sans trousseau du système (Linux des essais), il s'ouvre avec un mot de passe.
  await ensureTestVault(page);
  await rubrique(page, 'Équipe');
  return { app, page };
}
const fenetre = (page: Page, titre: string | RegExp) => page.getByRole('dialog', { name: titre });

test('deux ordinateurs s’échangent un projet par un vrai petit serveur', async () => {
  test.setTimeout(240_000);
  const serveur = await new ServeurEssai().demarre();
  const [a, b] = [await ouvrir('Camille'), await ouvrir('Nadia')];
  try {
    await appelPont(a.page, 'people.add', { name: 'Nadia Leroy' });
    await appelPont(a.page, 'projects.create', { name: 'Refonte du portail', methodKey: 'builtin.simple', fields: {} });
    await a.page.getByRole('button', { name: 'Créer une équipe…' }).click();
    const creer = fenetre(a.page, 'Créer une équipe');
    await creer.getByLabel('Nom de l’équipe').fill('Projets communs');
    await creer.getByLabel('Votre nom dans l’équipe').fill('Camille Martin');
    await creer.getByRole('radio', { name: 'Un petit serveur' }).check();
    // Sans le code d'installation, le vrai serveur refuse, et l'écran dit quoi coller.
    await creer.getByLabel('Adresse du serveur').fill(serveur.adresse());
    await creer.getByRole('button', { name: 'Créer l’équipe' }).click();
    await expect(creer.getByRole('alert')).toContainText('avec son code d’installation');
    await creer.getByLabel('Adresse du serveur').fill(await serveur.adresseNeuve());
    await creer.getByRole('button', { name: 'Créer l’équipe' }).click();
    await expect(a.page.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible();
    await expect(a.page.getByTestId('team-exchange')).toContainText('Tout est à jour', { timeout: 30_000 });

    await a.page.getByRole('button', { name: 'Inviter une personne…' }).click();
    const inviter = fenetre(a.page, 'Inviter une personne');
    await inviter.locator('[data-person-picker]').selectOption('Nadia Leroy');
    await inviter.getByRole('button', { name: 'Obtenir le code' }).click();
    const donne = fenetre(a.page, 'Code pour Nadia Leroy');
    const code = (await donne.getByTestId('team-code').innerText()).trim();
    const adresse = (await donne.locator('.team-path').innerText()).trim();
    expect(adresse).toBe(serveur.adresse());
    await donne.getByRole('button', { name: 'J’ai donné le code' }).click();

    await b.page.getByRole('button', { name: 'J’ai reçu un code…' }).click();
    const entrer = fenetre(b.page, 'Rejoindre une équipe');
    await entrer.getByLabel('Code reçu').fill(code);
    await entrer.getByLabel('Nom de cet ordinateur').fill('Ordinateur de Nadia');
    await entrer.getByRole('radio', { name: 'Un petit serveur' }).check();
    await entrer.getByLabel('Adresse du serveur').fill(adresse);
    // L'invitation part au serveur au prochain échange : tant qu'elle n'y est pas, l'écran dit d'attendre et de recommencer.
    await expect(async () => {
      const demander = entrer.getByRole('button', { name: 'Demander à entrer' });
      if (await demander.isVisible()) await demander.click({ timeout: 2_000 });
      await expect(b.page.getByTestId('team-joining')).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 60_000 });

    const demande = a.page.locator('[data-request="Nadia Leroy"]');
    await expect(demande).toBeVisible({ timeout: 60_000 });
    const mots = b.page.getByTestId('team-control-word');
    await expect(mots).toBeVisible({ timeout: 60_000 });
    await expect(demande).toContainText((await mots.innerText()).trim());
    await a.page.getByRole('button', { name: 'Faire entrer Nadia Leroy' }).click();
    await fenetre(a.page, 'Les mots sont-ils les mêmes ?').getByRole('button', { name: 'Oui, faire entrer' }).click();
    await expect(b.page.getByRole('heading', { name: 'Équipe « Projets communs »' })).toBeVisible({ timeout: 60_000 });

    await a.page.getByRole('tab', { name: 'Projets partagés' }).click();
    await a.page.getByRole('button', { name: 'Partager un projet…' }).click();
    const partager = fenetre(a.page, 'Partager un projet');
    await partager.getByLabel('Projet').selectOption('Refonte du portail');
    await partager.getByLabel('Accès de Nadia Leroy').selectOption('Modification');
    await partager.getByRole('button', { name: 'Partager ce projet' }).click();
    await expect(a.page.locator('[data-shared-project="Refonte du portail"]')).toBeVisible();
    await a.page.getByRole('button', { name: 'Échanger maintenant' }).click();
    await b.page.getByRole('tab', { name: 'Projets partagés' }).click();
    await expect(b.page.locator('[data-shared-project="Refonte du portail"]')).toBeVisible({ timeout: 60_000 });
    await b.page.locator('[data-shared-project]').getByRole('button', { name: 'Refonte du portail', exact: true }).click({ timeout: 60_000 });
    await expect(b.page.getByRole('heading', { name: 'Refonte du portail' })).toBeVisible();
    await shot(b.page, 'equipe-serveur-projet-recu', { hideNotifications: true });
    // Le serveur n'a rien vu passer en clair.
    expect(serveur.ecrits()).not.toContain('Refonte du portail');
  } finally {
    await a.app.close();
    await b.app.close();
    await serveur.retire();
  }
});
