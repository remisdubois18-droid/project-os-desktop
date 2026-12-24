/**
 * D-597, dans l'application assemblée : régler le départ d'une vue dans le Studio, puis voir dans un projet la liste et le tableau
 * s'ouvrir ainsi, tout montrer, ajouter depuis la vue, et retrouver ses propres choix.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

type Draft = { key: string; version: string; rev: number; definition: MethodDefinition };

test('D-597 : départ des vues', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Vues');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Vues'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Vues');

  // Une méthode courte : des demandes, une liste et un tableau.
  const draft = await api<Draft>(page, 'methods.createDraft', { name: 'Suivi des demandes', key: 'local.demandes', version: '1.0.0' });
  const definition: MethodDefinition = {
    ...draft.definition,
    workflows: [{ key: 'suivi', label: 'Suivi', initial: 'ouverte', states: [{ key: 'ouverte', label: 'Ouverte', category: 'todo' }, { key: 'close', label: 'Close', category: 'done' }] }],
    objectTypes: [
      {
        key: 'demande', label: 'Demande', pluralLabel: 'Demandes', refPrefix: 'D', traits: ['action'], workflow: 'suivi',
        fields: [
          { key: 'urgence', label: 'Urgence', type: 'enum', options: [{ key: 'forte', label: 'Forte' }, { key: 'faible', label: 'Faible' }] },
          { key: 'equipe', label: 'Équipe', type: 'enum', options: [{ key: 'nord', label: 'Nord' }, { key: 'sud', label: 'Sud' }] },
        ],
      },
    ],
    views: [
      { key: 'liste', label: 'Demandes urgentes', kind: 'list', typeKeys: ['demande'], columns: ['ref', 'title', 'urgence', 'equipe', 'state'] },
      { key: 'tableau', label: 'Tableau', kind: 'kanban', typeKeys: ['demande'] },
    ],
  };
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });

  // Réglage dans le Studio.
  await rubrique(page, 'Projets');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: /Suivi des demandes/ }).first().click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: /^Vues/ }).click();
  const reglages = page.getByRole('group', { name: 'À l’ouverture de la vue Demandes urgentes' });
  await reglages.getByLabel('Trier par').selectOption({ label: 'Titre' });
  await reglages.getByLabel('Ordre').selectOption({ label: 'Décroissant' });
  await reglages.getByLabel('Regrouper par').selectOption({ label: 'Équipe' });
  await reglages.getByLabel('Montrer seulement certains éléments').check();
  await reglages.getByLabel('Opérateur de la condition 1').selectOption('eq');
  await reglages.getByLabel('Valeur de la condition 1').selectOption({ label: 'Forte' });
  await shot(page, 'd597-01-studio');
  await page.getByRole('navigation', { name: 'Vues de la méthode' }).getByRole('button', { name: /Tableau/ }).click();
  await page.getByLabel('Lignes du tableau').selectOption({ label: 'Équipe' });
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByRole('button', { name: 'Publier…' })).toBeVisible();
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Accueil', methodKey: draft.key });
  for (const [title, urgence, equipe] of [['Alarme', 'forte', 'nord'], ['Badge', 'faible', 'nord'], ['Clé', 'forte', 'sud'], ['Digicode', 'forte', 'nord']]) {
    await api(page, 'items.create', { projectId: project.id, typeKey: 'demande', title, fields: { urgence, equipe } });
  }

  // Liste : condition dite, groupes, tri.
  await ouvrirProjet(page, 'Accueil');
  await ongletProjet(page, 'Demandes urgentes');
  const liste = page.locator('.view-list');
  const titres = liste.locator('tr[data-item-ref] td button.link-button');
  await expect(titres).toHaveText(['Digicode', 'Alarme', 'Clé']);
  const condition = page.getByTestId('view-condition');
  await expect(condition).toContainText('Cette vue montre seulement : Urgence est égal à « Forte ». 1 élément caché.');
  await shot(page, 'd597-02-liste');

  // Ajouté depuis la vue : il y reste.
  await page.getByRole('button', { name: /Demande$/ }).first().click();
  await page.getByRole('dialog').getByLabel(/^Titre/).fill('Éclairage');
  await page.getByRole('dialog').getByRole('button', { name: /^Créer/ }).first().click();
  await expect(titres.filter({ hasText: 'Éclairage' })).toBeVisible();

  // Tout montrer, puis revenir à la condition.
  await condition.getByRole('button', { name: 'Tout montrer' }).click();
  await expect(titres.filter({ hasText: 'Badge' })).toBeVisible();
  await condition.getByRole('button', { name: 'Appliquer la condition de la vue' }).click();
  await expect(titres.filter({ hasText: 'Badge' })).toHaveCount(0);

  // Tableau : lignes de départ, puis le choix de la personne.
  await ongletProjet(page, 'Tableau', { exact: true });
  await expect(page.getByTestId('kanban-display-open')).toContainText('Équipe');
  await shot(page, 'd597-03-tableau');
  await page.getByTestId('kanban-display-open').click();
  await page.getByTestId('kanban-display-lanes').selectOption({ label: 'Aucune' });
  await expect(page.getByTestId('kanban-display-open')).not.toContainText('Équipe');
  await page.getByTestId('kanban-display-reset').click();
  await expect(page.getByTestId('kanban-display-lanes')).toHaveValue('field:equipe');
  await app.close();
});
