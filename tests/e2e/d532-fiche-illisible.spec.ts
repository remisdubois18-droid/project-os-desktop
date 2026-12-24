/** D-532 : une fiche que l'application ne sait pas lire se dit en tête du projet, avec sa référence, la raison et quoi faire ; à l'impression et au portefeuille aussi. */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { openWorkspaceDbWithPassword } from '../helpers/backend';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const MOT = 'essai-chiffrement';

test('le projet dit qu’une fiche manque, et laquelle', async () => {
  const s = sandbox();
  const dir = join(s.workspaces, 'Espace');
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace');
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill(MOT);
  await page.locator('#ws-password2').fill(MOT);
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace');
  const refs = await page.evaluate(async () => {
    const pont = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const faire = async <T>(method: string, params: unknown): Promise<T> => {
      const r = await pont.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    };
    const projet = await faire<{ id: string }>('projects.create', { name: 'Site public', code: 'SITE', methodKey: 'builtin.simple' });
    const fiche = (title: string) => faire<{ ref: string }>('items.create', { projectId: projet.id, typeKey: 'action', title });
    return [(await fiche('Écrire le cahier des charges')).ref, (await fiche('Choisir un hébergeur')).ref];
  });
  const ouvrir = async (): Promise<void> => {
    await page.locator('a, button').filter({ hasText: 'Site public' }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Site public');
  };
  await app.close();

  ({ app, page } = await launch(s));
  await ouvrir();
  await expect(page.getByTestId('project-item-count')).toHaveText('2 éléments');
  await expect(page.getByTestId('unreadable-items')).toHaveCount(0);
  await app.close();

  const db = openWorkspaceDbWithPassword(dir, MOT);
  db.exec("UPDATE items SET type_key = 'disparu' WHERE title = 'Choisir un hébergeur'");
  db.close();

  ({ app, page } = await launch(s));
  await ouvrir();
  await expect(page.getByTestId('project-item-count')).toHaveText('1 élément');
  await expect(page.getByTestId('unreadable-items')).toContainText('1 fiche de ce projet ne peut pas être lue en entier.');
  await shot(page, 'd532-fiche-illisible-1');
  await page.getByRole('button', { name: 'Voir laquelle' }).click();
  await expect(page.getByTestId('unreadable-items-list')).toContainText(refs[1]!);
  await expect(page.getByTestId('unreadable-items-list')).not.toContainText(refs[0]!);
  await shot(page, 'd532-fiche-illisible-2');
  await page.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // La phrase est hors de la zone imprimée du tableau de bord : le titre imprimé la porte.
  await ongletProjet(page, 'Tableau de bord');
  const titre = page.locator('[data-print-root="dashboard"] .print-heading');
  await expect(titre).toBeHidden();
  await page.evaluate(`document.documentElement.classList.add('pos-printing'); document.querySelector('[data-print-root="dashboard"]').setAttribute('data-print-active', '')`);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByTestId('unreadable-items')).toBeHidden();
  await expect(titre.getByText('1 fiche de ce projet ne peut pas être lue en entier. Cette page peut donc être incomplète.')).toBeVisible();
  await page.evaluate(`document.documentElement.classList.remove('pos-printing'); document.querySelector('[data-print-root="dashboard"]').removeAttribute('data-print-active')`);
  await page.emulateMedia({ media: null });

  await rubrique(page, 'Vue d’ensemble');
  await expect(page.getByTestId('uncounted-items')).toHaveText('1 fiche du projet « Site public » ne se lit pas : elle n’est pas comptée.');
  await shot(page, 'd532-fiche-illisible-3');
  await app.close();
});
