/**
 * FIN-B2 — lancement de l'application SANS `--no-sandbox` (utilisateur non root), pour que l'environnement isolé des
 * extensions à code soit vérifié par l'application elle-même. `tests/e2e/app.ts` ajoute toujours `--no-sandbox` sous
 * Linux et n'est pas à ce lot : ce fichier neuf n'en change rien (exception justifiée, fiche FIN-B2).
 */
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { cheminsChoisisEnv, menuComplet, type Sandbox } from '../app';

/** Même dépliage que `app.ts` (rubriques rangées sous « Plus »), recopié : ce lanceur n'importe rien de privé d'`app.ts`. */
const DEPLIER = `(() => {
  const vus = new WeakSet();
  const ouvrir = () => {
    for (const d of Array.from(document.querySelectorAll('details.sidebar-more, details.welcome-more, details.studio-more, details.studio-reglages'))) {
      if (vus.has(d)) continue;
      vus.add(d);
      d.open = true;
    }
  };
  const demarrer = () => { new MutationObserver(ouvrir).observe(document.documentElement, { childList: true, subtree: true }); ouvrir(); };
  if (document.documentElement) demarrer(); else document.addEventListener('DOMContentLoaded', demarrer, { once: true });
})();`;

export async function launchIsolated(s: Sandbox): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    chromiumSandbox: true,
    args: [resolve('dist/main/main.js')],
    env: { ...process.env, PROJECT_OS_USER_DATA: s.userData, PROJECT_OS_WORKSPACES_DIR: s.workspaces, ...cheminsChoisisEnv() },
  });
  const page = await app.firstWindow();
  await menuComplet(page);
  await page.context().addInitScript(DEPLIER);
  await page.evaluate(DEPLIER);
  page.on('pageerror', (e) => console.error('[renderer error]', e));
  await page.waitForLoadState('domcontentloaded');
  return { app, page };
}
