/**
 * BAO-26, étape 2, sur l'application assemblée — « Type Jalon » : dans le Studio, copier la Méthode simple, ajouter le type par
 * l'aide (frise et calendrier cochés), publier ; projet ; un jalon daté d'aujourd'hui et une réunion le même jour. Le tableau de
 * bord montre le prochain jalon ; la frise dessine le jalon comme un point nommé « …, jalon le … » ; le calendrier marque « Jalon »
 * sur sa pastille, pas sur celle de la réunion ; après relance, tout est gardé.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { longDate } from '../../src/core/domain/board-print';
import { isoToday, launch, sandbox, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet } from './helpers/onglets-projet';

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

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });

async function checkProject(page: Page, today: string) {
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Chantier' }).first().click();
  // Tableau de bord : « prochain jalon » rempli (le trait est lu par le calcul existant).
  const card = page.locator('[data-cockpit="prochain-jalon"]');
  await expect(card).toContainText('Mise en service');
  await expect(card).not.toContainText('ne définit pas de jalons');
  // Frise : un point nommé « jalon le … » ; l'action reste une barre.
  await ongletProjet(page, 'Planning', { exact: true });
  // Un jour non travaillé (essai lancé un samedi ou un dimanche) ajoute « , jour non travaillé » au nom (jalon-ferme, D-310).
  const point = page.getByRole('button', { name: new RegExp(`^J-1 Mise en service, jalon le ${longDate(today)}(, jour non travaillé)?$`) });
  await expect(point).toBeVisible();
  await expect(point).toHaveClass(/is-milestone/);
  await expect(page.locator('.timeline-row[data-item-ref="A-1"] .timeline-bar')).not.toHaveClass(/is-milestone/);
  await point.scrollIntoViewIfNeeded();
  await shot(page, 'bao26-04-jalon-frise');
  // Calendrier : « Jalon » sur la pastille du jalon, pas sur celle de la réunion.
  await ongletProjet(page, 'Calendrier', { exact: true });
  const cell = page.locator(`td[data-date="${today}"]`);
  await expect(cell.locator('li[data-item-ref="J-1"] .calendar-chip')).toHaveText('Jalon J-1 Mise en service');
  await expect(cell.locator('li[data-item-ref="R-1"] .calendar-chip')).toHaveText('R-1 Comité');
  await cell.scrollIntoViewIfNeeded();
  await shot(page, 'bao26-05-jalon-calendrier');
}

test('type Jalon : aide du Studio, publication, prochain jalon au tableau de bord, point de la frise, mot « Jalon » au calendrier, relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  const dialog = page.getByRole('dialog');
  await page.getByLabel('Nom de l’espace').fill('Jalons');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Jalons'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // 1. Studio : copie de la Méthode simple, aide « Type Jalon » (frise et calendrier cochés d'office).
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await page.getByRole('button', { name: /^Copier « Méthode simple » v/ }).first().click();
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode simple \(copie\)/ })).toBeVisible();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  const insert = page.locator('details[data-milestone-type]');
  await insert.locator('summary').click();
  await expect(insert).toContainText('il ne figure ni parmi les échéances proches');
  await expect(insert.getByRole('checkbox', { name: 'Planning' })).toBeChecked();
  await expect(insert.getByRole('checkbox', { name: 'Calendrier' })).toBeChecked();
  await expect(insert.getByRole('checkbox', { name: 'Actions' })).not.toBeChecked();
  await shot(page, 'bao26-06-jalon-studio');
  await insert.getByRole('button', { name: 'Ajouter le type Jalon au brouillon' }).click();
  await expect(insert.getByRole('status')).toContainText('Type « Jalon » ajouté au brouillon.');
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  await page.getByRole('button', { name: 'Publier…' }).click();
  await dialog.getByRole('button', { name: 'Publier définitivement la version 1.0.0' }).click();
  await expect(page.getByRole('heading', { name: /v1\.0\.0/ })).toBeVisible();

  // 2. Projet : une action, un jalon et une réunion datés d'aujourd'hui.
  const today = isoToday();
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'user.methode_simple_copie', fields: {} });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recette', fields: { echeance: today } });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'jalon', title: 'Mise en service', fields: { date: today } });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'reunion', title: 'Comité', fields: { date_reunion: today } });
  await checkProject(page, today);
  await app.close();

  // 3. Relance : la méthode publiée, le jalon et son dessin sont gardés.
  ({ app, page } = await launch(s));
  await checkProject(page, today);
  await app.close();
});
