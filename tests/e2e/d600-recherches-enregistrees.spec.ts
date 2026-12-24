/**
 * D-600 : trouver par critères et garder ses recherches, sur l'application réelle. Une recherche prête donne les retards en un clic ; les critères se
 * combinent sans rien taper ; une recherche enregistrée revient à la réouverture de la fenêtre et après un redémarrage de l'écran.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { partie } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { fenetre } from './helpers/sm29-releves';

const CAPTURES = process.env.D600_CAPTURES;
const dialogue = (page: Page) => page.getByRole('dialog', { name: 'Rechercher ou demander' });
const resultats = (page: Page) => dialogue(page).getByRole('listbox');

test('D-600 : critères, recherche enregistrée, reprise et suppression', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const capture = async (nom: string) => {
    if (CAPTURES) await page.screenshot({ path: `${CAPTURES}/${nom}.png` });
  };
  try {
    await fenetre(app, 1366, 768, 1);
    await page.getByLabel('Nom de l’Espace de travail').fill('Bureau Projets');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau Projets'));
    await page.getByLabel('Votre nom').fill('Camille Martin');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Bureau Projets');
    const plusTard = page.getByRole('button', { name: 'Plus tard' });
    if (await plusTard.count()) await plusTard.first().click();
    const projet = (await appelPont(page, 'projects.create', { name: 'Refonte de l’intranet', code: 'INTRA', methodKey: 'builtin.simple', fields: {} })) as { id: string };
    for (const [title, fields] of [
      ['Relire le cahier des charges', { responsable: 'Camille Martin', echeance: '2026-01-05' }],
      ['Commander les écrans', { responsable: 'Alex Petit', echeance: '2026-01-08' }],
      ['Préparer la formation', {}],
    ] as const) {
      await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title, fields });
    }
    await page.reload();
    await partie(page, 'Ma journée');

    await page.keyboard.press('Control+K');
    await capture('recherche-ouverture');
    // Le type se choisit avant toute recherche.
    await expect(dialogue(page).getByLabel('Type').getByRole('option', { name: 'Action', exact: true })).toHaveCount(1);
    await dialogue(page).getByRole('button', { name: 'Mes éléments en retard' }).click();
    await expect(resultats(page).getByRole('option')).toHaveCount(1);
    await expect(resultats(page)).toContainText('Relire le cahier des charges');
    await expect(resultats(page)).toContainText('En retard');

    // Les critères se lisent dans leurs listes et se changent un à un.
    await expect(dialogue(page).getByLabel('Statut')).toHaveValue('late');
    await dialogue(page).getByLabel('Responsable').selectOption('');
    await expect(resultats(page).getByRole('option')).toHaveCount(2);
    await capture('recherche-criteres');

    await dialogue(page).getByRole('button', { name: 'Enregistrer cette recherche' }).click();
    await dialogue(page).getByLabel('Nom de la recherche').fill('Tous les retards');
    await dialogue(page).getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await expect(page.getByText('Recherche « Tous les retards » enregistrée')).toBeVisible();
    await dialogue(page).getByRole('button', { name: 'Tout effacer' }).click();
    await expect(resultats(page)).toHaveCount(0);

    // Gardée après un nouvel affichage ; un clic la rejoue, Entrée ouvre la fiche.
    await page.keyboard.press('Escape');
    await page.reload();
    await partie(page, 'Ma journée');
    await page.keyboard.press('Control+K');
    await expect(dialogue(page).getByRole('button', { name: 'Tous les retards', exact: true })).toBeVisible();
    await capture('recherche-enregistree');
    await dialogue(page).getByRole('button', { name: 'Renommer « Tous les retards »' }).click();
    // Échap ferme le nom, pas la fenêtre, et rend le focus.
    await page.keyboard.press('Escape');
    await expect(dialogue(page).getByLabel('Nom de la recherche')).toHaveCount(0);
    await expect(dialogue(page).getByRole('button', { name: 'Tous les retards', exact: true })).toBeFocused();
    await dialogue(page).getByRole('button', { name: 'Renommer « Tous les retards »' }).click();
    await dialogue(page).getByLabel('Nom de la recherche').fill('Retards à traiter');
    await dialogue(page).getByRole('button', { name: 'Enregistrer', exact: true }).click();
    await dialogue(page).getByRole('button', { name: 'Retards à traiter', exact: true }).click();
    await expect(resultats(page).getByRole('option')).toHaveCount(2);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(dialogue(page)).toHaveCount(0);
    await expect(page.getByText('Relire le cahier des charges').first()).toBeVisible();

    // Supprimer se défait.
    await page.reload();
    await partie(page, 'Ma journée');
    await page.keyboard.press('Control+K');
    await dialogue(page).getByRole('button', { name: 'Supprimer « Retards à traiter »' }).click();
    await expect(dialogue(page).getByRole('button', { name: 'Retards à traiter', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Annuler', exact: true }).click();
    await expect(dialogue(page).getByRole('button', { name: 'Retards à traiter', exact: true })).toBeVisible();
    await capture('recherche-annulee');
  } finally {
    await app.close();
  }
});
