/**
 * D-717, D-718 — placer dans une page une liste et un graphique du projet, dans l'application assemblée : réglés avec un aperçu, enregistrés
 * dans le fichier Word, montrés avec les données du moment quand le projet change, puis remis dans le fichier d'un clic.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ajouterDocument } from './helpers/documents';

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

test('une liste et un graphique du projet restent à jour dans une page', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace seul');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace seul'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar')).toBeVisible();
  const { id: projectId } = await api<{ id: string }>(page, 'projects.create', { name: 'Nouveau site', code: 'SIT', methodKey: 'builtin.simple' });
  const task = (title: string, extra = {}) => api<{ id: string }>(page, 'items.create', { projectId, typeKey: 'action', title, ...extra });
  for (const t of ['Choisir l’hébergeur', 'Écrire les textes', 'Prendre les photos']) await task(t);
  await page.reload();
  await page.getByRole('link', { name: /Nouveau site/ }).or(page.getByRole('button', { name: /Nouveau site/ })).first().click();
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await ajouterDocument(page, 'Écrire une page');
  const create = page.getByRole('dialog', { name: 'Écrire une page' });
  await create.getByLabel('Titre de la page').fill('Point du projet');
  await create.getByRole('button', { name: 'Créer la page' }).click();
  const editor = page.getByTestId('native-editor');
  await expect(page.getByTestId('page-input')).toBeFocused();

  // La liste, depuis le menu « / », au clavier.
  await page.keyboard.type('Où en sommes-nous ?');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/liste du projet');
  await expect(page.locator('.page-slash [aria-selected="true"]')).toContainText('Liste du projet');
  await page.keyboard.press('Enter');
  const list = page.getByRole('dialog', { name: 'Placer une liste du projet' });
  await expect(list.getByRole('group', { name: 'Aperçu' })).toContainText('Prendre les photos');
  await list.getByLabel('Titre', { exact: true }).last().fill('Tâches ouvertes');
  await expect(list.getByRole('group', { name: 'Aperçu' })).toContainText('Tâches ouvertes');
  await shot(page, 'd717-reglages');
  await list.getByTestId('live-list-save').click();
  await expect(list).toBeHidden();
  const inPage = editor.locator('.live-block');
  await expect(inPage).toHaveCount(1);
  await expect(inPage.getByRole('cell', { name: 'Prendre les photos' })).toBeVisible();

  // Le graphique, depuis « Insérer ».
  await editor.getByRole('button', { name: 'Insérer' }).click();
  await page.getByRole('menuitem', { name: /Graphique du projet/ }).click();
  const chart = page.getByRole('dialog', { name: 'Placer un graphique du projet' });
  await expect(chart).toBeVisible();
  await shot(page, 'd718-reglages');
  await chart.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(inPage).toHaveCount(2);
  // Chacun est à la place du curseur, sous le texte écrit avant lui.
  const order = editor.locator('.page-input > [data-page-block]');
  await expect(order.nth(1)).toHaveText('Où en sommes-nous ?');
  await expect(order.nth(2)).toContainText('Tâches ouvertes');
  await expect(order.nth(3)).toContainText('Éléments par statut');
  await shot(page, 'd717-ecriture');
  await editor.getByTestId('native-save').click();
  await expect(editor).toHaveAttribute('data-native-mode', 'read');
  const read = editor.getByTestId('native-read');
  await expect(read.locator('.live-block')).toHaveCount(2);
  await expect(editor.getByTestId('live-stale')).toHaveCount(0);
  await shot(page, 'd717-lecture');

  // Le projet change : la page le montre aussitôt, le fichier attend qu'on le lui dise.
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'dark')`);
  await task('Annoncer l’ouverture');
  await expect(read.getByRole('cell', { name: 'Annoncer l’ouverture' })).toBeVisible();
  await expect(editor.getByTestId('live-stale')).toBeVisible();
  await shot(page, 'd717-perime-sombre');
  await page.evaluate(`document.documentElement.setAttribute('data-theme', 'light')`);
  await editor.getByTestId('live-refresh').click();
  await expect(editor.getByTestId('live-stale')).toHaveCount(0);

  const documentId = (await api<{ item: { id: string } }[]>(page, 'documents.list', { projectId }))[0]!.item.id;
  const doc = await api<{ version: number; blocks: { kind: string; data?: { body: { kind: string; rows?: string[][] } } }[] }>(page, 'documents.readNative', { documentId });
  expect(doc.version).toBe(3);
  const lives = doc.blocks.filter((b) => b.kind === 'live');
  expect(lives.map((b) => b.data!.body.kind)).toEqual(['table', 'chart']);
  expect(lives[0]!.data!.body.rows!.flat()).toContain('Annoncer l’ouverture');
  mkdirSync(join(s.root, 'dehors'));
  await api(page, 'documents.exportNative', { documentId, format: 'docx', targetPath: join(s.root, 'dehors', 'point.docx') });

  // Déjà placée, elle se règle de nouveau.
  await editor.getByTestId('native-start').click();
  await editor.getByRole('button', { name: 'Régler : Tâches ouvertes' }).click();
  const again = page.getByRole('dialog', { name: 'Régler la liste' });
  await again.getByLabel('Seulement les lignes qui contiennent').fill('photos');
  await again.getByTestId('live-list-save').click();
  await expect(inPage.first().locator('tbody tr')).toHaveCount(1);
  expect(errors).toEqual([]);
  await app.close();
});
