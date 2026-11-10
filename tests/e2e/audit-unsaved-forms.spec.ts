import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';

test('UX-001 : fournisseur, connexion et nouvelle méthode conservent la saisie lors d’un départ refusé', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const dialogs: string[] = [];
  let accept = false;
  page.on('dialog', d => { dialogs.push(d.message()); void (accept ? d.accept() : d.dismiss()); });
  try {
    await page.getByLabel('Nom de l’espace').fill('Gardes audit');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Gardes'));
    await page.getByRole('button', { name: 'Créer l’espace', exact: true }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Gardes audit');
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Fournisseurs', exact: true }).click();
    await page.locator('tr[data-provider="ollama"]').getByRole('button', { name: 'Configurer…' }).click();
    let dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nom', { exact: true }).fill('Fournisseur non enregistré');
    await page.keyboard.press('Escape');
    await expect(dialog.getByLabel('Nom', { exact: true })).toHaveValue('Fournisseur non enregistré');
    expect(dialogs).toHaveLength(1);
    await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true }).click();
    expect(dialogs).toHaveLength(2);
    accept = true;
    await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    accept = false;
    await nav.getByRole('button', { name: 'Connecteurs', exact: true }).click();
    await page.getByRole('button', { name: 'Nouvelle connexion', exact: true }).click();
    await page.getByLabel('Nom de la connexion').fill('Connexion non enregistrée');
    await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
    await expect(page.getByLabel('Nom de la connexion')).toHaveValue('Connexion non enregistrée');
    expect(dialogs).toHaveLength(4);
    await page.getByRole('button', { name: 'Annuler', exact: true }).click();
    await expect(page.getByLabel('Nom de la connexion')).toHaveValue('Connexion non enregistrée');
    accept = true;
    await nav.getByRole('button', { name: 'Méthodes', exact: true }).click();
    accept = false;
    await page.getByRole('button', { name: 'Créer une méthode vide', exact: true }).click();
    dialog = page.getByRole('dialog');
    await dialog.getByLabel('Nom de la méthode').fill('Méthode non enregistrée');
    await page.keyboard.press('Escape');
    await expect(dialog.getByLabel('Nom de la méthode')).toHaveValue('Méthode non enregistrée');
    accept = true;
    await dialog.getByRole('button', { name: 'Annuler', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const count = dialogs.length;
    await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
    expect(dialogs).toHaveLength(count); // aucune garde laissée après démontage
  } finally { await app.close(); }
});
