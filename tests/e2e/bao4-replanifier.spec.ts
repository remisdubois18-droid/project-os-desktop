/**
 * BAO-4 relance D-264, étape R-d, sur l'application assemblée (UC-18) — section « À replanifier » de l'onglet « Temps » : un élément ouvert
 * dont la fin est passée et qui garde un reste est listé, avec des propositions de date calculées par le produit (sans IA) ; « Appliquer
 * cette date » change la fin par la modification ordinaire de l'élément ; l'élément sort de l'alerte et de « Charge non planifiée » ;
 * « Ne pas appliquer » ferme la proposition sans rien garder ; après relance du produit, la date est gardée.
 * Le jour du serveur est le vrai jour : les dates passées sont écrites loin derrière (janvier 2020).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { ACCESS_PRESETS } from '../../src/core/access/presets';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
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

const isoOf = (fr: string) => fr.split('/').reverse().join('-');

async function openProject(page: Page) {
  await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Chantier' }).first().click();
}

test('« À replanifier » : alerte, propositions, « Appliquer cette date », « Ne pas appliquer » ; la date est gardée après relance', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Replanifier');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Replanifier'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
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
  await expect(section.getByRole('heading', { name: 'À replanifier' })).toBeVisible();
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
  await expect(page.locator('[data-finance="explications-charge"]')).toContainText('Voir l’onglet « Temps », section « À replanifier ».');

  // « Appliquer cette date » : la fin proposée au rythme prévu est écrite par la modification ordinaire de l'élément.
  await ongletProjet(page, 'Temps', { exact: true });
  const apply = li(migration.ref).locator('[data-proposition="rythme"]').getByRole('button', { name: /Appliquer le .* comme fin de/ });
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
  await expect(li(ancien.ref)).toHaveCount(0);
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
  await expect(again.locator('[data-timesheets="a-replanifier-phrase"]')).toHaveText('1 élément à replanifier : sa fin est passée et il lui reste du travail ; mettez sa date à jour pour réduire l’écart.');
  await expect(again.locator(`li[data-item="${ancien.ref}"]`)).toBeVisible();
  await expect(again.locator(`li[data-item="${migration.ref}"]`)).toHaveCount(0);
  expect((await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: migration.id })).fields.echeance).toBe(proposed);
  await app.close();
});

/**
 * Relecture m6 — espace d'équipe : un compte **sans** droit de modifier les éléments (Observatrice) et un compte au droit **partiel**
 * (écriture des éléments limitée au type « Action » : l'aperçu des droits rend « partiel ») lisent la section et ses propositions, sans
 * aucun bouton « Appliquer » ; aucun refus n'est inscrit par l'écran. Le Responsable de projet a le bouton.
 */
test('« À replanifier » en équipe : sans droit ou avec un droit partiel, aucun bouton « Appliquer », aucun refus inscrit', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Replanifier equipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'ReplanifierEquipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  // « Migration » : en retard, sans aucun temps (relecture m1 : listée elle aussi), 10 j prévus du 6 au 17 janvier 2020.
  const migration = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Migration', fields: { responsable: 'Claire', charge: 10, debut: '2020-01-06', echeance: '2020-01-17' } });
  await api(page, 'people.add', { name: 'Claire' });
  await api(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const account = async (name: string, permissions: unknown[]) => {
    const acc = await api<{ id: string }>(page, 'access.createAccount', { name });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Rôle de ${name}`, permissions });
    await api(page, 'access.assign', { accountId: acc.id, roleId: role.id, scope: { kind: 'workspace' } });
    return acc.id;
  };
  const preset = (key: string) => ACCESS_PRESETS.find((p) => p.key === key)!.permissions;
  const olga = await account('Olga', [...preset('observateur')]);
  const theo = await account('Théo', [
    { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'workspace' } },
    { grant: { kind: 'group', group: 'items', nature: 'write' }, scope: { kind: 'type', typeKey: 'action' } },
  ]);
  const paul = await account('Paul', [...preset('responsable-projet')]);
  const denials = async () => (await api<{ entityKind: string }[]>(page, 'history.list', { limit: 500 })).filter((e) => e.entityKind === 'access_denial').length;

  const section = page.locator('[data-timesheets="a-replanifier"]');
  const li = section.locator(`li[data-item="${migration.ref}"]`);
  const look = async (accountId: string, name: string) => {
    await api(page, 'access.selectAccount', { accountId });
    await expect(page.getByTestId('current-account')).toContainText(name);
    await page.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Chantier' }).first().click();
    await ongletProjet(page, 'Temps', { exact: true });
    await expect(section.locator('[data-timesheets="a-replanifier-phrase"]')).toHaveText('1 élément à replanifier : sa fin est passée et il lui reste du travail ; mettez sa date à jour pour réduire l’écart.');
    await expect(li.locator('[data-proposition="rythme"]')).toContainText('Au rythme prévu : 10 j sur 10 jours de travail du 06/01/2020 au 17/01/2020');
  };

  const decision = async () =>
    (await api<{ capabilities: { method: string; decision: string }[] }>(page, 'access.myPermissions', { projectId: project.id })).capabilities.find((c) => c.method === 'items.update')?.decision;
  const before = await denials();
  // Olga, Observatrice : aucun droit de modifier les éléments.
  await look(olga, 'Olga');
  expect(await decision()).toBe('denied');
  await expect(section.getByRole('button', { name: /^Appliquer/ })).toHaveCount(0);
  await expect(section.locator('[data-timesheets="a-replanifier-lecture"]')).toBeVisible();
  // Théo : écriture des éléments limitée au type « Action » — droit partiel dans ce projet, donc aucun bouton (prudent).
  await look(theo, 'Théo');
  expect(await decision()).toBe('partial');
  await expect(section.getByRole('button', { name: /^Appliquer/ })).toHaveCount(0);
  await expect(section.locator('[data-timesheets="a-replanifier-lecture"]')).toBeVisible();
  await shot(page, 'bao4-replanifier-03-lecture-seule', { hideNotifications: true });
  // Paul, Responsable de projet : le bouton est offert.
  await look(paul, 'Paul');
  await expect(li.locator('[data-proposition="rythme"]').getByRole('button', { name: /^Appliquer le .* comme fin de/ })).toHaveCount(1);
  await expect(section.locator('[data-timesheets="a-replanifier-lecture"]')).toHaveCount(0);
  expect(await denials()).toBe(before);
  await app.close();
});
