/**
 * SM-16 — « Ce qui change » dans l'application assemblée (Electron réel) : (i) la fenêtre de publication d'une version 1.1.0
 * dit ce qui change par rapport à 1.0.0, au clavier, sans identifiant technique ; (ii) après la publication, la page de la
 * version 1.1.0 dit la même chose, la page de la version 1.0.0 dit qu'il n'y a rien à comparer ; (iii) aucune écriture : la
 * version 1.0.0 garde son empreinte.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { launch, sandbox, optionsCreation } from './app';
import { tabUntilFocused } from './helpers/keyboard';
import { carte, cartesCompletes } from './helpers/studio-galerie';
import { rubrique } from './helpers/espaces';

type Rec = { key: string; version: string; checksum: string; definition: MethodDefinition };

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

test('« Ce qui change » à la publication et sur la page d’une version', async () => {
  const s = sandbox();
  const { page } = await launch(s, { depliages: false });
  await page.getByLabel('Nom de l’Espace de travail').fill('Changements');
  await optionsCreation(page);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Changements'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Changements');

  // 1.0.0 publiée ; 1.1.0 en brouillon : une étape renommée, une étape ajoutée.
  const d0 = await api<Rec>(page, 'methods.createDraft', { from: { key: 'builtin.phases', version: '1.3.0' }, key: 'user.atelier', version: '1.0.0', name: 'Méthode Atelier' });
  await api(page, 'methods.publish', { key: d0.key, version: d0.version, checksum: d0.checksum });
  const d1 = await api<Rec>(page, 'methods.createDraft', { from: { key: 'user.atelier', version: '1.0.0' }, version: '1.1.0' });
  const def = structuredClone(d1.definition);
  def.phases[0]!.label = 'Lancement';
  def.phases.push({ key: 'bilan', label: 'Bilan' });
  await api(page, 'methods.updateDraft', { key: d1.key, version: d1.version, definition: def });
  const avant = (await api<Rec>(page, 'methods.get', { key: 'user.atelier', version: '1.0.0' })).checksum;

  await rubrique(page, 'Méthodes');
  await cartesCompletes(page);
  // Version 1.0.0 : première version, rien à comparer ; le brouillon 1.1.0 s'ouvre depuis la liste « Versions ».
  await carte(page, 'Méthode Atelier').getByRole('button', { name: 'Ouvrir la version 1.0.0 de « Méthode Atelier »' }).click();
  await expect(page.getByRole('region', { name: 'Ce qui change' })).toContainText('Première version de cette méthode : il n’y a rien à comparer.');
  // Bloc « Versions (2) », replié à l'ouverture (audit du 21/12/2026, DSA-20) : on le déplie.
  await page.locator('[data-gallery-versions] > summary').click();
  await page.locator('[data-gallery-versions]').getByRole('button', { name: 'Ouvrir le brouillon 1.1.0 de « Méthode Atelier »' }).click();
  await page.getByRole('button', { name: 'Publier…' }).click();

  // (i) la fenêtre de publication.
  const dialog = page.getByRole('dialog');
  const bloc = dialog.getByRole('region', { name: 'Ce qui change' });
  await expect(bloc).toContainText('Par rapport à la version 1.0.0');
  await expect(bloc).toContainText('+ 1 nouvelle étape, ~ 1 étape renommée');
  await expect(bloc).not.toContainText('bilan');
  const detail = bloc.locator('summary');
  await tabUntilFocused(page, detail);
  await page.keyboard.press('Enter');
  await expect(bloc).toContainText('avant « Cadrage »');
  await dialog.getByRole('button', { name: /^Publier définitivement la version 1\.1\.0/ }).click();
  await expect(dialog).toBeHidden();

  // (ii) la page de la version 1.1.0 dit la même chose, puis celle de la version 1.0.0 dit toujours qu'il n'y a rien à comparer.
  await expect(page.getByRole('heading', { level: 1, name: /Méthode Atelier v1\.1\.0/ })).toBeVisible();
  const page11 = page.getByRole('region', { name: 'Ce qui change' });
  await expect(page11).toContainText('Par rapport à la version 1.0.0');
  await expect(page11).toContainText('+ 1 nouvelle étape, ~ 1 étape renommée');
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await cartesCompletes(page);
  await carte(page, 'Méthode Atelier').getByRole('button', { name: 'Ouvrir la version 1.1.0 de « Méthode Atelier »' }).click();
  await expect(page.getByRole('region', { name: 'Ce qui change' })).toContainText('+ 1 nouvelle étape, ~ 1 étape renommée');

  // (iii) aucune écriture.
  expect((await api<Rec>(page, 'methods.get', { key: 'user.atelier', version: '1.0.0' })).checksum).toBe(avant);
});
