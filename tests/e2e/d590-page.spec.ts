/**
 * D-590 — écrire une page de zéro dans l'application assemblée : menu « / », signes de début de ligne, listes, tableau, déplacement,
 * annulation, collage, enregistrement, relecture. Le fichier enregistré est un vrai document Word, avec de vrais titres et de vraies listes.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { nouveauProjet } from './helpers/espaces';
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

test('écrire une page, la mettre en forme, l’enregistrer et la relire', async () => {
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
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Portail/ })).toBeVisible();
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });

  await ajouterDocument(page, 'Écrire une page');
  const dialog = page.getByRole('dialog', { name: 'Écrire une page' });
  await dialog.getByLabel('Titre de la page').fill('Choix du portail');
  await shot(page, 'd590-nouvelle-page');
  await dialog.getByRole('button', { name: 'Créer la page' }).click();
  await expect(dialog).toBeHidden();

  // La page s'ouvre en écriture, curseur dans la page.
  const editor = page.getByTestId('native-editor');
  const input = page.getByTestId('page-input');
  await expect(input).toBeFocused();
  await expect(editor).toHaveAttribute('data-native-mode', 'edit');
  const keys = page.keyboard;
  await keys.type('# Contexte');
  await keys.press('Enter');
  await keys.type('Le portail actuel est ');
  await keys.press('Control+b');
  await keys.type('trop lent');
  await keys.press('Control+b');
  await keys.type('.');
  await keys.press('Enter');
  await keys.type('- Accès simple');
  await keys.press('Enter');
  await keys.type('Accès rapide');
  await keys.press('Tab');
  await keys.press('Enter');
  await keys.press('Enter');
  await keys.press('Enter');
  // Menu « / » : filtré, choisi au clavier.
  await keys.type('/titre 2');
  await expect(page.locator('.page-slash [aria-selected="true"]')).toContainText('Titre 2');
  await shot(page, 'd590-menu');
  await keys.press('Enter');
  await expect(page.locator('.page-slash')).toBeHidden();
  await keys.type('Comparaison');
  await keys.press('Enter');
  await keys.type('/tableau');
  await keys.press('Enter');
  const table = editor.locator('[data-native-table]');
  await table.getByLabel(/^Nom de la colonne 1 /).fill('Solution');
  await table.getByLabel(/^Solution — ligne 1 /).fill('Solution A');
  await table.getByLabel(/^Solution — ligne 1 /).press('Enter');
  await expect(table.getByLabel(/^Solution — ligne 2 /)).toBeFocused();
  await keys.type('Solution B');
  await shot(page, 'd590-tableau');
  await table.getByRole('button', { name: /^Supprimer la colonne Colonne 3/ }).click({ timeout: 4000 });
  await table.getByRole('button', { name: /^Ajouter une ligne/ }).click();
  await expect(table.locator('tbody tr')).toHaveCount(3);
  // Annuler vaut pour toute la page, tableau compris.
  await editor.getByRole('button', { name: 'Annuler la dernière modification' }).click();
  await expect(table.locator('tbody tr')).toHaveCount(2);

  // Ligne après le tableau : case à cocher, cochée d'un clic, puis montée au-dessus du tableau.
  await editor.locator('.page-input > :last-child').click();
  await keys.type('[] Prévenir l’équipe');
  const todo = editor.locator('.page-todo');
  await todo.click({ position: { x: 8, y: 10 } });
  await expect(editor.locator('.page-done')).toHaveText('Prévenir l’équipe');
  await editor.locator('.page-done').click({ position: { x: 80, y: 10 } });
  await keys.press('Alt+ArrowUp');
  await expect(editor.locator('.page-done + .page-widget-table')).toHaveCount(1);
  // Plan : un clic mène au titre.
  await editor.getByRole('navigation', { name: 'Plan du document' }).getByRole('button', { name: 'Comparaison' }).click();
  await shot(page, 'd590-ecriture');

  // Poignée : dupliquer le titre, puis glisser la copie en fin de page.
  await editor.locator('.page-h2').hover();
  await page.getByTestId('page-grip').click();
  await page.getByRole('menuitem', { name: 'Dupliquer' }).click();
  await expect(editor.locator('.page-h2')).toHaveCount(2);
  await editor.locator('.page-h2').nth(1).hover();
  const grip = (await page.getByTestId('page-grip').boundingBox())!;
  const last = (await editor.locator('.page-input > [data-page-block]').last().boundingBox())!;
  await page.mouse.move(grip.x + 8, grip.y + 8);
  await page.mouse.down();
  await page.mouse.move(grip.x + 8, last.y + last.height + 10, { steps: 6 });
  await expect(page.locator('.page-drop')).toBeVisible();
  await page.mouse.up();
  await expect(editor.locator('.page-input > [data-page-block]').last()).toHaveText('Comparaison');
  await expect(page.getByRole('menuitem')).toHaveCount(0);

  await editor.getByTestId('native-save').click();
  await expect(editor).toHaveAttribute('data-native-mode', 'read');
  const read = editor.getByTestId('native-read');
  await expect(read.locator('strong', { hasText: 'trop lent' })).toBeVisible();
  await expect(read.locator('.page-bullet')).toHaveCount(2);
  await shot(page, 'd590-lecture');

  const list = await api<{ item: { id: string } }[]>(page, 'documents.list', { projectId: (await api<{ id: string }[]>(page, 'projects.list', {}))[0]!.id });
  const doc = await api<{ version: number; blocks: Record<string, unknown>[] }>(page, 'documents.readNative', { documentId: list[0]!.item.id });
  expect(doc.version).toBe(2);
  expect(doc.blocks.map((b) => [b.kind, b.level ?? b.role ?? '', b.depth ?? 0, b.text ?? ''])).toEqual([
    ['title', '', 0, 'Choix du portail'],
    ['heading', 1, 0, 'Contexte'],
    ['text', '', 0, 'Le portail actuel est trop lent.'],
    ['text', 'bullet', 0, 'Accès simple'],
    ['text', 'bullet', 1, 'Accès rapide'],
    ['heading', 2, 0, 'Comparaison'],
    ['text', 'done', 0, 'Prévenir l’équipe'],
    ['table', '', 0, ''],
    ['heading', 2, 0, 'Comparaison'],
  ]);
  expect(errors).toEqual([]);
  await app.close();
});
