/** D-611, dans l'application assemblée : créer un total dans le Studio, le mettre en colonne, puis le lire dans la liste et la fiche. */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { methodeTotaux } from '../fixtures/totaux';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';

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

test('D-611 : totaux sur les éléments liés', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Totaux');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Totaux'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Totaux');

  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { name: 'Suivi des lots', key: 'local.lots', version: '1.0.0' });
  const { workflows, objectTypes } = methodeTotaux();
  const definition: MethodDefinition = {
    ...draft.definition,
    workflows,
    objectTypes: objectTypes.map(({ rollups: _r, ...t }) => t),
    views: [{ key: 'lots', label: 'Tous les lots', kind: 'list', typeKeys: ['lot'], columns: ['ref', 'title'] }, { key: 'tableau', label: 'Tableau', kind: 'kanban', typeKeys: ['lot'] }],
  };
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition });

  // Studio : un total avec sa condition.
  await rubrique(page, 'Projets');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: /Suivi des lots/ }).first().click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: /^Types/ }).click();
  await page.getByRole('tab', { name: 'Totaux', exact: true }).click();
  await page.getByLabel('Nom du nouveau total').fill('Reste à payer');
  await page.getByRole('button', { name: 'Ajouter le total' }).click();
  const total = page.getByRole('group', { name: 'Total Reste à payer' });
  // Le type qui désigne un lot est proposé d'office, par ce champ.
  await expect(total.getByLabel('Éléments comptés')).toHaveValue('action');
  await expect(total.getByLabel('Reliés par')).toHaveValue('ref:lot');
  await total.getByLabel('Calcul').selectOption({ label: 'Somme' });
  await expect(total.getByLabel('Champ à lire')).toHaveValue('cout');
  await total.getByLabel('Compter seulement certains éléments').check();
  await total.getByLabel('Champ de la condition 1').selectOption('state');
  await total.getByLabel('Opérateur de la condition 1').selectOption('neq');
  await total.getByLabel('Valeur de la condition 1').selectOption({ label: 'Clos' });
  await shot(page, 'd611-01-studio');
  await page.getByRole('tab', { name: /^Vues/ }).click();
  await page.getByLabel(/^Colonne à ajouter à la vue/).selectOption({ label: 'Reste à payer (total)' });
  await page.getByRole('group', { name: /^Colonnes de la vue/ }).getByRole('button', { name: 'Ajouter', exact: false }).click();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByRole('button', { name: 'Publier…' })).toBeVisible();
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });

  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: draft.key });
  const create = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey, title, fields });
  const lot = await create('lot', 'Peinture');
  await create('lot', 'Toiture');
  await create('action', 'Murs', { lot: lot.id, cout: 1000 });
  const sols = await create('action', 'Sols', { lot: lot.id, cout: 250.5 });

  // Liste, puis fiche ; un changement de statut met les deux à jour.
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Tous les lots');
  const cellule = page.locator('[data-module-column="rollup.reste_a_payer"]');
  await expect(cellule).toHaveText([/1\s250,50\s€/]);
  await page.locator('.view-list').getByRole('button', { name: 'Peinture' }).click();
  const fiche = page.getByTestId('item-rollups');
  await expect(fiche).toContainText(/Reste à payer\s*1\s250,50\s€/);
  await shot(page, 'd611-02-fiche');
  await api(page, 'items.transition', { id: sols.id, rev: sols.rev, to: 'clos' });
  await expect(fiche).toContainText(/1\s000,00\s€/);
  await expect(cellule).toHaveText([/1\s000,00\s€/]);
  await expect(fiche).toContainText('Comptés : A-1.');
  await page.getByRole('dialog').getByRole('button', { name: 'Fermer', exact: true }).last().click();

  // Kanban : rien d'office ; choisi dans « Affichage », le total paraît avec son nom.
  await ongletProjet(page, 'Tableau', { exact: true });
  const carte = page.locator('.kanban-card').filter({ hasText: 'Peinture' });
  await expect(carte).toBeVisible();
  await expect(carte).not.toContainText('€');
  await page.getByTestId('kanban-display-open').click();
  await page.locator('.kanban-form-more').first().evaluate((d) => d.setAttribute('open', ''));
  await page.locator('[data-extra-field="rollup.reste_a_payer"]').check();
  await page.keyboard.press('Escape');
  await expect(carte.getByTestId('kanban-card-fields')).toContainText(/Reste à payer\s*1\s000,00\s€/);
  await shot(page, 'd611-03-carte');
  await app.close();
});
