/**
 * CH-96 (SEC-B-15 / SEC-92) — code local d'un compte sur un poste partagé, dans l'application assemblée :
 * le code du compte est posé au passage en équipe (deux champs, un seul écran) et exigé d'office (D-50, plus de case à
 * cocher) ; le compte protégé demande son code à la sélection (faux code refusé et temporisé, bon accepté) ; un compte
 * sans code se prend avec une invitation à usage unique (C5, plus de « premier arrivé ») plutôt que d'être bloqué ; texte du
 * code oublié ; gestion du code dans l'onglet Comptes (retrait administrateur tracé, puis nouvelle invitation). Le code n'apparaît jamais à l'écran ni dans
 * le journal.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { VaultStatusInfo } from '../../src/core/contracts/api/vault';
import { ensureTestVault, launch, sandbox, shot } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

/** Invitation émise par l'administrateur depuis « Comptes » (C5) : retourne la valeur affichée une seule fois. */
async function inviteViaUi(page: Page, account: string, adminCode: string): Promise<string> {
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByRole('button', { name: `Inviter ${account}` }).click();
  const invite = page.getByRole('dialog', { name: `Inviter ${account}` });
  await invite.getByLabel('Votre code').fill(adminCode);
  await invite.getByRole('button', { name: 'Émettre l’invitation' }).click();
  const issued = page.getByRole('dialog', { name: `Invitation pour ${account}` });
  const value = ((await issued.getByTestId('invitation-value').textContent()) ?? '').trim();
  await issued.getByLabel('J’ai remis le code').check();
  await issued.locator('button.btn-primary', { hasText: 'Fermer' }).click();
  await expect(issued).toBeHidden();
  return value;
}

/** Choisit le compte dont le libellé contient `name` (le suffixe « — code » varie avec l'état du coffre). */
async function chooseAccountOption(page: Page, name: string): Promise<void> {
  const sel = page.getByLabel('Choisir mon compte');
  const value = await sel.locator('option', { hasText: name }).getAttribute('value');
  await sel.selectOption(value!);
}

test('code local de compte : code posé au passage en équipe, exigé d’office, épreuve à la sélection, gestion tracée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Partagé');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Partage'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await ensureTestVault(page);
  await nav(page, 'Membres et rôles');
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  // Code exigé d'office (D-50) : le passage en équipe pose le code du compte, au même geste (deux champs, un seul écran).
  const teamDialog = page.getByRole('dialog', { name: 'Passer en espace d’équipe' });
  await teamDialog.getByLabel('Code de votre compte').fill('code-camille');
  await teamDialog.getByLabel('Confirmer le code').fill('autre-chose');
  await expect(teamDialog.getByRole('button', { name: 'Passer en équipe' })).toBeDisabled();
  await shot(page, 'access-code-00-passage-equipe');
  await teamDialog.getByLabel('Confirmer le code').fill('code-camille');
  await teamDialog.getByRole('button', { name: 'Passer en équipe' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');
  // Aucune case « Exiger un code » : l'exigence est en vigueur d'office, et aucune invite de rattrapage (code déjà posé).
  await expect(page.getByLabel('Exigence de code sur ce poste')).toContainText('Un code est exigé');
  await expect(page.getByLabel('Exiger un code pour choisir un compte sur ce poste')).toHaveCount(0);
  await expect(page.getByTestId('code-catchup-banner')).toHaveCount(0);

  // Comptes de Bob et de Carole : la première pose du code d'un autre compte n'est plus libre — l'administrateur invite.
  await page.getByRole('tab', { name: 'Comptes' }).click();
  for (const nom of ['Bob', 'Carole']) {
    await page.getByLabel('Nouveau compte').fill(nom);
    await page.getByRole('button', { name: 'Créer le compte' }).click();
    await expect(page.getByRole('table', { name: 'Comptes' })).toContainText(nom);
  }
  await expect(page.getByTestId('invitation-state-Bob')).toHaveText('Sans code — aucune invitation');
  await page.getByRole('button', { name: 'Gérer le code local de Bob' }).click();
  let dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('n’a pas de code sur ce poste');
  await expect(dialog).toContainText('code d’invitation à usage unique');
  await expect(dialog.getByLabel('Nouveau code')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Inviter…' }).click();
  const inviteBob = page.getByRole('dialog', { name: 'Inviter Bob' });
  await inviteBob.getByLabel('Votre code').fill('code-camille');
  await inviteBob.getByRole('button', { name: 'Émettre l’invitation' }).click();
  const issuedBob = page.getByRole('dialog', { name: 'Invitation pour Bob' });
  const invitationBob = ((await issuedBob.getByTestId('invitation-value').textContent()) ?? '').trim();
  expect(invitationBob).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  await issuedBob.getByLabel('J’ai remis le code').check();
  await issuedBob.locator('button.btn-primary', { hasText: 'Fermer' }).click();
  const invitationCarole = await inviteViaUi(page, 'Carole', 'code-camille');
  await expect(page.getByTestId('invitation-state-Bob')).toContainText('Sans code — invitation en attente jusqu’au');
  await shot(page, 'access-code-01-invitations');

  // Bob prend son compte avec l'invitation et choisit lui-même son code ; puis il le quitte.
  await chooseAccountOption(page, 'Bob');
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  let claim = page.getByRole('dialog', { name: 'Prendre le compte Bob' });
  await claim.getByLabel('Code d’invitation').fill(invitationBob);
  await claim.getByLabel('Choisissez votre code').fill('code-bob');
  await claim.getByLabel('Confirmez votre code').fill('code-bob');
  await claim.getByRole('button', { name: 'Prendre le compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Bob');
  await page.getByRole('button', { name: 'Quitter ce compte' }).click();
  await shot(page, 'access-code-01-pose');

  // Sélection de Bob : le code est demandé ; un faux code est refusé avec temporisation ; le bon passe.
  await chooseAccountOption(page, 'Bob');
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  dialog = page.getByRole('dialog', { name: 'Code du compte « Bob »' });
  await expect(dialog).toContainText('protégé par un code sur ce poste');
  await dialog.getByLabel('Code').fill('faux-code');
  await dialog.getByRole('button', { name: 'Choisir ce compte' }).click();
  await expect(dialog).toContainText('Code incorrect');
  await shot(page, 'access-code-02-refuse');
  // Temporisation : le bouton reste bloqué un instant après l'échec (le clic attend qu'il se débloque).
  await dialog.getByLabel('Code').fill('code-bob');
  await dialog.getByRole('button', { name: 'Choisir ce compte' }).click({ timeout: 15_000 });
  await expect(page.getByTestId('access-current-account')).toHaveText('Bob');

  // Exigence d'office : Carole, sans code, est invitée à prendre son compte avec son invitation (jamais un blocage destructif).
  await page.getByRole('button', { name: 'Quitter ce compte' }).click();
  await chooseAccountOption(page, 'Carole');
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  claim = page.getByRole('dialog', { name: 'Prendre le compte Carole' });
  await expect(claim).toContainText('Ce code d’invitation vous a été remis par un administrateur');
  await shot(page, 'access-code-03-invitation');
  // Un code d'invitation faux est refusé, avec le nombre d'essais restants.
  await claim.getByLabel('Code d’invitation').fill('AAAA-BBBB-CCCC');
  await claim.getByLabel('Choisissez votre code').fill('code-carole');
  await claim.getByLabel('Confirmez votre code').fill('code-carole');
  await claim.getByRole('button', { name: 'Prendre le compte' }).click();
  await expect(claim).toContainText('Ce code d’invitation n’est pas valable. Il reste 4 essais.');
  await claim.getByLabel('Code d’invitation').fill(invitationCarole);
  await claim.getByRole('button', { name: 'Prendre le compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Carole');
  // Retour au compte administrateur, par son code.
  await page.getByRole('button', { name: 'Quitter ce compte' }).click();
  await chooseAccountOption(page, 'Camille Test');
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  dialog = page.getByRole('dialog', { name: 'Code du compte « Camille Test »' });
  await expect(dialog).toContainText('Code oublié ? Demandez une nouvelle invitation à un administrateur de l’espace : il retire d’abord votre code puis vous remet une invitation (Membres et rôles, onglet Comptes, « Inviter… »). Vous choisirez alors un nouveau code.');
  await dialog.getByLabel('Code').fill('code-camille');
  await dialog.getByRole('button', { name: 'Choisir ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');

  // Code oublié de Bob : le gestionnaire le retire sans le connaître — chemin tracé, explicité à l'écran.
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByRole('button', { name: 'Gérer le code local de Bob' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Retirer sans connaître le code…' }).click();
  await expect(dialog).toContainText('chemin prévu pour un code oublié');
  await expect(dialog).toContainText('Vous ne choisissez jamais le code d’une autre personne');
  await dialog.getByRole('button', { name: 'Confirmer le retrait (tracé)' }).click();
  await expect(dialog).toBeHidden();
  // L'exigence reste en vigueur : Bob, dont le code vient d'être retiré, reprend son compte avec une nouvelle invitation
  // et choisit lui-même un nouveau code — l'administrateur ne le connaît jamais.
  const invitationBob2 = await inviteViaUi(page, 'Bob', 'code-camille');
  await chooseAccountOption(page, 'Bob');
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  claim = page.getByRole('dialog', { name: 'Prendre le compte Bob' });
  await claim.getByLabel('Code d’invitation').fill(invitationBob2);
  await claim.getByLabel('Choisissez votre code').fill('code-bob-2');
  await claim.getByLabel('Confirmez votre code').fill('code-bob-2');
  await claim.getByRole('button', { name: 'Prendre le compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Bob');
  await app.close();

  // Relance : le code de Camille persiste dans le coffre du poste — la sélection le demande encore.
  const again = await launch(s);
  const page2 = again.page;
  const vaultStatus = await page2.evaluate(async () => {
    const bridge = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const result = await bridge.invoke('vault.status', undefined);
    if (!result.ok) throw new Error(result.error.message);
    return (result.data as VaultStatusInfo).status;
  });
  if (vaultStatus === 'app-vault-locked') {
    // La lecture de l’identité au démarrage demande le coffre. Répondre à cette invite réelle :
    // un déverrouillage direct par le pont laisserait sa promesse et sa modale en attente.
    const unlock = page2.getByRole('dialog', { name: 'Déverrouiller le coffre', exact: true });
    await expect(unlock).toBeVisible();
    await shot(page2, 'access-code-04-coffre-relance');
    await unlock.getByLabel('Mot de passe du coffre').fill('mot-de-passe-coffre-fictif-QA-004');
    await unlock.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
    await expect(unlock).toBeHidden();
  } else {
    expect(vaultStatus).toBe('os-keyring');
  }
  await nav(page2, 'Membres et rôles');
  await chooseAccountOption(page2, 'Camille Test');
  await page2.getByRole('button', { name: 'Utiliser ce compte' }).click();
  const d2 = page2.getByRole('dialog', { name: 'Code du compte « Camille Test »' });
  await d2.getByLabel('Code').fill('code-camille');
  await d2.getByRole('button', { name: 'Choisir ce compte' }).click();
  await expect(page2.getByTestId('access-current-account')).toHaveText('Camille Test');
  // Journal : le retrait administrateur est inscrit, l'échec du faux code aussi (refus) ; jamais le code.
  await nav(page2, 'Journal');
  await expect(page2.getByRole('row').filter({ hasText: 'Code local de compte retiré' }).first()).toContainText('Bob');
  await expect(page2.getByRole('row').filter({ hasText: 'Refus : « Choisir son compte' })).toHaveCount(1);
  await expect(page2.locator('body')).not.toContainText('code-bob');
  await expect(page2.locator('body')).not.toContainText('code-camille');
  await expect(page2.locator('body')).not.toContainText(invitationBob2);
  await expect(page2.locator('body')).not.toContainText(invitationCarole);
  await shot(page2, 'access-code-04-journal');
  await again.app.close();
});
