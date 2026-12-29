/**
 * FIN-B1 — UC-26 : ouvrir un document avec l'éditeur du poste, retour du fichier modifié, version enregistrée, par les écrans.
 * Seul l'appel système d'ouverture (`shell.openPath` d'Electron) est simulé, comme dans `documents.spec.ts` : il note le chemin
 * demandé, ou renvoie un message d'erreur. Le fichier est réellement réécrit sur le disque (octets du .docx), le retour dans la
 * fenêtre est un vrai événement de focus, les empreintes et versions sont celles du produit. Parcours : document ajouté, ouvert,
 * modifié, retour (version 2 portant l'ajout, lu sur les octets), retour sans modification (aucune version), deuxième
 * modification (version 3), éditeur indisponible (message du système affiché, rien d'enregistré), relance (versions conservées,
 * version 3 relue sur les octets).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { editDocx, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { noteMethod } from '../fixtures/documents/method';
import { launch, sandbox } from './app';
import { ouvrirProjet, nouveauProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { versionLue } from './helpers/magasin';
import { gesteDocuments } from './helpers/documents';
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

/** Remplace l'ouverture par l'éditeur du poste : mémorise le chemin ; `error` non vide = l'éditeur n'a pas pu s'ouvrir. */
async function simulerOuverture(app: ElectronApplication, error = ''): Promise<void> {
  await app.evaluate(({ shell }, e) => {
    const g = globalThis as unknown as { __opened: string[] };
    g.__opened = [];
    (shell as unknown as Record<string, unknown>).openPath = async (p: string) => {
      g.__opened.push(p);
      return e;
    };
  }, error);
}
const ouverts = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened);
const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
const AJOUT_1 = 'Paragraphe ajouté dans Word (première modification)';
const AJOUT_2 = 'Deuxième passage dans l’éditeur';
const ajouter = (path: string, texte: string) =>
  editDocx(path, (xml, name) => (name === 'word/document.xml' ? xml.replace('</w:body>', `<w:p><w:r><w:t>${texte}</w:t></w:r></w:p></w:body>`) : xml));
const retour = (page: Page) => page.evaluate('window.dispatchEvent(new Event("focus"))');

interface Detail {
  item: { id: string };
  workingPath: string;
  versions: { version: number; absolutePath: string; source?: string }[];
}

test('ouvrir avec l’éditeur : copie de travail ouverte, retour modifié → version, retour inchangé → rien, éditeur absent → message, relance', async () => {
  const s = sandbox();
  const source = writeDocx(join(s.root, 'Compte rendu.docx'));
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Éditeur');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Éditeur'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Éditeur');
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test documentaire/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet éditeur');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const projet = (await api<{ id: string }[]>(page, 'projects.list', undefined))[0]!;
  const dialog = page.getByRole('dialog');

  // Ajouter le fichier existant comme document géré.
  await ongletProjet(page, 'Documents', { exact: true });
  await ajouterDocument(page, 'Ajouter un document…');
  await dialog.getByLabel('Fichier').fill(source);
  await dialog.getByLabel('Titre du document').fill('Compte rendu de comité');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await expect(doc.locator('.documents-header')).toContainText('Version 1');
  const lire = async () => api<Detail>(page, 'documents.get', { documentId: (await api<{ item: { id: string } }[]>(page, 'documents.list', { projectId: projet.id }))[0]!.item.id });
  let detail = await lire();
  const empreinte1 = sha(await versionLue(page, detail.versions[0]!));

  // Ouvrir : le système reçoit la copie de travail (pas le fichier de la version 1).
  await simulerOuverture(app);
  await doc.getByRole('button', { name: 'Ouvrir pour modifier' }).click();
  await expect.poll(() => ouverts(app)).toEqual([detail.workingPath]);
  expect(detail.workingPath).not.toBe(await versionLue(page, detail.versions[0]!));

  // Modification dans l'éditeur (octets réécrits), retour dans l'application : version 2.
  ajouter(detail.workingPath, AJOUT_1);
  await retour(page);
  await expect(doc.locator('tr[data-version="2"]')).toContainText('Modifiée hors application');
  await expect(doc.locator('.documents-header')).toContainText('Version 2');
  detail = await lire();
  expect(detail.versions).toHaveLength(2);
  const v2 = detail.versions.find((v) => v.version === 2)!;
  expect(readPart(await versionLue(page, v2))).toContain(AJOUT_1);
  expect(sha(await versionLue(page, v2))).not.toBe(empreinte1);
  // La version 1 est intacte (octets identiques à l'origine) : une version ne se réécrit jamais.
  expect(sha(await versionLue(page, detail.versions.find((v) => v.version === 1)!))).toBe(empreinte1);
  expect(readPart(await versionLue(page, detail.versions.find((v) => v.version === 1)!))).not.toContain(AJOUT_1);

  // Retour sans modification : aucune version nouvelle.
  await retour(page);
  await gesteDocuments(page, 'Vérifier les fichiers modifiés');
  await expect(page.getByRole('status').filter({ hasText: 'Vérification faite' })).toContainText('aucune nouvelle version enregistrée');
  await expect(doc.locator('tr[data-version="3"]')).toHaveCount(0);

  // Deuxième modification : version 3, qui garde les deux ajouts.
  ajouter(detail.workingPath, AJOUT_2);
  await retour(page);
  await expect(doc.locator('tr[data-version="3"]')).toContainText('Modifiée hors application');
  detail = await lire();
  const v3 = detail.versions.find((v) => v.version === 3)!;
  expect(readPart(await versionLue(page, v3))).toContain(AJOUT_1);
  expect(readPart(await versionLue(page, v3))).toContain(AJOUT_2);

  // Éditeur indisponible : le message du système est montré, rien n'est enregistré.
  await simulerOuverture(app, 'Aucune application n’est associée à ce type de fichier');
  await doc.getByRole('button', { name: 'Ouvrir pour modifier' }).click();
  await expect(page.getByText('Impossible d’ouvrir le fichier : Aucune application n’est associée à ce type de fichier')).toBeVisible();
  await expect.poll(() => ouverts(app)).toEqual([detail.workingPath]);
  await expect(doc.locator('tr[data-version="4"]')).toHaveCount(0);

  // Relance : trois versions, la dernière relue sur les octets, l'ouverture rouvre toujours la copie de travail.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet éditeur');
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const apres = page.locator('.documents-document[data-document-ref="N-1"]');
  await expect(apres.locator('tbody tr[data-version]')).toHaveCount(3);
  await expect(apres.locator('.documents-header')).toContainText('Version 3');
  const reloaded = await api<Detail>(page, 'documents.get', { documentId: detail.item.id });
  expect(sha(await versionLue(page, reloaded.versions.find((v) => v.version === 3)!))).toBe(sha(await versionLue(page, v3)));
  expect(reloaded.workingPath).toBe(detail.workingPath);
  await simulerOuverture(app);
  await apres.getByRole('button', { name: 'Ouvrir pour modifier' }).click();
  await expect.poll(() => ouverts(app)).toEqual([detail.workingPath]);
  await app.close();
});
