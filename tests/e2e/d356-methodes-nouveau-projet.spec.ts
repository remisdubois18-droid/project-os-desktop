/**
 * D-356 (suite de D-352), dans l'application assemblée :
 * 1. « Nouveau projet » propose, dans un groupe replié, les méthodes prêtes à l'emploi pas encore dans l'espace ; en choisir une
 *    l'ajoute à l'espace au moment de « Continuer », puis le projet se crée avec elle. Rouverte, la fenêtre la range avec les
 *    méthodes de l'espace et ne la propose plus dans le groupe.
 * 2. Au Studio, la page d'une méthode dit ce que les modèles de documents fournis y trouvent : la note de cadrage est entièrement
 *    remplie par la Méthode simple ; le procès-verbal de mise en production attend ce qu'elle ne fournit pas.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { creerLivrable } from './helpers/livrable';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function espace(page: Page, dossier: string, workspaces: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(dossier);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(workspaces, dossier));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(dossier);
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

test('« Nouveau projet » : une méthode prête à l’emploi choisie est ajoutée à l’espace puis employée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await espace(page, 'Bibliotheque', s.workspaces);
    const dialog = page.getByRole('dialog');
    await nouveauProjet(page);
    const groupe = dialog.getByTestId('wizard-library');
    // Replié par défaut : la liste habituelle reste la seule visible.
    await expect(groupe.locator('summary')).toHaveText('Plus de méthodes prêtes à l’emploi (10)');
    await expect(dialog.getByRole('radio', { name: /Cycle en V/ })).toBeHidden();
    await groupe.locator('summary').click();
    await dialog.getByRole('radio', { name: /Cycle en V/ }).check();
    await expect(groupe).toContainText('Étapes :');
    await dialog.getByRole('button', { name: 'Ajouter la méthode et continuer' }).click();
    // NOV-09 (audit du 21/12/2026) : la version n'est plus dans la phrase, elle reste dans « Paramètres avancés ».
    await expect(dialog).toContainText('Méthode : Cycle en V.');
    await expect(dialog.locator('#np-version')).toHaveValue('2.7.0');
    await dialog.getByLabel('Nom du projet').fill('Refonte du portail');
    await dialog.getByRole('button', { name: 'Créer le projet' }).click();
    // Éléments de départ éventuels de la méthode : étape passée, le sujet est la méthode.
    const passer = page.getByRole('dialog').getByRole('button', { name: 'Passer cette étape' });
    const titre = page.getByRole('heading', { level: 1, name: /Refonte du portail/ });
    await expect(passer.or(titre)).toBeVisible();
    if (await passer.isVisible()) await passer.click();
    await expect(titre).toBeVisible();

    const projets = await api<{ name: string; methodKey: string; methodVersion: string }[]>(page, 'projects.list', {});
    const p = projets.find((x) => x.name === 'Refonte du portail')!;
    expect([p.methodKey, p.methodVersion]).toEqual(['pret.cycle_v', '2.7.0']);
    const methodes = await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', {});
    expect(methodes.filter((m) => m.key === 'pret.cycle_v').map((m) => [m.version, m.status])).toEqual([['2.7.0', 'published']]);

    // Suite de STU-08 : les rubriques du procès-verbal sont proposées avant de générer, et ce qu'on y saisit est dans le document.
    await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
    const montre = await creerLivrable(page, 'Procès-verbal de mise en production', {
      avantGenerer: async (gen) => {
        await gen.getByLabel('Objet', { exact: true }).fill('Portail des demandes');
        await gen.getByLabel('Retour arrière prévu', { exact: true }).fill('Restaurer la version 1.4');
        await shot(page, 'stu08-suite-cycle-v-pv');
      },
    });
    expect(montre).toBe(true);
    const lu = page.getByTestId('native-editor').getByTestId('native-read');
    await expect(lu).toContainText('Portail des demandes');
    await expect(lu).toContainText('Restaurer la version 1.4');
    // Une rubrique laissée vide est signalée, jamais inventée.
    await expect(lu).toContainText('À compléter : ');
    await shot(page, 'stu08-suite-cycle-v-pv-genere');

    // Rouverte : la méthode est rangée avec celles de l'espace, plus dans le groupe.
    await rubrique(page, 'Projets');
    await nouveauProjet(page);
    await expect(dialog.getByRole('radio', { name: /Cycle en V/ })).toBeVisible();
    await expect(dialog.getByTestId('wizard-library').locator('summary')).toHaveText('Plus de méthodes prêtes à l’emploi (9)');
    await expect(dialog.locator('[data-library-choice="pret.cycle_v"]')).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Annuler' }).click();
    await expect(dialog).toBeHidden();
  } finally {
    await app.close();
  }
});

test('Studio : la page d’une méthode dit ce que les modèles de documents fournis y trouvent', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await espace(page, 'Modeles', s.workspaces);
    await rubrique(page, 'Méthodes');
    await page.getByRole('button', { name: 'Ouvrir la version 1.18.0 de « Méthode simple »' }).click();
    const panneau = page.locator('details[data-deliverable-gaps]');
    await expect(panneau.locator('summary')).toHaveText(/^Modèles de documents fournis\s: \d+ modèles attendent une information que la méthode ne fournit pas$/);
    await panneau.locator('summary').click();
    await expect(panneau.locator('[data-deliverable-gap="generique.note_cadrage"]')).toHaveText('Note de cadrage : toutes ses rubriques sont remplies par la méthode.');
    await expect(panneau.locator('[data-deliverable-gap="generique.pv_mep"]')).toContainText('À rédiger à la main : ');
    // STU-08 (Méthode simple 1.14.0) : 7 rubriques sur 8 remplies ; seules les réserves restent à rédiger.
    await expect(panneau.locator('[data-deliverable-gap="generique.pv_mep"]')).toHaveText('Procès-verbal de mise en production : 7 rubriques sur 8 remplies par la méthode. À rédiger à la main : Réserves.');
    // Les saisies réservées à une personne ne sont jamais présentées comme manquantes.
    await expect(panneau.locator('[data-deliverable-gap="generique.pv_mep"]')).not.toContainText('Signataires');
    await expect(panneau.locator('[data-deliverable-gap="generique.pv_recette"]')).toHaveCount(0);
  } finally {
    await app.close();
  }
});
