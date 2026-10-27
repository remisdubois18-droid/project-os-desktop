/**
 * UC-36 / UC-37, tranche C6 (D-52 O5, D-53) — clé de récupération d'un compte administrateur, dans l'application assemblée :
 * passage en équipe → clé affichée une seule fois (avertissement du §3.6, case de rangement, saisie du 2ᵉ et du 4ᵉ groupe) →
 * confirmée → compte quitté → « Je ne connais plus aucun code d’administrateur » → clé saisie, nouveau code choisi → compte
 * repris, nouvelle clé à ranger, ancien code refusé, ancienne clé consommée, Journal sans valeur. Et « Plus tard » : bandeau
 * durable, création depuis le bandeau, abandon sans effet. Le coffre de test est garanti (`ensureTestVault`) ; aucune règle de
 * sécurité n'est contournée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { generateRecoveryKey, formatRecoveryKey } from '../../src/backend/modules/access/recovery-key';
import { ensureTestVault, launch, sandbox, shot } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
const CODE = 'code-camille';

async function createWorkspace(page: Page, dir: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill('Équipe clé');
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await ensureTestVault(page);
  await nav(page, 'Membres et rôles');
}

async function startTeam(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Passer en espace d’équipe…' }).click();
  const team = page.getByRole('dialog', { name: 'Passer en espace d’équipe' });
  await team.getByLabel('Code de votre compte').fill(CODE);
  await team.getByLabel('Confirmer le code').fill(CODE);
  await team.getByRole('button', { name: 'Passer en équipe' }).click();
}

/** Groupes 2 et 4 de la clé affichée, tels qu'on les recopierait depuis la copie rangée. */
const confirmationOf = (key: string): string => {
  const g = key.split('-');
  return `${g[1]}-${g[3]}`;
};

/** Lit la clé affichée, vérifie l'avertissement et les garde-fous, puis la confirme. Rend la valeur lue. */
async function readAndConfirm(page: Page, shotName?: string): Promise<string> {
  const box = page.getByRole('dialog', { name: 'Votre clé de récupération' });
  await expect(box).toBeVisible();
  await expect(box).toContainText('Elle ne s’affiche qu’une seule fois.');
  await expect(box).toContainText('rangez-la comme un double de clé, dans un coffre-fort ou un endroit fermé, et non dans le même ordinateur');
  await expect(box).toContainText('Cette protection ne vaut que dans l’application : elle n’empêche pas d’ouvrir directement les fichiers de l’espace.');
  const key = (await box.getByTestId('recovery-key-value').textContent())!.trim();
  expect(key).toMatch(/^[A-Z2-9]{5}(-[A-Z2-9]{5}){4}$/);
  const confirm = box.getByRole('button', { name: 'Confirmer et activer la clé' });
  await expect(confirm).toBeDisabled();
  // Une saisie fausse est signalée à l'écran sans appeler le noyau : l'unique confirmation n'est pas gaspillée.
  await box.getByLabel('Saisissez le 2ᵉ et le 4ᵉ groupe de votre copie').fill('AAAAA-BBBBB');
  await box.getByLabel('J’ai rangé cette clé hors de l’application').check();
  await expect(box).toContainText('ne correspondent pas à la clé affichée');
  await expect(confirm).toBeDisabled();
  if (shotName) await shot(page, shotName);
  await box.getByLabel('Saisissez le 2ᵉ et le 4ᵉ groupe de votre copie').fill(confirmationOf(key).toLowerCase().replace('-', ' '));
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(box).toBeHidden();
  return key;
}

test('passage en équipe → clé affichée une fois → confirmée → compte quitté → clé utilisée → compte repris, nouvelle clé, Journal sans valeur', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, join(s.workspaces, 'Cle'));
  await startTeam(page);

  // Étape « Clé de récupération » : affichée une seule fois, confirmée par le 2ᵉ et le 4ᵉ groupe.
  const key = await readAndConfirm(page, 'code-cle-01-affichage');
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');
  await expect(page.getByTestId('recovery-key-status')).toContainText('Clé de récupération créée le ');
  await expect(page.getByTestId('recovery-key-status')).toContainText('par Camille Test');
  await expect(page.getByTestId('recovery-banner-none')).toHaveCount(0);
  // La valeur n'est plus nulle part à l'écran ni relisible (l'état ne dit que « créée »).
  expect(await page.content()).not.toContain(key);
  expect(await page.locator('body').innerText()).not.toContain(key.replace(/-/g, ''));

  // « Verrouillage » : plus aucun compte sur ce poste ; le code est supposé perdu.
  await page.getByRole('button', { name: 'Quitter ce compte' }).click();
  await expect(page.getByTestId('access-current-account')).toHaveCount(0);
  await page.getByRole('button', { name: 'Je ne connais plus aucun code d’administrateur' }).click();
  const recover = page.getByRole('dialog', { name: 'Utiliser la clé de récupération' });
  await expect(recover).toBeVisible();
  await shot(page, 'code-cle-02-utilisation');

  // Faute de frappe : reconnue avant tout essai, jamais comptée (aucune attente ensuite).
  const typo = key.slice(0, 7) + (key[7] === 'A' ? 'B' : 'A') + key.slice(8);
  await recover.getByLabel('Clé de récupération').fill(typo);
  await recover.getByLabel('Choisissez votre nouveau code').fill('nouveau-code');
  await recover.getByLabel('Confirmez votre nouveau code').fill('nouveau-code');
  await recover.getByRole('button', { name: 'Reprendre le compte' }).click();
  await expect(recover.getByRole('alert')).toContainText('une faute de frappe s’est glissée');
  await expect(recover.getByRole('alert')).toContainText('cet essai n’est pas compté');

  // Une clé bien formée mais fausse est refusée et temporisée ; elle ne consomme rien.
  await recover.getByLabel('Clé de récupération').fill(formatRecoveryKey(generateRecoveryKey()));
  await recover.getByRole('button', { name: 'Reprendre le compte' }).click();
  await expect(recover.getByRole('alert')).toContainText('n’est pas la bonne');
  await shot(page, 'code-cle-03-refus');

  // La bonne clé : compte repris, nouvelle clé immédiatement affichée (non confirmée tant qu'elle n'est pas ressaisie).
  await recover.getByLabel('Clé de récupération').fill(key.toLowerCase());
  await recover.getByRole('button', { name: 'Reprendre le compte' }).click({ timeout: 15_000 });
  const fresh = await readAndConfirm(page, 'code-cle-04-nouvelle-cle');
  expect(fresh).not.toBe(key);
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');
  await expect(page.getByTestId('recovery-key-status')).toContainText('Clé de récupération créée le ');
  await expect(page.getByTestId('recovery-key-status')).not.toContainText('pas encore confirmée');
  // Information au compte suivant : la clé a servi (Journal), la nouvelle est en place.
  await expect(page.getByTestId('recovery-banner-used')).toContainText('La clé de récupération de ce poste a été utilisée le ');
  await expect(page.getByTestId('recovery-banner-used')).toContainText('pour reprendre le compte « Camille Test »');
  await shot(page, 'code-cle-05-bandeau-utilisee');

  // L'ancien code ne vaut plus ; le nouveau, oui ; l'ancienne clé est consommée.
  await page.getByRole('button', { name: 'Quitter ce compte' }).click();
  await page.getByLabel('Choisir mon compte').selectOption({ label: 'Camille Test — code' });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  const select = page.getByRole('dialog', { name: 'Code du compte « Camille Test »' });
  await select.getByLabel('Code').fill(CODE);
  await select.getByRole('button', { name: 'Choisir ce compte' }).click();
  await expect(select.getByRole('alert').or(select.getByText(/incorrect/i)).first()).toBeVisible();
  await select.getByLabel('Code').fill('nouveau-code');
  await select.getByRole('button', { name: 'Choisir ce compte' }).click({ timeout: 15_000 });
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');

  await page.getByRole('button', { name: 'Quitter ce compte' }).click();
  await page.getByRole('button', { name: 'Je ne connais plus aucun code d’administrateur' }).click();
  const again = page.getByRole('dialog', { name: 'Utiliser la clé de récupération' });
  await again.getByLabel('Clé de récupération').fill(key);
  await again.getByLabel('Choisissez votre nouveau code').fill('encore-un-code');
  await again.getByLabel('Confirmez votre nouveau code').fill('encore-un-code');
  await again.getByRole('button', { name: 'Reprendre le compte' }).click({ timeout: 15_000 });
  await expect(again.getByRole('alert')).toContainText(/n’est pas la bonne|patientez/);
  await page.keyboard.press('Escape');
  await expect(again).toBeHidden();

  // Journal : création, utilisation (sans valeur), jamais la clé ni les codes.
  await page.getByLabel('Choisir mon compte').selectOption({ label: 'Camille Test — code' });
  await page.getByRole('button', { name: 'Utiliser ce compte' }).click();
  const code2 = page.getByRole('dialog', { name: 'Code du compte « Camille Test »' });
  await code2.getByLabel('Code').fill('nouveau-code');
  await code2.getByRole('button', { name: 'Choisir ce compte' }).click({ timeout: 15_000 });
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');
  await nav(page, 'Journal');
  const created = page.getByRole('row').filter({ hasText: 'Clé de récupération créée' }).first();
  await expect(created).toBeVisible();
  const used = page.getByRole('row').filter({ hasText: 'Clé de récupération utilisée' }).first();
  await expect(used).toBeVisible();
  await used.getByRole('button', { name: /Détail/ }).click();
  await expect(page.locator('.history-audit-detail')).toContainText('Clé de récupération utilisée pour reprendre le compte « Camille Test »');
  await page.locator('.history-audit-detail').scrollIntoViewIfNeeded();
  await shot(page, 'code-cle-06-journal');
  const text = await page.locator('body').innerText();
  for (const v of [key, fresh, key.replace(/-/g, ''), fresh.replace(/-/g, ''), CODE, 'nouveau-code', 'encore-un-code']) expect(text).not.toContain(v);
  expect(text).not.toMatch(/access_recovery|access\.recovery/);
  await app.close();
});

test('« Plus tard » : bandeau durable, abandon sans effet, création depuis le bandeau', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await createWorkspace(page, join(s.workspaces, 'Cle2'));
  await startTeam(page);

  // « Plus tard » : rien n'est activé, le bandeau le dit (D-E).
  const box = page.getByRole('dialog', { name: 'Votre clé de récupération' });
  await expect(box).toBeVisible();
  await box.getByRole('button', { name: 'Plus tard' }).click();
  await expect(box).toBeHidden();
  const banner = page.getByTestId('recovery-banner-none');
  await expect(banner).toContainText('Aucune clé de récupération pour ce poste');
  await expect(page.getByTestId('recovery-key-status')).toHaveText('Aucune clé de récupération pour ce poste');
  await shot(page, 'code-cle-07-bandeau-aucune-cle');
  await nav(page, 'Journal');
  await expect(banner).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Clé de récupération créée' })).toHaveCount(0);

  // Depuis le bandeau : le code prouve que c'est bien l'administrateur ; abandon (Échap) : toujours aucune clé.
  await banner.getByRole('button', { name: 'Créer une clé…' }).click();
  let create = page.getByRole('dialog', { name: 'Créer une clé de récupération' });
  await create.getByLabel('Votre code').fill('faux-code');
  await create.getByRole('button', { name: 'Afficher la clé' }).click();
  await expect(create.getByRole('alert')).toContainText('Code incorrect');
  await expect(create).toContainText('Réessayez dans 1 seconde.');
  await page.waitForTimeout(1200); // la temporisation du code refusé (250 ms) doit être écoulée
  await create.getByLabel('Votre code').fill(CODE);
  await create.getByRole('button', { name: 'Afficher la clé' }).click({ timeout: 15_000 });
  await expect(page.getByRole('dialog', { name: 'Votre clé de récupération' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(banner).toBeVisible();

  // Création menée à terme : le bandeau disparaît.
  await banner.getByRole('button', { name: 'Créer une clé…' }).click();
  create = page.getByRole('dialog', { name: 'Créer une clé de récupération' });
  await create.getByLabel('Votre code').fill(CODE);
  await create.getByRole('button', { name: 'Afficher la clé' }).click({ timeout: 15_000 });
  await readAndConfirm(page);
  await expect(banner).toHaveCount(0);
  await nav(page, 'Membres et rôles');
  await expect(page.getByTestId('recovery-key-status')).toContainText('Clé de récupération créée le ');

  // Remplacement puis révocation : codes exigés, tracées.
  await page.getByRole('button', { name: 'Remplacer la clé…' }).click();
  const replace = page.getByRole('dialog', { name: 'Remplacer la clé de récupération' });
  await expect(replace).toContainText('l’ancienne reste valable');
  await replace.getByLabel('Votre code').fill(CODE);
  await replace.getByRole('button', { name: 'Afficher la clé' }).click({ timeout: 15_000 });
  await readAndConfirm(page);
  await page.getByRole('button', { name: 'Révoquer la clé…' }).click();
  const revoke = page.getByRole('dialog', { name: 'Révoquer la clé de récupération ?' });
  await expect(revoke).toContainText('Sans clé de récupération');
  await revoke.getByLabel('Votre code').fill(CODE);
  await revoke.getByRole('button', { name: 'Révoquer la clé' }).click({ timeout: 15_000 });
  await expect(page.getByTestId('recovery-banner-none')).toBeVisible();
  await nav(page, 'Journal');
  for (const label of ['Clé de récupération créée', 'Clé de récupération remplacée', 'Clé de récupération révoquée']) {
    await expect(page.getByRole('row').filter({ hasText: label }).first()).toBeVisible();
  }
  expect(await page.locator('body').innerText()).not.toMatch(/access_recovery|access\.recovery/);
  await app.close();
});
