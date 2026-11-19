/**
 * BAO-22 (D-259) — onglet « Analyses » dans l'application assemblée. Étape 1a : créer une SWOT, la modifier, l'archiver et la
 * restaurer ; relancer l'application (les données restent) ; projet clos : lecture seule, sans bouton.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

const PROJECT = 'Projet analysé';

async function openAnalyses(page: Page): Promise<void> {
  await page.getByRole('tab', { name: 'Analyses', exact: true }).click();
  await page.locator('[data-analyses="racine"]').waitFor();
}

test('analyses : une SWOT créée, modifiée, archivée, restaurée, relue après relance ; projet clos en lecture seule', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Analyses');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Analyses'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill(PROJECT);
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.locator('[data-cockpit="retards"]').waitFor();

  await openAnalyses(page);
  await expect(page.locator('[data-analyses="vide"]')).toHaveText('Aucune analyse dans ce projet.');

  // Créer une SWOT, la remplir, l'enregistrer.
  await page.getByLabel('Nouvelle analyse').selectOption('swot');
  await page.getByRole('button', { name: 'Créer', exact: true }).click();
  const editor = page.locator('[data-analyses="editeur"]');
  await expect(editor).toHaveAttribute('data-kind', 'swot');
  await editor.getByLabel('Titre').fill('Diagnostic de départ');
  await editor.getByRole('button', { name: 'Ajouter une ligne à Forces' }).click();
  await editor.getByLabel('Forces, ligne 1').fill('Équipe motivée');
  await editor.getByRole('button', { name: 'Ajouter une ligne à Menaces' }).click();
  await editor.getByLabel('Menaces, ligne 1').fill('Retard du fournisseur');
  // Une ligne vide n'est pas gardée.
  await editor.getByRole('button', { name: 'Ajouter une ligne à Opportunités' }).click();
  await editor.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.locator('[data-analyses="liste"]')).toContainText('Diagnostic de départ');
  await page.locator('[data-analyses="liste"] button').first().click();
  await expect(editor.getByLabel('Forces, ligne 1')).toHaveValue('Équipe motivée');
  await expect(editor.getByLabel('Opportunités, ligne 1')).toHaveCount(0);
  await shot(page, 'bao22-01-swot');

  // Archiver : la liste ne la montre plus ; « Afficher les archivées » ; restaurer.
  await editor.getByRole('button', { name: 'Archiver' }).click();
  await expect(page.locator('[data-analyses="vide"]')).toBeVisible();
  await page.getByLabel('Afficher les archivées').check();
  await page.locator('[data-analyses="liste"] button').first().click();
  await expect(editor).toContainText('archivée');
  await expect(editor.getByLabel('Titre')).toHaveCount(0);
  await editor.getByRole('button', { name: 'Restaurer' }).click();
  await page.getByLabel('Afficher les archivées').uncheck();
  await expect(page.locator('[data-analyses="liste"]')).toContainText('Diagnostic de départ');

  // Relancer : les données restent.
  await app.close();
  ({ app, page } = await launch(s));
  await page.getByRole('button', { name: PROJECT }).first().click();
  await openAnalyses(page);
  await page.locator('[data-analyses="liste"] button').first().click();
  await expect(page.locator('[data-analyses="editeur"]').getByLabel('Forces, ligne 1')).toHaveValue('Équipe motivée');
  await expect(page.locator('[data-analyses="editeur"]').getByLabel('Menaces, ligne 1')).toHaveValue('Retard du fournisseur');

  // Projet clos : lecture seule, sans bouton ni champ ; le contenu reste lisible.
  const projects = await api<{ id: string; rev: number }[]>(page, 'projects.list', {});
  await api(page, 'projects.close', { id: projects[0]!.id, rev: projects[0]!.rev, kind: 'approved', comment: 'Terminé' });
  await expect(page.locator('[data-analyses="lecture-seule"]')).toBeVisible();
  await expect(page.locator('[data-analyses="nouvelle"]')).toHaveCount(0);
  await page.locator('[data-analyses="liste"] button').first().click();
  const readOnly = page.locator('[data-analyses="editeur"]');
  await expect(readOnly.locator('[data-swot="strengths"]')).toContainText('Équipe motivée');
  await expect(readOnly.locator('button, input')).toHaveCount(0);
  await shot(page, 'bao22-02-lecture-seule');
  await app.close();
});
