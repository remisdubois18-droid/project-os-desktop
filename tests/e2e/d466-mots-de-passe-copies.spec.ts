/**
 * D-466 (chantier S1 de l'audit du 18/12/2026, constats DON-01 et DON-02) sur l'application construite :
 * 1) copie faite à la main : un mot de passe courant (« password », « 12345678 ») ou trop court laisse le bouton éteint, avec
 *    l'indicateur « Refusé » et la phrase « suffit à ouvrir toute la copie » ; une phrase de quatre mots crée la copie ;
 * 2) changement du mot de passe de l'espace avec une sauvegarde programmée réglée : « Changer aussi le mot de passe des
 *    copies programmées », cochée d'office ; la copie suivante s'ouvre avec le nouveau mot de passe, plus avec l'ancien ;
 * 3) disque dit « non chiffré » par Windows (valeur imposée par un module d'essai dans la partie locale, sources seulement) :
 *    pastille « Disque non chiffré » sur chaque écran, bandeau dans « Chiffrement de l'espace », « Ne plus afficher ».
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, shot, type Sandbox } from './app';
import { rubrique } from './helpers/espaces';
import { autresGestes } from './helpers/autres-gestes';

const WS_PW = 'girafe cartable orage velours';
const NEW_PW = 'marteau citron nuage piano';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

async function creerEspace(page: Page, s: Sandbox, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(nom);
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, nom));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill(WS_PW);
  await page.locator('#ws-password2').fill(WS_PW);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

test('copie à la main : mot de passe courant refusé, phrase de quatre mots acceptée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await creerEspace(page, s, 'Espace copies');
    await rubrique(page, 'Sauvegarde et restauration');
    const carte = page.locator('section.backup-main');
    const create = carte.getByRole('button', { name: 'Créer une sauvegarde…' });
    const strength = carte.locator('[data-password-strength]');
    await expect(carte.locator('[data-copy-password-scope]')).toContainText('Ce mot de passe suffit à ouvrir toute la copie, documents compris, sur n’importe quel PC.');
    for (const weak of ['password', '12345678', 'projet2026']) {
      await carte.getByLabel('Mot de passe de la sauvegarde').fill(weak);
      await carte.getByLabel('Confirmation').fill(weak);
      await expect(strength).toHaveAttribute('data-password-strength', 'refuse');
      await expect(create).toBeDisabled();
    }
    await expect(strength).toContainText('12 caractères');
    await shot(page, 'd466-copie-mot-de-passe-refuse');
    await carte.getByLabel('Mot de passe de la sauvegarde').fill(WS_PW);
    await carte.getByLabel('Confirmation').fill(WS_PW);
    await expect(strength).toHaveAttribute('data-password-strength', 'bon');
    await expect(create).toBeEnabled();
  } finally {
    await app.close();
  }
});

test('changement du mot de passe de l’espace : les copies programmées suivantes prennent le nouveau', async () => {
  const s = sandbox();
  const cle = join(s.root, 'cle-usb');
  mkdirSync(cle, { recursive: true });
  const { app, page } = await launch(s, { noKeyring: true });
  try {
    await creerEspace(page, s, 'Espace programmé');
    await ensureTestVault(page);
    // Programmation réglée à l'écran, avec un mot de passe de copie propre.
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    const card = page.getByTestId('backup-schedule');
    await card.getByLabel('Dossier des sauvegardes').fill(cle);
    await card.getByLabel('Mot de passe de la programmation', { exact: true }).fill('azerty123456');
    await card.getByLabel('Confirmer le mot de passe de la programmation').fill('azerty123456');
    await expect(card.getByRole('button', { name: 'Enregistrer la programmation' })).toBeDisabled();
    await card.getByLabel('Mot de passe de la programmation', { exact: true }).fill(WS_PW);
    await card.getByLabel('Confirmer le mot de passe de la programmation').fill(WS_PW);
    await card.getByRole('button', { name: 'Enregistrer la programmation' }).click();
    await expect(page.getByText('Sauvegarde programmée enregistrée')).toBeVisible();

    await rubrique(page, 'Coffre à mots de passe');
    const panel = page.locator('[data-encryption-panel]');
    const also = panel.getByLabel('Changer aussi le mot de passe des copies programmées');
    await expect(also).toBeChecked();
    await expect(panel.locator('[data-also-copies]')).toContainText('Les copies déjà écrites gardent l’ancien');
    await panel.getByLabel('Mot de passe actuel').fill(WS_PW);
    await panel.getByLabel('Nouveau mot de passe').fill(NEW_PW);
    await panel.getByLabel('Confirmer le mot de passe').fill(NEW_PW);
    // Coffre verrouillé : rien n'est changé (pas de changement à moitié), l'écran dit quoi faire.
    await api(page, 'vault.lock');
    await panel.getByRole('button', { name: 'Changer le mot de passe' }).click();
    await expect(panel.getByRole('alert')).toContainText('Le coffre de ce PC est verrouillé');
    await ensureTestVault(page);
    await shot(page, 'd466-changer-aussi-les-copies');
    await panel.getByRole('button', { name: 'Changer le mot de passe' }).click();
    await expect(page.getByText('Les prochaines copies programmées utiliseront aussi ce mot de passe.')).toBeVisible();

    const run = await api<{ lastError: unknown; lastFileName: string | null }>(page, 'backup.scheduleRunNow');
    expect(run.lastError).toBeNull();
    const copie = join(cle, run.lastFileName!);
    await expect(api(page, 'backup.inspect', { path: copie, password: WS_PW })).rejects.toThrow();
    expect(await api(page, 'backup.inspect', { path: copie, password: NEW_PW })).toBeTruthy();
  } finally {
    await app.close();
  }
});

test('disque non chiffré : pastille sur chaque écran, bandeau du chiffrement, « Ne plus afficher »', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'application installée : le module d’essai de la partie locale y est ignoré');
  const s = sandbox();
  const env = { PROJECT_OS_E2E_BACKEND_REQUIRE: join(__dirname, 'helpers', 'disque-non-chiffre.cjs') };
  const { app, page } = await launch(s, { env });
  try {
    await creerEspace(page, s, 'Espace disque');
    const chip = page.locator('[data-disk-encryption="not-encrypted"]');
    await expect(chip).toBeVisible();
    await chip.locator('summary').click();
    await expect(chip).toContainText('Windows indique que le disque C:, qui garde des fichiers de l’espace, n’est pas protégé par le chiffrement');
    await expect(chip).toContainText('BitLocker');
    await shot(page, 'd466-disque-non-chiffre');
    await rubrique(page, 'Coffre à mots de passe');
    await expect(page.locator('[data-disk-encryption-warning]')).toContainText('pas les fichiers');
    await expect(chip).toBeVisible();
    await chip.getByRole('button', { name: 'Ne plus afficher' }).click();
    await expect(chip).toHaveCount(0);
    // Le bandeau de « Chiffrement de l'espace » reste : l'avertissement est durable là où la protection est décrite.
    await expect(page.locator('[data-disk-encryption-warning]')).toBeVisible();
  } finally {
    await app.close();
  }
});
