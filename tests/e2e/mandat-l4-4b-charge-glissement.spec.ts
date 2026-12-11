/**
 * Mandat D-288, tranche l4-4b (situation 10 ; S10-b, reste de l4-4) sur l'application assemblée — le chef de projet du « Réseau » ouvre, dans
 * l'onglet « Dépendances », « Simuler un glissement » de la « Fibre », saisit 2 jours de travail et lit, sous la charge portée aujourd'hui, la charge
 * de chaque personne après le glissement : Claire passe de 4 j à 6 j la semaine du 27 octobre 2031 (▲ surcharge, capacité 5 j), avec la semaine en
 * cours et les périodes en surcharge, avant et après. Rien n'est écrit : à la fermeture, éléments, dépendances et charge partagée sont inchangés.
 *
 * Panne (accès limité, équipe simulée, D-291 Q25) : un compte qui ne lit, à « École Ferry », que les « Baies » refait la même simulation ; la charge
 * après glissement ne lui est pas rendue (filtre d'accès) et la fenêtre le dit, sans nommer le Câblage qu'il ne lit pas.
 *
 * Données fictives, dates fixes d'octobre 2031 (13, 20, 27 : lundis ; aucun jour férié), loin devant le jour de l'essai.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, sansCodeSurCePoste, shot } from './app';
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
type ItemLite = { id: string; ref: string; rev: number };

test('charge après glissement : la Fibre glisse de 2 jours de travail, Claire passe de 4 j à 6 j la semaine suivante (▲ surcharge) ; rien n’est écrit ; lecteur partiel : non rendue', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Programme');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Programme'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const create = (name: string) => api<{ id: string }>(page, 'projects.create', { name, methodKey: 'exemple.simple_pilotage', fields: {} });
  const reseau = await create('Réseau');
  const ferry = await create('École Ferry');
  const jaures = await create('École Jaurès');
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const fibre = await action(reseau.id, 'Fibre', { responsable: 'Marc', charge: 5, debut: '2031-10-13', echeance: '2031-10-17' });
  const baies = await action(ferry.id, 'Baies', { responsable: 'Claire', charge: 5, debut: '2031-10-20', echeance: '2031-10-24' });
  const cablage = await action(jaures.id, 'Câblage', { responsable: 'Claire', charge: 4, debut: '2031-10-27', echeance: '2031-10-30' });
  await api(page, 'links.create', { projectId: ferry.id, fromId: baies.id, toId: fibre.id, kind: 'depends_on' });
  await api(page, 'portfolio.setCapacity', { resource: 'Claire', unit: 'j', period: 'week', capacity: 5 });
  const ids = [fibre, baies, cablage].map((x) => x.id);
  const snapshot = async () =>
    JSON.stringify([
      await Promise.all(ids.map((id) => api<{ fields: unknown; rev: number; state: unknown }>(page, 'items.get', { id }))),
      await api(page, 'portfolio.dependencies', { today: isoToday() }),
      await api(page, 'portfolio.workload', { period: 'week' }),
      await api(page, 'portfolio.capacities'),
    ]);
  const before = await snapshot();

  // Geste du chef de projet : Réseau → Dépendances → « Simuler un glissement » de la Fibre, 2 jours de travail.
  const openAndSimulate = async () => {
    await page.getByRole('button', { name: 'Projets', exact: true }).click();
    await page.getByRole('button', { name: 'Réseau' }).first().click();
    await ongletProjet(page, 'Dépendances');
    await page.locator('[data-portfolio="necessaire-a"]').getByRole('button', { name: `Simuler un glissement de ${fibre.ref} Fibre` }).click();
    const dialog = page.getByRole('dialog', { name: `Simuler un glissement — ${fibre.ref} Fibre` });
    const days = dialog.getByLabel(`Glissement de ${fibre.ref} (jours de travail, de 1 à 130)`);
    await expect(days).toBeFocused();
    await days.fill('2');
    await days.press('Enter');
    await expect(dialog.locator('[data-slip="resultat"]')).toContainText(`${fibre.ref} Fibre glissé de 2 jours de travail`);
    return dialog;
  };
  const dialog = await openAndSimulate();

  // Charge portée aujourd'hui, puis, dessous, la charge de chaque personne après le glissement.
  await expect(dialog.locator('[data-slip="charge"] [data-slip-load="Claire"]')).toHaveText('Claire : 5 j portés par les éléments déplacés');
  const after = dialog.locator('[data-slip="charge-apres"]');
  await expect(after.getByRole('heading', { name: 'Charge de chaque personne après le glissement' })).toBeVisible();
  // Relance 1 (N8) : la comparaison est nommée avec son unité.
  const region = after.getByRole('region', { name: 'Comparaison — unité « j »' });
  await expect(region).toHaveCount(1);
  const claire = region.locator('[data-scenario-person="Claire"]');
  await expect(claire.locator('caption')).toHaveText('Claire — capacité partagée 5 j par semaine');
  await expect(claire.locator('thead th')).toHaveText(['Période', 'Aujourd’hui', 'Après glissement']);
  // Semaine suivante (27/10) : 4 j → 6 j, ▲ surcharge ; semaine du 20/10 : 5 j → 3 j.
  const w27 = claire.locator('tr[data-scenario-period="2031-10-27"]');
  await expect(w27.locator('[data-scenario-col="0"]')).toHaveText('4 j');
  await expect(w27.locator('[data-scenario-col="1"]')).toHaveText('6 j ▲ surcharge');
  await expect(w27.locator('th')).toContainText('capacité 5 j');
  const w20 = claire.locator('tr[data-scenario-period="2031-10-20"]');
  await expect(w20.locator('[data-scenario-col="0"]')).toHaveText('5 j');
  await expect(w20.locator('[data-scenario-col="1"]')).toHaveText('3 j');
  // Semaine en cours et périodes en surcharge, avant et après (synthèse).
  const synth = claire.locator('tr[data-scenario-row="synthese"]');
  await expect(synth.locator('[data-scenario-col="0"]')).toContainText('cette semaine');
  await expect(synth.locator('[data-scenario-col="0"]')).toContainText('aucune surcharge');
  await expect(synth.locator('[data-scenario-col="1"]')).toContainText('1 période en surcharge (1 j de dépassement)');
  // Marc, qui porte la Fibre, est aussi comparé.
  await expect(after.locator('[data-scenario-person="Marc"]')).toHaveCount(1);
  await expect(dialog).not.toContainText('non simulée');
  await after.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l4-4b-01-charge-apres-glissement', { hideNotifications: true });

  // Échap ferme ; rien n'a été écrit (éléments, dépendances, charge partagée, capacités).
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await snapshot()).toBe(before);

  // Panne : lecteur partiel (équipe simulée) — il ne lit à Ferry que les Baies ; la charge après glissement ne lui est pas rendue, c'est dit.
  const WS = { kind: 'workspace' } as const;
  const group = (g: string) => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
  const onFerry = (method: string) => ({ grant: { kind: 'capability', method }, scope: { kind: 'project', projectId: ferry.id } });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const basile = await api<{ id: string }>(page, 'access.createAccount', { name: 'Basile' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Lecture partielle',
    permissions: [
      group('projects'),
      group('portfolio'),
      group('finance'),
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: reseau.id } },
      onFerry('items.list'),
      onFerry('links.list'),
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'object', objectId: baies.id } },
    ],
  });
  await api(page, 'access.assign', { accountId: basile.id, roleId: role.id, scope: WS });
  await api(page, 'access.selectAccount', { accountId: basile.id });
  await expect(page.getByTestId('current-account')).toContainText('Basile');
  const partial = await openAndSimulate();
  const hidden = partial.locator('[data-slip="charge-apres"] [data-slip-after="j"]');
  await expect(hidden).toHaveAttribute('data-slip-after-state', 'hidden');
  await expect(hidden.locator('p')).toHaveText('Charge après glissement (j) : non rendue pour votre compte, qui ne lit pas la charge partagée ou pas tous les éléments des projets concernés.');
  await expect(partial.locator('[data-scenario="comparaison"]')).toHaveCount(0);
  await expect(partial).not.toContainText('Câblage');
  await hidden.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l4-4b-02-lecteur-partiel', { hideNotifications: true });
  await page.keyboard.press('Escape');
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await expect(page.getByTestId('current-account')).toContainText('Camille');
  expect(await snapshot()).toBe(before);
  await app.close();
});
