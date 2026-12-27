/**
 * D-646 et D-649 (audit de l'interface du 27/12/2026) — application assemblée :
 * 1) le geste principal d'une rubrique est toujours au même endroit, à droite du titre, et seul de son espèce ;
 * 2) au clavier, il vient après le titre et avant le contenu de la rubrique ;
 * 3) la fenêtre s'ouvre dans la couleur du dernier thème montré : pas d'éclair blanc en sombre.
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { WINDOW_BACKGROUND } from '../../src/core/ui/window-background';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

const RUBRIQUES = ['Actions', 'Budget', 'Points d’avancement', 'Imports', 'Sondages', 'Automatismes', 'Registre des décisions', 'Réunions', 'Documents', 'Schémas'];

test('geste principal à droite du titre, seul et au même endroit ; fenêtre ouverte dans la couleur du thème', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await api(page, 'projects.create', { name: 'Projet gestes', methodKey: 'builtin.simple' });
    await page.keyboard.press('Escape');
    await ouvrirProjet(page, 'Projet gestes');

    const main = page.locator('main.content');
    for (const nom of RUBRIQUES) {
      await ongletProjet(page, nom, { exact: true });
      const geste = main.locator('.btn-primary:visible');
      await expect(geste, nom).toHaveCount(1);
      await expect(main.locator('.project-header .btn-primary:visible'), nom).toHaveCount(1);
      const place = (await page.evaluate(`(() => {
        const b = document.querySelector('main.content .project-header .btn-primary');
        const h1 = document.querySelector('main.content h1');
        const panel = document.querySelector('main.content .tab-panel');
        const after = (x, y) => (x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        const a = b.getBoundingClientRect(), t = h1.getBoundingClientRect();
        return { ecart: Math.abs(a.top - t.top), aDroite: a.left > t.right, ordre: after(h1, b) && after(b, panel) };
      })()`)) as { ecart: number; aDroite: boolean; ordre: boolean };
      expect(place.ecart, nom).toBeLessThan(24);
      expect(place.aDroite, nom).toBe(true);
      expect(place.ordre, nom).toBe(true);
    }

    // Le thème sombre choisi : la fenêtre en garde la couleur pour le lancement suivant.
    const fond = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getBackgroundColor().toLowerCase());
    expect(await fond()).toBe(WINDOW_BACKGROUND.light);
    await page.evaluate(`localStorage.setItem('projectos.ui.theme', 'sombre')`);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect.poll(fond).toBe(WINDOW_BACKGROUND.dark);
    // Dossier lu de l'application : installée, elle ne prend pas celui de l'essai.
    const fichier = join(await app.evaluate(({ app: a }) => a.getPath('userData')), 'window-state.json');
    await expect.poll(() => (existsSync(fichier) ? (JSON.parse(readFileSync(fichier, 'utf8')) as { background?: string }).background : null)).toBe(WINDOW_BACKGROUND.dark);
    await app.close();
    ({ app, page } = await launch(s));
    expect(await fond()).toBe(WINDOW_BACKGROUND.dark);
    // Retour au thème clair : retenu lui aussi.
    await page.evaluate(`localStorage.setItem('projectos.ui.theme', 'clair')`);
    await page.reload();
    await expect.poll(fond).toBe(WINDOW_BACKGROUND.light);
  } finally {
    await app.close();
  }
});
