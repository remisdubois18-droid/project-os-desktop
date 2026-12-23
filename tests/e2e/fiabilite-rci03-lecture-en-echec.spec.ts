/**
 * RCI-03 (audit du 21/12/2026, chantier Fiabilité des données) — application assemblée. Rejoue la sonde de l'audit : des lectures
 * échouent (pannes simulées dans le processus principal, sur `phases.overview`, `proposals.list`, `history.list`,
 * `items.availableTransitions` et `projects.closureOverview`). Avant : « Prochain jalon : Aucun jalon à venir. », « Aucune proposition
 * en attente », une fiche sans aucun bouton de statut, une clôture qui disparaissait, sans aucun bandeau. Attendu : chaque endroit
 * dit « Impossible de lire … » avec la raison, et « Réessayer » relit une fois la panne passée.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique } from './helpers/espaces';
import { appelPont as api } from './helpers/pont';
import { tousLesProjets } from './helpers/projets-filtre';
import { fermerFiche } from './helpers/fiche';
import { installerPannes, pannes } from './helpers/pannes';

test('RCI-03 : une lecture en échec est dite, avec « Réessayer », jamais montrée comme un état vide', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Lectures en panne');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Pannes'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
    const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Portail', methodKey: 'builtin.phases', fields: {} });
    await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Rédiger le cahier des charges' });
    await installerPannes(app);
    await pannes(app, ['phases.overview', 'proposals.list', 'history.list', 'items.availableTransitions', 'projects.closureOverview']);

    await rubrique(page, 'Projets');
    await tousLesProjets(page);
    await page.locator('.project-card', { hasText: 'Portail' }).click();
    await ongletProjet(page, 'Tableau de bord');

    // Tableau de bord : « Prochain jalon », « Propositions à valider », « Dernières modifications ».
    const jalon = page.locator('[data-cockpit="prochain-jalon"]');
    await expect(jalon.getByRole('alert')).toContainText('Impossible de lire les étapes du projet.');
    await expect(jalon.getByRole('alert')).toContainText('Panne de lecture simulée.');
    await expect(jalon).not.toContainText('Aucun jalon à venir');
    const propositions = page.locator('[data-cockpit="propositions"]');
    await expect(propositions.getByRole('alert')).toContainText('Impossible de lire les propositions du projet.');
    await expect(propositions).not.toContainText('Aucune proposition en attente');
    const activite = page.locator('[data-cockpit="activite"]');
    await expect(activite.getByRole('alert')).toContainText('Impossible de lire l’historique du projet.');
    await expect(activite).not.toContainText('Aucune activité');
    await shot(page, 'fiabilite-rci03-01-tableau-de-bord', { hideNotifications: true });

    // « Réessayer » une fois la panne passée : le contenu revient.
    await pannes(app, ['items.availableTransitions', 'projects.closureOverview']);
    await jalon.getByRole('button', { name: 'Réessayer' }).click();
    await expect(jalon.getByRole('alert')).toHaveCount(0);
    await expect(jalon).toContainText('prérequis');
    await activite.getByRole('button', { name: 'Réessayer' }).click();
    await expect(activite.getByRole('alert')).toHaveCount(0);
    await expect(activite).toContainText('Rédiger le cahier des charges');

    // Fiche : boutons de statut non lus, dit (et non « Toutes les modifications sont enregistrées » seul, sans bouton).
    await ongletProjet(page, 'Actions');
    await page.getByRole('button', { name: 'Rédiger le cahier des charges' }).click();
    const fiche = page.getByRole('dialog', { name: /A-1/ });
    const statut = fiche.getByTestId('transitions-non-lues');
    await expect(statut).toContainText('Impossible de lire les changements de statut possibles.');
    await shot(page, 'fiabilite-rci03-02-fiche', { hideNotifications: true });
    await pannes(app, ['projects.closureOverview']);
    await statut.getByRole('button', { name: 'Réessayer' }).click();
    await expect(statut).toHaveCount(0);
    await expect(fiche.locator('.transitions button').first()).toBeVisible();
    await fermerFiche(fiche);
    await expect(fiche).toBeHidden();

    // Clôture du projet : la section reste et le dit.
    await ongletProjet(page, 'Fiche projet');
    const closure = page.locator('.closure-panel');
    await expect(closure.getByRole('heading', { name: /Clôture du projet/ })).toBeVisible();
    await expect(closure.getByRole('alert')).toContainText('Impossible de lire l’état de la clôture du projet.');
    await pannes(app, []);
    await closure.getByRole('button', { name: 'Réessayer' }).click();
    await expect(closure.getByRole('alert')).toHaveCount(0);
    await expect(closure.getByRole('button', { name: 'Clôturer le projet…' })).toBeVisible();
  } finally {
    await app.close();
  }
});
