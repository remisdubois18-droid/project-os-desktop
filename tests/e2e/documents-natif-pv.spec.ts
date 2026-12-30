/**
 * D-288, tranche Doc-A — parcours d'écran du chef de projet sur l'application construite : procès-verbal de recette de bout en bout
 * **sans programme tiers**. Onglet Recette → « Procès-verbal » de la campagne → document généré (V1) ; visa reçu inscrit sur V1 ;
 * page du document → « Modifier dans Project OS » : décision, date et signataires saisis par la personne (jamais préremplis : champs
 * vides à saisir), ligne de réserve ajoutée au tableau, paragraphe libre écrit dans l'éditeur riche ; pendant ce temps une autre
 * version 2 arrive (autre auteur, par l'API) → enregistrement refusé, brouillon gardé, version arrivée montrée, brouillon enregistré
 * comme version 3 ; commentaire sur la fiche ; V1 retrouvée et relue (décision « à compléter », visa toujours sur V1) ; exports DOCX
 * (copie à l'identique) et PDF (impression interne) à l'emplacement choisi. L'ouverture par l'éditeur du poste (`shell.openPath`)
 * est observée : jamais appelée. Aucune requête hors du poste. Dates fixes lointaines (2031).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { methodePV, PV_BINDINGS } from '../fixtures/bao14/methode';
import { editDocx, readPart } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { versionLue } from './helpers/magasin';
import { exporterVersionLue, gesteVersion } from './helpers/documents';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

/** Observe l'ouverture par l'éditeur du poste (aucune ne doit avoir lieu). */
async function observerOuverture(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { __opened: string[] };
    g.__opened = [];
    (shell as unknown as Record<string, unknown>).openPath = async (p: string) => {
      g.__opened.push(p);
      return '';
    };
  });
}
const ouvertures = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened);

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
type ItemLite = { id: string; ref: string };
type Block = { kind: string; label?: string };
type Version = { id: string; version: number; absolutePath: string; sha256: string; note: string | null };

test('PV de recette de bout en bout dans Project OS : générer, viser V1, compléter, version concurrente reprise, commenter, retrouver V1, exporter DOCX et PDF', async () => {
  test.setTimeout(420_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await observerOuverture(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Recette paie');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Recette paie'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette paie');

  // Préparation (API) : méthode avec recette, projet, modèle de PV publié, campagne avec une exécution et une réserve.
  await api(page, 'methods.importDefinition', { definition: methodePV('test.pv') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie agents', methodKey: 'test.pv' })).id;
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await api(page, 'documents.associateTemplate', { templateId: tpl.id, methodKey: 'test.pv', typeKey: 'document' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: PV_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite>(page, 'items.create', { projectId, typeKey, title, fields });
  const c1 = await mk('campagne', 'Recette paie', { debut: '2031-10-01', fin: '2031-10-31' });
  const t1 = await mk('cas_test', 'Calcul du net', { niveau: 'validation' });
  await mk('execution', 'Exécution du calcul du net', { cas_test: t1.id, campagne: c1.id });
  await mk('reserve', 'Bulletin de décembre à revoir', { campagne: c1.id });

  // 1. Onglet Recette → « Procès-verbal » de la campagne → V1.
  await ouvrirProjet(page, 'Paie agents');
  await ongletProjet(page, 'Recette', { exact: true });
  await page.locator(`tr[data-campaign="${c1.ref}"]`).getByRole('button', { name: `Procès-verbal de la campagne ${c1.ref} — Recette paie` }).click();
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  await gen.getByLabel('Titre du document').fill('PV recette paie');
  await gen.getByRole('button', { name: 'Générer', exact: true }).click();
  await expect(gen).toBeHidden();
  const list = await api<{ item: { id: string; ref: string } }[]>(page, 'documents.list', { projectId });
  const documentId = list[0]!.item.id;
  const ref = list[0]!.item.ref;

  // 2. Viser V1 : circuit ouvert sur la version 1, visa reçu inscrit avec sa source (fiche du document).
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.locator(`.documents-row[data-item-ref="${ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${ref}"]`);
  await docView.getByRole('button', { name: 'Fiche et statut' }).click();
  let sheet = page.getByRole('dialog');
  const visas = sheet.getByTestId('visa-panel');
  await visas.getByTestId('visa-open').click();
  const openForm = visas.getByTestId('visa-open-form');
  await openForm.getByLabel('Relecteur', { exact: true }).fill('Maître Durand');
  await openForm.getByTestId('visa-open-add').click();
  await openForm.getByTestId('visa-open-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Circuit de visa ouvert.');
  await visas.getByRole('button', { name: 'Inscrire le visa reçu : Maître Durand' }).click();
  const visaForm = visas.getByTestId('visa-form');
  await visaForm.getByTestId('visa-verdict-favorable').check();
  await visaForm.getByLabel('Source du visa reçu').fill('courriel du 10 octobre 2031');
  await visaForm.getByTestId('visa-submit').click();
  await expect(visas.getByTestId('visa-notice')).toHaveText('Le visa reçu est inscrit.');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // 3. « Modifier dans Project OS » : lecture en blocs, puis édition. Décision, date, signataires : champs vides à saisir.
  await gesteVersion(docView, 1, 'Lire la version 1 dans Project OS');
  const editor = page.getByTestId('native-editor');
  await expect(editor.getByTestId('native-read')).toContainText('Procès-verbal de recette — Paie agents');
  await expect(editor.getByTestId('native-read')).toContainText('Décision : (à compléter)');
  await editor.getByTestId('native-start').click();
  const decision = editor.getByLabel('Décision', { exact: true });
  await expect(decision).toHaveValue('');
  await expect(decision).toHaveAttribute('placeholder', /À compléter\s: /);
  await expect(editor.getByText('À saisir par une personne : Project OS ne remplit jamais cette valeur.').first()).toBeVisible();
  await decision.fill('prononcée avec réserves');
  await editor.getByLabel('Date de la décision', { exact: true }).fill('12/10/2031');
  await editor.getByLabel('Signataires', { exact: true }).fill('Camille Martin, cheffe de projet');
  // Tableau des réserves (troisième, après les vérifications et les anomalies, D-1312) : la ligne générée reste, une ligne est ajoutée.
  const reservesTable = editor.locator('[data-native-table]').nth(2);
  const tableIndex = await reservesTable.getAttribute('data-native-table');
  await reservesTable.getByRole('button', { name: `Ajouter une ligne au tableau ${Number(tableIndex) + 1}` }).click();
  await reservesTable.getByLabel(`Intitulé — ligne 2 du tableau ${Number(tableIndex) + 1}`).fill('Export comptable à vérifier');
  await expect(reservesTable.getByLabel(`Intitulé — ligne 1 du tableau ${Number(tableIndex) + 1}`)).toHaveValue('Bulletin de décembre à revoir');
  // Paragraphe libre, écrit dans la page après le titre.
  await editor.getByLabel('Titre du document', { exact: true }).press('Enter');
  await page.keyboard.type('Recette menée sur le jeu de paie de septembre.');
  await expect(editor.locator('[data-page-block="2"]')).toHaveText('Recette menée sur le jeu de paie de septembre.');
  await shot(page, 'doca-pv-ligne');
  await editor.getByLabel('Note de version').fill('Décision de recette');
  await shot(page, 'doca-pv-edition');

  // 4. Version concurrente : un autre auteur enregistre la version 2 pendant la saisie.
  const v1 = await api<{ version: number; blocks: Block[] }>(page, 'documents.readNative', { documentId });
  const other = v1.blocks.map((b, i) => (b.kind === 'field' && b.label === 'Signataires' ? { kind: 'field', label: 'Signataires', text: 'Lucie Bernard', from: i } : { kind: 'keep', from: i }));
  await api(page, 'documents.saveNativeVersion', { documentId, baseVersion: 1, blocks: other });
  await editor.getByTestId('native-save').click();
  const conflict = editor.locator('[data-native-conflict="2"]');
  await expect(conflict).toContainText('La version 2 (ajoutée par Camille) est plus récente que la version 1 que vous modifiez : rien n’a été enregistré.');
  // Brouillon gardé à l'écran.
  await expect(decision).toHaveValue('prononcée avec réserves');
  await conflict.getByRole('button', { name: 'Voir la version 2' }).click();
  await expect(editor.getByTestId('native-other')).toContainText('Signataires : Lucie Bernard');
  await shot(page, 'doca-pv-conflit');
  await conflict.getByRole('button', { name: 'Enregistrer mon brouillon comme version 3' }).click();
  await expect(page.getByText('Version 3 enregistrée (les versions précédentes sont conservées)')).toBeVisible();
  await expect(docView.locator('tr[data-version="3"]')).toBeVisible();

  const detail = await api<{ versions: Version[] }>(page, 'documents.get', { documentId });
  expect(detail.versions.map((v) => v.version)).toEqual([1, 2, 3]);
  expect(detail.versions[2]!.note).toBe('Modifiée dans Project OS à partir de la version 1 — Décision de recette');
  const xml3 = readPart(await versionLue(page, detail.versions[2]!));
  for (const t of ['prononcée avec réserves', '12/10/2031', 'Camille Martin, cheffe de projet', 'Export comptable à vérifier', 'Bulletin de décembre à revoir', 'Recette menée sur le jeu de paie de septembre.']) expect(xml3).toContain(t);
  expect(readPart(await versionLue(page, detail.versions[1]!))).toContain('Lucie Bernard');
  expect(readPart(await versionLue(page, detail.versions[0]!))).not.toContain('Camille Martin, cheffe de projet');

  // 5. Commenter sur la fiche du document.
  await docView.getByRole('button', { name: 'Fiche et statut' }).click();
  sheet = page.getByRole('dialog');
  await sheet.getByLabel('Votre commentaire').fill('Décision à présenter au comité du 14/10/2031.');
  await sheet.getByRole('button', { name: 'Publier' }).click();
  await expect(sheet.getByTestId('comments-block')).toContainText('Décision à présenter au comité du 14/10/2031.');
  // Le commentaire paraît avant la fin de l'enregistrement ; le champ se vide à la fin.
  await expect(sheet.getByLabel('Votre commentaire')).toHaveValue('');
  // Le visa reste sur la version 1.
  await expect(sheet.getByTestId('visa-panel')).toContainText('version 1');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  const circuits = await api<{ circuits: { version: number; reviewers: { verdict: string | null }[] }[] }>(page, 'docReview.list', { documentId });
  expect(circuits.circuits).toHaveLength(1);
  expect(circuits.circuits[0]).toMatchObject({ version: 1, reviewers: [{ verdict: 'favorable' }] });

  // 6. Retrouver V1 : lecture en blocs, décision encore à compléter, aucune modification proposée sur une version ancienne.
  await gesteVersion(docView, 1, 'Lire la version 1 dans Project OS');
  const read1 = page.getByTestId('native-editor');
  await expect(read1).toHaveAttribute('data-native-version', '1');
  await expect(read1.getByTestId('native-read')).toContainText('Décision : (à compléter)');
  await expect(read1.getByTestId('native-start')).toHaveCount(0);
  await read1.getByRole('button', { name: 'Fermer', exact: true }).click();

  // 7. Exports de la dernière version, sans programme tiers.
  await gesteVersion(docView, 3, 'Lire la version 3 dans Project OS');
  const last = page.getByTestId('native-editor');
  await expect(last).toHaveAttribute('data-native-version', '3');
  const docxPath = join(s.root, 'PV recette paie v3.docx');
  await stubSaveDialog(app, docxPath);
  await exporterVersionLue(last, 'docx');
  await expect(page.getByText(/Version 3 exportée en DOCX par Project OS, sans programme tiers/)).toBeVisible();
  expect(sha(docxPath)).toBe(detail.versions[2]!.sha256);
  const pdfPath = join(s.root, 'PV recette paie v3.pdf');
  await stubSaveDialog(app, pdfPath);
  await exporterVersionLue(last, 'pdf');
  await expect(page.getByText(/Version 3 exportée en PDF par Project OS, sans programme tiers/)).toBeVisible({ timeout: 60_000 });
  expect(existsSync(pdfPath)).toBe(true);
  expect(readFileSync(pdfPath).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  await shot(page, 'doca-pv-exports');

  // Jamais d'éditeur du poste ; aucune requête hors du poste.
  expect(await ouvertures(app)).toEqual([]);
  expect(requests.filter((u) => !/^(app|data|blob|devtools|chrome-extension|about):/i.test(u))).toEqual([]);
  await app.close();
});

/**
 * Relecture indépendante (R4, R1) — « Mettre à jour depuis les données » (L2.3-f) : la réserve est renommée dans les données du
 * projet après la génération ; le bouton reprend la valeur reliée dans le brouillon, la version 2 l'enregistre et ne garde aucun
 * écart. Puis la copie de travail est modifiée dans l'éditeur du poste pendant une nouvelle saisie (S15-a) : l'enregistrement est
 * refusé, la modification hors de Project OS devient la version 3, le brouillon est enregistré comme version 4 à partir de la 2.
 */
test('PV : mise à jour depuis les données, puis copie modifiée dans l’éditeur du poste pendant la saisie (version concurrente reprise)', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await observerOuverture(app);
  await page.getByLabel('Nom de l’Espace de travail').fill('Recette paie');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Recette paie'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Recette paie');

  await api(page, 'methods.importDefinition', { definition: methodePV('test.pv') });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Paie agents', methodKey: 'test.pv' })).id;
  const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
  await api(page, 'documents.associateTemplate', { templateId: tpl.id, methodKey: 'test.pv', typeKey: 'document' });
  await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: PV_BINDINGS });
  const templateId = (await api<{ id: string }>(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id })).id;
  const mk = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<ItemLite & { rev: number }>(page, 'items.create', { projectId, typeKey, title, fields });
  const c1 = await mk('campagne', 'Recette paie', { debut: '2031-10-01', fin: '2031-10-31' });
  const t1 = await mk('cas_test', 'Calcul du net', { niveau: 'validation' });
  const e1 = await mk('execution', 'Exécution du calcul du net', { cas_test: t1.id, campagne: c1.id });
  const r1 = await mk('reserve', 'Bulletin de décembre à revoir', { campagne: c1.id });
  const g = await api<{ document: { item: { id: string; ref: string } } }>(page, 'documents.generate', {
    projectId,
    templateId,
    title: 'PV recette paie',
    restrictLists: [
      { typeKey: 'execution', itemIds: [e1.id] },
      { typeKey: 'reserve', itemIds: [r1.id] },
    ],
  });
  const documentId = g.document.item.id;
  const ref = g.document.item.ref;
  // La réserve est renommée dans les données du projet après la génération.
  await api(page, 'items.update', { id: r1.id, rev: r1.rev, title: 'Bulletin de décembre corrigé, à revoir' });

  await ouvrirProjet(page, 'Paie agents');
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.locator(`.documents-row[data-item-ref="${ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${ref}"]`);
  await docView.getByTestId('document-native').click();
  let editor = page.getByTestId('native-editor');
  const reservesTable = editor.locator('[data-native-table]').nth(2);
  const n = Number(await reservesTable.getAttribute('data-native-table')) + 1;
  const cellule = reservesTable.getByLabel(`Intitulé — ligne 1 du tableau ${n}`);
  await expect(cellule).toHaveValue('Bulletin de décembre à revoir');
  await editor.getByRole('button', { name: 'Mettre à jour depuis les données' }).click();
  await expect(editor.locator('[data-native-notice]')).toContainText('1 valeur reliée reprise des données');
  await expect(cellule).toHaveValue('Bulletin de décembre corrigé, à revoir');
  await editor.getByTestId('native-save').click();
  await expect(page.getByText('Version 2 enregistrée (les versions précédentes sont conservées)')).toBeVisible();
  let detail = await api<{ workingPath: string; versions: (Version & { source: string })[] }>(page, 'documents.get', { documentId });
  expect(readPart(await versionLue(page, detail.versions[1]!))).toContain('Bulletin de décembre corrigé, à revoir');
  const ecarts = await api<{ unavailable: string | null; divergences: unknown[] }>(page, 'documents.divergences', { documentId, versionId: detail.versions[1]!.id });
  expect(ecarts).toEqual({ ...ecarts, unavailable: null, divergences: [] });

  // Nouvelle saisie sur la version 2 ; pendant ce temps, la copie de travail est modifiée dans l'éditeur du poste.
  editor = page.getByTestId('native-editor');
  await expect(editor).toHaveAttribute('data-native-version', '2');
  await editor.getByTestId('native-start').click();
  const decision = editor.getByLabel('Décision', { exact: true });
  await decision.fill('prononcée');
  editDocx(detail.workingPath, (xml, name) => (name === 'word/document.xml' ? xml.replace('<w:sectPr>', '<w:p><w:r><w:t>Paragraphe ajouté dans Word</w:t></w:r></w:p><w:sectPr>') : xml));
  await editor.getByTestId('native-save').click();
  const conflict = editor.locator('[data-native-conflict="3"]');
  await expect(conflict).toContainText('modifiée hors de Project OS (éditeur du poste) : cette modification vient d’être enregistrée comme version 3. Votre brouillon n’a pas été enregistré');
  await expect(decision).toHaveValue('prononcée');
  await conflict.getByRole('button', { name: 'Voir la version 3' }).click();
  await expect(editor.getByTestId('native-other')).toContainText('Paragraphe ajouté dans Word');
  await shot(page, 'doca-pv-copie-modifiee');
  await conflict.getByRole('button', { name: 'Enregistrer mon brouillon comme version 4' }).click();
  await expect(page.getByText('Version 4 enregistrée (les versions précédentes sont conservées)')).toBeVisible();
  detail = await api(page, 'documents.get', { documentId });
  expect(detail.versions.map((v) => [v.version, v.source])).toEqual([[1, 'generated'], [2, 'imported'], [3, 'external'], [4, 'imported']]);
  expect(detail.versions[3]!.note).toBe('Modifiée dans Project OS à partir de la version 2');
  expect(readPart(await versionLue(page, detail.versions[2]!))).toContain('Paragraphe ajouté dans Word');
  expect(readPart(await versionLue(page, detail.versions[3]!))).toContain('prononcée');

  // D-880 : le fichier s'abîme pendant une saisie ; il se rétablit sans fermer l'éditeur ni perdre le texte.
  await expect(editor).toHaveAttribute('data-native-version', '4');
  await editor.getByTestId('native-start').click();
  await decision.fill('ajournée');
  writeFileSync(detail.workingPath, readFileSync(detail.workingPath).subarray(0, 2000));
  await editor.getByTestId('native-save').click();
  await expect(page.getByText('un texte en cours de saisie est gardé').first()).toBeVisible();
  await page.getByTestId('document-damaged').getByRole('button', { name: 'Rétablir depuis la version 4' }).click();
  await expect(page.getByTestId('document-damaged')).toHaveCount(0);
  await expect(decision).toHaveValue('ajournée');
  await editor.getByTestId('native-save').click();
  await editor.locator('[data-native-conflict="6"]').getByRole('button', { name: 'Enregistrer mon brouillon comme version 7' }).click();
  await expect(page.getByText('Version 7 enregistrée (les versions précédentes sont conservées)')).toBeVisible();
  detail = await api(page, 'documents.get', { documentId });
  expect(readPart(await versionLue(page, detail.versions[6]!))).toContain('ajournée');
  expect(await ouvertures(app)).toEqual([]);
  await app.close();
});
