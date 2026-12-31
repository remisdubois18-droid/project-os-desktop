/**
 * D-1060 à D-1066, sur le produit construit : un objectif suit ses projets et note son gain ; une période interdite et deux projets le même jour se
 * disent dans la vue, la fiche et la feuille de route ; une version a sa fin prévue, et ses ajouts. Dates fixes, loin devant.
 */
import { expect, test } from '@playwright/test';
import { iterationsCourtes_2_6_0 } from '../../src/core/methods/library/iterations-courtes-2.6.0';
import { sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { tousLesProjets } from './helpers/projets-filtre';
import { api, setupFree } from './helpers/t6-colonnes';
import { vuePortefeuille } from './helpers/vues-portefeuille';

type ItemLite = { id: string; ref: string; rev: number };

test('objectif et gain, périodes interdites, fin prévue d’une version', async () => {
  test.setTimeout(300_000);
  const { app, page, projectId: portail } = await setupFree(sandbox(), 'Portail', 0, false, /Méthode simple/, 'action');
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const make = (projectId: string, typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const walk = async (i: ItemLite, ...states: string[]) => {
    for (const to of states) await api(page, 'items.transition', { id: i.id, rev: (await api<ItemLite>(page, 'items.get', { id: i.id })).rev, to });
  };
  const iso = (delta: number) => {
    const d = new Date();
    d.setDate(d.getDate() + delta);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  await api(page, 'methods.importDefinition', { definition: iterationsCourtes_2_6_0 });
  const { id: site } = await api<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', methodKey: 'pret.iterations_courtes' });
  const mep = await make(portail, 'mise_en_production', 'Ouverture du portail', { debut: iso(40) });
  const v1 = await make(site, 'version_produit', 'Version 1', { date_livraison: iso(40) });
  const s1 = await make(site, 'sprint', 'Sprint 1', { debut: iso(-15), fin: iso(-2), objectif_sprint: 'Ouvrir un compte', bilan: 'Bien reçu' });
  const fait = await make(site, 'histoire', 'Page d’accueil', { criteres_acceptation: 'Vérifiée', estimation: 8, sprint: s1.id, version: v1.id });
  await walk(fait, 'prete', 'en_cours', 'terminee');
  await walk(s1, 'en_cours', 'termine');
  await make(site, 'histoire', 'Créer un compte', { criteres_acceptation: 'Vérifié', estimation: 5, version: v1.id });

  // Objectif.
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Programmes et objectifs');
  await page.getByRole('button', { name: 'Nouvel objectif' }).click();
  const form = page.getByRole('dialog', { name: 'Nouvel objectif' });
  await form.locator('#gl-title').fill('Démarches en ligne');
  await form.getByLabel('Par l’avancement de ses projets').check();
  await expect(form.getByRole('button', { name: 'Créer l’objectif' })).toBeDisabled();
  await form.getByLabel('Nouveau site').check();
  await form.getByLabel('Gain prévu').fill('40000');
  await shot(page, 'd1060-objectif-reglage');
  await form.getByRole('button', { name: 'Créer l’objectif' }).click();
  const line = page.locator('[data-objectif="Démarches en ligne"]');
  await expect(line).toContainText(/\d+ % sur 100 %/);
  await line.getByRole('button', { name: 'Démarches en ligne' }).click();
  const goal = page.getByRole('dialog', { name: 'Démarches en ligne' });
  await expect(goal.locator('.goal-measure')).toHaveCount(0);
  await goal.getByRole('button', { name: 'Noter un gain' }).click();
  await goal.getByLabel('Gain obtenu (€)').fill('12000');
  await goal.getByLabel('Remarque sur le gain').fill('Courrier évité');
  await goal.getByRole('button', { name: 'Enregistrer le gain' }).click();
  await expect(goal.locator('.goal-gain-now')).toHaveText(/12\s000\s€ obtenus sur 40\s000\s€ prévus/);
  await shot(page, 'd1061-gain');
  await goal.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(line).toContainText('obtenus sur');

  // Mises en production.
  await vuePortefeuille(page, 'Mises en production');
  await expect(page.locator('[data-portfolio="mises-en-production"]')).toHaveText('2 mises en production à venir, dont 2 à regarder.');
  await page.getByRole('button', { name: 'Nouvelle période' }).click();
  const periode = page.getByRole('dialog', { name: 'Nouvelle période interdite' });
  await periode.getByLabel('Nom').fill('Clôture des comptes');
  await periode.getByLabel('Premier jour').fill(iso(35));
  await periode.getByLabel('Dernier jour').fill(iso(45));
  await periode.getByLabel('Raison').fill('Paie de fin de mois');
  await shot(page, 'd1062-periode');
  await periode.getByRole('button', { name: 'Créer la période' }).click();
  const row = page.locator(`[data-mise-en-production="${mep.ref}"]`);
  await expect(row).toContainText('Pendant « Clôture des comptes »');
  await expect(row).toContainText('Le même jour que');
  await shot(page, 'd1063-mises-en-production');
  await lisibleClairEtSombre(page, 'Mises en production');
  await vuePortefeuille(page, 'Feuille de route');
  await expect(page.locator('[data-roadmap-row="Portail"] [data-roadmap-freeze="Clôture des comptes"]')).toBeVisible();
  await expect(page.locator('[data-roadmap-row="Portail"] .sr-only').last()).toContainText('Aucune mise en production du');
  await shot(page, 'd1062-feuille-de-route');
  await vuePortefeuille(page, 'Mises en production');
  await row.getByRole('button', { name: 'Ouverture du portail' }).click();
  await expect(page.getByTestId('item-release-alerts')).toContainText('Période interdite : « Clôture des comptes »');
  await shot(page, 'd1064-fiche');
  await page.keyboard.press('Escape');

  // Versions.
  await rubrique(page, 'Projets');
  await tousLesProjets(page);
  await page.locator('.project-card', { hasText: 'Nouveau site' }).click();
  await ongletProjet(page, 'Suivi des sprints', { exact: true });
  const versions = page.locator('[data-agile="versions"]');
  await expect(versions.locator(`tr[data-version="${v1.ref}"] [data-total="fin-prevue"]`)).toHaveText(/^\d{2}\/\d{2}\/\d{4}$/);
  await expect(versions.locator('[data-agile="vitesse"]')).toContainText('par personne et par jour de travail, d’après le dernier sprint terminé');
  await versions.getByRole('button', { name: 'Comment c’est calculé' }).click();
  await versions.scrollIntoViewIfNeeded();
  await shot(page, 'd1065-versions');
  await lisibleClairEtSombre(page, 'Fin prévue des versions');
  expect(erreurs).toEqual([]);
  await app.close();
});

test('D-1170 : un projet cité que l’écran ne montre pas se dit, et se retire', async () => {
  test.setTimeout(180_000);
  const { app, page, projectId: portail } = await setupFree(sandbox(), 'Portail', 0, false, /Méthode simple/, 'action');
  const { id: parti } = await api<{ id: string }>(page, 'projects.create', { name: 'Ancien site', methodKey: 'builtin.simple' });
  const projectIds = [portail, parti];
  await api(page, 'portfolio.saveGoal', { programId: null, title: 'Délai de réponse', owner: '', kind: 'number', source: 'projects', unit: '%', start: 0, target: 100, startsOn: null, dueOn: null, projectIds });
  await api(page, 'portfolio.saveFreeze', { title: 'Inventaire', reason: '', startsOn: '2031-04-01', endsOn: '2031-04-10', projectIds });
  await api(page, 'projects.delete', { id: parti, rev: (await api<{ project: { rev: number } }>(page, 'projects.get', { id: parti })).project.rev });
  await rubrique(page, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Programmes et objectifs');
  await page.locator('[data-objectif="Délai de réponse"]').getByRole('button', { name: 'Délai de réponse' }).click();
  await expect(page.getByRole('dialog', { name: 'Délai de réponse' })).toContainText('L’avancement ne compte pas le projet absent.');
  await shot(page, 'd1170-objectif');
  await page.getByRole('dialog', { name: 'Délai de réponse' }).getByRole('button', { name: 'Modifier' }).click();
  const objectif = page.getByRole('dialog', { name: 'Modifier l’objectif' });
  await expect(objectif).toContainText('Aussi choisi, et gardé : 1 projet absent de cet ordinateur ou dans la corbeille.');
  await objectif.getByRole('button', { name: 'Le retirer' }).scrollIntoViewIfNeeded();
  await shot(page, 'd1170-objectif-reglage');
  await objectif.getByRole('button', { name: 'Le retirer' }).click();
  await objectif.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(objectif).toHaveCount(0);
  const goals = await api<{ projectIds: string[] }[]>(page, 'portfolio.goals', undefined);
  expect(goals.map((g) => g.projectIds)).toEqual([[portail]]);
  await page.keyboard.press('Escape');
  await vuePortefeuille(page, 'Mises en production');
  await expect(page.getByText('Portail et 1 autre projet')).toBeVisible();
  await page.getByRole('button', { name: /^Modifier.*Inventaire/ }).click();
  const periode = page.getByRole('dialog', { name: 'Modifier la période' });
  await periode.getByRole('button', { name: 'Le retirer' }).click();
  await shot(page, 'd1170-periode');
  await periode.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(periode).toHaveCount(0);
  await expect(page.getByText('Portail et 1 autre projet')).toHaveCount(0);
  await app.close();
});
