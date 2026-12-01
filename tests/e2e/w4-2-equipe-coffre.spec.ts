/**
 * W4-2 (D-222, revue g47, equipe-2) : après le déverrouillage du coffre par le bandeau, une page « Point de synchronisation »
 * ou « Mise en place de l’équipe » déjà ouverte se met à jour d’elle-même, sans relance ni changement de page. Avant : elle
 * gardait l’alerte du coffre verrouillé (ou « coffre du poste illisible : ressaisissez le jeton… » : la personne demandait alors un nouveau jeton, l’ancien était révoqué).
 *
 * Décor dit : le coffre est créé par l’écran (Linux sans trousseau) ; l’adresse du point est
 * enregistrée par l’API (aucun point n’est joint : l’état du coffre se lit sur la page sans réseau). Le verrouillage et le
 * déverrouillage passent par l’écran (panneau « Coffre des secrets », bandeau « Déverrouiller… »).
 * Limites : Linux, personne n’a vu ces écrans, pas de Windows.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, passerEnEquipe, sandbox } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();
const MOT_DE_PASSE = 'mot-de-passe-coffre-fictif-QA-004';

/**
 * La lecture du coffre verrouillé ouvre la fenêtre du mot de passe : la personne l’annule (« Annuler »), le bandeau reste.
 * Plusieurs lectures de la page peuvent en ouvrir une nouvelle juste après, parfois plus de 2 s après la première sous charge
 * (la page reste alors sur « Chargement… ») : on annule jusqu’à ce que la page montre `attendu`, fenêtre fermée (attente bornée
 * par Playwright, aucun délai fixe ; D-274, coordination : essai instable sous charge, 2 échecs sur 6 avant).
 */
async function fermerLaFenetreDuMotDePasse(page: Page, attendu: string) {
  const fenetre = page.getByRole('dialog', { name: 'Déverrouiller le coffre' });
  await expect(async () => {
    if (await fenetre.isVisible().catch(() => false)) await fenetre.getByRole('button', { name: 'Annuler' }).click();
    await expect(fenetre).toBeHidden({ timeout: 2_000 });
    await expect(page.locator('body')).toContainText(attendu, { timeout: 2_000 });
  }).toPass({ timeout: 60_000 });
}

test('page ouverte : le déverrouillage du coffre par le bandeau met à jour la page (jeton, poste), sans relance', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Équipe coffre');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Coffre'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Équipe coffre');
    // Coffre créé par l’écran (le panneau et le bandeau lisent le même état que la page à mettre à jour).
    await nav(page, 'Coffre des secrets');
    await page.getByLabel('Mot de passe du coffre (8 caractères au moins)').fill(MOT_DE_PASSE);
    await page.getByRole('button', { name: 'Créer le coffre' }).click();
    await expect(page.getByText('Coffre applicatif — déverrouillé')).toBeVisible();
    await nav(page, 'Membres et rôles');
    await passerEnEquipe(page, { code: 'code-camille' });
    // Décor : une adresse de point enregistrée (aucun jeton) ; le jeton et le poste se lisent dans le coffre.
    await page.evaluate(async () => {
      const bridge = (globalThis as unknown as { projectOs: { invoke(m: string, p: unknown): Promise<{ ok: boolean }> } }).projectOs;
      const r = await bridge.invoke('sync.configure', { url: 'http://127.0.0.1:9', profile: 'poste' });
      if (!r.ok) throw new Error('configuration du point refusée');
      const t = await bridge.invoke('sync.setToken', { token: 'jeton-de-compte-factice-0123456789-abcdef' });
      if (!t.ok) throw new Error('jeton refusé');
    });

    // Verrouillage par l’écran.
    await nav(page, 'Coffre des secrets');
    await page.getByRole('button', { name: 'Verrouiller', exact: true }).click();
    await expect(page.getByText('Coffre applicatif — verrouillé')).toBeVisible();

    // « Point de synchronisation » : la personne ferme la fenêtre du mot de passe (le scénario de la revue) ; la page dit le coffre
    // verrouillé, avec le geste juste (déverrouiller).
    await nav(page, 'Point de synchronisation');
    await fermerLaFenetreDuMotDePasse(page, 'Le coffre applicatif est verrouillé : déverrouillez-le avec son mot de passe puis réessayez.');
    await expect(page.getByRole('heading', { name: 'Point de synchronisation de l’équipe' })).toBeVisible();
    await expect(page.locator('body')).toContainText('Le coffre applicatif est verrouillé : déverrouillez-le avec son mot de passe puis réessayez.');

    // Déverrouillage par le bandeau, sans quitter la page ni la recharger.
    await page.locator('.vault-banner').getByRole('button', { name: 'Déverrouiller…' }).click();
    const dialogue = page.getByRole('dialog', { name: 'Déverrouiller le coffre' });
    await dialogue.getByLabel('Mot de passe du coffre').fill(MOT_DE_PASSE);
    await dialogue.getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
    await expect(page.locator('.vault-banner')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText('Le coffre applicatif est verrouillé');
    await expect(page.locator('body')).toContainText('jeton enregistré sur ce poste pour cette adresse');

    // « Mise en place de l’équipe » : même chose, page déjà ouverte au moment du déverrouillage.
    await nav(page, 'Coffre des secrets');
    await page.getByRole('button', { name: 'Verrouiller', exact: true }).click();
    await expect(page.getByText('Coffre applicatif — verrouillé')).toBeVisible();
    await nav(page, 'Mise en place de l’équipe');
    await fermerLaFenetreDuMotDePasse(page, 'Le coffre applicatif est verrouillé');
    await page.locator('.vault-banner').getByRole('button', { name: 'Déverrouiller…' }).click();
    await page.getByRole('dialog', { name: 'Déverrouiller le coffre' }).getByLabel('Mot de passe du coffre').fill(MOT_DE_PASSE);
    await page.getByRole('dialog', { name: 'Déverrouiller le coffre' }).getByRole('button', { name: 'Déverrouiller et réessayer' }).click();
    await expect(page.locator('body')).not.toContainText('Le coffre applicatif est verrouillé');
    await expect(page.getByTestId('team-station-state')).toContainText('jeton enregistré sur ce poste');
  } finally {
    await app.close();
  }
});
