/**
 * T10b — commentaires et notes de réunion dans « Rechercher », application assemblée : le commentaire et les notes sont trouvés,
 * un clic ouvre la fiche. Le cas du compte qui ne lit pas les commentaires a été retiré avec le travail en équipe (D-313).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';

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

const TITLE = 'Rechercher ou demander';
const dialog = (page: Page) => page.getByRole('dialog', { name: TITLE });
const field = (page: Page) => dialog(page).getByRole('combobox', { name: TITLE });
const options = (page: Page) => dialog(page).getByRole('listbox').getByRole('option');
const status = (page: Page) => dialog(page).getByRole('status');
const searchButton = (page: Page) => page.getByRole('navigation', { name: 'Parties de l’application' }).getByRole('button', { name: 'Rechercher ou demander', exact: true });

test('commentaires et notes de réunion : trouvés par « Rechercher », un clic ouvre la fiche', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Équipe');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Equipe'));
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Projet pomme', methodKey: 'builtin.simple', methodVersion: '1.3.0', fields: {} });
  const carte = await api<{ id: string }>(page, 'items.create', { projectId: p.id, typeKey: 'action', title: 'Plan des cartons' });
  await api(page, 'comment.add', { itemId: carte.id, text: 'Relancer le fournisseur de palettes demain.' });
  const reunion = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: p.id, title: 'Comité de suivi', date: '2026-10-10' });
  await api(page, 'meetings.updateNotes', { meetingId: reunion.meeting.id, generalNotes: 'Décision sur le calendrier de bascule.' });

  // Le choix du menu se propose à la création de l'espace (on le remet à plus tard).
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  // Le compte qui lit tout : le commentaire et les notes sont trouvés ; un clic ouvre la carte.
  await searchButton(page).click();
  await field(page).fill('fournisseur');
  await expect(status(page)).toHaveText('1 résultat');
  await expect(dialog(page).getByRole('group', { name: 'Commentaires' }).getByRole('option')).toContainText('sur l’élément « Plan des cartons »');
  await field(page).fill('bascule');
  await expect(options(page).filter({ hasText: 'Comité de suivi' })).toHaveCount(1);
  await field(page).fill('fournisseur');
  // La rubrique « Fournisseurs et marchés » (D-786) se propose avant : le commentaire se prend dans son groupe.
  const commentaire = dialog(page).getByRole('group', { name: 'Commentaires' }).getByRole('option');
  await expect(commentaire).toContainText('sur l’élément « Plan des cartons »');
  await commentaire.click();
  await expect(dialog(page)).toBeHidden();
  await expect(page.getByRole('dialog').getByLabel('Titre')).toHaveValue('Plan des cartons');
  await page.keyboard.press('Escape');

  await app.close();
});
