/**
 * Tranche X-F2 du mandat D-288 (extension F, EXT-F-3) sur le produit assemblé : dès l'ouverture, « Mon travail » dit quel jalon risque de
 * glisser — jalons dépassés, proches, menacés par un prédécesseur en retard —, avec son projet et son responsable ; le prédécesseur (l'objet
 * bloquant) s'ouvre depuis la ligne.
 *
 * 1. Geste du chef de projet : Bruno Morel, responsable de trois jalons, arrive sur « Ce qui me concerne » : jalon dépassé, jalon menacé par une
 *    action en retard du même projet, jalon menacé par une action en retard d'un autre projet ; le jalon proche de Carla est annoncé, puis
 *    visible dans « Tous mes projets » ; un jalon lointain sans menace n'apparaît pas. L'encart suit « Décisions à prendre ». La ligne du
 *    prédécesseur ouvre sa fiche.
 * 2. Donnée manquante : responsable retiré, date effacée — dits sur la ligne.
 * 3. Accès limité (espace d'équipe) : Carla lit ce projet et ses dépendances, pas l'autre projet : ni le jalon menacé par un objet qu'elle ne lit
 *    pas, ni le titre de cet objet, ni le nom de son projet. Eli ne lit pas les dépendances : la limite est dite, rien n'est appelé, aucun refus
 *    n'est inscrit au Journal.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays, formatDateFr } from '../../src/core/domain/dates';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin/simple-1.3.0';
import { isoToday, launch, sandbox, sansCodeSurCePoste } from './app';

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

/** Méthode simple avec un type « Jalon » (trait jalon, date, responsable). Données fictives. */
function jalonsMethod(): MethodDefinition {
  const d = structuredClone(simpleMethod_1_3_0) as MethodDefinition;
  d.key = 'exemple.jalons';
  d.version = '1.0.0';
  d.name = 'Méthode avec jalons (essai)';
  d.objectTypes.push({
    key: 'jalon',
    label: 'Jalon',
    pluralLabel: 'Jalons',
    refPrefix: 'J',
    traits: ['milestone'],
    workflow: 'action',
    fields: [
      { key: 'date_jalon', label: 'Date', type: 'date' },
      { key: 'porteur', label: 'Responsable', type: 'person' },
    ],
    roles: { date: 'date_jalon', assignee: 'porteur' },
  } as never);
  return d;
}

test('X-F2 — « Jalons à surveiller » : dépassés, proches, menacés, avec projet et responsable ; donnée manquante ; accès limité', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace jalons');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Jalons'));
  await page.getByLabel('Votre nom').fill('Bruno Morel');
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aide', exact: true })).toBeVisible();

  const today = isoToday();
  await api(page, 'methods.importDefinition', { definition: jalonsMethod() });
  const travaux = await api<{ id: string }>(page, 'projects.create', { name: 'Travaux de la médiathèque', methodKey: 'exemple.jalons', methodVersion: '1.0.0', fields: {} });
  const reseau = await api<{ id: string }>(page, 'projects.create', { name: 'Réseau des bornes', methodKey: 'exemple.jalons', methodVersion: '1.0.0', fields: {} });
  const cablage = await api<{ id: string }>(page, 'items.create', { projectId: travaux.id, typeKey: 'action', title: 'Livrer le câblage', fields: { responsable: 'Dora Lenoir', echeance: addDays(today, -5) } });
  const bornes = await api<{ id: string }>(page, 'items.create', { projectId: reseau.id, typeKey: 'action', title: 'Commander les bornes', fields: { echeance: addDays(today, -4) } });
  const reception = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: travaux.id, typeKey: 'jalon', title: 'Réception du lot 1', fields: { date_jalon: addDays(today, -2), porteur: 'Bruno Morel' } });
  const ouverture = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: travaux.id, typeKey: 'jalon', title: 'Ouverture au public', fields: { date_jalon: addDays(today, 60), porteur: 'Bruno Morel' } });
  const service = await api<{ id: string }>(page, 'items.create', { projectId: travaux.id, typeKey: 'jalon', title: 'Mise en service des bornes', fields: { date_jalon: addDays(today, 75), porteur: 'Bruno Morel' } });
  await api(page, 'items.create', { projectId: travaux.id, typeKey: 'jalon', title: 'Visite du chantier', fields: { date_jalon: addDays(today, 1), porteur: 'Carla Petit' } });
  await api(page, 'items.create', { projectId: travaux.id, typeKey: 'jalon', title: 'Inauguration', fields: { date_jalon: addDays(today, 90), porteur: 'Bruno Morel' } });
  await api(page, 'links.create', { projectId: travaux.id, fromId: ouverture.id, toId: cablage.id, kind: 'depends_on' });
  await api(page, 'links.create', { projectId: travaux.id, fromId: service.id, toId: bornes.id, kind: 'depends_on' });

  // 1. Bruno arrive sur ce qui le concerne : ses jalons à surveiller.
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ce qui me concerne' })).toHaveAttribute('aria-pressed', 'true');
  const encart = page.locator('[data-cockpit="my-work-milestones"]');
  await expect(encart.getByRole('heading', { name: /Jalons à surveiller/ })).toBeVisible();
  const ligne = (titre: string) => encart.locator(':scope > ul > li', { hasText: titre });
  await expect(ligne('Réception du lot 1')).toContainText(`Travaux de la médiathèque · responsable : Bruno Morel · dépassé · prévu le ${formatDateFr(addDays(today, -2))}`);
  await expect(ligne('Ouverture au public')).toContainText('menacé par un prédécesseur en retard');
  await expect(ligne('Ouverture au public')).toContainText('Prédécesseur en retard : A-1 Livrer le câblage');
  await expect(ligne('Ouverture au public')).toContainText('est en retard');
  await expect(ligne('Mise en service des bornes')).toContainText('Commander les bornes');
  await expect(ligne('Mise en service des bornes')).toContainText('(projet Réseau des bornes)');
  await expect(encart).not.toContainText('Visite du chantier');
  await expect(encart).not.toContainText('Inauguration');
  await expect(encart.locator('.cockpit-count')).toHaveText('3');
  await expect(encart.getByTestId('my-work-milestones-others')).toContainText('1 autre jalon à surveiller est affiché dans « Tous mes projets ».');
  // Ordre : dépassé d'abord, puis par date.
  await expect(encart.locator(':scope > ul > li')).toHaveText([/Réception du lot 1/, /Ouverture au public/, /Mise en service des bornes/]);
  // Place : juste après « Décisions à prendre ».
  const ordre = await page.locator('.my-work-grid [data-cockpit]').evaluateAll((els) => els.map((e) => e.getAttribute('data-cockpit')));
  expect(ordre.indexOf('my-work-milestones')).toBe(ordre.indexOf('my-work-decisions') + 1);

  // « Tous mes projets » : le jalon proche de Carla.
  await page.getByRole('button', { name: 'Tous mes projets' }).click();
  await expect(ligne('Visite du chantier')).toContainText('responsable : Carla Petit · proche');
  await expect(encart.locator('.cockpit-count')).toHaveText('4');
  await expect(encart).not.toContainText('Inauguration');

  // L'objet bloquant s'ouvre depuis la ligne du jalon.
  await ligne('Ouverture au public').getByRole('button', { name: /Prédécesseur en retard : A-1 Livrer le câblage/ }).click();
  await expect(page.locator('#item-title')).toHaveValue('Livrer le câblage');
  await page.keyboard.press('Escape');

  // 2. Donnée manquante : responsable retiré, date effacée.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await api(page, 'items.update', { id: reception.id, rev: reception.rev, fields: { porteur: null } });
  await api(page, 'items.update', { id: ouverture.id, rev: ouverture.rev, fields: { date_jalon: null } });
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await page.getByRole('button', { name: 'Tous mes projets' }).click();
  await expect(ligne('Réception du lot 1')).toContainText('Travaux de la médiathèque · responsable non renseigné · dépassé');
  await expect(ligne('Ouverture au public')).toContainText('menacé par un prédécesseur en retard · date non planifiée');

  // 3. Accès limité.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const scope = { kind: 'project', projectId: travaux.id } as const;
  const lectures = ['projects.get', 'items.list', 'items.get', 'meetings.list', 'meetings.get', 'proposals.list', 'phases.overview'];
  const compte = async (nom: string, methodes: string[]) => {
    const a = await api<{ id: string }>(page, 'access.createAccount', { name: nom });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: `Lecture de ${nom}`, permissions: methodes.map((method) => ({ grant: { kind: 'capability', method }, scope })) });
    await api(page, 'access.assign', { accountId: a.id, roleId: role.id, scope });
    return a.id;
  };
  const carla = await compte('Carla Petit', [...lectures, 'portfolio.dependencies']);
  const eli = await compte('Eli Durand', lectures);
  const before = await api<{ seq: number }[]>(page, 'history.list', { limit: 1 });
  const fromSeq = before[0]?.seq ?? 0;

  await api(page, 'access.selectAccount', { accountId: carla });
  await expect(page.getByTestId('current-account')).toContainText('Carla Petit');
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ce qui me concerne' })).toHaveAttribute('aria-pressed', 'true');
  await expect(ligne('Visite du chantier')).toContainText('responsable : Carla Petit');
  await page.getByRole('button', { name: 'Tous mes projets' }).click();
  await expect(ligne('Ouverture au public')).toContainText('Livrer le câblage');
  await expect(ligne('Réception du lot 1')).toBeVisible();
  await expect(encart).not.toContainText('Mise en service des bornes');
  await expect(page.locator('.my-work')).not.toContainText('Commander les bornes');
  await expect(page.locator('.my-work')).not.toContainText('Réseau des bornes');
  await expect(encart.getByTestId('my-work-milestones-note')).toHaveCount(0);

  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await api(page, 'access.selectAccount', { accountId: eli });
  await expect(page.getByTestId('current-account')).toContainText('Eli Durand');
  await nav.getByRole('button', { name: 'Mon travail', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tous mes projets' })).toHaveAttribute('aria-pressed', 'true');
  await expect(encart.getByTestId('my-work-milestones-note')).toContainText('Jalons menacés non vérifiés pour 1 projet : votre compte ne lit pas les dépendances.');
  await expect(ligne('Réception du lot 1')).toBeVisible();
  await expect(encart).not.toContainText('Ouverture au public');
  await expect(encart).not.toContainText('Mise en service des bornes');

  // Aucun refus inscrit pendant les parcours de Carla et d'Eli.
  await nav.getByRole('button', { name: 'Aide', exact: true }).click();
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  const events = await api<{ seq: number; entityKind: string; entityId: string; data?: unknown }[]>(page, 'history.list', { limit: 1000 });
  expect(events.filter((e) => e.seq > fromSeq && e.entityKind === 'access_denial').map((e) => JSON.stringify(e.data ?? e.entityId))).toEqual([]);
  await app.close();
});
