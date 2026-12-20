/**
 * Décision Q-23, demande L-17 — impression réelle dans l'application construite : chemin `main.ts` → `BackendApp` →
 * `ctx.print` → imprimeur du processus principal (`src/main/print-host.ts`, coordination). Vue de la méthode
 * (`documents.exportView`, format `pdf`, action « Exporter… » de la vue) et planning importé comme pièce (« Exporter le
 * planning en PDF… » de la version) : fichiers PDF réels écrits à l'emplacement choisi (fenêtre d'enregistrement simulée). Refus
 * nommé : pas un planning.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { plusVersion } from './helpers/documents-gestes';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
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

const isPdf = (file: string) => readFileSync(file).subarray(0, 5).toString('latin1') === '%PDF-';

test('vue et planning exportés en PDF par l’impression intégrée de l’application construite (formats:pdf:export)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace PDF');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace PDF'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: 'test.documents' });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recenser les besoins', fields: {} });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: '<script>alert(1)</script> à vérifier', fields: {} });

  // 1. Vue en PDF par l'action « Exporter… » de la vue.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Actions', { exact: true });
  const viewPdf = join(s.root, 'actions.pdf');
  await stubSaveDialog(app, viewPdf);
  await page.locator('[data-view-export="actions"]').click();
  const dialog = page.getByRole('dialog', { name: 'Exporter la vue « Actions »' });
  await dialog.getByLabel('Format').selectOption('pdf');
  await dialog.getByRole('button', { name: 'Choisir l’emplacement et exporter' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/Vue exportée : 2 ligne/)).toBeVisible({ timeout: 60_000 });
  expect(isPdf(viewPdf)).toBe(true);

  // 2. Planning importé comme pièce : « Exporter le planning en PDF… » de la version.
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'pieces', 'planning.mpx'), title: 'Planning' });
  await ongletProjet(page, 'Documents', { exact: true });
  await page.locator('.documents-row[data-item-ref="N-1"]').click();
  const planningPdf = join(s.root, 'planning.pdf');
  await stubSaveDialog(app, planningPdf);
  await plusVersion(page, 1);
  await expect(page.locator('[data-export-planning-pdf="1"]')).toHaveText('Exporter le planning en PDF…');
  await page.locator('[data-export-planning-pdf="1"]').click();
  await expect(page.getByText(/Planning de la version 1 exporté en PDF \(2 tâches, 1 ressource\)/)).toBeVisible({ timeout: 60_000 });
  expect(isPdf(planningPdf)).toBe(true);
  await shot(page, 'l04-export-planning-pdf');

  // 3. Refus nommé par l'API réelle : un document qui n'est pas un planning.
  const note = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte', 'note.docx'), title: 'Note' });
  await expect(api(page, 'documents.exportPlanningPdf', { documentId: note.item.id, targetPath: join(s.root, 'refus.pdf') })).rejects.toThrow(/UNSUPPORTED : Export du planning en PDF : « .*\.docx » n’est pas un planning \(MPX ou XML de projet\)\./u);
  await app.close();
});
