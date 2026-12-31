/**
 * BAO-4 relance D-264, étape R-d, sur l'application assemblée (UC-18) — section « À replanifier » de l'onglet « Temps » : un élément ouvert
 * dont la fin est passée et qui garde un reste est listé, avec des propositions de date calculées par le produit (sans IA) ; « Appliquer
 * cette date » change la fin par la modification ordinaire de l'élément ; l'élément sort de l'alerte et de « Charge non planifiée » ;
 * « Ne pas appliquer » ferme la proposition sans rien garder ; après relance du produit, la date est gardée.
 * Le jour du serveur est le vrai jour : les dates passées sont écrites loin derrière (janvier 2020).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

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

const isoOf = (fr: string) => fr.split('/').reverse().join('-');

async function openProject(page: Page) {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Chantier');
}

test('« À replanifier » : alerte, propositions, « Appliquer cette date », « Ne pas appliquer » ; la date est gardée après relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Replanifier');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Replanifier'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const claire = (await api<{ people: { id: string; name: string }[] }>(page, 'people.add', { name: 'Claire' })).people.find((p) => p.name === 'Claire')!.id;
  const action = (title: string, fields: Record<string, string | number>) => api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields });
  // « Migration » : 10 j prévus du lundi 6 au vendredi 17 janvier 2020, 4 j passés → 6 j restants, fin passée.
  const migration = await action('Migration', { responsable: 'Claire', charge: 10, debut: '2020-01-06', echeance: '2020-01-17' });
  // « Ancien » : fin passée, sans début (le rythme prévu ne se calcule pas), 2 j restants.
  const ancien = await action('Ancien', { responsable: 'Claire', charge: 3, echeance: '2020-01-10' });
  // « À venir » : fin lointaine, pas d'alerte.
  await action('À venir', { responsable: 'Claire', charge: 5, echeance: '2031-03-14' });
  await api(page, 'timesheets.setFor', { projectId: project.id, personId: claire, entries: [{ itemId: migration.id, day: '2020-01-06', quantity: 4 }, { itemId: ancien.id, day: '2020-01-06', quantity: 1 }] });

  await openProject(page);
  await ongletProjet(page, 'Temps', { exact: true });
  const section = page.locator('[data-timesheets="a-replanifier"]');
  // D-1511 : une ligne repliée avec son nombre, la feuille à remplir juste dessous ; elle s'ouvre d'un clic.
  await expect(section.locator('[data-timesheets="a-replanifier-phrase"]')).toBeHidden();
  await section.getByRole('button', { name: 'À replanifier (2)' }).click();
  await expect(section.locator('[data-timesheets="a-replanifier-phrase"]')).toHaveText('2 éléments à replanifier : leur fin est passée et il leur reste du travail ; mettez leur date à jour pour réduire l’écart.');
  const li = (ref: string) => section.locator(`li[data-item="${ref}"]`);
  await expect(li(migration.ref)).toContainText('reste 6 j, fin prévue le 17/01/2020');
  await expect(li(migration.ref).locator('[data-proposition="rythme"]')).toContainText('Au rythme prévu : 10 j sur 10 jours de travail du 06/01/2020 au 17/01/2020');
  await expect(li(migration.ref).locator('[data-proposition="capacite"]')).toContainText('aucune capacité saisie pour Claire');
  await expect(li(ancien.ref).locator('[data-proposition="rythme"]')).toHaveText('Au rythme prévu : pas de proposition, l’élément n’a pas de date de début (le rythme prévu ne se calcule pas).');
  await expect(li(ancien.ref).getByRole('button', { name: /^Appliquer/ })).toHaveCount(0);
  await expect(section).not.toContainText('À venir');
  await shot(page, 'bao4-replanifier-01-alerte', { hideNotifications: true });

  // « Charge » : avant, les deux restes sont « non planifiés », et la phrase renvoie à la section. Mandat D-288, tranche l4-1b : ils sont listés
  // sous « En retard, à replanifier », à part de la charge sans date (il n'y en a pas ici).
  await ongletProjet(page, 'Charge', { exact: true });
  const unscheduled = page.locator('[data-finance="a-replanifier"] li');
  await expect(unscheduled.filter({ hasText: 'Migration' })).toContainText(': 6 j');
  await expect(page.locator('[data-finance="non-planifiee"]')).toHaveCount(0);
  await expect(page.locator('[data-finance="explications-charge"]')).toContainText('Voir la rubrique « Temps », section « À replanifier ».');

  // « Appliquer cette date » : la fin proposée au rythme prévu est écrite par la modification ordinaire de l'élément.
  await ongletProjet(page, 'Temps', { exact: true });
  await section.getByRole('button', { name: 'À replanifier (2)' }).click();
  const apply = li(migration.ref).locator('[data-proposition="rythme"]').getByRole('button', { name: /Appliquer cette date .* à / });
  const label = (await apply.textContent())!;
  const proposed = isoOf(/\((\d{2}\/\d{2}\/\d{4})\)/.exec(label)![1]!);
  await apply.click();
  await expect(page.getByText(/Fin de A-\d+ mise au/)).toBeVisible();
  expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: migration.id })).fields.echeance).toBe(proposed);
  await expect(section.locator('[data-timesheets="a-replanifier-phrase"]')).toHaveText('1 élément à replanifier : sa fin est passée et il lui reste du travail ; mettez sa date à jour pour réduire l’écart.');
  await expect(li(migration.ref)).toHaveCount(0);
  // Le Journal dit une modification ordinaire de l'élément.
  const events = await api<{ entityId: string; action: string }[]>(page, 'history.list', { projectId: project.id, limit: 20 });
  expect(events.some((e) => e.entityId === migration.id && e.action === 'updated')).toBe(true);

  // « Ne pas appliquer » : la proposition se ferme, rien n'est gardé (aucune écriture).
  const before = await api<{ rev: number }>(page, 'items.get', { id: ancien.id });
  await li(ancien.ref).getByRole('button', { name: /Ne pas appliquer/ }).click();
  // C'était la dernière : la section s'en va avec elle.
  await expect(section).toHaveCount(0);
  expect((await api<{ rev: number }>(page, 'items.get', { id: ancien.id })).rev).toBe(before.rev);

  // « Charge » : « Migration » sort de la charge non planifiée (« Ancien » reste en retard).
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(unscheduled.filter({ hasText: 'Ancien' })).toContainText(': 2 j');
  await expect(unscheduled.filter({ hasText: 'Migration' })).toHaveCount(0);
  await expect(page.locator('[data-finance="non-planifiee"]')).toHaveCount(0);
  await shot(page, 'bao4-replanifier-02-applique', { hideNotifications: true });
  await app.close();

  // Relance du produit : la date est gardée ; « Ancien » revient dans l'alerte (la condition tient toujours).
  ({ app, page } = await launch(s));
  await page.setViewportSize({ width: 1440, height: 900 });
  await openProject(page);
  await ongletProjet(page, 'Temps', { exact: true });
  const again = page.locator('[data-timesheets="a-replanifier"]');
  await again.getByRole('button', { name: 'À replanifier (1)' }).click();
  await expect(again.locator('[data-timesheets="a-replanifier-phrase"]')).toHaveText('1 élément à replanifier : sa fin est passée et il lui reste du travail ; mettez sa date à jour pour réduire l’écart.');
  await expect(again.locator(`li[data-item="${ancien.ref}"]`)).toBeVisible();
  await expect(again.locator(`li[data-item="${migration.ref}"]`)).toHaveCount(0);
  expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: migration.id })).fields.echeance).toBe(proposed);
  await app.close();
});
