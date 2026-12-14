/**
 * CH-87 (SEC-01, décision propriétaire) — parcours assemblé du coffre des secrets sur un poste sans
 * trousseau (`PROJECT_OS_NO_KEYRING`, aiguillage de développement) : bannière « aucun coffre »,
 * acceptation du risque explicite et visible, création d'un coffre applicatif `.posvault`,
 * verrouillage/déverrouillage — dont la bannière persistante —, section d'espace et action d'accueil.
 * CH-93 : second parcours, joué seulement sur l'exécutable empaqueté — trousseau du système réel (DPAPI)
 * et coffre applicatif créé par choix, avec `PROJECT_OS_NO_KEYRING` posé mais inerte.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';

const PW = 'mot-de-passe-coffre-e2e';
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

test('poste sans trousseau : aucun coffre → risque accepté tracé → coffre applicatif créé puis verrouillé/déverrouillé', async () => {
  // CH-88 : `PROJECT_OS_NO_KEYRING` est un aiguillage de développement ignoré en empaqueté (SEC-A-1) — le
  // parcours « poste sans trousseau » n'y est pas rejouable ; le chemin empaqueté est couvert par le test
  // dédié ci-dessous (CH-93). Aucune assertion n'est affaiblie : chaque mode joue son propre parcours.
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage de développement ignoré en empaqueté (CH-88) ; parcours empaqueté joué par le test dédié (CH-93)');
  const s = sandbox();
  const { app, page } = await launch(s, { noKeyring: true });
  try {
    // Bannière persistante : aucun coffre chiffré, le choix est proposé (jamais de repli silencieux).
    const banner = page.locator('.vault-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Aucun coffre n’est prêt sur ce poste.');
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
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await nav(page, 'Coffre des secrets');
    await expect(page.getByText('Coffre applicatif — déverrouillé')).toBeVisible();
  } finally {
    await app.close();
  }
});

/**
 * CH-93 — parcours empaqueté du coffre : trousseau du système **réel** (DPAPI de Windows, `safeStorage`)
 * en service, coffre applicatif `.posvault` créé **par choix** (le trousseau OS ne l'interdit pas), preuve
 * sur disque dans le profil isolé, verrouillage/déverrouillage — dont la bannière persistante — et section
 * d'espace. `PROJECT_OS_NO_KEYRING` est volontairement posé au lancement : **inerte en empaqueté** — s'il
 * était honoré, le statut serait « Aucun coffre » au lieu de « Trousseau du système » (preuve dans le
 * parcours même).
 */
test('empaqueté : trousseau du système (DPAPI) en service → coffre applicatif créé par choix puis verrouillé/déverrouillé', async () => {
  test.skip(!process.env.PROJECT_OS_E2E_EXECUTABLE, 'nécessite l’exécutable empaqueté (PROJECT_OS_E2E_EXECUTABLE, CH-93)');
  const s = sandbox();
  const { app, page } = await launch(s, { noKeyring: true });
  try {
    // Trousseau OS réel : aucune bannière d'alerte ; le panneau dit « Trousseau du système »
    // (PROJECT_OS_NO_KEYRING ignoré — sinon « Aucun coffre » serait affiché).
    const banner = page.locator('.vault-banner');
    await expect(banner).toHaveCount(0);
    await page.locator('.vault-welcome').getByRole('button', { name: 'Coffre des secrets…' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Trousseau du système');

    // Coffre applicatif par choix : créé à l'emplacement par défaut (réglages du poste isolé).
    await dialog.getByLabel('Mot de passe du coffre (8 caractères au moins)').fill(PW);
    await dialog.getByRole('button', { name: 'Créer le coffre' }).click();
    await expect(dialog).toContainText('Coffre applicatif — déverrouillé');
    await dialog.getByRole('button', { name: 'Fermer le panneau' }).click();
    await expect(banner).toHaveCount(0);

    // Preuve disque : enveloppe POSENC « vault » réelle et déclaration persistée, dans le profil isolé.
    const userData = join(s.profile, 'AppData', 'Roaming', 'Project OS');
    const vaultFile = join(userData, 'secrets.posvault');
    expect(existsSync(vaultFile)).toBe(true);
    expect(readFileSync(join(userData, 'vault.json'), 'utf8')).toContain('app-vault');
    const head = readFileSync(vaultFile).subarray(0, 256).toString('utf8');
    expect(head).toContain('"format":"project-os/encrypted"');
    expect(head).toContain('"kind":"vault"');

    // Verrouillage : la bannière persistante le dit ; déverrouillage au mot de passe (faux puis bon).
    await page.locator('.vault-welcome').getByRole('button', { name: 'Coffre des secrets…' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Verrouiller', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('Coffre applicatif — verrouillé');
    await page.getByRole('dialog').getByRole('button', { name: 'Fermer le panneau' }).click();
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Coffre applicatif verrouillé');
    await banner.getByRole('button', { name: 'Déverrouiller…' }).click();
    const unlockDialog = page.getByRole('dialog');
    const retryButton = unlockDialog.getByRole('button', { name: 'Déverrouiller et réessayer' });
    await unlockDialog.getByLabel('Mot de passe du coffre').fill('faux-mot-de-passe');
    await retryButton.click();
    await expect(unlockDialog.getByRole('alert')).toBeVisible();
    await unlockDialog.getByLabel('Mot de passe du coffre').fill(PW);
    await retryButton.click();
    // Temporisation CH-95 : une tentative trop rapprochée d'un essai raté est refusée pendant la
    // fenêtre annoncée (« patientez encore N s ») — attendre le délai affiché puis réessayer.
    const throttled = await unlockDialog
      .getByRole('alert')
      .filter({ hasText: /patientez encore \d+ s/ })
      .waitFor({ timeout: 2500 })
      .then(() => true)
      .catch(() => false);
    if (throttled) {
      const seconds = Number(/(\d+)/.exec((await unlockDialog.getByRole('alert').textContent()) ?? '')?.[1] ?? 1);
      await page.waitForTimeout(seconds * 1000 + 300);
      await retryButton.click();
    }
    await expect(banner).toHaveCount(0);

    // Espace ouvert : la section « Coffre des secrets » montre le même panneau.
    await page.getByLabel('Nom de l’espace').fill('Coffre');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Coffre'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await nav(page, 'Coffre des secrets');
    await expect(page.getByText('Coffre applicatif — déverrouillé')).toBeVisible();
  } finally {
    await app.close();
  }
});

test('droits NTFS du dossier des réglages non durcis : bannière visible, masquable jusqu’au lancement suivant (CH-102, M-3)', async () => {
  // Aiguillage de développement ignoré en empaqueté (comme `PROJECT_OS_NO_KEYRING`) : l'échec réel (compte dont le SID
  // n'est pas lu, volume non NTFS, `icacls` refusé) ne se produit que sous Windows ; ici le câblage processus principal →
  // `vault.status` → bannière est rejoué sur l'application assemblée.
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage de développement ignoré en empaqueté (CH-88)');
  const s = sandbox();
  const first = await launch(s, { simulateAclFailure: true });
  try {
    const banner = first.page.locator('.storage-acl-banner');
    await expect(banner).toBeVisible();
    await expect(banner).toContainText('Réglages de sécurité du poste à vérifier');
    await expect(banner).toContainText('échec simulé (aiguillage de développement)');
    await banner.getByRole('button', { name: 'Masquer jusqu’au prochain lancement' }).click();
    await expect(banner).toHaveCount(0);
  } finally {
    await first.app.close();
  }
  // Lancement suivant : l'anomalie est de nouveau dite ; sans anomalie, aucune bannière.
  const again = await launch(s, { simulateAclFailure: true });
  try {
    await expect(again.page.locator('.storage-acl-banner')).toBeVisible();
  } finally {
    await again.app.close();
  }
  const clean = await launch(s);
  try {
    await expect(clean.page.getByRole('heading').first()).toBeVisible();
    await expect(clean.page.locator('.storage-acl-banner')).toHaveCount(0);
  } finally {
    await clean.app.close();
  }
});
