/**
 * D-1535 à D-1538, dans l'application construite : le budget de tous les projets par année, son détail, le même chiffre dans un rapport rangé
 * par « Année du budget », la période et les totaux d'un tableau. Prend aussi l'image `img-budget-par-annee` du guide (chapitre 7).
 */
import { expect, test } from '@playwright/test';
import { withRecommendedIncome } from '../../src/core/income';
import { simpleMethod } from '../../src/core/methods/builtin';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { photoGuide } from './helpers/photo-guide';
import { appelPont } from './helpers/pont';
import { vuePortefeuille } from './helpers/vues-portefeuille';

const PHRASE = 'girafe cartable orage velours';
const AN = new Date().getFullYear();

test('budget par année : vue, détail, budget du projet, rapport', async () => {
  test.setTimeout(120_000);
  const { app, page } = await launch(sandbox());
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
    await page.locator('#ws-password').fill(PHRASE);
    await page.locator('#ws-password2').fill(PHRASE);
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
    const pont = <T = { id: string; rev: number }>(m: string, p: unknown) => appelPont<T>(page, m, p);
    const contenu = page.locator('main');
    await pont('methods.importDefinition', { definition: withRecommendedIncome({ ...simpleMethod, key: 'essai.annees', name: 'Méthode de l’essai', version: '1.0.0' }) });

    await rubrique(page, 'Vue d’ensemble');
    const projet = async (name: string, code: string, lignes: readonly (readonly [number, number, number, number])[], aide: readonly [number, number] | null) => {
      const { id } = await pont('projects.create', { name, code, methodKey: 'essai.annees' });
      for (const [annee, prevu, commande, paye] of lignes) await pont('items.create', { projectId: id, typeKey: 'ligne_budgetaire', title: `Dépenses ${annee}`, fields: { montant_prevu: prevu, ...(commande ? { montant_engage: commande } : {}), ...(paye ? { montant_realise: paye } : {}), date_prevue: `${annee}-06-01`, date_commande: `${annee}-03-01` } });
      if (aide) {
        const f = await pont('items.create', { projectId: id, typeKey: 'financement', title: 'Subvention', fields: { montant: aide[1] } });
        await pont('items.transition', { id: f.id, rev: f.rev, to: 'accorde' });
        await pont('items.create', { projectId: id, typeKey: 'somme_a_recevoir', title: 'Versement', fields: { financement: f.id, montant: aide[1], attendue_le: `${aide[0]}-05-01` } });
      }
    };
    await projet('Refonte du site', 'SITE', [[AN, 18_000, 12_000, 7_500], [AN + 1, 6_000, 0, 0]], [AN + 1, 4_000]);
    await projet('Nouvel accueil', 'ACCUEIL', [[AN, 9_000, 9_000, 2_000], [AN + 1, 26_000, 0, 0], [AN + 2, 5_000, 0, 0]], [AN + 1, 12_000]);
    await projet('Outil de suivi', 'OUTIL', [[AN + 1, 9_000, 0, 0]], null);

    await vuePortefeuille(page, 'Budget par année');
    const table = contenu.getByRole('table', { name: 'Budget de tous les projets par année' });
    const annee = table.locator(`[data-annee="${AN + 1}"]`);
    await expect(annee.locator('td')).toHaveText([/^41\s000/, /^0/, /^0/, /^0/, /^16\s000/, /^25\s000/]);
    await expect(table.locator('tfoot')).toContainText(/73\s000/);
    await annee.getByRole('button').click();
    await expect(table.locator('[data-projet]')).toHaveCount(3);
    await page.mouse.move(0, 0);
    await expect(contenu.locator('[data-chart-status="ready"]')).toHaveCount(1);
    await photoGuide(page, 'img-budget-par-annee');
    await lisibleClairEtSombre(page, 'budget par année');
    await table.locator('[data-projet="Nouvel accueil"]').getByRole('button').click();
    await expect(page.getByRole('heading', { level: 1 }).first()).toContainText(/Budget|Nouvel accueil/);
    await shot(page, 'd1535-budget-du-projet');

    // Le même chiffre dans un rapport, puis la période et les totaux.
    await rubrique(page, 'Rapports');
    await page.getByRole('button', { name: /^Rapport vide/ }).click();
    await page.getByRole('button', { name: 'Ajouter un encart' }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Ajouter un encart' });
    await dialog.getByLabel('Présentation').selectOption({ label: 'Un tableau' });
    await dialog.getByLabel('Sur quoi').selectOption({ label: 'Projets' });
    await dialog.getByLabel('Ranger par').selectOption({ label: 'Année du budget' });
    await dialog.getByLabel('Détailler par').selectOption({ label: 'Projet' });
    const apercu = dialog.getByRole('group', { name: 'Aperçu' }).getByRole('table');
    await expect(apercu.getByRole('columnheader', { name: 'Ensemble' })).toBeVisible();
    await expect(apercu.getByRole('row', { name: new RegExp(`^${AN + 1}`) }).locator('td').last()).toHaveText(/^41\s000/);
    await expect(apercu.locator('tfoot td').last()).toHaveText(/^73\s000/);
    await shot(page, 'd1537-rapport-annee-du-budget');
    await dialog.getByLabel('Ranger par').selectOption({ label: 'Mois de création' });
    await dialog.getByLabel('Période').selectOption({ label: 'Par trimestre' });
    await expect(apercu.getByRole('columnheader', { name: 'Trimestre de création' })).toBeVisible();
    await expect(apercu.locator('tbody th')).toHaveText(/trim\. \d{4}/);
    await shot(page, 'd1538-rapport-trimestre');
  } finally {
    await app.close().catch(() => undefined);
  }
});
