import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

test('UX-001 : fournisseur, connexion et nouvelle méthode conservent la saisie lors d’un départ refusé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  // W5-1 : la garde est la fenêtre de l'application « Quitter sans enregistrer ? » ; une boîte du système ferait échouer l'essai.
  const natives: string[] = [];
  page.on('dialog', (d) => { natives.push(d.message()); void d.dismiss(); });
  const dialogs: string[] = [];
  const garde = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  const repondre = async (bouton: 'Continuer la saisie' | 'Quitter sans enregistrer') => {
    await expect(garde).toBeVisible();
    dialogs.push(await garde.getByRole('paragraph').innerText());
    await garde.getByRole('button', { name: bouton }).click();
    await expect(garde).toBeHidden();
  };
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Gardes audit');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Gardes'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail', exact: true }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Gardes audit');
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Services d’IA');
    await page.locator('tr[data-provider="ollama"]').getByRole('button', { name: 'Configurer…' }).click();
    let dialog = page.getByRole('dialog').first();
    await dialog.getByLabel('Nom', { exact: true }).fill('Fournisseur non enregistré');
    await page.keyboard.press('Escape');
    await repondre('Continuer la saisie');
    await expect(dialog.getByLabel('Nom', { exact: true })).toHaveValue('Fournisseur non enregistré');
    expect(dialogs).toHaveLength(1);
    await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true }).click();
    await repondre('Continuer la saisie');
    expect(dialogs).toHaveLength(2);
    await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true }).click();
    await repondre('Quitter sans enregistrer');
    await expect(dialog).toHaveCount(0);
    await rubrique(nav, 'Connecteurs');
    await page.getByRole('button', { name: 'Nouvelle connexion', exact: true }).click();
    await page.getByLabel('Nom de la connexion').fill('Connexion non enregistrée');
    await rubrique(nav, 'Mon travail');
    await repondre('Continuer la saisie');
    await expect(page.getByLabel('Nom de la connexion')).toHaveValue('Connexion non enregistrée');
    expect(dialogs).toHaveLength(4);
    await page.getByRole('button', { name: 'Annuler', exact: true }).click();
    await repondre('Continuer la saisie');
    await expect(page.getByLabel('Nom de la connexion')).toHaveValue('Connexion non enregistrée');
    await rubrique(nav, 'Méthodes');
    await repondre('Quitter sans enregistrer');
    // Le départ retenu mène à la partie « Studio », qui s'ouvre sur « Créer » (D-625) ; « Méthodes » est à côté.
    await rubrique(nav, 'Méthodes');
    await page.getByRole('button', { name: 'Créer une méthode vide', exact: true }).click();
    dialog = page.getByRole('dialog').first();
    await dialog.getByLabel('Nom de la méthode').fill('Méthode non enregistrée');
    await page.keyboard.press('Escape');
    await repondre('Continuer la saisie');
    await expect(dialog.getByLabel('Nom de la méthode')).toHaveValue('Méthode non enregistrée');
    await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
    await repondre('Quitter sans enregistrer');
    await expect(dialog).toHaveCount(0);
    const count = dialogs.length;
    await rubrique(nav, 'Mon travail');
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
    expect(dialogs).toHaveLength(count); // aucune garde laissée après démontage
    expect(natives, 'aucune boîte du système').toEqual([]);
  } finally { await app.close(); }
});
