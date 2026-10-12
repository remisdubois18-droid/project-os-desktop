/**
 * CH-96 (SEC-B-15 / SEC-92) — code local d'un compte sur un poste partagé, dans l'application assemblée :
 * le compte protégé demande son code à la sélection (faux code refusé et temporisé, bon accepté) ; la
 * politique du poste « code exigé » invite à le définir plutôt que de bloquer ; gestion du code dans
 * l'onglet Comptes (poser, retrait administrateur tracé). Le code n'apparaît jamais à l'écran ni dans
 * le journal.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { VaultStatusInfo } from '../../src/core/contracts/api/vault';
import { ensureTestVault, launch, sandbox, shot } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

/** Choisit le compte dont le libellé contient `name` (le suffixe « — code » varie avec l'état du coffre). */
async function chooseAccountOption(page: Page, name: string): Promise<void> {
  const sel = page.getByLabel('Choisir mon compte');
  const value = await sel.locator('option', { hasText: name }).getAttribute('value');
  await sel.selectOption(value!);
}

test('code local de compte : épreuve à la sélection, invitation sous la politique, gestion tracée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Partagé');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Partage'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await ensureTestVault(page);
  await nav(page, 'Membres et rôles');
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Passer en équipe' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');

  // Compte de Bob, puis son code local via « Code… » (pose libre : première déclaration du compte).
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByLabel('Nouveau compte').fill('Bob');
  await page.getByRole('button', { name: 'Créer le compte' }).click();
  await expect(page.getByRole('table', { name: 'Comptes' })).toContainText('Bob');
  await page.getByRole('button', { name: 'Gérer le code local de Bob' }).click();
  let dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('n’a pas de code sur ce poste');
  await dialog.getByLabel('Nouveau code').fill('code-bob');
  await dialog.getByLabel('Confirmer').fill('code-bob');
  await dialog.getByRole('button', { name: 'Définir le code' }).click();
  await expect(dialog).toBeHidden();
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

  // Politique du poste : « exiger un code » — sélectionner un compte sans code invite à le poser.
  await page.getByRole('button', { name: 'Quitter ce compte' }).click();
  const requireCode = page.getByLabel('Exiger un code pour choisir un compte sur ce poste');
  await expect(requireCode).not.toBeChecked();
  // L’IPC persiste la politique avant de rafraîchir cette case contrôlée : attendre l’état confirmé.
  await requireCode.click();
  await expect(requireCode).toBeChecked();
  await chooseAccountOption(page, 'Camille Test');
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  dialog = page.getByRole('dialog', { name: 'Définir le code du compte « Camille Test »' });
  await expect(dialog).toContainText('exige un code pour choisir un compte');
  await shot(page, 'access-code-03-invitation');
  await dialog.getByLabel('Nouveau code').fill('code-camille');
  await dialog.getByLabel('Confirmer le code').fill('code-camille');
  await dialog.getByRole('button', { name: 'Définir le code et choisir' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');

  // Code oublié de Bob : le gestionnaire le retire sans le connaître — chemin tracé, explicité à l'écran.
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await page.getByRole('button', { name: 'Gérer le code local de Bob' }).click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Retirer sans connaître le code…' }).click();
  await expect(dialog).toContainText('chemin prévu pour un code oublié');
  await dialog.getByRole('button', { name: 'Confirmer le retrait (tracé)' }).click();
  await expect(dialog).toBeHidden();
  // La politique « code exigé » reste active : Bob, dont le code vient d'être retiré, est invité à en poser
  // un nouveau à sa sélection — re-déclaration douce, pas un blocage.
  await chooseAccountOption(page, 'Bob');
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  dialog = page.getByRole('dialog', { name: 'Définir le code du compte « Bob »' });
  await dialog.getByLabel('Nouveau code').fill('code-bob-2');
  await dialog.getByLabel('Confirmer le code').fill('code-bob-2');
  await dialog.getByRole('button', { name: 'Définir le code et choisir' }).click();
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
  await shot(page2, 'access-code-04-journal');
  await again.app.close();
});
