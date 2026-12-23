/**
 * D-288, tranche word-langue (constat de Doc-F) — parcours d'écran du chef de projet sur l'application construite (fichier
 * fabriqué comme l'écrit Word pour un texte en anglais, données fictives) :
 * 1. Claire ajoute le compte rendu en anglais (« Ajouter un document… ») et l'ouvre dans Project OS : titre, champ, paragraphes et
 *    tableau se modifient ; seul le paragraphe à deux langues est verrouillé et dit « plusieurs langues dans le paragraphe ».
 * 2. Elle modifie le titre, le responsable, un paragraphe et une cellule, puis enregistre la version 2 : le fichier de la version 2
 *    garde la langue sur chaque passage, le paragraphe à deux langues est gardé tel quel, la version 1 est intacte.
 * 3. Panne (version concurrente) : pendant une nouvelle saisie, une version 3 arrive ; rien n'est écrit, le brouillon reste ;
 *    il s'enregistre ensuite comme version 4, toujours avec la langue.
 */
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { noteMethod, NOTE_METHOD_KEY } from '../fixtures/documents/method';
import { EN, englishBody, mark, MIXED, run, runsOf } from '../fixtures/documents/word-langue';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { versionLue } from './helpers/magasin';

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

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
type Detail = { item: { id: string; ref: string }; versions: { id: string; version: number; absolutePath: string }[] };
type Block = { kind: string; label?: string; text?: string };

test('DOCX en anglais (langue notée par Word) : modifiable dans Project OS, langue gardée ; version concurrente', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const dir = join(s.root, 'recus');
  mkdirSync(dir, { recursive: true });
  const source = writeDocx(join(dir, 'steering-committee.docx'), englishBody());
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

  // 1. Ajout par le geste réel, ouverture dans Project OS.
  await page.getByRole('button', { name: 'Ajouter un document…' }).click();
  const add = page.getByRole('dialog', { name: 'Ajouter un document' });
  await add.getByLabel('Fichier').fill(source);
  await add.getByLabel('Titre du document').fill('Steering committee');
  await add.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(add).toBeHidden();
  const found = (await api<{ item: { id: string; title: string } }[]>(page, 'documents.list', { projectId })).find((d) => d.item.title === 'Steering committee')!;
  const documentId = found.item.id;
  const doc1 = await api<Detail>(page, 'documents.get', { documentId });
  const v1Sha = sha(await versionLue(page, doc1.versions[0]!));
  await page.locator(`.documents-row[data-item-ref="${doc1.item.ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${doc1.item.ref}"]`);
  await docView.getByTestId('document-native').click();
  let editor = page.getByTestId('native-editor');
  await expect(editor.getByTestId('native-read')).toContainText('Steering committee');
  await expect(editor.locator('[data-native-locked]')).toHaveCount(1);
  await expect(editor.locator('[data-native-locked]')).toContainText('Passage verrouillé (plusieurs langues dans le paragraphe) : gardé tel quel.');
  await editor.getByTestId('native-start').click();
  await expect(editor.getByLabel('Titre du document', { exact: true })).toHaveValue('Steering committee');
  await expect(editor.getByLabel('Owner', { exact: true })).toHaveValue('Claire');

  // 2. Saisie puis version 2.
  await editor.getByLabel('Titre du document', { exact: true }).fill('Steering committee — 3 November');
  await editor.getByLabel('Owner', { exact: true }).fill('Marie Martin');
  // Paragraphe libre : éditeur riche chargé à la demande ; tant qu'il charge, une zone d'attente (role=group) porte le même nom.
  await editor.getByRole('textbox', { name: 'Paragraphe 5', exact: true }).fill('Next meeting in February.');
  await editor.getByLabel('Owner — ligne 1 du tableau 7', { exact: true }).fill('Claire');
  await editor.getByLabel('Note de version').fill('Compte rendu relu');
  await shot(page, 'word-langue-01-edition');
  await editor.getByTestId('native-save').click();
  await expect(page.getByText('Version 2 enregistrée (les versions précédentes sont conservées)')).toBeVisible();
  const doc2 = await api<Detail>(page, 'documents.get', { documentId });
  const v2 = doc2.versions.find((v) => v.version === 2)!;
  const xml2 = readPart(await versionLue(page, v2));
  expect(xml2).toContain(`<w:p><w:pPr><w:spacing w:after="240"/><w:rPr>${EN}</w:rPr></w:pPr>${run('Steering committee — 3 November', `<w:b/><w:sz w:val="32"/>${EN}`)}</w:p>`);
  expect(xml2).toContain(`${run('Owner : ', `<w:b/>${EN}`)}${run('Marie Martin', EN)}`);
  expect(xml2).toContain(`<w:p>${mark}${run('Next meeting in February.', EN)}</w:p>`);
  expect(xml2).toContain(`<w:p>${mark}${run('Claire', EN)}</w:p>`);
  expect(xml2).toContain(MIXED);
  expect(runsOf(xml2).filter((r) => !r.includes('<w:lang '))).toEqual([]);
  expect(sha(await versionLue(page, doc1.versions[0]!))).toBe(v1Sha);

  // 3. Panne : version concurrente arrivée pendant la saisie.
  editor = page.getByTestId('native-editor');
  await expect(editor).toHaveAttribute('data-native-version', '2');
  await editor.getByTestId('native-start').click();
  await editor.getByRole('textbox', { name: 'Paragraphe 5', exact: true }).fill('Next meeting in March.');
  const read2 = await api<{ blocks: Block[] }>(page, 'documents.readNative', { documentId });
  const other = read2.blocks.map((b, i) => (b.kind === 'field' && b.label === 'Owner' ? { kind: 'field', label: 'Owner', text: 'Lucie Bernard', from: i } : { kind: 'keep', from: i }));
  await api(page, 'documents.saveNativeVersion', { documentId, baseVersion: 2, blocks: other });
  await editor.getByTestId('native-save').click();
  const conflict = editor.locator('[data-native-conflict="3"]');
  await expect(conflict).toContainText('rien n’a été enregistré');
  await expect(editor.getByRole('textbox', { name: 'Paragraphe 5', exact: true })).toHaveText('Next meeting in March.');
  expect((await api<Detail>(page, 'documents.get', { documentId })).versions).toHaveLength(3);
  await shot(page, 'word-langue-02-concurrente');
  await conflict.getByRole('button', { name: 'Enregistrer mon brouillon comme version 4' }).click();
  await expect(page.getByText('Version 4 enregistrée (les versions précédentes sont conservées)')).toBeVisible();
  const v4 = (await api<Detail>(page, 'documents.get', { documentId })).versions.find((v) => v.version === 4)!;
  const xml4 = readPart(await versionLue(page, v4));
  expect(xml4).toContain(`<w:p>${mark}${run('Next meeting in March.', EN)}</w:p>`);
  expect(xml4).toContain(MIXED);

  expect(problems).toEqual([]);
  await app.close();
});
