/**
 * D-618 : les avis de l'équipe dans l'application assemblée, avec une partie locale simulée (`helpers/equipe.ts`). Prouve ce que la personne lit, où
 * elle le lit, et ce que « C'est vu » demande ; le calcul des avis est prouvé par `tests/integration/equipe-avis.test.ts`, sans simulation.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { TeamNotice } from '../../src/core/contracts/api/team-life';
import { launch, sandbox, shot } from './app';
import { dernierAppel, echange, equipe, installerEquipe, repondre, type ReponseSimulee, type Reponses } from './helpers/equipe';
import { rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';
import { phrasesARevoir } from './helpers/phrases';

async function ouvrir(reponses: Reponses): Promise<{ app: ElectronApplication; page: Page; projet: string }> {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  await page.getByLabel('Nom de l’Espace de travail').fill('Bureau');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
  const { id } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte du portail', methodKey: 'builtin.simple', fields: {} });
  await installerEquipe(app, reponses);
  return { app, page, projet: id };
}

const marque = (c: string): string => c.repeat(64);
const avis = (plus: Partial<TeamNotice> & Pick<TeamNotice, 'mark' | 'kind'>): TeamNotice => ({ by: 'Nadia Leroy', teamName: 'Projets communs', projects: [], count: 0, access: null, profile: null, ...plus });
/** « C'est vu » rend les avis qui restent, et les lectures suivantes aussi. */
const vuPuis = (restent: TeamNotice[]): ReponseSimulee => ({ data: restent, next: { 'team.notices': restent } as never });

test('un avis à la fois, en tête de tout écran, jusqu’à « C’est vu »', async () => {
  const { app, page, projet } = await ouvrir({ 'team.overview': { data: equipe() }, 'team.exchange': { data: echange() }, 'team.notices': { data: [] } });
  try {
    await rubrique(page, 'Projets');
    const bandeau = page.getByTestId('team-notice');
    await expect(bandeau).toHaveCount(0);

    const ferme = avis({ mark: marque('b'), kind: 'closed', by: 'Hugo Bernard', projects: [{ id: projet, name: 'Archives' }], count: 1 });
    const ouvert = avis({ mark: marque('a'), kind: 'opened', projects: [{ id: projet, name: 'Refonte du portail' }], count: 1, access: { kind: 'profile', name: 'Modification' } });
    await repondre(app, { 'team.notices': { data: [ferme, ouvert] }, 'team.readNotice': vuPuis([ouvert]) });
    await rubrique(page, 'Équipe');
    await expect(bandeau).toContainText('Hugo Bernard a retiré votre accès à « Archives ». Vous n’en recevez plus rien. Ce que vous avez déjà reçu reste ici.');
    await expect(bandeau).toContainText('1 autre avis');
    // Rien de neuf à voir dans un projet refermé.
    await expect(bandeau.getByRole('button', { name: 'Ouvrir le projet' })).toHaveCount(0);
    expect(await phrasesARevoir(page)).toEqual([]);

    await rubrique(page, 'Projets');
    await expect(bandeau).toContainText('Archives');
    await shot(page, 'equipe-avis', { hideNotifications: true });
    await bandeau.getByRole('button', { name: 'C’est vu' }).click();
    await expect(bandeau).toContainText('Nadia Leroy vous a ouvert « Refonte du portail », avec le profil « Modification ».');
    expect(await dernierAppel(app, 'team.readNotice')).toEqual({ mark: marque('b') });
    await expect(bandeau).not.toContainText('autre avis');
    expect(await phrasesARevoir(page)).toEqual([]);

    // Ouvrir le projet ne vaut pas « C'est vu ».
    await bandeau.getByRole('button', { name: 'Ouvrir le projet' }).click();
    await expect(page.getByRole('heading', { name: 'Refonte du portail' }).first()).toBeVisible();
    await expect(bandeau).toContainText('Nadia Leroy vous a ouvert');
    await repondre(app, { 'team.readNotice': vuPuis([]) });
    await bandeau.getByRole('button', { name: 'C’est vu' }).click();
    await expect(bandeau).toHaveCount(0);
    expect(await dernierAppel(app, 'team.readNotice')).toEqual({ mark: marque('a') });
  } finally {
    await app.close();
  }
});

test('retiré de l’équipe : dit hors de la page « Équipe », et un refus de « C’est vu » se lit', async () => {
  const retire = avis({ mark: marque('c'), kind: 'removed' });
  const { app, page } = await ouvrir({
    'team.overview': { data: { kind: 'removed', teamName: 'Projets communs', removedAt: new Date().toISOString(), toSettle: false, projects: [] } },
    'team.notices': { data: [retire] },
    'team.readNotice': { refus: 'L’équipe est en train de changer. Réessayez dans un instant.' },
  });
  try {
    await rubrique(page, 'Projets');
    const bandeau = page.getByTestId('team-notice');
    await expect(bandeau).toContainText('Nadia Leroy vous a retiré de l’équipe « Projets communs ». Plus rien ne s’échange. Les projets déjà reçus restent ici.');
    await bandeau.getByRole('button', { name: 'C’est vu' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Réessayez dans un instant.' })).toBeVisible();
    await expect(bandeau).toBeVisible();
    expect(await phrasesARevoir(page)).toEqual([]);

    await bandeau.getByRole('button', { name: 'Ouvrir « Équipe »' }).click();
    await expect(bandeau).toBeVisible();
    await expect(bandeau.getByRole('button', { name: 'Ouvrir « Équipe »' })).toHaveCount(0);
    await repondre(app, { 'team.readNotice': vuPuis([]) });
    await bandeau.getByRole('button', { name: 'C’est vu' }).click();
    await expect(bandeau).toHaveCount(0);
  } finally {
    await app.close();
  }
});
