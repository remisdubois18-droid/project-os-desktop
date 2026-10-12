/**
 * CH-87 (SEC-01, décision propriétaire) — parcours assemblé du coffre des secrets sur un poste sans
 * trousseau (`PROJECT_OS_NO_KEYRING`, aiguillage de développement) : bannière « aucun coffre »,
 * acceptation du risque explicite et visible, création d'un coffre applicatif `.posvault`,
 * verrouillage/déverrouillage — dont la bannière persistante —, section d'espace et action d'accueil.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';

const PW = 'mot-de-passe-coffre-e2e';
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

// CH-88 : `PROJECT_OS_NO_KEYRING` est un aiguillage de développement ignoré en empaqueté (SEC-A-1), et le lot
// distribué testé est antérieur à CH-87 (aucun coffre applicatif dans le bundle). Le parcours reste exercé en
// développement ; la recette empaquetée du coffre attendra un lot reconstruit.
test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage de développement ignoré en empaqueté ; lot antérieur à CH-87 (CH-88)');

test('poste sans trousseau : aucun coffre → risque accepté tracé → coffre applicatif créé puis verrouillé/déverrouillé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s, { noKeyring: true });
  try {
    // Bannière persistante : aucun coffre chiffré, le choix est proposé (jamais de repli silencieux).
    const banner = page.locator('.vault-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Aucun coffre chiffré en service');
    await banner.getByRole('button', { name: 'Coffre des secrets…' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Aucun coffre');

    // Acceptation explicite et tracée du risque « sans coffre chiffré » : la bannière le dit ensuite.
    await dialog.getByRole('button', { name: 'Fonctionner sans coffre chiffré…' }).click();
    await dialog.getByRole('button', { name: 'J’accepte le risque (choix tracé)' }).click();
    await expect(dialog).toContainText('Sans coffre — risque accepté');
    await expect(banner).toContainText('Risque « sans coffre chiffré » accepté');

    // Retrait de l'acceptation (tracée) puis création d'un coffre applicatif à l'emplacement par défaut.
    await dialog.getByRole('radio', { name: /Supprimer les secrets/ }).check();
    await dialog.getByRole('button', { name: 'Retirer l’acceptation (choix tracé)' }).click();
    await dialog.getByLabel('Mot de passe du coffre (8 caractères au moins)').fill(PW);
    await dialog.getByRole('button', { name: 'Créer le coffre' }).click();
    await expect(dialog).toContainText('Coffre applicatif — déverrouillé');
    await expect(banner).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Fermer le panneau' }).click();

    // Verrouillage : la bannière le dit ; le déverrouillage se fait là, au mot de passe.
    await page.locator('.vault-welcome').getByRole('button', { name: 'Coffre des secrets…' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Verrouiller', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('Coffre applicatif — verrouillé');
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer le panneau' }).click();
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Coffre applicatif verrouillé');
    await banner.getByRole('button', { name: 'Déverrouiller…' }).click();
    const unlockDialog = page.getByRole('dialog');
    await unlockDialog.getByLabel('Mot de passe du coffre').fill('faux-mot-de-passe');
    await unlockDialog.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
    await expect(unlockDialog.getByRole('alert')).toBeVisible();
    // CH-95 : la tentative immédiate est refusée par la temporisation — le message annonce l'attente
    // (pas l'erreur « mot de passe ») ; le bon mot de passe passe une fois la fenêtre échue.
    await unlockDialog.getByLabel('Mot de passe du coffre').fill(PW);
    await unlockDialog.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
    await expect(unlockDialog.getByRole('alert')).toContainText('patientez');
    await page.waitForTimeout(800);
    await unlockDialog.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
    await expect(banner).toHaveCount(0);

    // Espace ouvert : la section « Coffre des secrets » montre le même panneau.
    await page.getByLabel('Nom de l’espace').fill('Coffre');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Coffre'));
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await nav(page, 'Coffre des secrets');
    await expect(page.getByText('Coffre applicatif — déverrouillé')).toBeVisible();
  } finally {
    await app.close();
  }
});
