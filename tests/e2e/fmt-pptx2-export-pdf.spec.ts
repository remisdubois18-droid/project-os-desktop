/**
 * FMT-PPTX2 (UC-28) — depuis l'écran de l'application assemblée, « Exporter en PDF… » d'une présentation `.pptx`
 * générée, avec **LibreOffice réel** : le texte du PDF exporté (lu par `pdfjs-dist`, dépendance du produit : aucun
 * outil du poste en plus de LibreOffice) ne contient aucun repère invisible, et la version rangée dans l'espace garde ses
 * repères (empreinte identique). Modèle des parcours LibreOffice (D-228) : `hasSoffice()` puis
 * `annoterLibreOffice(exigerLibreOffice(…))` ; ignoré avec sa raison si LibreOffice manque, **échoue** au lieu de
 * s'ignorer quand `PROJECT_OS_REQUIRE_LIBREOFFICE=1` (relance 1, m4).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { readZipPart } from '../fixtures/formats/odf-builder';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { versionLue } from './helpers/magasin';
import { gesteVersion } from './helpers/documents';

/**
 * LibreOffice du poste (`soffice` du PATH), même garde que `meetings-slides.spec.ts` et `b1-visionneuse.spec.ts` : exigé
 * par la seconde passe de la recette Windows (PROJECT_OS_REQUIRE_LIBREOFFICE=1), absent, le parcours échoue.
 */
function hasSoffice(): boolean {
  let present = true;
  try {
    execFileSync('soffice', ['--version'], { stdio: 'ignore', timeout: 120_000 });
  } catch {
    present = false;
  }
  return annoterLibreOffice(exigerLibreOffice(present, 'soffice --version en échec ou introuvable dans le PATH'));
}

/** Annotation « libreoffice » relue par la seconde passe de la recette (parcours à branche joué avec LibreOffice). */
function annoterLibreOffice(present: boolean): boolean {
  if (present) test.info().annotations.push({ type: 'libreoffice', description: 'LibreOffice trouvé par hasSoffice()' });
  return present;
}

/** Texte de toutes les pages d'un PDF, lu par pdfjs-dist ; espaces ramenés à une seule. */
async function pdfText(file: string): Promise<string> {
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(file)), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    text += `${content.items.map((i: any) => i.str).join(' ')}\n`;
  }
  return text.replace(/\s+/g, ' ');
}

const TAG = /[\u{E0000}-\u{E007F}]/u;
const MARK = /[\u{E007B}\u{E007D}]/u;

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

async function stubSaveDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
  }, path);
}

test('présentation générée : « Exporter en PDF… » écrit un PDF sans repère ; la version de l’espace garde les siens', async () => {
  test.skip(!hasSoffice(), 'LibreOffice (soffice) absent : pas de conversion réelle.');
  // Convertisseur réel cherché sur le poste : l'aiguillage de développement ne doit rien désigner.
  test.skip(!!process.env['PROJECT_OS_CONVERTER'], 'PROJECT_OS_CONVERTER désigne un autre convertisseur');
  test.setTimeout(240_000);
  const s = sandbox();
  const out = mkdtempSync(join(s.userData, '..', 'pdf-'));
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace présentations');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace présentations'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } });
    const t = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'presentation', 'note.pptx'), name: 'note.pptx', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await api(page, 'documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS });
    await api(page, 'documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recenser les besoins' });
    const g = await api<{ document: { item: { ref: string } }; version: { absolutePath: string } }>(page, 'documents.generate', { projectId: project.id, templateId: t.id, title: 'Présentation de lancement' });
    const versionPath = await versionLue(page, g.version);
    expect(readZipPart(versionPath, 'ppt/slides/slide2.xml')).toMatch(MARK);
    const before = createHash('sha256').update(readFileSync(versionPath)).digest('hex');

    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Documents', { exact: true });
    const ref = g.document.item.ref;
    await page.locator(`.documents-row[data-item-ref="${ref}"]`).click();
    const target = join(out, 'Présentation de lancement v1.pdf');
    await stubSaveDialog(app, target);
    const doc = page.locator(`.documents-document[data-document-ref="${ref}"]`);
    await gesteVersion(doc, 1, 'Exporter en PDF…');
    await expect(page.getByText(/Version 1 exportée en PDF par (LibreOffice|Microsoft Office)/)).toBeVisible({ timeout: 180_000 });

    expect(readFileSync(target).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const text = await pdfText(target);
    expect(text).toContain('A-1 Recenser les besoins');
    expect(TAG.test(text)).toBe(false);
    // Le fichier de l'espace n'a pas été réécrit : mêmes octets, repères gardés.
    expect(createHash('sha256').update(readFileSync(versionPath)).digest('hex')).toBe(before);
    expect(readZipPart(versionPath, 'ppt/slides/slide2.xml')).toMatch(MARK);
  } finally {
    await app.close();
  }
});
