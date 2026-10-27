/**
 * UC-36 / UC-42, tranche C5 (D-52 O2) — code d'invitation à usage unique, dans l'application assemblée : un administrateur
 * crée un compte et remet une invitation (affichée une seule fois, jamais dans le Journal) ; la personne prend son compte
 * avec cette invitation, choisit elle-même son code, puis travaille ; un code d'invitation faux est refusé avec les essais
 * restants ; l'état du compte ne montre jamais la valeur. Coffre utilisable en e2e : `ensureTestVault`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { ensureTestVault, launch, sandbox, shot, reporterLaCleDeRecuperation } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

test('créer un compte → invitation → prendre le compte → travailler ; la valeur n’apparaît ni à l’état ni au Journal', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe invitation');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Invitation'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await ensureTestVault(page);
  await nav(page, 'Membres et rôles');
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  const team = page.getByRole('dialog', { name: 'Passer en espace d’équipe' });
  await team.getByLabel('Code de votre compte').fill('code-camille');
  await team.getByLabel('Confirmer le code').fill('code-camille');
  await team.getByRole('button', { name: 'Passer en équipe' }).click();
  await reporterLaCleDeRecuperation(page);
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');

  // Création du compte avec la case « Remettre une invitation pour ce poste » : le dialogue de l'invitation suit.
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByLabel('Nouveau compte').fill('Marie Dupont');
  await page.getByLabel('Remettre une invitation pour ce poste').check();
  await page.getByRole('button', { name: 'Créer le compte' }).click();
  const emit = page.getByRole('dialog', { name: 'Inviter Marie Dupont' });
  await expect(emit).toContainText('n’a pas de code sur cet ordinateur');
  await expect(emit.getByLabel('Durée de validité')).toHaveValue('72');
  await shot(page, 'code-invitation-00-emission');
  await emit.getByLabel('Votre code').fill('code-camille');
  await emit.getByRole('button', { name: 'Émettre l’invitation' }).click();

  // Affichage unique : la valeur est dans un élément de lecture, jamais dans un champ ; on ne ferme qu'après « J’ai remis le code ».
  const issued = page.getByRole('dialog', { name: 'Invitation pour Marie Dupont' });
  const invitation = ((await issued.getByTestId('invitation-value').textContent()) ?? '').trim();
  expect(invitation).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  expect(invitation).not.toMatch(/[01OIL]/);
  await expect(issued).toContainText('Il ne s’affichera plus');
  await expect(issued).toContainText('Vous ne connaîtrez jamais le code personnel de Marie Dupont');
  await expect(issued.locator('input[type="text"], input:not([type])')).toHaveCount(0);
  await expect(issued.locator('button.btn-primary', { hasText: 'Fermer' })).toBeDisabled();
  await shot(page, 'code-invitation-01-valeur');
  await page.keyboard.press('Escape');
  await expect(issued).toBeVisible();
  await issued.getByLabel('J’ai remis le code').check();
  await issued.locator('button.btn-primary', { hasText: 'Fermer' }).click();
  await expect(issued).toBeHidden();

  // L'état du compte : invitation en attente, sans valeur.
  const state = page.getByTestId('invitation-state-Marie Dupont');
  await expect(state).toContainText('Sans code — invitation en attente jusqu’au');
  await expect(page.locator('body')).not.toContainText(invitation);
  await shot(page, 'code-invitation-02-etat');

  // Un rôle d'administrateur pour que Marie puisse travailler une fois son compte pris.
  await page.getByRole('tab', { name: 'Attributions' }).click();
  await page.getByLabel('Compte', { exact: true }).selectOption({ label: 'Marie Dupont' });
  await page.getByLabel('Rôle', { exact: true }).selectOption({ label: 'Administrateur' });
  await page.getByRole('button', { name: 'Attribuer' }).click();
  await expect(page.getByRole('table', { name: 'Attributions' })).toContainText('Marie Dupont');

  // Marie choisit son compte : la prise passe par « J’ai une invitation » ; une valeur fausse est refusée, essais restants dits.
  await page.getByLabel('Choisir mon compte').selectOption({ label: 'Marie Dupont' });
  await page.getByRole('button', { name: 'J’ai une invitation' }).click();
  const claim = page.getByRole('dialog', { name: 'Prendre le compte Marie Dupont' });
  await expect(claim).toContainText('Ce code d’invitation vous a été remis par un administrateur. Il ne sert qu’une fois.');
  await claim.getByLabel('Code d’invitation').fill('AAAA-BBBB-CCCC');
  await claim.getByLabel('Choisissez votre code').fill('choisi-par-marie');
  await claim.getByLabel('Confirmez votre code').fill('choisi-par-marie');
  await claim.getByRole('button', { name: 'Prendre le compte' }).click();
  await expect(claim).toContainText('Ce code d’invitation n’est pas valable. Il reste 4 essais.');
  await shot(page, 'code-invitation-03-refus');
  // Un code personnel trop court est signalé avant tout envoi.
  await claim.getByLabel('Choisissez votre code').fill('court');
  await claim.getByLabel('Confirmez votre code').fill('court');
  await expect(claim).toContainText('6 caractères au moins.');
  await expect(claim.getByRole('button', { name: 'Prendre le compte' })).toBeDisabled();
  // La bonne valeur, saisie en minuscules sans tirets (saisie tolérante), prend le compte.
  await claim.getByLabel('Choisissez votre code').fill('choisi-par-marie');
  await claim.getByLabel('Confirmez votre code').fill('choisi-par-marie');
  await claim.getByLabel('Code d’invitation').fill(invitation.toLowerCase().replaceAll('-', ''));
  await claim.getByRole('button', { name: 'Prendre le compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Marie Dupont');
  // L'invite de rattrapage ne revient pas : Marie a déjà son code.
  await expect(page.getByTestId('code-catchup-banner')).toHaveCount(0);

  // Travailler : Marie crée un projet sous son nom.
  await nav(page, 'Projets');
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet de Marie');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Projet de Marie/ })).toBeVisible();
  await shot(page, 'code-invitation-04-travail');

  // Journal : émission, prise et refus tracés ; jamais la valeur ni les codes.
  await nav(page, 'Journal');
  await expect(page.locator('body')).not.toContainText(invitation);
  await expect(page.locator('body')).not.toContainText('choisi-par-marie');
  await expect(page.locator('body')).not.toContainText('code-camille');
  // C5b : libellés en français, aucun identifiant brut (genre, action) à l'écran.
  const journal = page.getByRole('table').first();
  await expect(journal).toContainText('Invitation émise');
  await expect(journal).toContainText('Compte pris avec une invitation');
  await expect(journal).toContainText('Invitation ·');
  await expect(page.locator('body')).not.toContainText('access_invitation');
  await expect(page.locator('body')).not.toContainText('access.invitation');
  await expect(page.locator('body')).not.toContainText('access.account_claimed');
  await shot(page, 'code-invitation-05-journal');

  // Retour à « Membres » : le compte affiche « Code défini » et l'invitation ne sert plus.
  await nav(page, 'Membres et rôles');
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await expect(page.getByTestId('invitation-state-Marie Dupont')).toHaveText('Code défini');
  await app.close();
});
