/**
 * D-288, tranche Doc-C (L2.3-j, L2.3-h) — parcours d'écran du chef de projet sur l'application construite. Page d'un classeur
 * importé (XLSX) → ligne de la version 1 → « Exporter une copie (.xlsx)… » : copie à l'identique (empreinte de la version) écrite
 * à l'emplacement choisi, sans programme tiers ; même geste sur une présentation (PPTX). Panne : fichier de la version altéré
 * pendant que la page est ouverte → refus affiché, rien n'est écrit. Commentaire écrit sur la page du document, rattaché à la
 * version 1 (« À propos de la version 1 : … »), retrouvé dans le fil de la fiche (même stockage) ; sur une présentation à deux
 * versions, le choix de la personne est respecté (version 1, qui n'est pas la dernière, puis « Au document en général », sans
 * mention). Le cas de l'accès limité (compte qui ne lit pas le document) a été retiré avec le travail en équipe (D-313).
 * L'éditeur du poste (`shell.openPath`) n'est jamais appelé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { plusVersion } from './helpers/documents-gestes';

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

test('copie à l’identique de toute version et commentaire rattaché à une version, depuis la page du document', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await observerOuverture(app);
  await page.getByLabel('Nom de l’espace').fill('Envois');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Envois'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Envois');

  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Archives', code: 'ARC', methodKey: 'test.documents' })).id;
  const budget = await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'tableur', 'note.xlsx'), title: 'Budget' });
  const comite = await api<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'presentation', 'note.pptx'), title: 'Comité' });
  // Seconde version : la mention proposée par défaut (dernière version) n'est plus celle que la personne choisira.
  await api(page, 'documents.importVersion', { documentId: comite.item.id, sourcePath: join(CORPUS_DIR, 'presentation', 'objet-lie.pptx') });
  const envoi = join(s.root, 'envoi');
  mkdirSync(envoi, { recursive: true });

  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Archives');
  await ongletProjet(page, 'Documents', { exact: true });

  // 1. Classeur : « Exporter une copie (.xlsx)… » sur la ligne de la version 1.
  await page.locator(`.documents-row[data-item-ref="${budget.item.ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${budget.item.ref}"]`);
  const ligne = docView.locator('tr[data-version="1"]');
  await plusVersion(docView, 1);
  const copie = ligne.getByRole('button', { name: 'Exporter une copie de la version 1' });
  await expect(copie).toHaveText('Exporter une copie (.xlsx)…');
  const xlsx = join(envoi, 'Budget v1.xlsx');
  await stubSaveDialog(app, xlsx);
  await copie.click();
  await expect(page.getByText(/Version 1 copiée à l’identique, sans programme tiers/)).toBeVisible();
  expect(sha(xlsx)).toBe(budget.versions[0]!.sha256);

  // 2. Commentaire sur la page du document, rattaché à la version 1 (choix proposé par défaut).
  const fil = docView.getByTestId('comments-block');
  await expect(fil.getByTestId('comment-topic')).toHaveValue('À propos de la version 1');
  await fil.getByLabel('Votre commentaire').fill('Montant du lot 2 à confirmer avec la direction financière.');
  await fil.getByRole('button', { name: 'Publier' }).click();
  await expect(fil.locator('.card-comment-text').first()).toHaveText('À propos de la version 1 : Montant du lot 2 à confirmer avec la direction financière.');
  // Même fil que la fiche du document (aucun autre stockage).
  await docView.getByRole('button', { name: 'Fiche et statut' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByTestId('comments-block').locator('.card-comment-text').first()).toHaveText('À propos de la version 1 : Montant du lot 2 à confirmer avec la direction financière.');
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // 3. Panne : le fichier de la version est altéré pendant que la page est ouverte → refus, rien n'est écrit.
  const altere = join(envoi, 'Budget altéré.xlsx');
  const versionPath = budget.versions[0]!.absolutePath;
  chmodSync(versionPath, 0o644);
  appendFileSync(versionPath, 'altération');
  await stubSaveDialog(app, altere);
  await copie.click();
  await expect(docView.getByText(/altéré|empreinte/).first()).toBeVisible();
  expect(existsSync(altere)).toBe(false);

  // 4. Présentation : même geste, extension de la version.
  await page.locator(`.documents-row[data-item-ref="${comite.item.ref}"]`).click();
  const deckView = page.locator(`.documents-document[data-document-ref="${comite.item.ref}"]`);
  await plusVersion(deckView, 1);
  const copieDeck = deckView.locator('tr[data-version="1"]').getByRole('button', { name: 'Exporter une copie de la version 1' });
  await expect(copieDeck).toHaveText('Exporter une copie (.pptx)…');
  const pptx = join(envoi, 'Comité v1.pptx');
  await stubSaveDialog(app, pptx);
  await copieDeck.click();
  await expect(page.getByText(/Version 1 copiée à l’identique, sans programme tiers/).last()).toBeVisible();
  // Le message de la première copie peut encore être affiché : attendre le fichier lui-même (recette Windows du 2026-12-16).
  await expect.poll(() => existsSync(pptx)).toBe(true);
  expect(sha(pptx)).toBe(comite.versions[0]!.sha256);

  // 4 bis. Rattachement choisi par la personne (présentation à deux versions) : la version 1, qui n'est pas la dernière, puis
  // « Au document en général » ; le texte publié porte la mention choisie, ou aucune.
  const filDeck = deckView.getByTestId('comments-block');
  const sujet = filDeck.getByTestId('comment-topic');
  await expect(sujet).toHaveValue('À propos de la version 2');
  await sujet.selectOption({ label: 'À propos de la version 1' });
  await filDeck.getByLabel('Votre commentaire').fill('Diapositive 2 à reprendre avant le comité.');
  await filDeck.getByRole('button', { name: 'Publier' }).click();
  await expect(filDeck.locator('.card-comment-text').filter({ hasText: 'Diapositive 2 à reprendre' })).toHaveText('À propos de la version 1 : Diapositive 2 à reprendre avant le comité.');
  await sujet.selectOption({ label: 'Au document en général' });
  await filDeck.getByLabel('Votre commentaire').fill('Présentation à diffuser après le comité.');
  await filDeck.getByRole('button', { name: 'Publier' }).click();
  await expect(filDeck.locator('.card-comment-text').filter({ hasText: 'Présentation à diffuser' })).toHaveText('Présentation à diffuser après le comité.');
  await expect(filDeck.locator('.card-comment-text')).toHaveCount(2);

  expect(await ouvertures(app)).toEqual([]);
  expect(requests.filter((u) => /^https?:/.test(u) && !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u))).toEqual([]);
  await app.close();
});
