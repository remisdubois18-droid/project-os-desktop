/**
 * CH-87 (SEC-01, décision propriétaire) — parcours assemblé du coffre des secrets sur un poste sans
 * trousseau (`PROJECT_OS_NO_KEYRING`, aiguillage de développement) : pas de bannière « aucun coffre » (US-045),
 * aucun chemin vers un mode « sans coffre » (D-325, SEC-05), création d'un coffre applicatif `.posvault`,
 * verrouillage/déverrouillage — dont la bannière persistante —, section d'espace et action d'accueil.
 * CH-93 : second parcours, joué seulement sur l'exécutable empaqueté — trousseau du système réel (DPAPI)
 * et coffre applicatif créé par choix, avec `PROJECT_OS_NO_KEYRING` posé mais inerte.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

const PW = 'mot-de-passe-coffre-e2e';
const nav = (page: Page, name: string) => rubrique(page, name);

test('poste sans trousseau : aucun coffre, aucun mode « sans coffre » → coffre applicatif créé puis verrouillé/déverrouillé', async () => {
  // CH-88 : `PROJECT_OS_NO_KEYRING` est un aiguillage de développement ignoré en empaqueté (SEC-A-1) — le
  // parcours « poste sans trousseau » n'y est pas rejouable ; le chemin empaqueté est couvert par le test
  // dédié ci-dessous (CH-93). Aucune assertion n'est affaiblie : chaque mode joue son propre parcours.
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage de développement ignoré en empaqueté (CH-88) ; parcours empaqueté joué par le test dédié (CH-93)');
  const s = sandbox();
  const { app, page } = await launch(s, { noKeyring: true });
  try {
    // US-045 (D-340) : aucune bannière « aucun coffre » d'avance ; le coffre se règle par l'accueil (ou au premier secret).
    const banner = page.locator('.vault-banner');
    await expect(page.locator('.vault-welcome')).toBeVisible();
    await expect(banner).toHaveCount(0);
    await page.locator('.vault-welcome').getByRole('button', { name: 'Coffre à mots de passe…' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Aucun coffre');

    // D-325 (SEC-05) : aucun chemin d'interface ne mène à un stockage en clair — ni dans la bannière, ni dans le panneau.
    await expect(dialog.getByRole('button', { name: /sans coffre/i })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /risque/i })).toHaveCount(0);
    await expect(dialog).not.toContainText('sans chiffrement');

    // Création d'un coffre applicatif à l'emplacement par défaut. SAP-05 (audit du 21/12/2026) : règle de l'espace, le bouton
    // grisé dit pourquoi ; 8 caractères, acceptés avant, sont refusés.
    const create = dialog.getByRole('button', { name: 'Créer le coffre' });
    await expect(create).toBeDisabled();
    await expect(dialog.getByTestId('vault-create-why')).toContainText('Saisissez et confirmez');
    await dialog.getByLabel(/^Mot de passe du coffre/).fill('azertyui');
    await dialog.getByLabel('Confirmer le mot de passe du coffre').fill('azertyui');
    await expect(create).toBeDisabled();
    await expect(dialog.getByTestId('vault-create-why')).toContainText('au moins 12 caractères');
    await dialog.getByLabel(/^Mot de passe du coffre/).fill(PW);
    await dialog.getByLabel('Confirmer le mot de passe du coffre').fill(PW);
    await create.click();
    await expect(dialog).toContainText('Coffre applicatif — déverrouillé');
    await expect(banner).toHaveCount(0);
    await expect(dialog.getByTestId('vault-weak-password')).toHaveCount(0);

    // « Changer le mot de passe du coffre… » : l'actuel est vérifié, le nouveau suit la règle ; puis retour au premier.
    const PW2 = 'girafe cartable orage velours';
    for (const [from, to] of [
      [PW, PW2],
      [PW2, PW],
    ] as const) {
      await dialog.getByRole('button', { name: 'Changer le mot de passe du coffre…' }).click();
      const form = dialog.getByTestId('vault-change-password');
      await form.getByLabel('Mot de passe actuel du coffre').fill(from);
      await form.getByLabel('Nouveau mot de passe du coffre').fill(to);
      await form.getByLabel('Confirmer le nouveau mot de passe').fill(to);
      await form.getByRole('button', { name: 'Changer le mot de passe' }).click();
      await expect(form).toHaveCount(0);
    }
    await dialog.getByRole('button', { name: 'Fermer le panneau' }).click();

    // Verrouillage : la bannière le dit ; le déverrouillage se fait là, au mot de passe.
    await page.locator('.vault-welcome').getByRole('button', { name: 'Coffre à mots de passe…' }).click();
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
    await page.waitForTimeout(800); // attente voulue : fin de la temporisation anti-force-brute (CH-95)
    await unlockDialog.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
    await expect(banner).toHaveCount(0);

    // Espace ouvert : la section « Protection et mots de passe » montre le même panneau.
    await page.getByLabel('Nom de l’Espace de travail').fill('Coffre');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Coffre'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await nav(page, 'Protection et mots de passe');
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
    await page.locator('.vault-welcome').getByRole('button', { name: 'Coffre à mots de passe…' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('Trousseau du système');

    // Coffre applicatif par choix : créé à l'emplacement par défaut (réglages du poste isolé).
    await dialog.getByLabel(/^Mot de passe du coffre/).fill(PW);
    await dialog.getByLabel('Confirmer le mot de passe du coffre').fill(PW);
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
    await page.locator('.vault-welcome').getByRole('button', { name: 'Coffre à mots de passe…' }).click();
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
      await page.waitForTimeout(seconds * 1000 + 300); // attente voulue : délai annoncé par la temporisation, plus une marge
      await retryButton.click();
    }
    await expect(banner).toHaveCount(0);

    // Espace ouvert : la section « Protection et mots de passe » montre le même panneau.
    await page.getByLabel('Nom de l’Espace de travail').fill('Coffre');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Coffre'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await nav(page, 'Protection et mots de passe');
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
