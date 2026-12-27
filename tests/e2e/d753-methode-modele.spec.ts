/**
 * D-753 — de la méthode vide au document produit, sans détour : une étape, un document attendu, son modèle créé et écrit depuis la
 * méthode encore en brouillon, le tout publié en une fois, puis un projet où le document se génère.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

const api = <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );

test('méthode neuve : son document attendu reçoit son modèle, et un projet le produit', async () => {
  const s = sandbox();
  const { page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace neuf');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace neuf'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace neuf');
  await api(page, 'methods.createDraft', { key: 'user.ma_methode', name: 'Ma méthode' });

  await rubrique(page, 'Méthodes');
  await page.locator('tr[data-method^="user.ma_methode@"]').getByRole('button', { name: /Modifier/ }).click();
  await page.getByRole('button', { name: 'Ajouter une étape', exact: true }).first().click();
  // Un document s'ajoute sans avoir d'abord créé une sorte d'élément dans les réglages.
  await page.getByRole('button', { name: 'Ajouter un document' }).first().click();
  await expect(page.getByTestId('deliverable-template-new').first()).toBeVisible();
  await page.getByTestId('deliverable-template-new').first().click();
  await page.getByRole('menuitem', { name: 'Document Word' }).click();

  // Le modèle s'écrit, puis on revient où l'on était.
  await expect(page.getByTestId('template-editor')).toBeVisible();
  await page.locator('.page-input p').last().click();
  await page.keyboard.type('Projet : ');
  await page.getByTestId('template-data').getByRole('button', { name: 'Placer : Projet — Nom' }).click();
  await page.keyboard.press('Control+s');
  await expect(page.locator('.template-editor-head')).toContainText('Tout est enregistré');
  await page.getByTestId('template-back').click();
  await expect(page.getByRole('button', { name: 'Publier…' })).toBeVisible();

  // Méthode et modèle se publient ensemble.
  await page.getByRole('button', { name: 'Publier…' }).click();
  const fenetre = page.getByRole('dialog');
  await expect(fenetre.getByTestId('publish-draft-templates').getByRole('checkbox')).toBeChecked();
  await shot(page, 'd753-publier-ensemble');
  await fenetre.getByRole('button', { name: /^Publier/ }).click();
  await expect(page.getByRole('heading', { name: 'Documents attendus et leurs modèles' })).toBeVisible();
  const [modele] = await api<{ id: string; name: string; publishedVersion: number | null }[]>(page, 'documents.listTemplates', {});
  expect(modele!.publishedVersion).toBe(1);

  // Depuis la méthode publiée, le modèle s'ouvre et ramène à la méthode.
  await shot(page, 'd753-methode-publiee');

  const [m] = (await api<{ key: string }[]>(page, 'methods.list', {})).filter((x) => x.key === 'user.ma_methode');
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Accueil des nouveaux', code: 'ACC', methodKey: m!.key });
  const fait = await api<{ document: { item: { id: string } } }>(page, 'documents.generate', { projectId: projet.id, templateId: modele!.id, title: 'Première fiche' });
  expect((await api<{ paragraphs: string[] }>(page, 'documents.previewFile', { documentId: fait.document.item.id })).paragraphs.join('\n')).toContain('Projet : Accueil des nouveaux');
});
