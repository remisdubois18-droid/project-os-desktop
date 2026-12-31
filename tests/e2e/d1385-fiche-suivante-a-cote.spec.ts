/**
 * D-1385 (UC-16), dans la vraie application : passer à la fiche suivante sans revenir à la liste, à la souris et au clavier, dans l'ordre de l'écran ;
 * poser la fiche à côté de la page, qui reste utilisable ; le même parcours depuis « Toutes les tâches », d'un projet à l'autre.
 */
import { expect, test, type Page } from '@playwright/test';
import { sandbox } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { api, setupFree } from './helpers/t6-colonnes';
import { cocher } from './helpers/cocher';

const fiche = (page: Page) => page.getByRole('dialog');
const titre = (page: Page) => fiche(page).locator('#item-title');
const rang = (page: Page) => fiche(page).getByTestId('sheet-rank');
const suivante = (page: Page) => fiche(page).getByRole('button', { name: 'Fiche suivante' });
const precedente = (page: Page) => fiche(page).getByRole('button', { name: 'Fiche précédente' });

test('fiche : précédente et suivante dans l’ordre de l’écran, puis à côté de la page', async () => {
  test.setTimeout(240_000);
  const { app, page, projectId } = await setupFree(sandbox(), 'Chantier', 0, false, /Méthode simple/, 'action');
  const creer = (id: string, title: string, fields: Record<string, string> = {}) => api<{ id: string; ref: string }>(page, 'items.create', { projectId: id, typeKey: 'action', title, fields });
  const b = await creer(projectId, 'Brancher le réseau', { echeance: '2027-03-12' });
  await creer(projectId, 'Appeler le fournisseur', { echeance: '2027-03-16' });
  await creer(projectId, 'Commander les postes', { echeance: '2027-03-20' });
  await ongletProjet(page, 'Actions', { exact: true });
  const ligne = (ref: string) => page.locator(`.view-list tr[data-item-ref="${ref}"]`);
  await expect(ligne('A-3')).toBeVisible();

  await test.step('l’ordre suivi est celui du tri choisi', async () => {
    await page.locator('.view-list thead').getByRole('button', { name: 'Titre' }).click();
    await ligne('A-2').getByRole('button', { name: 'Appeler le fournisseur' }).click();
    await expect(titre(page)).toHaveValue('Appeler le fournisseur');
    await expect(rang(page)).toContainText('Fiche 1 sur 3');
    await expect(precedente(page)).toHaveAttribute('aria-disabled', 'true');
    await suivante(page).click();
    await expect(titre(page)).toHaveValue('Brancher le réseau');
    await page.keyboard.press('Alt+PageDown');
    await expect(titre(page)).toHaveValue('Commander les postes');
    await expect(suivante(page)).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Alt+PageDown');
    await expect(titre(page)).toHaveValue('Commander les postes');
    await page.keyboard.press('Alt+PageUp');
    await expect(titre(page)).toHaveValue('Brancher le réseau');
  });
  await test.step('une saisie en cours part avec la fiche quittée', async () => {
    await titre(page).fill('Brancher tout le réseau');
    await suivante(page).click();
    await expect(titre(page)).toHaveValue('Commander les postes');
    await expect.poll(async () => (await api<{ title: string }>(page, 'items.get', { id: b.id })).title).toBe('Brancher tout le réseau');
    // Fermer rend le clavier à la ligne de la fiche affichée, pas à celle d'où l'on est parti (D-1518).
    await page.keyboard.press('Escape');
    await expect(fiche(page)).toHaveCount(0);
    await expect(ligne('A-3').getByRole('button', { name: 'Commander les postes' })).toBeFocused();
  });
  await test.step('un commentaire commencé se demande une seule fois, comme avec « Fermer »', async () => {
    await ligne('A-2').getByRole('button', { name: 'Appeler le fournisseur' }).click();
    await fiche(page).getByLabel('Votre commentaire').fill('Rappeler lundi');
    const question = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
    await suivante(page).click();
    await question.getByRole('button', { name: 'Continuer la saisie' }).click();
    await expect(titre(page)).toHaveValue('Appeler le fournisseur');
    await expect(fiche(page).getByLabel('Votre commentaire')).toHaveValue('Rappeler lundi');
    await suivante(page).click();
    await question.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
    await expect(titre(page)).toHaveValue('Brancher tout le réseau');
    await expect(question).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(fiche(page)).toHaveCount(0);
  });
  await test.step('à côté de la page : la liste reste utilisable, un clic change la fiche', async () => {
    await ligne('A-2').getByRole('button', { name: 'Appeler le fournisseur' }).click();
    await fiche(page).getByRole('button', { name: 'Mettre la fiche à côté de la page' }).click();
    await expect(page.locator('.modal-backdrop.is-aside')).toBeVisible();
    const [liste, cote] = [(await page.locator('.view-list .table-wrap').boundingBox())!, (await fiche(page).boundingBox())!];
    expect(liste.x + liste.width, 'rien n’est couvert').toBeLessThanOrEqual(cote.x);
    await expect(ligne('A-2')).toHaveAttribute('data-sheet-open', '');
    await ligne('A-3').getByRole('button', { name: 'Commander les postes' }).click();
    await expect(titre(page)).toHaveValue('Commander les postes');
    await expect(ligne('A-3')).toHaveAttribute('data-sheet-open', '');
    await expect(ligne('A-2')).not.toHaveAttribute('data-sheet-open', '');
    await expect(rang(page)).toContainText('Fiche 3 sur 3');
    await lisibleClairEtSombre(page, 'fiche à côté de la liste');
    // Fiche suivante puis Échap : le clavier va à la ligne de la fiche affichée.
    await precedente(page).click();
    await expect(titre(page)).toHaveValue('Brancher tout le réseau');
    await titre(page).focus();
    await page.keyboard.press('Escape');
    await expect(fiche(page)).toHaveCount(0);
    await expect(ligne('A-1').getByRole('button', { name: 'Brancher tout le réseau' })).toBeFocused();
    await ligne('A-3').getByRole('button', { name: 'Commander les postes' }).click();
    await expect(titre(page)).toHaveValue('Commander les postes');
  });
  await test.step('modifier une case de la liste ne ferme pas la fiche ; Échap dans la liste non plus', async () => {
    await ligne('A-2').locator('[data-cell$=" echeance"]').click();
    await ligne('A-2').locator('input[type="date"]').fill('2027-04-02');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await ligne('A-2').textContent())!).toContain('02/04/2027');
    await expect(ligne('A-2').locator('[data-cell$=" echeance"]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(titre(page)).toHaveValue('Commander les postes');
    // Ctrl + Z annule le geste de la liste, la fiche étant ouverte.
    await page.keyboard.press('Control+z');
    await expect.poll(async () => (await ligne('A-2').textContent())!).toContain('16/03/2027');
    // Un autre écran du projet : la fiche reste.
    await ongletProjet(page, 'Kanban', { exact: true });
    await expect(titre(page)).toHaveValue('Commander les postes');
    await page.locator('.kanban-card', { hasText: 'Appeler le fournisseur' }).locator('.kanban-card-open').click();
    await expect(titre(page)).toHaveValue('Appeler le fournisseur');
    await titre(page).focus();
    await page.keyboard.press('Escape');
    await expect(fiche(page)).toHaveCount(0);
  });
  await test.step('le choix tient, se change dans Paramètres, et une création reste au centre', async () => {
    await page.getByRole('button', { name: '+ Action' }).click();
    await expect(fiche(page)).toBeVisible();
    await expect(page.locator('.modal-backdrop.is-aside')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await rubrique(page, 'Apparence');
    const choix = page.getByRole('group', { name: 'Fiche d’un élément', exact: true });
    await expect(choix.getByRole('radio', { name: 'À côté de la page' })).toBeChecked();
    await choix.getByRole('radio', { name: 'Au centre' }).check();
  });
  await test.step('depuis « Toutes les tâches », la suivante peut être dans un autre projet', async () => {
    const autre = (await api<{ id: string }>(page, 'projects.create', { name: 'Déménagement', code: 'DM', methodKey: 'builtin.simple', fields: {} })).id;
    await creer(autre, 'Réserver le camion', { echeance: '2027-03-13' });
    await rubrique(page, 'Toutes les tâches');
    await cocher(page.locator('main').getByRole('radio', { name: 'Liste' }));
    await page.locator('main').getByRole('button', { name: 'Brancher tout le réseau' }).click();
    await expect(titre(page)).toHaveValue('Brancher tout le réseau');
    await expect(rang(page)).toContainText('Fiche 1 sur 4');
    await suivante(page).click();
    await expect(titre(page)).toHaveValue('Réserver le camion');
    await expect(page.locator('.project-heading h1')).toContainText('Déménagement');
    await page.keyboard.press('Alt+PageDown');
    await expect(titre(page)).toHaveValue('Appeler le fournisseur');
    await page.keyboard.press('Escape');
    // Le retour montre la dernière tâche lue.
    await expect(page.locator('main').getByRole('button', { name: 'Appeler le fournisseur' })).toBeFocused();
  });
  await app.close();
});
