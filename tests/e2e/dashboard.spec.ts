/**
 * UC-08, écart EC-13 dans l'application assemblée : le Studio compose le tableau de bord d'une méthode (encart retiré,
 * liste d'une vue filtrée par catégorie d'état, ordre) ; après publication, le tableau de bord d'un projet suit cette
 * composition, la liste renvoie vers sa vue, et la composition est conservée après relance.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ajouterEncart, encart, gesteEncart } from './helpers/encarts';
import { ongletProjet, rubriqueProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

test('tableau de bord composé : Studio, publication, projet, lien vers la vue, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Tableaux');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Tableaux'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const dialog = page.getByRole('dialog');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

  // Studio : copie de la méthode simple, tableau de bord composé.
  await rubrique(nav, 'Méthodes');
  await page.getByRole('button', { name: 'Copier « Méthode simple » v1.3.0' }).click();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Tableau de bord' }).click();
  await expect(page.getByText(/Par défaut : Blocages, En retard, À venir, Décisions attendues, Prochaine réunion, Prochain jalon, Prochaine action, Avancement/)).toBeVisible(); // UX-N06 (C5, D-392), ERG-11
  await page.getByRole('button', { name: 'Composer le tableau de bord' }).click();
  const grille = page.getByRole('group', { name: 'Encarts du tableau de bord' });
  // Défaut : onze encarts du logiciel, « Documents à examiner » (NOUVEAU-C-9) et « Météo du projet » (BAO-7, D-259),
  // possibles pour toute méthode.
  await expect(grille.locator('[data-block]')).toHaveCount(13);
  await expect(grille.locator('[data-block="module:documents"]')).toHaveCount(1);
  await expect(grille.locator('[data-block="module:reports"]')).toHaveCount(1);
  await gesteEncart(page, 'Dernières modifications', 'Retirer');
  await ajouterEncart(page, 'Liste de la vue « Actions »');
  await expect(grille.locator('[data-block]')).toHaveCount(13);
  await gesteEncart(page, 'Actions', 'Régler…');
  const reglage = page.getByRole('dialog', { name: /^Régler « / });
  await reglage.getByLabel('Titre de l’encart').fill('Actions en cours');
  await reglage.getByRole('group', { name: 'Statuts retenus dans l’encart Actions en cours' }).getByLabel('En cours').check();
  // Nombre d'éléments hors limites : signalé, la valeur retenue ne change pas en silence (NOUVEAU-C-13).
  await reglage.getByLabel('Éléments listés (au plus)').fill('25');
  await expect(reglage.getByRole('alert')).toContainText('la valeur retenue reste 6');
  await reglage.getByLabel('Éléments listés (au plus)').fill('6');
  await expect(reglage.getByRole('alert')).toHaveCount(0);
  await reglage.getByRole('button', { name: 'Terminer' }).click();
  // Treize encarts : l'encart ajouté, dernier, avance de douze places au clavier ; il garde le curseur.
  await page.getByRole('button', { name: 'Déplacer « Actions en cours »' }).focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp');
  await expect(grille.locator('[data-block]').first()).toHaveAttribute('data-block', 'view:actions#1');
  // Un graphique, dessiné sur des lignes d'exemple, puis élargi au clavier (D-701).
  await ajouterEncart(page, 'Graphique : Éléments par statut');
  await expect(encart(page, 'Éléments par statut').locator('[data-cadre="g1"]')).toBeVisible();
  await page.getByRole('button', { name: 'Étirer « Éléments par statut »' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(encart(page, 'Éléments par statut')).toHaveAttribute('data-size', '7');
  // D-363 : encart d'une vue reprise par l'écran « Réunions » (son lien ouvre cet écran, sur l'onglet de la vue).
  await ajouterEncart(page, 'Liste de la vue « Registre des réunions »');
  await expect(grille.locator('[data-block="view:reunions#1"]')).toHaveCount(1);
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.evaluate(`document.querySelector('.blocks').scrollIntoView()`);
  await shot(page, 'ec13-01-studio');
  await lisibleClairEtSombre(page, 'tableau de bord d’une méthode');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(page.getByRole('heading', { name: /Méthode simple \(copie\) v1\.0\.0/ })).toBeVisible();
  // Fiche de la version publiée : composition lisible.
  await expect(page.locator('ol[data-dashboard="composed"] > li').first()).toContainText('Actions en cours — liste de la vue « Actions », en cours, 6 au plus');

  // Projet sur la copie : trois actions, une seule « en cours ».
  await rubrique(nav, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple \(copie\)/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet piloté');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.locator('[data-dashboard="composed"]')).toBeVisible();
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projectId = projects.find((p) => p.name === 'Projet piloté')!.id;
  const started = await api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title: 'Rédiger le plan' });
  await api(page, 'items.transition', { id: started.id, rev: started.rev, to: 'en_cours' });
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Planifier la revue' });
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Informer l’équipe' });

  const cards = page.locator('[data-dashboard="composed"] .cockpit-card');
  const first = cards.first();
  await expect(first.getByRole('heading')).toHaveText('Actions en cours1');
  await expect(first.locator('.cockpit-entry')).toHaveCount(1);
  await expect(first.locator('.cockpit-entry')).toContainText('Rédiger le plan');
  await expect(page.locator('[data-cockpit="activite"]')).toHaveCount(0);
  await expect(page.locator('[data-cockpit="retards"]')).toBeVisible();
  await expect(page.locator('[data-block="chart:g1"]')).toHaveAttribute('data-size', '7');
  await expect(page.locator('[data-block="chart:g1"]').getByRole('button', { name: 'Voir les lignes : Éléments par statut' })).toBeVisible();
  await shot(page, 'ec13-02-projet');
  await first.getByRole('button', { name: 'Ouvrir la vue « Actions »' }).click();
  await expect(rubriqueProjet(page, 'Actions', { exact: true })).toHaveAttribute('aria-current', 'page');
  await ongletProjet(page, 'Tableau de bord', { exact: true });
  await page.getByRole('button', { name: 'Ouvrir la vue « Registre des réunions »' }).click();
  await expect(rubriqueProjet(page, 'Réunions', { exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-register-tabs="meetings"]').getByRole('tab', { name: 'Registre des réunions' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('[data-project-panel] .view-list[data-view="reunions"]')).toBeVisible();

  // Relance : même composition.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet piloté');
  await expect(page.locator('[data-dashboard="composed"] .cockpit-card').first().getByRole('heading')).toHaveText('Actions en cours1');
  await app.close();
});
