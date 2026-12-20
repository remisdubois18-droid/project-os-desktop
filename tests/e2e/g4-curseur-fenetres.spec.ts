/**
 * Lot G4 de l'audit du 17/12/2026 (ACC-N08, ACC-R01) : à l'ouverture d'une fenêtre, le curseur du clavier est sur le premier
 * champ à remplir (jamais sur une aide ou un bouton d'import placés avant lui) ; à l'accueil, sur le nom de l'espace à créer ;
 * l'historique d'une fiche est atteignable au clavier ; le bouton « Autre… » se trouve par son texte visible.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { plusDOptions } from './helpers/fiche';

/** Le contrôle qui a le focus est un champ de saisie de la fenêtre ouverte. */
async function champDeLaFenetre(page: Page): Promise<string> {
  return (await page.evaluate(`(() => {
    const a = document.activeElement;
    if (!a || !a.closest('[role="dialog"]')) return 'hors fenêtre : ' + (a ? a.tagName + ' ' + (a.textContent || '').trim().slice(0, 40) : 'rien');
    return a.matches('input, textarea, select') ? 'champ' : a.tagName + ' ' + (a.textContent || '').trim().slice(0, 40);
  })()`)) as string;
}

test('curseur sur le premier champ : accueil, nouveau risque, planifier une réunion ; historique atteignable ; « Créer autre chose… » trouvé', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    // Accueil, premier lancement : aucun espace récent, curseur sur le nom de l'espace à créer.
    await expect(page.locator('#ws-name')).toBeFocused();
    await page.getByLabel('Nom de l’espace').fill('Espace curseur');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace curseur'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace curseur');
    const plusTard = page.getByRole('button', { name: 'Plus tard' });
    if (await plusTard.count()) await plusTard.first().click();

    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Projet curseur', code: 'CURS', methodKey: 'builtin.simple', fields: {} });
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Rédiger la note', fields: {} });
    await ouvrirProjet(page, 'Projet curseur');

    // « Autre… » : nom lu qui commence par le texte visible (ACC-R01), puis « Nouveau risque ».
    await ongletProjet(page, 'Liste des tâches', { exact: true });
    const autre = page.getByRole('button', { name: /^Créer autre chose…/ });
    await expect(autre).toHaveAccessibleName('Créer autre chose…');
    await autre.click();
    await page.getByRole('menuitem', { name: 'Risque', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect.poll(() => champDeLaFenetre(page)).toBe('champ');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // « Planifier une réunion » : le champ, pas « Importer une invitation (.ics)… ».
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('button', { name: '+ Réunion' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect.poll(() => champDeLaFenetre(page)).toBe('champ');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);

    // Fiche : l'historique, liste qui défile, est un arrêt de tabulation.
    await ongletProjet(page, 'Liste des tâches', { exact: true });
    await page.getByText('Rédiger la note', { exact: true }).first().click();
    await plusDOptions(page); // D5 : sections secondaires sous « Plus d’options »
    const historique = page.getByRole('list', { name: 'Historique' });
    await expect(historique).toHaveAttribute('tabindex', '0');
    await historique.focus();
    await expect(historique).toBeFocused();
  } finally {
    await app.close();
  }
});
