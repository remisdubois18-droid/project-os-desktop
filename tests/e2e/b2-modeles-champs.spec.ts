/**
 * B2-MODELES-CHAMPS — parcours réels dans l'application assemblée (UC-23, UC-24, UC-25).
 * Étape 1 : le formulaire des champs du document à la génération. Étape 5 : le fichier d'un modèle.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { CHAMPS_BINDINGS, champsMethod, NOTE_METHOD_KEY } from '../fixtures/modeles-champs/method';
import { writeChampsDocx } from '../fixtures/modeles-champs/docx';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ajouterDocument } from './helpers/documents';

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
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace champs');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace champs'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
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

  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await ajouterDocument(page, 'Générer un document');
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
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace fichiers');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace fichiers'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace fichiers');
  await api(page, 'methods.importDefinition', { definition: champsMethod() });
  const source = writeChampsDocx(join(s.root, 'Note champs.docx'));
  const tpl = await api<{ versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: source, name: 'Note à corriger', description: 'Ma note', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: CHAMPS_BINDINGS });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Modèles de documents');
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

async function newSpace(name: string) {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill(name);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, name));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(name);
  return { s, app, page };
}

test('les champs et leur contrôle : panneau, lien vers Méthodes, garde de sortie, version nommée', async () => {
  const { s, page } = await newSpace('Espace champs 2');
  await api(page, 'methods.importDefinition', { definition: champsMethod() });
  const make = async (name: string, publish: boolean) => {
    const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', {
      sourcePath: writeChampsDocx(join(s.root, `${name}.docx`)),
      name,
      methodKey: NOTE_METHOD_KEY,
      typeKey: 'note',
    });
    await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: CHAMPS_BINDINGS });
    if (publish) await api(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });
    return tpl;
  };
  await make('Modèle publié', true);
  await make('Modèle brouillon', false);

  // La méthode évolue : « Échéance » devient obligatoire dans une nouvelle version publiée par l'API.
  const draft = await api<{ definition: ReturnType<typeof champsMethod> }>(page, 'methods.createDraft', { from: { key: NOTE_METHOD_KEY, version: '1.0.0' } });
  const def = structuredClone(draft.definition);
  def.objectTypes.find((t) => t.key === 'note')!.fields.find((f) => f.key === 'echeance')!.required = true;
  await api(page, 'methods.updateDraft', { key: NOTE_METHOD_KEY, version: '1.1.0', definition: def });
  await api(page, 'methods.publish', { key: NOTE_METHOD_KEY, version: '1.1.0' });

  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Modèles de documents');

  // Brouillon : la dernière version publiée de la méthode (1.1.0) — l'échéance y est obligatoire.
  await page.getByRole('button', { name: /Modèle brouillon/ }).first().click();
  const view = page.locator('.documents-template[data-template="Modèle brouillon"]');
  const panel = view.locator('[data-field-controls="shown"]');
  await expect(panel).toContainText('(version 1.1.0)');
  await expect(panel.locator('tr[data-field="echeance"]')).toContainText('Oui');
  await expect(panel.locator('tr[data-field="nature"]')).toContainText('Information, Décision');
  await expect(panel.locator('tr[data-field="montant"]')).toContainText('de 0 à 1000');
  await expect(panel).toContainText('Un projet resté sur une version plus ancienne de la méthode suit les réglages de sa propre version.');
  await expect(view.locator('[data-field-control="nature"]')).toContainText('Nature : Liste (un choix), obligatoire');
  await shot(page, 'b2-champs-panneau');

  // Modèle publié : la version validée à la publication (1.0.0) — l'échéance y reste facultative.
  await page.getByRole('button', { name: /Modèle publié/ }).first().click();
  const published = page.locator('.documents-template[data-template="Modèle publié"]');
  const panel2 = published.locator('[data-field-controls="shown"]');
  await expect(panel2).toContainText('(version 1.0.0)');
  await expect(panel2.locator('tr[data-field="echeance"]')).toContainText('Non');

  // Lien vers Méthodes : liens enregistrés, aucune confirmation ; liens modifiés non enregistrés, confirmation d'abord.
  await page.getByRole('button', { name: /Modèle brouillon/ }).first().click();
  const again = page.locator('.documents-template[data-template="Modèle brouillon"]');
  await again.getByLabel('Donnée pour « montant »').selectOption({ label: 'Projet — Nom' });
  await expect(again.getByText('Modifications non enregistrées')).toBeVisible();
  // W5-1 : la confirmation est la fenêtre de l'application ; une boîte du système ferait échouer l'essai.
  const natives: string[] = [];
  page.on('dialog', (d) => {
    natives.push(d.message());
    void d.dismiss();
  });
  const quitter = page.getByRole('dialog', { name: 'Quitter sans enregistrer ?' });
  await again.getByRole('button', { name: 'Régler ces champs dans Méthodes' }).click();
  await expect(quitter.getByRole('paragraph')).toHaveText('Des modifications ne sont pas enregistrées. Quitter sans les enregistrer ?');
  await quitter.getByRole('button', { name: 'Continuer la saisie' }).click();
  await expect(quitter).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toHaveCount(0);
  await again.getByRole('button', { name: 'Régler ces champs dans Méthodes' }).click();
  await quitter.getByRole('button', { name: 'Quitter sans enregistrer' }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  expect(natives, 'aucune boîte du système').toEqual([]);

  // Une fois les liens enregistrés, la sortie ne demande rien.
  await rubrique(nav, 'Modèles de documents');
  await page.getByRole('button', { name: /Modèle brouillon/ }).first().click();
  const saved = page.locator('.documents-template[data-template="Modèle brouillon"]');
  await saved.getByLabel('Donnée pour « montant »').selectOption({ label: 'Projet — Nom' });
  await saved.getByRole('button', { name: 'Enregistrer les liens' }).click();
  await expect(saved.getByText('Modifications non enregistrées')).toHaveCount(0);
  await saved.getByRole('button', { name: 'Régler ces champs dans Méthodes' }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  expect(natives, 'aucune boîte du système').toEqual([]);
  await expect(quitter).toHaveCount(0); // enregistrés : départ direct, sans fenêtre
});

test('relier automatiquement les champs de même nom : proposition visible, enregistrée au clic seulement, accents compris', async () => {
  const { s, page } = await newSpace('Espace liens');
  await api(page, 'methods.importDefinition', { definition: champsMethod() });
  const body = ['{{projet}}', '{{nature}}', '{{échéance}}', '{{ÉCHÉANCE}}', '{{redacteur}}', '{{reference}}', '{{日本語}}'].map((x) => `<w:p><w:r><w:t>${x}</w:t></w:r></w:p>`).join('') + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>';
  await api(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.root, 'Liens.docx'), body, 'x'), name: 'Modèle à relier', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Modèles de documents');
  await page.getByRole('button', { name: /Modèle à relier/ }).first().click();
  const view = page.locator('.documents-template[data-template="Modèle à relier"]');
  await expect(view.locator('.documents-slot')).toHaveCount(7);

  await view.getByRole('button', { name: 'Relier automatiquement les champs de même nom' }).click();
  const summary = view.locator('[data-auto-bind]');
  await expect(summary).toContainText('5 champs reliés.');
  await expect(summary).toContainText('À relier vous-même : projet.');
  await expect(summary).toContainText('Ces champs ne peuvent pas être reliés automatiquement : 日本語.');
  await expect(view.getByLabel('Donnée pour « nature »')).toHaveValue('doc.fields.nature');
  await expect(view.getByLabel('Donnée pour « échéance »', { exact: true })).toHaveValue('doc.fields.echeance');
  await expect(view.getByLabel('Donnée pour « ÉCHÉANCE »', { exact: true })).toHaveValue('doc.fields.echeance');
  await expect(view.getByLabel('Donnée pour « projet »')).toHaveValue('');
  await expect(view.getByText('Modifications non enregistrées')).toBeVisible();
  await shot(page, 'b2-relier-resume');

  // Rien n'est enregistré avant « Enregistrer » : l'API voit encore des correspondances vides.
  const stored = await api<{ versions: { bindings: unknown[] }[] }[]>(page, 'documents.listTemplates', {}).then(async (l) => api<{ versions: { bindings: unknown[] }[] }>(page, 'documents.getTemplate', { templateId: (l[0] as unknown as { id: string }).id }));
  expect(stored.versions[0]!.bindings).toEqual([]);

  // Un choix déjà fait n'est jamais écrasé : on change « nature » à la main, puis on relance.
  await view.getByLabel('Donnée pour « nature »').selectOption({ label: 'Projet — Nom' });
  await view.getByRole('button', { name: 'Relier automatiquement les champs de même nom' }).click();
  await expect(view.getByLabel('Donnée pour « nature »')).toHaveValue('project.name');
  await expect(summary).toContainText('déjà relié');
});
