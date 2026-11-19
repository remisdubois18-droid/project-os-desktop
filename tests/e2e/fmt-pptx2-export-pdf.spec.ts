/**
 * FMT-PPTX2 (UC-28) — depuis l'écran de l'application assemblée, « Exporter en PDF… » d'une présentation `.pptx`
 * générée, avec **LibreOffice réel** : le texte du PDF exporté (lu par `pdftotext`) ne contient aucun repère invisible,
 * et la version rangée dans l'espace garde ses repères (empreinte identique). Ignoré avec sa raison si LibreOffice ou
 * `pdftotext` manque (Linux seulement) ; exigé quand `PROJECT_OS_REQUIRE_LIBREOFFICE=1`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { readZipPart } from '../fixtures/formats/odf-builder';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { launch, sandbox } from './app';

const onLinux = process.platform === 'linux';
const soffice = onLinux ? spawnSync('soffice', ['--version'], { encoding: 'utf8' }) : null;
const pdftotext = onLinux ? spawnSync('pdftotext', ['-v'], { encoding: 'utf8' }) : null;
const available = onLinux && exigerLibreOffice(soffice !== null && !soffice.error && soffice.status === 0, soffice?.error?.message ?? 'soffice --version') && pdftotext !== null && !pdftotext.error;

test.skip(!available, 'LibreOffice ou pdftotext absent, ou hors Linux');
// Convertisseur réel cherché sur le poste : l'aiguillage de développement ne doit rien désigner.
test.skip(!!process.env['PROJECT_OS_CONVERTER'], 'PROJECT_OS_CONVERTER désigne un autre convertisseur');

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
  test.setTimeout(240_000);
  const s = sandbox();
  const out = mkdtempSync(join(s.userData, '..', 'pdf-'));
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace présentations');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace présentations'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } });
    const t = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: join(CORPUS_DIR, 'presentation', 'note.pptx'), name: 'note.pptx', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
    await api(page, 'documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS });
    await api(page, 'documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recenser les besoins' });
    const g = await api<{ document: { item: { ref: string } }; version: { absolutePath: string } }>(page, 'documents.generate', { projectId: project.id, templateId: t.id, title: 'Présentation de lancement' });
    const versionPath = g.version.absolutePath;
    expect(readZipPart(versionPath, 'ppt/slides/slide2.xml')).toMatch(MARK);
    const before = createHash('sha256').update(readFileSync(versionPath)).digest('hex');

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
    await page.getByRole('tab', { name: 'Documents', exact: true }).click();
    const ref = g.document.item.ref;
    await page.locator(`.documents-row[data-item-ref="${ref}"]`).click();
    const target = join(out, 'Présentation de lancement v1.pdf');
    await stubSaveDialog(app, target);
    const doc = page.locator(`.documents-document[data-document-ref="${ref}"]`);
    await doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Exporter en PDF…' }).click();
    await expect(page.getByText(/Version 1 exportée en PDF par LibreOffice/)).toBeVisible({ timeout: 180_000 });

    expect(readFileSync(target).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const text = spawnSync('pdftotext', [target, '-'], { encoding: 'utf8' });
    expect(text.status, text.stderr).toBe(0);
    expect(text.stdout.replace(/\s+/g, ' ')).toContain('A-1 Recenser les besoins');
    expect(TAG.test(text.stdout)).toBe(false);
    // Le fichier de l'espace n'a pas été réécrit : mêmes octets, repères gardés.
    expect(createHash('sha256').update(readFileSync(versionPath)).digest('hex')).toBe(before);
    expect(readZipPart(versionPath, 'ppt/slides/slide2.xml')).toMatch(MARK);
  } finally {
    await app.close();
  }
});
