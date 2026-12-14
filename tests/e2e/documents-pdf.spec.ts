/**
 * Chantier L, mission 4, FMT-4 — export PDF d'une version de document depuis l'application assemblée, avec un
 * convertisseur **simulé** désigné par `PROJECT_OS_CONVERTER` (jamais une conversion réelle) : état « disponible »
 * dans « Formats pris en charge », action « Exporter en PDF… » d'une version, fichier écrit à l'emplacement choisi
 * (boîte de dialogue simulée). Puis sans convertisseur : état « aucun », refus affiché, rien d'écrit.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { writeFakeConverter } from '../fixtures/formats/fake-converter';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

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

// CH-88 : `PROJECT_OS_CONVERTER` est un aiguillage de développement ignoré en empaqueté (SEC-A-1) : le
// convertisseur simulé ne peut pas être désigné — l'exécutable cherche un convertisseur réel sur le poste
// (aucun LibreOffice présent ici : la branche « sans convertisseur » seule resterait jouable). Réservé au
// développement.
test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage PROJECT_OS_CONVERTER ignoré en empaqueté (CH-88)');

async function setUp(page: Page, name: string, dir: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(join(dir, name));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'test.documents' });
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte', 'note.docx'), title: 'Note de cadrage' });
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Refonte intranet' }).first().click();
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
}

test('version d’un document : « Exporter en PDF… » avec un convertisseur simulé ; état affiché (formats:pdf:export)', async () => {
  const s = sandbox();
  const out = mkdtempSync(join(s.userData, '..', 'pdf-'));
  const saved = process.env['PROJECT_OS_CONVERTER'];
  process.env['PROJECT_OS_CONVERTER'] = writeFakeConverter(mkdtempSync(join(s.userData, '..', 'conv-')));
  try {
    const { app, page } = await launch(s);
    await setUp(page, 'Espace PDF', s.workspaces);
    const target = join(out, 'Note de cadrage v1.pdf');
    await stubSaveDialog(app, target);
    const doc = page.locator('.documents-document[data-document-ref="N-1"]');
    await doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Exporter en PDF…' }).click();
    await expect(page.getByText(/Version 1 exportée en PDF par LibreOffice 24\.8\.0\.1/)).toBeVisible();
    expect(readFileSync(target).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    // Fichier existant choisi dans la fenêtre d'enregistrement : remplacement confirmé (R-41), transmis au module (MC18-L-3).
    writeFileSync(target, 'ancien contenu');
    await doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Exporter en PDF…' }).click();
    await expect(page.getByText(/Version 1 exportée en PDF par LibreOffice 24\.8\.0\.1 \(fichier existant remplacé\)/)).toBeVisible();
    expect(readFileSync(target).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    // Fichier dérivé : toujours une seule version.
    await expect(doc.locator('tr[data-version]')).toHaveCount(1);
    // Aperçu fidèle : PDF montré dans son dossier (affichage du dossier simulé).
    await app.evaluate(({ shell }) => {
      (shell as unknown as Record<string, unknown>).showItemInFolder = (p: string) => {
        (globalThis as unknown as { opened?: string }).opened = p;
      };
    });
    await doc.locator('tr[data-version="1"]').getByRole('button', { name: 'Aperçu fidèle (PDF)' }).click();
    await expect(page.getByText(/Aperçu fidèle de la version 1 prêt/)).toBeVisible();
    const opened = await app.evaluate(() => (globalThis as unknown as { opened?: string }).opened);
    expect(opened).toMatch(/project-os-apercus-[^\\/]+[\\/].+-v1\.pdf$/);
    expect(readFileSync(opened!).subarray(0, 5).toString('latin1')).toBe('%PDF-');

    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Formats pris en charge', exact: true }).click();
    await expect(page.locator('[data-converter-state="available"]')).toContainText('disponible');
    await expect(page.locator('.documents-formats-table tr[data-format="pdf"][data-module="documents"] td[data-operation="export"]')).toHaveText('pris en charge avec convertisseur');
    await expect(page.locator('.documents-formats-tech tr[data-format="pdf"][data-module="documents"] td[data-operation="export"]')).toHaveText('couvert F3 avec convertisseur');
    await expect(page.locator('.documents-formats-tech tr[data-format="pdf"][data-module="documents"] td[data-operation="preview"]')).toHaveText('couvert F3 avec convertisseur');
    await app.close();
    // Purge à la sortie de l'application (écouteur `exit`, MC11-L-2) : dossier privé des aperçus retiré.
    expect(existsSync(dirname(opened!))).toBe(false);

    // Sans convertisseur : état « aucun », refus affiché, rien d'écrit.
    process.env['PROJECT_OS_CONVERTER'] = 'none';
    const s2 = sandbox();
    const second = await launch(s2);
    await setUp(second.page, 'Espace sans convertisseur', s2.workspaces);
    const refused = join(out, 'refus.pdf');
    await stubSaveDialog(second.app, refused);
    const doc2 = second.page.locator('.documents-document[data-document-ref="N-1"]');
    await doc2.locator('tr[data-version="1"]').getByRole('button', { name: 'Exporter en PDF…' }).click();
    await expect(doc2.getByText(/Export PDF : à faire sur ce poste, faute de convertisseur pour les textes/)).toBeVisible();
    expect(existsSync(refused)).toBe(false);
    await second.page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Formats pris en charge', exact: true }).click();
    await expect(second.page.locator('[data-converter-state="absent"]')).toContainText('aucun');
    await second.app.close();
  } finally {
    if (saved === undefined) delete process.env['PROJECT_OS_CONVERTER'];
    else process.env['PROJECT_OS_CONVERTER'] = saved;
  }
});
