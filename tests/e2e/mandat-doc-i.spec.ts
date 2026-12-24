/**
 * D-288, tranche Doc-I (S14-a partie DOCX, L2.3-k ; UC-22, UC-26) — parcours d'écran du chef de projet sur l'application construite
 * (fichiers fabriqués, données fictives) :
 * 1. Claire ajoute un DOCX annoté par un partenaire (« Ajouter un document… ») et l'ouvre dans Project OS : commentaires (auteur,
 *    passage visé, texte) et révisions (insertion, suppression, ligne insérée) listés, sans Word ; lecture seule dite ; les passages
 *    annotés sont verrouillés et le disent. Le fichier n'est pas modifié par la lecture.
 * 2. Panne (refus) : « Exporter en PDF… » de ce document est refusé (passage non imprimé fidèlement), rien n'est écrit.
 * 3. Panne (donnée abîmée) : un DOCX dont la partie des commentaires est illisible n'est pas lu en blocs ; le motif est dit et
 *    « Ouvrir dans l'éditeur du poste » est proposé.
 * 4. Un livrable généré depuis un modèle à en-tête et pied (nom du projet, référence, version, numéro de page) : l'éditeur montre
 *    l'en-tête et le pied ; « Exporter en PDF… » écrit un PDF (impression interne, sans LibreOffice) dont chaque page porte
 *    l'en-tête et « Page i sur N » (relu par `pdftotext`, lecteur indépendant).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { editDocx, writeAnnotatedDocx, writeRunningTemplate } from '../fixtures/documents/docx-builder';
import { noteMethod, NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { versionLue } from './helpers/magasin';
import { exporterVersionLue } from './helpers/documents';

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

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
type Detail = { item: { id: string; ref: string }; versions: { id: string; version: number; absolutePath: string; sha256: string }[] };

async function addDocument(page: Page, projectId: string, path: string, title: string): Promise<Detail> {
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ajouter un document' });
  await dialog.getByLabel('Fichier').fill(path);
  await dialog.getByLabel('Titre du document').fill(title);
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden();
  const list = await api<{ item: { id: string; title: string } }[]>(page, 'documents.list', { projectId });
  const found = list.find((d) => d.item.title === title)!;
  return api<Detail>(page, 'documents.get', { documentId: found.item.id });
}

test('DOCX reçu : commentaires et révisions lus ; livrable exporté en PDF avec en-tête et pied sur chaque page', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const dir = join(s.root, 'recus');
  mkdirSync(dir, { recursive: true });
  const annotated = writeAnnotatedDocx(join(dir, 'cr-annote-partenaire.docx'));
  const damaged = writeAnnotatedDocx(join(dir, 'cr-abime.docx'));
  editDocx(damaged, (xml, name) => (name === 'word/comments.xml' ? xml.replace('</w:comments>', '<w:comment>') : xml));
  const template = writeRunningTemplate(join(dir, 'Note de suivi.docx'));
  const { app, page } = await launch(s);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Portail');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Portail'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Portail');
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Portail agents', code: 'POR', methodKey: NOTE_METHOD_KEY })).id;
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Portail agents');
  await ongletProjet(page, 'Documents', { exact: true });

  // 1. DOCX annoté ajouté puis ouvert dans Project OS : commentaires et révisions listés, lecture seule dite, passages verrouillés.
  const cr = await addDocument(page, projectId, annotated, 'Compte rendu annoté');
  const v1Sha = sha(await versionLue(page, cr.versions[0]!));
  await page.locator(`.documents-row[data-item-ref="${cr.item.ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${cr.item.ref}"]`);
  await docView.getByRole('button', { name: 'Lire la version 1 dans Project OS' }).click();
  const editor = page.getByTestId('native-editor');
  const review = editor.getByTestId('native-review');
  await expect(review).toContainText('2 commentaires');
  await expect(review.locator('[data-native-comment="0"]')).toContainText('Commentaire de Marie Martin');
  await expect(review.locator('[data-native-comment="0"]')).toContainText('sur « délai de six semaines »');
  await expect(review.locator('[data-native-comment="0"]')).toContainText('Préciser la date de fin.');
  await expect(review.locator('[data-native-comment="1"]')).toContainText('Voir avec Claire.');
  await expect(review).toContainText('3 révisions non acceptées');
  await expect(review.locator('[data-native-revision="insertion"]').first()).toContainText('Insertion de Marie Martin');
  await expect(review.locator('[data-native-revision="insertion"]').first()).toContainText('« après la recette »');
  await expect(review.locator('[data-native-revision="deletion"]')).toContainText('Suppression de Paul Durand');
  await expect(review.locator('[data-native-revision="deletion"]')).toContainText('« en janvier »');
  await expect(review.locator('[data-native-revision="insertion"]').nth(1)).toContainText('« Recette Mars »');
  await expect(review).toContainText('Project OS ne les accepte, ne les refuse ni ne les retire');
  await expect(editor.getByTestId('native-read')).toContainText('Passage verrouillé (révisions (suivi des modifications)) : gardé tel quel.');
  await expect(editor.getByTestId('native-read')).toContainText('Passage verrouillé (commentaire de relecture) : gardé tel quel.');
  await review.scrollIntoViewIfNeeded();
  await shot(page, 'doc-i-01-commentaires-revisions');
  // En saisie aussi, la liste reste et les passages annotés restent verrouillés.
  await editor.getByTestId('native-start').click();
  await expect(editor.getByTestId('native-review')).toBeVisible();
  await expect(editor.getByTestId('native-edit')).toContainText('Passage verrouillé (révisions (suivi des modifications))');
  // Ouvrir la saisie ne change rien : la page se ferme sans question.
  await expect(editor.getByText('ne se supprime pas ici')).toHaveCount(0);
  await editor.getByRole('button', { name: 'Fermer', exact: true }).click();
  expect(sha(await versionLue(page, cr.versions[0]!))).toBe(v1Sha);
  expect((await api<Detail>(page, 'documents.get', { documentId: cr.item.id })).versions).toHaveLength(1);
  // Relance 1 (R5) : la page du document liste aussi, à l'ouverture de sa section.
  const pageReview = docView.getByTestId('document-review');
  await expect(pageReview).toContainText('Commentaires et révisions (version 1)');
  await pageReview.getByTestId('document-review-open').click();
  await expect(pageReview.getByTestId('native-review')).toContainText('2 commentaires');
  await expect(pageReview.getByTestId('native-review')).toContainText('3 révisions non acceptées');
  await pageReview.scrollIntoViewIfNeeded();
  await shot(page, 'doc-i-04-page-document');

  // 2. Panne (refus) : PDF natif refusé pour un passage annoté ; rien d'écrit.
  await docView.getByRole('button', { name: 'Lire la version 1 dans Project OS' }).click();
  const refusedPdf = join(s.root, 'cr-annote.pdf');
  await stubSaveDialog(app, refusedPdf);
  await exporterVersionLue(page.getByTestId('native-editor'), 'pdf');
  await expect(page.getByTestId('native-editor').getByText(/Export en PDF sans convertisseur : la version 1 contient un passage que Project OS n’imprime pas fidèlement \(commentaire de relecture\)/)).toBeVisible();
  expect(existsSync(refusedPdf)).toBe(false);
  await page.getByTestId('native-editor').getByRole('button', { name: 'Fermer', exact: true }).click();

  // 3. Panne (donnée abîmée) : partie des commentaires illisible, motif dit, éditeur du poste proposé.
  const bad = await addDocument(page, projectId, damaged, 'Compte rendu abîmé');
  const badSha = sha(await versionLue(page, bad.versions[0]!));
  await page.locator(`.documents-row[data-item-ref="${bad.item.ref}"]`).click();
  await page.locator(`.documents-document[data-document-ref="${bad.item.ref}"]`).getByTestId('document-native').click();
  const refusal = page.getByTestId('native-editor').locator('[data-native-refusal]');
  await expect(refusal).toContainText('Ce fichier ne peut pas être lu en blocs');
  await expect(refusal.getByRole('button', { name: 'Ouvrir dans l’éditeur du poste' })).toBeVisible();
  await expect(page.getByTestId('native-review')).toHaveCount(0);
  await shot(page, 'doc-i-02-panne');
  await page.getByTestId('native-editor').getByRole('button', { name: 'Fermer', exact: true }).click();
  const badReview = page.locator(`.documents-document[data-document-ref="${bad.item.ref}"]`).getByTestId('document-review');
  await badReview.getByTestId('document-review-open').click();
  await expect(badReview.locator('[data-native-review-refusal]')).toContainText('Commentaires et révisions non lus : Ce fichier ne peut pas être lu en blocs : partie des commentaires (word/comments.xml) illisible');
  expect(sha(await versionLue(page, bad.versions[0]!))).toBe(badSha);

  // 4. Livrable produit par Project OS depuis un modèle à en-tête et pied ; export PDF ; chaque page les porte.
  const tpl = await api<{ versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: template, name: 'Note de suivi', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await api(page, 'documents.setBindings', {
    versionId: tpl.versions[0]!.id,
    bindings: [
      { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
      { slot: 'reference', kind: 'scalar', source: 'doc.ref', label: 'Document — Référence' },
      { slot: 'version', kind: 'scalar', source: 'generation.version', label: 'Version générée' },
    ],
  });
  const published = await api<{ id: string }>(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });
  const g = await api<{ document: Detail }>(page, 'documents.generate', { projectId, templateId: published.id, title: 'Note de suivi de novembre' });
  const ref = g.document.item.ref;
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.locator(`.documents-row[data-item-ref="${ref}"]`).click();
  await page.locator(`.documents-document[data-document-ref="${ref}"]`).getByRole('button', { name: 'Lire la version 1 dans Project OS' }).click();
  const note = page.getByTestId('native-editor');
  await expect(note.locator('[data-native-running]')).toContainText(`En-tête : « Portail agents — Réf. ${ref} »`);
  await expect(note.locator('[data-native-running]')).toContainText('Pied de page : « Version 1 — Page [n° de page] sur [nombre de pages] »');
  await expect(note.getByTestId('native-review')).not.toContainText('Commentaires et révisions');
  await note.locator('[data-native-running]').scrollIntoViewIfNeeded();
  const pdfPath = join(s.root, 'Note de suivi v1.pdf');
  await stubSaveDialog(app, pdfPath);
  await exporterVersionLue(note, 'pdf');
  await expect(page.getByText(/Version 1 exportée en PDF par Project OS, sans programme tiers/)).toBeVisible({ timeout: 60_000 });
  await shot(page, 'doc-i-03-pdf-en-tete');
  expect(readFileSync(pdfPath).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  // Lecteur indépendant (Poppler : pdfinfo, pdftotext) absent du poste (Windows hébergé) : l'export réel est fait ci-dessus,
  // seule la relecture page par page est sautée, avec son motif.
  test.skip(Boolean(spawnSync('pdfinfo', ['-v'], { encoding: 'utf8' }).error), 'Poppler (pdfinfo, pdftotext) absent : relecture indépendante du PDF non jouée sur ce poste');
  const pages = Number(/Pages:\s+(\d+)/.exec(spawnSync('pdfinfo', [pdfPath], { encoding: 'utf8' }).stdout)?.[1]);
  expect(pages).toBeGreaterThanOrEqual(2);
  for (let i = 1; i <= pages; i++) {
    const text = spawnSync('pdftotext', ['-f', String(i), '-l', String(i), '-layout', pdfPath, '-'], { encoding: 'utf8' }).stdout;
    expect(text, `page ${i}`).toContain(`Portail agents — Réf. ${ref}`);
    expect(text, `page ${i}`).toContain(`Version 1 — Page ${i} sur ${pages}`);
  }

  expect(problems).toEqual([]);
  await app.close();
});
