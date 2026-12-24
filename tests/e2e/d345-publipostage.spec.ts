/**
 * D-345 (audit du 2026-12-11, US-052 / FUN-12) — parcours réel « Générer depuis une liste » dans l'application assemblée :
 * modèle de courrier importé, champs restants reliés à « Colonne de la liste » en un clic, publié → onglet Documents du projet
 * → liste Excel de 20 destinataires choisie par le dialogue → rapprochement des colonnes montré → « Générer 20 documents » →
 * les 20 courriers sont dans le projet, chacun avec la valeur de sa ligne.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { noteMethod } from '../fixtures/documents/method';
import { writeXlsx } from '../fixtures/imports/xlsx-builder';
import { choisirFichier, launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { autresGestes } from './helpers/autres-gestes';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { versionLue } from './helpers/magasin';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, prm]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, prm as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('générer 20 courriers depuis une liste Excel, en une action', async () => {
  const s = sandbox();
  const template = writeDocx(join(s.root, 'Courrier.docx'), [p('Madame, Monsieur {{Nom}},'), p('{{Adresse}}'), p('{{Code_postal}} {{Ville}}'), p('Projet : {{projet}}')].join(''), 'Référence {{reference}}');
  const list = join(s.root, 'destinataires.xlsx');
  writeXlsx(list, [{ name: 'Destinataires', rows: [['Nom', 'Adresse', 'Code postal', 'Ville', 'Téléphone'], ...Array.from({ length: 20 }, (_, i) => [`Destinataire ${i + 1}`, `${i + 1} rue des Lilas`, `01${100 + i + 1}`, 'Exempleville', '04 65 71 00 00'])] }]);

  const { page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace courriers');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace courriers'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace courriers');

  // Méthode avec un type de document « Note », projet et modèle importé par l'API (l'import par l'écran a son propre essai).
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  await api(page, 'projects.create', { name: 'Refonte intranet', code: 'RIN', methodKey: 'test.documents' });
  await api(page, 'documents.importTemplate', { sourcePath: template, name: 'Courrier', methodKey: 'test.documents', typeKey: 'note' });

  // Modèle : deux champs reliés à des données, les autres « depuis une liste » en un clic, puis publié.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Modèles de documents');
  await page.locator('.documents-row[data-template="Courrier"]').click();
  const tpl = page.locator('.documents-template[data-template="Courrier"]');
  await tpl.getByLabel('Donnée pour « projet »').selectOption({ label: 'Projet — Nom' });
  await tpl.getByLabel('Donnée pour « reference »').selectOption({ label: 'Note — Référence' });
  await tpl.getByRole('button', { name: 'Remplir les autres champs depuis une liste' }).click();
  await expect(tpl.getByLabel('Donnée pour « Ville »')).toHaveValue('liste.colonne');
  await tpl.getByRole('button', { name: 'Enregistrer les liens' }).click();
  await expect(tpl.locator('.documents-ok')).toContainText('Tous les champs sont reliés');
  await tpl.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(tpl.locator('.documents-header')).toContainText('Publiée v1');

  // Projet → Documents → Générer depuis une liste.
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Documents', { exact: true });
  await autresGestes(page);
  await page.getByRole('button', { name: 'Générer depuis une liste…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Générer depuis une liste' });
  await choisirFichier(dialog, list, 'open');
  const plan = dialog.locator('[data-merge-plan]');
  await expect(plan).toContainText('20 lignes lues dans « destinataires.xlsx » (feuille « Destinataires »), pour le modèle « Courrier » v1.');
  await expect(plan.locator('[data-merge-matches]')).toContainText('Colonne « Code postal » → champ à remplir {{Code_postal}}');
  await expect(plan.locator('[data-merge-ignored]')).toContainText('Téléphone');
  await expect(dialog.getByLabel('Titre de chaque document')).toHaveValue('0');
  await shot(page, 'd345-01-liste-lue');
  await dialog.getByRole('button', { name: 'Générer 20 documents' }).click();
  await expect(dialog).toBeHidden({ timeout: 60_000 });
  await expect(page.getByText('20 documents générés depuis « destinataires.xlsx ».')).toBeVisible();

  // Les 20 courriers sont dans le projet, chacun avec la valeur de sa ligne.
  const project = (await api<{ id: string }[]>(page, 'projects.list', undefined))[0]!;
  const docs = await api<{ item: { id: string; title: string } }[]>(page, 'documents.list', { projectId: project.id });
  expect(docs).toHaveLength(20);
  expect(docs.map((d) => d.item.title)).toContain('Courrier — Destinataire 13');
  const d13 = await api<{ versions: { absolutePath: string }[] }>(page, 'documents.get', { documentId: docs.find((d) => d.item.title === 'Courrier — Destinataire 13')!.item.id });
  const xml = readPart(await versionLue(page, d13.versions[0]!));
  for (const v of ['Destinataire 13', '13 rue des Lilas', '01113', 'Refonte intranet']) expect(xml).toContain(v);
  await expect(page.locator('.documents-list')).toContainText('Courrier — Destinataire 20');
  await shot(page, 'd345-02-courriers-generes');
});
