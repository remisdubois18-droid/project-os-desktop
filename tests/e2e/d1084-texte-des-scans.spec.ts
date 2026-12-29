/**
 * D-1084 : dans l'application assemblée, le texte d'un scan est reconnu dans la page en bac à sable, avec le moteur livré, et trouvé par
 * la recherche : un PDF scanné en noir et blanc (codage des télécopies), légèrement penché, et une photo de page couchée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

test('D-1084 : un PDF scanné et une photo de page se trouvent par leur texte', async () => {
  test.setTimeout(150_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await api(page, 'workspace.create', { directory: join(s.workspaces, 'Scans'), name: 'Scans', password: 'essai-chiffrement' });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Rénovation', methodKey: 'builtin.simple' });
  const scans = resolve('tests/fixtures/scans');
  await api(page, 'documents.importFile', { projectId: project.id, typeKey: 'document', sourcePath: join(scans, 'pv-scanne.pdf'), title: 'Procès-verbal' });
  const card = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Lever les réserves' });
  await api(page, 'cardfile.add', { itemId: card.id, sourcePath: join(scans, 'pv-couche.jpg') });

  const found = async () => (await api<{ hits: { kind: string; title: string }[] }>(page, 'search.run', { query: 'onduleurs défectueux' })).hits.map((h) => `${h.kind} ${h.title}`).sort();
  await expect.poll(found, { timeout: 90_000, intervals: [1000] }).toEqual(['document Procès-verbal', 'file pv-couche.jpg']);

  await page.reload();
  await page.getByRole('button', { name: /Rechercher ou demander/ }).first().click();
  await page.keyboard.type('onduleurs défectueux');
  await expect(page.getByText('Procès-verbal').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/d1084-recherche.png' });
  await app.close();
});
