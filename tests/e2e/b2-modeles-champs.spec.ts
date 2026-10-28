/**
 * B2-MODELES-CHAMPS — parcours réels dans l'application assemblée (UC-23, UC-24, UC-25).
 * Étape 1 : le formulaire des champs du document à la génération. Étape 5 : le fichier d'un modèle.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { CHAMPS_BINDINGS, champsMethod, NOTE_METHOD_KEY, writeChampsDocx } from '../fixtures/modeles-champs/method';
import { launch, sandbox, shot } from './app';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('génération : un seul formulaire pour les champs du document, refus au clic, un seul document', async () => {
  const s = sandbox();
  const { page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace champs');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace champs'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace champs');

  await api(page, 'methods.importDefinition', { definition: champsMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY });
  const tpl = await api<{ versions: { id: string }[] }>(page, 'documents.importTemplate', {
    sourcePath: writeChampsDocx(join(s.root, 'Note champs.docx')),
    name: 'Note champs',
    methodKey: NOTE_METHOD_KEY,
    typeKey: 'note',
  });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: CHAMPS_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });

  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await page.getByRole('tab', { name: 'Documents', exact: true }).click();
  await page.getByRole('button', { name: 'Générer un document' }).click();
  const dialog = page.getByRole('dialog');

  // Le formulaire demande les champs obligatoires et ceux que le modèle utilise ; les autres sont repliés.
  await expect(dialog.getByLabel('Nature')).toBeVisible();
  await expect(dialog.getByLabel('Échéance')).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Oui' })).not.toBeChecked();
  await expect(dialog.getByRole('radio', { name: 'Non' })).not.toBeChecked();
  await expect(dialog.getByText('Autres informations (facultatif)')).toBeVisible();
  await expect(dialog.getByText('Montant doublé')).toHaveCount(0);
  await shot(page, 'b2-generer-formulaire');

  // Refus au clic : la fenêtre reste ouverte, chaque champ fautif le dit, le focus va au premier.
  await dialog.getByRole('button', { name: 'Générer' }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.form-field.has-error')).toHaveCount(2);
  await expect(dialog.getByText('Ce champ est obligatoire.')).toHaveCount(2);
  await expect(dialog.getByRole('alert').filter({ hasText: '2 champs sont à corriger : Nature, Confidentiel.' })).toBeVisible();
  await expect(dialog.getByLabel('Nature')).toBeFocused();
  await shot(page, 'b2-generer-refus');

  // « Non » est une réponse : elle est acceptée comme valeur.
  await dialog.getByLabel('Nature').selectOption({ label: 'Décision' });
  await dialog.getByRole('radio', { name: 'Non' }).check();
  await dialog.getByLabel('Échéance').fill('2026-12-01');
  await dialog.getByRole('button', { name: 'Générer' }).dblclick();
  await expect(dialog).toBeHidden();
  await shot(page, 'b2-generer-reussite');

  const items = await api<{ typeKey: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: project.id });
  const notes = items.filter((i) => i.typeKey === 'note');
  expect(notes).toHaveLength(1);
  expect(notes[0]!.fields).toMatchObject({ nature: 'decision', confidentiel: false, echeance: '2026-12-01' });
});

const stubOpenDialog = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
const stubSaveDialog = (app: ElectronApplication, path: string) =>
  app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);

test('le fichier d’un modèle : récupérer, renommer, remplacer le fichier d’un brouillon', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace fichiers');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace fichiers'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace fichiers');
  await api(page, 'methods.importDefinition', { definition: champsMethod() });
  const source = writeChampsDocx(join(s.root, 'Note champs.docx'));
  const tpl = await api<{ versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: source, name: 'Note à corriger', description: 'Ma note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: CHAMPS_BINDINGS });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Modèles de documents', exact: true }).click();
  await page.getByRole('button', { name: /Note à corriger/ }).first().click();
  const view = page.locator('.documents-template[data-template="Note à corriger"]');
  await expect(view).toBeVisible();
  await expect(view.getByText('Pour modifier ce fichier, récupérez-en une copie : l’enregistrer ici le rendrait inutilisable.')).toBeVisible();

  // Récupérer le fichier : copie exacte hors de l'espace.
  const recovered = join(s.root, 'Récupéré.docx');
  await stubSaveDialog(app, recovered);
  await view.getByRole('button', { name: 'Récupérer le fichier de la version 1' }).click();
  await expect.poll(() => existsSync(recovered)).toBe(true);
  expect(readFileSync(recovered)).toEqual(readFileSync(source));
  await shot(page, 'b2-fichier-versions');

  // Renommer.
  await view.getByRole('button', { name: 'Renommer…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom du modèle').fill('Note de cadrage');
  await shot(page, 'b2-fichier-renommer');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.documents-template[data-template="Note de cadrage"]')).toBeVisible();

  // Remplacer le fichier du brouillon : un fichier corrigé avec un nouvel emplacement ; les liens des champs conservés sont repris.
  const fixed = writeDocx(join(s.root, 'Corrigé.docx'), '<w:p><w:r><w:t>{{projet}} {{nature}} {{echeance}} {{ajout}}</w:t></w:r></w:p>', 'x');
  await stubOpenDialog(app, fixed);
  const after = page.locator('.documents-template[data-template="Note de cadrage"]');
  await after.getByRole('button', { name: 'Remplacer le fichier…' }).click();
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  await expect(dialog.locator('[data-replace-path]')).toHaveText(fixed);
  await shot(page, 'b2-fichier-remplacer');
  await dialog.getByRole('button', { name: 'Remplacer le fichier' }).click();
  await expect(dialog).toBeHidden();
  const list = await api<{ id: string; name: string; draftVersion: number | null }[]>(page, 'documents.listTemplates', {});
  expect(list).toHaveLength(1);
  expect(list[0]).toMatchObject({ name: 'Note de cadrage', draftVersion: 1 });
  const fresh = page.locator('.documents-template[data-template="Note de cadrage"]');
  await expect(fresh.getByLabel('Donnée pour « nature »')).toHaveValue('doc.fields.nature');
  await expect(fresh.getByLabel('Donnée pour « echeance »')).toHaveValue('doc.fields.echeance');
});
