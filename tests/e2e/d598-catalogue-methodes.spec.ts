/**
 * D-598, dans l'application assemblée : chercher une méthode, en tirer une d'un projet, voir ses projets, les passer ensemble à une
 * nouvelle version, ouvrir la fiche à imprimer.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { nouvelleMethode } from './helpers/studio-galerie';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

type Ref = { id: string; key: string; version: string; checksum: string; rev: number };
const publier = async (page: Page, m: { key: string; version: string }) => api(page, 'methods.publish', { key: m.key, version: m.version });

test('D-598 : catalogue des méthodes', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Catalogue');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Catalogue'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Catalogue');
  const modele = await api<Ref>(page, 'projects.create', { name: 'Salle de réunion', methodKey: 'builtin.simple' });
  for (const title of ['Choisir le mobilier', 'Commander l’écran']) await api(page, 'items.create', { projectId: modele.id, typeKey: 'action', title });

  // Recherche : sans accents, sur le nom ou une étape.
  await rubrique(page, 'Méthodes');
  const cherche = page.getByLabel('Rechercher une méthode');
  await cherche.fill('methode SIMPLE');
  await expect(page.getByText('1 méthode trouvée')).toBeVisible();
  await expect(page.locator('.studio-gallery-card')).toHaveCount(1);
  await shot(page, 'd598-01-recherche');
  await cherche.fill('introuvable');
  await expect(page.getByText('Aucune méthode ne correspond à cette recherche.')).toBeVisible();
  await cherche.fill('');

  // Méthode tirée du projet.
  await nouvelleMethode(page);
  await page.getByRole('button', { name: 'Partir d’un projet' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Projet/).selectOption({ label: 'Salle de réunion' });
  await expect(dialog.locator('[data-from-project-result]')).toHaveText('2 éléments repris.');
  await dialog.getByLabel('Nom de la méthode').fill('Aménagement type');
  await shot(page, 'd598-02-partir-d-un-projet');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Aménagement type v1\.0\.0/ })).toBeVisible();
  const list = await api<Ref[]>(page, 'methods.list', { includeDrafts: true });
  const draft = list.find((m) => (m as unknown as { name: string }).name === 'Aménagement type')!;
  await publier(page, draft);

  // Deux projets sur 1.0.0, puis une version 1.1.0 au même contenu.
  for (const name of ['Salle A', 'Salle B']) await api(page, 'projects.create', { name, methodKey: draft.key });
  const next = await api<Ref>(page, 'methods.createDraft', { from: { key: draft.key, version: '1.0.0' }, version: '1.1.0' });
  await publier(page, next);

  await rubrique(page, 'Projets');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Ouvrir la version 1.1.0 de « Aménagement type »' }).click();
  await expect(page.getByRole('heading', { name: 'Projets (2)' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Salle A/ })).toContainText('Version 1.1.0 disponible');
  await shot(page, 'd598-03-projets');
  await page.getByRole('button', { name: 'Passer des projets à la version 1.1.0…' }).click();
  await expect(dialog.getByText('Prêt à passer')).toHaveCount(2);
  await dialog.getByLabel(/Salle B/).uncheck();
  await shot(page, 'd598-04-passage-groupe');
  await dialog.getByRole('button', { name: 'Passer 1 projet' }).click();
  await expect(dialog.getByText('1 projet passé.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(page.getByRole('row', { name: /Salle A/ })).toContainText('À jour');
  await expect(page.getByRole('row', { name: /Salle B/ })).toContainText('Version 1.1.0 disponible');

  // Fiche à imprimer : la fenêtre, puis le vrai PDF écrit par l'application.
  await page.getByRole('button', { name: 'Fiche à imprimer…' }).click();
  await expect(page.getByRole('dialog', { name: 'Fiche de la méthode' })).toBeVisible();
  await shot(page, 'd598-05-fiche');
  await page.keyboard.press('Escape');
  const pdf = await api<{ tables: number }>(page, 'documents.exportMethod', { key: 'builtin.phases', version: '1.13.0', format: 'pdf', targetPath: join(s.root, 'fiche.pdf') });
  expect(pdf.tables).toBeGreaterThan(5);
  await app.close();
});
