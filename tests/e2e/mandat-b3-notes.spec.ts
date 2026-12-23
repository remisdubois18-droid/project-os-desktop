/**
 * D-288, tranche b3-notes (vague 10 ; L2bis-B4, B5, B6, B10) — application construite :
 *
 * 1. Claire ouvre « Notes et images du diaporama… » sur le point de juin : elle écrit ses notes de l'orateur (Météo, Frise des
 *    jalons), coche la frise des jalons, ajoute le graphique du budget et une photo (PNG choisi sur le poste).
 *    Panne : un fichier qui n'est pas une image est refusé, nommé avec sa raison ; rien n'est ajouté. Donnée manquante : texte de
 *    remplacement vidé, dit avant tout export (aucune fenêtre d'enregistrement, aucun fichier).
 * 2. Elle diffuse le point en diaporama (« Diffuser… », « Diaporama (PPTX) ») : le fichier diffusé porte ses notes, la frise des jalons
 *    du point (formes natives : dates, intitulés, états), le graphique et la photo (parties binaires, texte de remplacement), et le
 *    titre de chaque diapositive en espace réservé « titre ».
 * 3. Dans « Documents », « Modifier dans Project OS » sur l'édition : la note de la Météo est là, elle la corrige et enregistre une
 *    version 2 ; la version 1, rattachée au point, reste identique à l'octet au fichier diffusé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedDocuments } from '../../src/core/documents/recommended';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { readZipPart } from '../fixtures/formats/odf-builder';
import { STORED_PNG_PASTED } from '../fixtures/tableau-blanc/images-rangees';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { versionLue } from './helpers/magasin';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

async function stubSave(app: ElectronApplication, target: string) {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, target);
}

const sha = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
type Detail = { item: { id: string; ref: string }; versions: { id: string; version: number; absolutePath: string; sha256: string }[] };
type Got = { annex?: { editions: { documentId: string; version: number; sha256: string; fileName: string }[] } };

/** Méthode du comité : documents, budget, et un type « Jalon » (trait jalon, rôle date). Données fictives. */
function comiteMethod(): MethodDefinition {
  const d = structuredClone({ ...withRecommendedDocuments(pilotageSimpleMethod()), key: 'essai.b3notes', name: 'Méthode du comité' }) as MethodDefinition;
  d.objectTypes.push({ key: 'jalon', label: 'Jalon', pluralLabel: 'Jalons', refPrefix: 'J', traits: ['milestone'], workflow: 'action', fields: [{ key: 'date_jalon', label: 'Date', type: 'date' }], roles: { date: 'date_jalon' } } as never);
  return d;
}

/** Diapositives du fichier, dans l'ordre (parties `slideN.xml`). */
function slideParts(file: string): { n: number; xml: string }[] {
  const out: { n: number; xml: string }[] = [];
  for (let n = 1; n <= 40; n++) {
    try {
      out.push({ n, xml: readZipPart(file, `ppt/slides/slide${n}.xml`) });
    } catch {
      break;
    }
  }
  return out;
}

test('diaporama d’un point avec notes, frise, graphique et photo : diffusé, puis note corrigée dans Project OS ; fichier refusé nommé', async () => {
  test.setTimeout(360_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));

  await page.getByLabel('Nom de l’Espace de travail').fill('Comité');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Comite'));
  await page.getByLabel('Votre nom').fill('Claire');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: comiteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey: 'essai.b3notes', fields: {} });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Relancer le fournisseur', fields: { echeance: '2027-06-01' } });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Achat des tablettes', fields: { montant_prevu: 1500 } });
  const recette = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: project.id, typeKey: 'jalon', title: 'Recette', fields: { date_jalon: '2027-05-20' } });
  await api(page, 'items.transition', { id: recette.id, rev: recette.rev, to: 'terminee' });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'jalon', title: 'Mise en service', fields: { date_jalon: '2027-09-01' } });
  const point = await api<{ id: string }>(page, 'report.create', { projectId: project.id, reportDate: '2027-06-15', weather: 'watch', weatherNote: 'Comité de juin' });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes');
  await ongletProjet(page, 'Points d’avancement');

  // 1. Notes et images du diaporama.
  const tab = page.getByTestId('reports-tab');
  await tab.getByRole('button', { name: 'Notes et images du diaporama du point du 15/06/2027' }).click();
  const choices = tab.getByTestId('report-deck-choices');
  await choices.getByLabel('Notes de la diapositive « Météo »').fill('Insister sur la livraison de juin\nDemander l’arbitrage du comité');
  await choices.getByLabel('Notes de la diapositive « Frise des jalons »').fill('La mise en service reste au 1er septembre');
  await choices.getByLabel(/Ajouter la frise des jalons du point/).check();
  await choices.getByRole('button', { name: 'Ajouter le graphique du budget' }).click();
  await expect(choices.locator('[data-deck-image="Budget du projet"]')).toBeVisible();
  // Panne : un fichier qui n'est pas une image.
  const photo = choices.getByLabel('Ajouter une photo au diaporama');
  await photo.setInputFiles({ name: 'compte-rendu.txt', mimeType: 'image/png', buffer: Buffer.from('ceci n’est pas une image') });
  await expect(choices.locator('[data-deck-problem]')).toHaveText('Photo « compte-rendu.txt » refusée : seules les images PNG et JPEG sont reçues (type jugé par les octets du fichier).');
  await expect(choices.locator('[data-deck-image]')).toHaveCount(1);
  await photo.setInputFiles({ name: 'salle.png', mimeType: 'image/png', buffer: Buffer.from(STORED_PNG_PASTED, 'base64') });
  const photoRow = choices.locator('[data-deck-image="Photo du projet"]');
  await expect(photoRow).toBeVisible();
  await expect(choices.locator('[data-deck-problem]')).toHaveCount(0);
  // Donnée manquante : texte de remplacement vidé ; dit dans le panneau et avant tout export, rien n'est écrit.
  await photoRow.getByLabel('Texte de remplacement (lu par un lecteur d’écran)').fill('');
  await expect(choices.locator('[data-deck-missing]')).toHaveText('Image « Photo du projet » du diaporama : texte de remplacement attendu (« Notes et images du diaporama… »).');
  await tab.getByRole('button', { name: 'Exporter le diaporama de comité du point du 15/06/2027' }).click();
  await expect(tab.getByText('Image « Photo du projet » du diaporama : texte de remplacement attendu').first()).toBeVisible();
  await photoRow.getByLabel('Texte de remplacement (lu par un lecteur d’écran)').fill('Salle équipée de tablettes');
  await expect(choices.locator('[data-deck-missing]')).toHaveCount(0);
  await photoRow.getByLabel('Légende').fill('Salle de formation, juin 2027');
  await expect(choices.locator('[data-deck-summary]')).toHaveText('Le diaporama de ce point sera exporté ou diffusé avec : 2 notes de l’orateur, frise des jalons, 2 images.');
  await shot(page, 'mandat-b3-notes-01-choix', { hideNotifications: true });
  await choices.getByRole('button', { name: 'Fermer' }).click();
  // EFC-02 : « Fermer » garde d'abord les choix avec le point (`report.update`), puis retire le panneau. Cliquer « Diffuser… »
  // avant la fin de cet enregistrement en lance un second sur la même révision, refusé : la fenêtre ne s'ouvrait pas (passage
  // 50353799076). Le panneau disparu dit que l'enregistrement est fini.
  await expect(choices).toBeHidden();
  await expect(tab.locator('[data-deck-summary]')).toContainText('2 notes de l’orateur, frise des jalons, 2 images');

  // 2. « Diffuser… » en diaporama.
  const out = join(s.root, 'comite-juin.pptx');
  await stubSave(app, out);
  await tab.getByRole('button', { name: 'Diffuser le rapport du point du 15/06/2027' }).click();
  const dialog = page.getByRole('dialog', { name: 'Diffuser le rapport du point du 15/06/2027' });
  await dialog.getByRole('radio', { name: 'Diaporama (PPTX)' }).check();
  await dialog.getByRole('button', { name: 'Diffuser', exact: true }).click();
  await expect(dialog.locator('[data-diffuse-done]')).toContainText('Édition rattachée au point');
  await dialog.locator('.modal-footer').getByRole('button', { name: 'Fermer' }).click();
  const diffused = sha(out);
  const edition = (await api<Got>(page, 'report.get', { id: point.id })).annex!.editions[0]!;
  expect(edition.sha256).toBe(diffused);

  const slides = slideParts(out);
  for (const sl of slides) expect(sl.xml.match(/<p:ph type="title"\/>/g), `diapositive ${sl.n}`).toHaveLength(1);
  const at = (title: string) => slides.find((x) => x.xml.includes(`<a:t>${title}</a:t>`))!.n;
  expect(readZipPart(out, `ppt/notesSlides/notesSlide${at('Météo')}.xml`)).toContain('Insister sur la livraison de juin');
  const frise = slides.find((x) => x.n === at('Frise des jalons'))!.xml;
  for (const t of ['20/05/2027', 'J-1 — Recette', 'Atteint', '01/09/2027', 'J-2 — Mise en service', 'Prévu']) expect(frise).toContain(`<a:t>${t}</a:t>`);
  expect(readZipPart(out, `ppt/notesSlides/notesSlide${at('Frise des jalons')}.xml`)).toContain('La mise en service reste au 1er septembre');
  expect(at('Budget du projet')).toBe(at('Avancement') + 1);
  expect(readZipPart(out, `ppt/slides/_rels/slide${at('Budget du projet')}.xml.rels`)).toMatch(/Target="\.\.\/media\/image\d+\.png"/);
  const photoSlide = slides.find((x) => x.n === at('Photo du projet'))!.xml;
  expect(photoSlide).toContain('descr="Salle équipée de tablettes"');
  expect(photoSlide).toContain('<a:t>Salle de formation, juin 2027</a:t>');

  // 3. « Modifier dans Project OS » : la note de la Météo se corrige ; version 2 ; V1 intacte.
  const before = await api<Detail>(page, 'documents.get', { documentId: edition.documentId });
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator(`.documents-row[data-item-ref="${before.item.ref}"]`).click();
  const docView = page.locator(`.documents-document[data-document-ref="${before.item.ref}"]`);
  await docView.getByTestId('document-native').click();
  const editor = page.getByTestId('native-editor');
  await editor.getByTestId('native-start').click();
  await expect(editor.getByTestId('native-slides')).not.toContainText('verrouillé');
  const meteo = at('Météo');
  await expect(editor.getByLabel(`Titre de la diapositive ${meteo}`, { exact: true })).toHaveValue('Météo');
  await expect(editor.getByLabel(`Notes de la diapositive ${meteo}, paragraphe 1`)).toHaveValue('Insister sur la livraison de juin');
  await editor.getByLabel(`Notes de la diapositive ${meteo}, paragraphe 1`).fill('Insister sur la livraison de juillet');
  await shot(page, 'mandat-b3-notes-02-note-corrigee', { hideNotifications: true });
  await editor.getByTestId('native-save').click();
  await expect(editor).toHaveAttribute('data-native-version', '2');
  const after = await api<Detail>(page, 'documents.get', { documentId: edition.documentId });
  expect(after.versions.map((v) => v.version)).toEqual([1, 2]);
  const v2notes = readZipPart(await versionLue(page, after.versions[1]!), `ppt/notesSlides/notesSlide${meteo}.xml`);
  expect(v2notes).toContain('Insister sur la livraison de juillet');
  expect(v2notes).toContain('Demander l’arbitrage du comité');
  expect(sha(await versionLue(page, after.versions[0]!))).toBe(diffused);
  expect(erreurs).toEqual([]);
  await app.close();
});
