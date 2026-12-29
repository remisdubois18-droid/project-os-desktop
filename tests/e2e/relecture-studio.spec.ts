/**
 * Relecture d'ensemble de la version 2, Studio dans l'application assemblée : brouillon de méthode repris après un arrêt brutal
 * (coupures-5), et abandon qui n'est plus proposé ensuite.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { arretBrutal, launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { ouvrirToutesLesVersions } from './helpers/studio-galerie';

const gardes = (page: Page) =>
  page.evaluate(async () => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke('ui.waitingDrafts' as never, {} as never);
    return r.ok ? (r.data as { kind: string }[]).filter((d) => d.kind === 'method').length : -1;
  });
const nomEtape = (page: Page) => page.getByLabel('Nom de l’étape', { exact: true });

test('arrêt brutal : le brouillon de méthode se retrouve, se reprend et s’enregistre ; un abandon ne revient pas', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const first = await launch(s);
  await first.page.getByLabel('Nom de l’Espace de travail').fill('Coupure');
  await first.page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Coupure'));
  await first.page.locator('#ws-password').fill('essai-chiffrement');
  await first.page.locator('#ws-password2').fill('essai-chiffrement');
  await first.page.locator('#ws-remember').check();
  await first.page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(first.page.locator('.sidebar-ws-name')).toHaveText('Coupure');
  await rubrique(first.page, 'Méthodes');
  await ouvrirToutesLesVersions(first.page);
  await first.page.getByRole('button', { name: /^Copier «\sMéthode par phases\s» v/ }).last().click();
  await first.page.getByRole('dialog').getByLabel('Nom de la méthode').fill('Méthode coupée');
  await first.page.getByRole('dialog').getByRole('button', { name: 'Créer le brouillon' }).click();
  await first.page.getByRole('region', { name: 'Frise des étapes' }).getByRole('button', { name: /^1\. / }).click();
  await nomEtape(first.page).fill('Étape écrite avant la coupure');
  await expect.poll(() => gardes(first.page), { timeout: 20_000 }).toBe(1);
  await arretBrutal(first.app);

  const { app, page } = await launch(s);
  const annonce = page.locator('[data-interrupted-draft]');
  await expect(annonce).toContainText('Méthode coupée');
  await annonce.getByRole('button', { name: /^Ouvrir/ }).click();
  const frise = page.getByRole('region', { name: 'Frise des étapes' });
  await expect(frise).not.toContainText('Étape écrite avant la coupure');
  // Publier sans répondre rendrait le texte gardé introuvable : l'écran le demande d'abord.
  await page.getByRole('button', { name: 'Publier…' }).click();
  await expect(page.getByText('Publication impossible')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.locator('[data-waiting-draft]').getByRole('button', { name: 'Reprendre ce brouillon' }).click();
  await expect(frise).toContainText('Étape écrite avant la coupure');
  await expect(page.locator('[data-waiting-draft]')).toBeHidden();
  await shot(page, 'relecture-studio-brouillon-repris');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await expect.poll(() => gardes(page)).toBe(0);

  // Quitter sans enregistrer : la copie part avec les modifications.
  await frise.getByRole('button', { name: /^1\. / }).click();
  await nomEtape(page).fill('Étape abandonnée');
  await expect.poll(() => gardes(page), { timeout: 20_000 }).toBe(1);
  await page.getByRole('button', { name: 'Retour aux méthodes' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /sans enregistrer|Abandonner|Quitter/ }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await expect.poll(() => gardes(page)).toBe(0);
  await app.close();
});
