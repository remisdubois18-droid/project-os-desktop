/**
 * Supprimer puis effacer un projet partagé : la fenêtre nomme les personnes qui le perdront aussi, et propose d'arrêter d'abord le partage.
 * L'équipe est simulée (`helpers/equipe.ts`) ; l'échange réel est éprouvé par `tests/integration/equipe-projet-efface.test.ts`.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import type { TeamProjectView } from '../../src/core/contracts/api/team';
import { launch, sandbox, shot } from './app';
import { dernierAppel, echange, equipe, ID, installerEquipe, repondre } from './helpers/equipe';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { phrasesARevoir } from './helpers/phrases';
import { appelPont } from './helpers/pont';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';

test('projet partagé : supprimer et effacer nomment les personnes ; arrêter le partage garde leur copie', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Bureau');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
    const { id } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte du portail', methodKey: 'builtin.simple', fields: {} });
    const vue = (over: Partial<TeamProjectView> = {}): TeamProjectView => ({
      projectId: id,
      shared: true,
      mine: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, 'delete'])) as TeamProjectView['mine'],
      canManage: true,
      canNameOwners: true,
      access: [ID.camille, ID.nadia].map((memberId) => ({ memberId, access: { kind: 'owner' } })),
      ...over,
    });
    const arrete = vue({ shared: false, access: [] });
    await installerEquipe(app, { 'team.overview': { data: equipe() }, 'team.exchange': { data: echange() }, 'team.project': { data: vue({ canNameOwners: false }) }, 'team.unshareProject': { data: arrete, next: { 'team.project': arrete } } });

    await rubrique(page, 'Projets');
    await page.getByRole('button', { name: /Refonte du portail/ }).first().click();
    await ongletProjet(page, 'Fiche projet');
    await page.getByRole('button', { name: 'Supprimer le projet « Refonte du portail »' }).click();
    const supprimer = page.getByRole('dialog', { name: 'Supprimer le projet « Refonte du portail » ?' });
    const avis = supprimer.getByTestId('shared-project-warning');
    // Sans pouvoir arrêter le partage : la personne sait à qui le demander.
    await expect(avis).toContainText('Ce projet est partagé avec Nadia Leroy. Il disparaîtra aussi chez cette personne et sur vos autres ordinateurs.');
    await expect(avis).toContainText('demandez d’abord à un administrateur');
    await expect(avis.getByRole('button')).toHaveCount(0);
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-supprimer-projet');
    await supprimer.getByRole('button', { name: 'Supprimer pour tout le monde' }).click();
    await expect(page.getByTestId('projects-notice')).toContainText('ici et partout où il est partagé');

    await repondre(app, { 'team.project': { data: vue() } });
    await page.getByRole('button', { name: 'Supprimés (1)' }).click();
    await page.getByRole('button', { name: 'Effacer définitivement Refonte du portail' }).click();
    const effacer = page.getByRole('dialog', { name: 'Effacer définitivement « Refonte du portail » ?' });
    await expect(effacer.getByTestId('shared-project-warning')).toContainText('avec tout le travail qui s’y trouve');
    await expect(effacer.getByRole('button', { name: 'Effacer pour tout le monde' })).toBeDisabled();
    await shot(page, 'equipe-effacer-projet');
    await effacer.getByRole('button', { name: 'Arrêter le partage' }).click();
    await expect(effacer.getByText('Chacun garde sa copie et peut la restaurer : le projet ne sera effacé qu’ici.')).toBeFocused();
    expect(await dernierAppel(app, 'team.unshareProject')).toEqual({ projectId: id });
    await expect(effacer.getByTestId('shared-project-warning')).toHaveCount(0);
    await effacer.getByLabel('Pour confirmer, tapez le nom du projet').fill('Refonte du portail');
    await effacer.getByRole('button', { name: 'Effacer définitivement', exact: true }).click();
    await expect(page.getByTestId('projects-notice')).toHaveText('« Refonte du portail » a été effacé définitivement.');
  } finally {
    await app.close();
  }
});
