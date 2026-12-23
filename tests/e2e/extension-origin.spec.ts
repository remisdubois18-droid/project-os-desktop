/**
 * Écart EC-29 (réponse I-1) : l'origine « issue de l'extension … » d'une méthode et d'un modèle apportés par une
 * extension est visible hors de la section « Extensions » : Méthodes (liste et fiche de la version), assistant de
 * projet, bibliothèque des modèles ; après une désactivation, l'état de l'extension est indiqué.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { EXT_ID, buildExtension, neutralDocx } from '../fixtures/extensions/builder';
import { launch, sandbox, autoriserExtensionsNonSignees } from './app';
import { rubrique, nouveauProjet } from './helpers/espaces';

const nav = (page: Page, name: string) => rubrique(page, name);

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

test('origine « extension » visible dans les méthodes, l’assistant de projet et la bibliothèque des modèles (EC-29)', async () => {
  const s = sandbox();
  const file = buildExtension(join(s.root, 'suivi-leger.posext'), { templates: [{ name: 'Fiche de synthèse', docx: neutralDocx(s.root) }] });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Origines');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Origines'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await autoriserExtensionsNonSignees(page);
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Origines');

  // Installation confirmée par l'API (le parcours d'installation à l'écran est couvert par extensions.spec.ts).
  const inspection = await api<{ checksum: string }>(page, 'extensions.inspect', { path: file });
  await api(page, 'extensions.install', { path: file, checksum: inspection.checksum });
  const origin = 'issue de l’extension « Suivi léger (exemple) » 1.0.0';

  // Méthodes : liste, puis fiche de la version.
  await nav(page, 'Méthodes');
  const row = page.locator('tbody tr', { hasText: 'Suivi léger' });
  await expect(row.locator('[data-origin="extension"]')).toHaveText(origin);
  await row.getByRole('button', { name: /^Consulter/ }).click();
  await expect(page.locator('.project-meta [data-origin="extension"]')).toHaveText(origin);

  // Assistant de projet : la méthode proposée dit d'où elle vient.
  await nav(page, 'Projets');
  await nouveauProjet(page);
  const wizard = page.getByRole('dialog');
  await expect(wizard.locator('label', { hasText: 'Suivi léger' }).locator('[data-origin="extension"]')).toContainText(origin);
  await wizard.getByRole('button', { name: 'Annuler' }).click();

  // Bibliothèque des modèles.
  await nav(page, 'Modèles de documents');
  await expect(page.locator('[data-template="Fiche de synthèse"]')).toContainText(origin);

  // Désactivation : l'état de l'extension accompagne l'origine (la version de méthode reste consultable).
  await api(page, 'extensions.disable', { id: EXT_ID, reason: 'Essai de l’origine affichée' });
  await nav(page, 'Méthodes');
  await expect(page.locator('tbody tr', { hasText: 'Suivi léger' }).locator('[data-origin="extension"]')).toHaveText(`${origin}, désactivée`);
  await app.close();
});
