/**
 * Chantier N, mission 3 (lot X3, partie 2) dans l'application assemblée : accord de la permission « Planification »
 * (intervalle saisi, borné, aucun intervalle par défaut) et affichage de l'accord (intervalle, compte, prochaine
 * échéance). Exécution dans le Cloud : échec explicite (voir `extensions-code.spec.ts`).
 *
 * Plateforme (REV-IA-5 a, SEC-6) : là où la règle du produit désactive les extensions à code
 * (`codeExtensionsDisabledMessage`, `src/core/extensions/platform.ts`), aucune fenêtre d'accord ne s'ouvre : l'essai est
 * sauté (précondition absente) ; le refus lui-même est vérifié par `extensions-code.spec.ts`.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { codeExtensionsDisabledMessage } from '../../src/core/extensions/platform';
import { buildCodeExtension, publisherKey } from '../fixtures/extensions/builder';
import { launch, sandbox, shot, autoriserExtensionsNonSignees } from './app';
import { rubrique } from './helpers/espaces';

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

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

test('planification : intervalle saisi et borné, accord affiché avec le compte et la prochaine échéance', async () => {
  const codeRefusal = codeExtensionsDisabledMessage(process.platform);
  test.skip(codeRefusal !== null, `Extensions à code désactivées sur ce système (REV-IA-5 a, SEC-6) : aucune fenêtre d’accord, refus vérifié par extensions-code.spec.ts. ${codeRefusal ?? ''}`);
  const s = sandbox();
  const ext = buildCodeExtension(join(s.root, 'planif.posext'), 'return 1;', {
    id: 'exemple.planif',
    name: 'Planifiée',
    permissions: ['schedule'],
    sign: { key: publisherKey(), publisher: 'Éditeur de démonstration' },
  });
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Planif');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Planif'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await autoriserExtensionsNonSignees(page);
  await rubrique(page, 'Extensions');
  await stubOpenDialog(app, ext);
  await page.getByRole('button', { name: 'Installer une extension…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Parcourir…' }).click();
  const consent = dialog.getByLabel('Accord des permissions');
  const install = dialog.getByRole('button', { name: 'Installer l’extension' });
  await consent.getByLabel(/Accorder «\sPlanification\s»/).check();
  // Aucun intervalle par défaut ; hors bornes : installation impossible.
  await expect(install).toBeDisabled();
  const every = consent.getByLabel('Intervalle des exécutions planifiées (minutes)');
  await every.fill('5');
  await expect(install).toBeDisabled();
  await every.fill('30');
  await expect(install).toBeEnabled();
  await shot(page, 'extensions-schedule-01-accord');
  await install.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const detail = await api<{ grants: { permission: string; schedule: { everyMinutes: number; nextDueAt: string | null } | null }[] }>(page, 'extensions.get', { id: 'exemple.planif' });
  expect(detail.grants).toEqual([expect.objectContaining({ permission: 'schedule', schedule: { everyMinutes: 30, nextDueAt: expect.any(String) } })]);
  await expect(page.getByRole('region', { name: 'Exécution isolée' })).toContainText(/Toutes les 30 min, au nom de .* prochaine échéance/);
  await app.close();
});
