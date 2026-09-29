/**
 * Chantier N, mission 3 (ADR-N8) dans l'application assemblée : panneau d'extension dans l'accueil de l'espace
 * (emplacement P3-7). Cadre rendu par l'application (nom, identifiant, « non vérifiée » ou éditeur vérifié, « contenu
 * fourni par l'extension ») ; rien avant « Afficher » ; dans le Cloud (root, `--no-sandbox`) l'exécution échoue
 * explicitement et rien n'est affiché que l'issue (T14). Le parcours positif est dans `extensions-host.spec.ts`.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { launch, sandbox, shot } from './app';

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

test('panneau d’extension dans l’accueil : cadre de l’application, rien avant « Afficher », échec explicite sans isolation', async () => {
  const s = sandbox();
  const ext = buildCodeExtension(join(s.root, 'panneau.posext'), "await pos.call('ui.render', { blocks: [{ kind: 'heading', text: 'Suivi' }] }); return 1;", {
    id: 'exemple.panneau',
    name: 'Panneau <b>démo</b>',
    permissions: ['ui.panel'],
    sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' },
  });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Panneaux');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Panneaux'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const i = await api<{ checksum: string }>(page, 'extensions.inspect', { path: ext });
  await api(page, 'extensions.install', { path: ext, checksum: i.checksum, grants: [{ permission: 'ui.panel', scope: { kind: 'workspace' } }] });
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  const panel = page.getByRole('article', { name: 'Panneau de l’extension exemple.panneau' });
  await expect(panel).toBeVisible();
  // Cadre : nom affiché comme texte, identifiant, éditeur vérifié, « contenu fourni par l'extension ».
  await expect(panel).toContainText('Panneau de l’extension « Panneau <b>démo</b> » (exemple.panneau)');
  await expect(panel).toContainText('éditeur vérifié : Éditeur de démonstration');
  await expect(panel).toContainText('contenu fourni par l’extension');
  await expect(panel.locator('b')).toHaveCount(0);
  await expect(panel).not.toContainText('Suivi');
  await panel.getByRole('button', { name: 'Afficher' }).click();
  const isolation = await api<{ available: boolean }>(page, 'extensions.isolation', {});
  if (!isolation.available) {
    // Cloud (root, --no-sandbox) : échec explicite, rien d'autre que l'issue.
    await expect(panel).toContainText(/Rien n’est affiché : exécution .*Exécution impossible/);
    await expect(panel).not.toContainText('Suivi');
  } else {
    // Bac à sable actif : description publiée par le processus isolé, rendue par l'application.
    await expect(panel.getByRole('heading', { name: 'Suivi' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Actualiser' })).toBeVisible();
  }
  await shot(page, 'extensions-panel-01-accueil');
  await app.close();
});
