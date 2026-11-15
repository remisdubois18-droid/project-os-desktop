/**
 * UC-36, tranche C2 (D-50, D-52) — rattrapage d'un poste déjà en équipe sans code, retrait de l'exigence « en connaissance de
 * cause » et remise, dans l'application assemblée : au lancement, le compte déjà choisi continue de travailler ; bandeau
 * persistant et invite modale (« Plus tard » pour la session seulement) ; pose du code ; dialogue de retrait au texte exact,
 * focus initial sur « Garder l’exigence » ; bandeau durable « Sans code sur ce poste » ; retrait tracé au Journal sans le code ;
 * remise de l'exigence. Le poste « d'avant la mise à jour » est fait par l'API (passage en équipe sans code) puis relancé.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, shot } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
const VAULT_PASSWORD = 'mot-de-passe-coffre-fictif-QA-004';

/**
 * Le coffre applicatif est verrouillé à la relance (aucune invite tant que rien ne le lit) : tant qu'il l'est, l'état du code
 * du compte est indéterminé et aucun rattrapage n'est deviné ; la personne le déverrouille (rubrique « Coffre des secrets »,
 * ici par le pont) et l'écran relit l'état sans rechargement.
 */
async function unlockVault(page: Page): Promise<void> {
  await page.evaluate(async (password) => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('vault.unlock', { password });
    if (!r.ok) throw new Error(r.error.message);
  }, VAULT_PASSWORD);
}

/**
 * D-226 : l'étape « coffre verrouillé : rien n'est deviné » suppose un coffre applicatif verrouillé à la relance, donc un poste
 * sans trousseau du système (`noKeyring`, précondition explicite : sous Windows le trousseau DPAPI est toujours là). En
 * empaqueté cet aiguillage est ignoré (CH-88) : le coffre du système est ouvert dès le lancement, seule cette étape est sautée.
 */
const SANS_TROUSSEAU_IGNORE = !!process.env.PROJECT_OS_E2E_EXECUTABLE;

test('poste déjà en équipe sans code : rattrapage non bloquant, retrait avec avertissement tracé, remise', async () => {
  const s = sandbox();
  let { app, page } = await launch(s, { noKeyring: !SANS_TROUSSEAU_IGNORE });
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await ensureTestVault(page);
  // Poste « d'avant la mise à jour » : équipe passée sans code (appel direct, comme le faisait l'ancien écran), coffre en place.
  await page.evaluate(async () => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('access.enableTeam', { confirm: true });
    if (!r.ok) throw new Error(r.error.message);
  });
  await app.close();

  // Lancement : le compte déjà choisi continue de travailler (aucun blocage), bandeau persistant et invite modale.
  ({ app, page } = await launch(s, { noKeyring: !SANS_TROUSSEAU_IGNORE }));
  await nav(page, 'Membres et rôles');
  await expect(page.getByTestId('access-current-account')).toHaveText('Camille Test');
  if (!SANS_TROUSSEAU_IGNORE) {
    await expect(page.getByTestId('code-catchup-banner')).toHaveCount(0); // coffre verrouillé : rien n'est deviné
    await unlockVault(page);
  }
  const banner = page.getByTestId('code-catchup-banner');
  await expect(banner).toContainText('Un code est désormais demandé en équipe sur ce poste. Définissez le vôtre.');
  // L'invite attend que le choix du modèle de menu (ouverture) soit réglé, pour ne jamais empiler deux dialogues.
  await page.getByRole('button', { name: 'Décider plus tard' }).click();
  const prompt = page.getByRole('dialog', { name: 'Un code est demandé sur ce poste' });
  await expect(prompt).toBeVisible();
  await expect(prompt).toContainText('Un code est désormais demandé en équipe sur ce poste. Définissez le vôtre.');
  await expect(prompt.getByRole('button', { name: 'Définir mon code' })).toBeFocused();
  await shot(page, 'code-defaut-01-invite-rattrapage');

  // « Plus tard » : valable la session ; le bandeau reste ; l'administration n'est jamais bloquée.
  await prompt.getByRole('button', { name: 'Plus tard' }).click();
  await expect(prompt).toBeHidden();
  await expect(banner).toBeVisible();
  await nav(page, 'Journal');
  await nav(page, 'Membres et rôles');
  await expect(prompt).toBeHidden();
  await expect(banner).toBeVisible();
  await page.getByRole('tab', { name: 'Comptes' }).click();
  await expect(page.getByRole('table', { name: 'Comptes' })).toContainText('Camille Test');
  await shot(page, 'code-defaut-02-bandeau-rattrapage');

  // « Définir mon code » depuis le bandeau : deux champs étiquetés, le bandeau disparaît.
  await banner.getByRole('button', { name: 'Définir mon code' }).click();
  const own = page.getByRole('dialog', { name: 'Votre code pour le compte « Camille Test »' });
  await own.getByLabel('Nouveau code').fill('code-camille');
  await own.getByLabel('Confirmer le code').fill('code-camille');
  await own.getByRole('button', { name: 'Définir le code' }).click();
  await expect(own).toBeHidden();
  await expect(banner).toHaveCount(0);

  // Retrait de l'exigence : texte exact, focus sur « Garder l’exigence », bouton désactivé tant que rien n'est rempli.
  const panel = page.getByRole('group', { name: 'Exigence de code sur ce poste' });
  await panel.getByRole('button', { name: 'Retirer l’exigence de code…' }).click();
  let removal = page.getByRole('dialog', { name: 'Retirer l’exigence de code sur ce poste ?' });
  await expect(removal).toContainText('Aujourd’hui, choisir un compte de cet espace d’équipe demande un code.');
  await expect(removal).toContainText('Cette protection ne vaut que dans l’application : elle n’empêche pas d’ouvrir directement les fichiers de l’espace.');
  await expect(removal.getByRole('button', { name: 'Garder l’exigence' })).toBeFocused();
  await expect(removal.getByRole('button', { name: 'Retirer l’exigence' })).toBeDisabled();
  await shot(page, 'code-defaut-03-retrait-avertissement');
  // Échap = garder l'exigence : rien n'est retiré.
  await page.keyboard.press('Escape');
  await expect(removal).toBeHidden();
  await expect(panel).toContainText('Un code est exigé');

  // Clavier seul : case, raison, code (champs étiquetés) ; un faux code est refusé, dit en clair, la saisie reste.
  await panel.getByRole('button', { name: 'Retirer l’exigence de code…' }).click();
  removal = page.getByRole('dialog', { name: 'Retirer l’exigence de code sur ce poste ?' });
  await removal.getByLabel('Je comprends que n’importe quel utilisateur de ce poste pourra agir sous le nom d’un compte sans code.').check();
  await removal.getByLabel('Raison du retrait').fill('poste personnel, une seule personne');
  await expect(removal.getByRole('button', { name: 'Retirer l’exigence' })).toBeDisabled();
  await removal.getByLabel('Votre code').fill('faux-code');
  await removal.getByRole('button', { name: 'Retirer l’exigence' }).click();
  await expect(removal.getByRole('alert')).toContainText('Code incorrect');
  await expect(removal.getByLabel('Raison du retrait')).toHaveValue('poste personnel, une seule personne');
  await shot(page, 'code-defaut-04-retrait-code-refuse');
  await removal.getByLabel('Votre code').fill('code-camille');
  await removal.getByRole('button', { name: 'Retirer l’exigence' }).click({ timeout: 15_000 });
  await expect(removal).toBeHidden();

  // Bandeau durable tant que la dérogation existe ; le réglage dit la raison et propose la remise.
  const waiver = page.getByTestId('code-waiver-banner');
  await expect(waiver).toContainText('Sans code sur ce poste — retiré par Camille Test le ');
  await expect(panel).toContainText('L’exigence de code est retirée sur ce poste');
  await expect(panel).toContainText('poste personnel, une seule personne');
  await nav(page, 'Journal');
  await expect(waiver).toBeVisible();
  await shot(page, 'code-defaut-05-bandeau-sans-code');

  // Journal : qui, quand, pourquoi ; jamais le code.
  // C5b : la liste distingue le retrait de la remise (même action de Journal).
  const row = page.getByRole('row').filter({ hasText: 'Exigence de code retirée sur ce poste' }).first();
  await row.getByRole('button', { name: /Détail/ }).click();
  const detail = page.locator('.history-audit-detail');
  await expect(detail).toContainText('Exigence de code retirée sur ce poste par « Camille Test » : « poste personnel, une seule personne »');
  await expect(detail).toContainText('exigé');
  await expect(detail).toContainText('retiré');
  await shot(page, 'code-defaut-05b-journal-retrait');
  await expect(page.locator('body')).not.toContainText('code-camille');
  await expect(page.locator('body')).not.toContainText('faux-code');

  // Remise de l'exigence : le bandeau s'efface, la remise est tracée.
  await nav(page, 'Membres et rôles');
  await page.getByRole('group', { name: 'Exigence de code sur ce poste' }).getByRole('button', { name: 'Remettre l’exigence de code' }).click();
  await expect(waiver).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Exigence de code sur ce poste' })).toContainText('Un code est exigé');
  await nav(page, 'Journal');
  await expect(page.getByRole('row').filter({ hasText: 'Exigence de code remise sur ce poste' })).toHaveCount(1);
  await page.getByRole('row').filter({ hasText: 'Exigence de code remise sur ce poste' }).first().getByRole('button', { name: /Détail/ }).click();
  await expect(page.locator('.history-audit-detail')).toContainText('Exigence de code remise sur ce poste par « Camille Test »');
  await shot(page, 'code-defaut-06-remise');
  await app.close();
});
