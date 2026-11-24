/**
 * BAO-5 sur l'application assemblée (UC-18) — onglet « Ressources » d'un projet et fiche ressource :
 *   1. fiche ouverte, taux saisi, élément affecté à deux personnes (60 % et 40 %), charge et coût prévus vus ; total au-delà de 100 % refusé à l'écran ;
 *   (étape 2) la charge partagée du portefeuille compte les mêmes parts ; le coût restant est dit à part ;
 *   2. en équipe : un Responsable limité à un projet voit les affectations et la charge, ni taux ni aucun coût, et aucun refus n'est inscrit au Journal.
 * Nombres écrits en dur ; dates calculées à partir du jour (semaine du prochain lundi, `testWeek`, R5-D1).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { holidayDates } from '../../src/core/domain/public-holidays';

/**
 * R5-D1 (a), BAO-4 relance 6 : semaine d'essai calculée à partir du jour, mêmes jours de la semaine qu'avant (lundi à vendredi) :
 * le prochain lundi (jamais aujourd'hui), ou un lundi suivant si sa semaine compte un jour férié (la capacité en serait réduite).
 * Une date fixe redevient passée, et un élément ouvert dont la fin est passée est compté « non planifié » (D-264, question 4) ;
 * l'horloge du produit ne se fixe pas. L'attendu reste écrit à la main : seules les dates suivent le jour.
 */
function testWeek() {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const monday = new Date();
  monday.setHours(12, 0, 0, 0);
  monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7));
  const week = () => [0, 1, 2, 3, 4].map((n) => iso(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + n, 12)));
  while (week().some((d) => holidayDates(Number(d.slice(0, 4))).includes(d))) monday.setDate(monday.getDate() + 7);
  const [mon, tue, wed, thu, fri] = week() as [string, string, string, string, string];
  return { mon, tue, wed, thu, fri, monFr: `${mon.slice(8)}/${mon.slice(5, 7)}/${mon.slice(0, 4)}` };
}
const W = testWeek();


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

type People = { people: { id: string; name: string }[] };

async function createSpace(page: Page, dir: string, space: string, profile: string) {
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’espace').fill(space);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.getByLabel('Votre nom').fill(profile);
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const chantier = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const serveurs = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: chantier.id, typeKey: 'action', title: 'Serveurs', fields: { responsable: 'Marie Durand', charge: 10, echeance: W.wed } });
  const person = async (name: string) => (await api<People>(page, 'people.add', { name })).people.find((p) => p.name === name)!.id;
  const marie = await person('Marie Durand');
  const paul = await person('Paul Petit');
  return { chantier, serveurs, marie, paul };
}

const openTab = async (page: Page, tab: string) => {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Chantier' }).click();
  await ongletProjet(page, tab, { exact: true });
};

test('fiche ressource ouverte, taux saisi, affectation à deux personnes, charge et coût prévus vus', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const { paul } = await createSpace(page, join(s.workspaces, 'Ressources'), 'Ressources', 'Léa Test');
  await api(page, 'resources.setRate', { personId: paul, amount: 300, currency: '€', unit: 'j' });
  await openTab(page, 'Ressources');
  const tab = page.locator('[data-resources="onglet"]');
  await expect(tab.locator('tr[data-item="A-1"] [data-resources="parts-element"]')).toHaveText('—');
  await expect(tab.locator('tr[data-item="A-1"] [data-resources="reste-element"]')).toContainText('100 % à Marie Durand');

  // 1. Fiche ressource de Marie : identité, capacités en lecture, saisie du taux.
  await tab.getByRole('button', { name: 'Ouvrir la fiche ressource de Marie Durand' }).click();
  const card = page.getByRole('dialog', { name: 'Fiche ressource — Marie Durand' });
  await expect(card.locator('[data-resources="identite"]')).toContainText('Marie Durand');
  await expect(card.locator('[data-resources="capacite-projet"]')).toContainText('aucune capacité saisie');
  await expect(card.locator('[data-resources="capacite-appliquee"]')).toContainText('Capacité appliquée dans la charge d’un projet : la capacité du projet');
  await expect(card.locator('[data-resources="fiche-projets"] tr[data-project="Chantier"]')).toContainText('10 j');
  await card.getByLabel('Taux (montant)').fill('450');
  await expect(card.getByLabel('Devise')).toHaveValue('€');
  await expect(card.getByLabel('Par (unité de charge)')).toHaveValue('j');
  await card.getByRole('button', { name: 'Enregistrer le taux' }).click();
  await expect(card.locator('[data-resources="taux-actuel"]')).toContainText('Taux actuel : 450 € par j');
  await expect(card.locator('[data-resources="fiche-projets"] tr[data-project="Chantier"] [data-resources="fiche-cout"]')).toContainText(/4\s500 €/);
  await shot(page, 'bao5-01-fiche-ressource');
  await card.getByRole('button', { name: 'Fermer' }).click();
  await expect(card).toBeHidden();
  await expect(tab.locator('tr[data-person="Marie Durand"] [data-resources="taux"]')).toHaveText('450 € par j');

  // 2. Affectation : un total au-delà de 100 % est refusé à l'écran ; 60 % et 40 % s'enregistrent.
  await tab.getByRole('button', { name: 'Affecter A-1 Serveurs' }).click();
  const assign = page.getByRole('dialog', { name: 'Affecter — A-1 Serveurs' });
  await assign.getByLabel('Personne 1').selectOption({ label: 'Marie Durand' });
  await assign.getByLabel('Part 1 (%)').fill('60');
  await assign.getByRole('button', { name: 'Ajouter une personne' }).click();
  await assign.getByLabel('Personne 2').selectOption({ label: 'Paul Petit' });
  await assign.getByLabel('Part 2 (%)').fill('50');
  await expect(assign.locator('[data-resources="total-parts"]')).toHaveText('Le total des parts fait 110 % : il ne dépasse pas 100 %.');
  await expect(assign.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await assign.getByLabel('Part 2 (%)').fill('40');
  await expect(assign.locator('[data-resources="total-parts"]')).toContainText('Total des parts : 100 % ; reste : aucun reste.');
  await assign.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(assign).toBeHidden();

  // 3. Charge et coût prévus : 6 j × 450 € et 4 j × 300 €.
  await expect(tab.locator('tr[data-item="A-1"] [data-resources="parts-element"]')).toHaveText('Marie Durand 60 %, Paul Petit 40 %');
  const marieRow = tab.locator('[data-resources="personnes"] tr[data-person="Marie Durand"]');
  const paulRow = tab.locator('[data-resources="personnes"] tr[data-person="Paul Petit"]');
  await expect(marieRow).toContainText(/6\s*450 € par j\s*2\s700 €/);
  await expect(paulRow).toContainText(/4\s*300 € par j\s*1\s200 €/);
  await expect(tab.locator('[data-resources="cout-total"]')).toContainText(/Coût total : 3\s900 € pour 10 j de charge/);
  await expect(tab.locator('[data-resources="propre-au-poste"]')).toContainText('enregistrés sur ce poste seulement');
  // Étape 2 (R-a3) : le coût restant est dit à part ; aucun élément n'est terminé ici, il égale le coût total.
  await expect(tab.locator('[data-resources="cout-restant"]')).toContainText(/Coût restant : 3\s900 € pour 10 j de charge des éléments non terminés/);
  await shot(page, 'bao5-02-onglet-ressources');

  // 4. L'onglet « Charge » compte par part.
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(page.locator(`tr[data-resource="Marie Durand"] td[data-period="${W.mon}"]`)).toContainText('6 j');
  await expect(page.locator(`tr[data-resource="Paul Petit"] td[data-period="${W.mon}"]`)).toContainText('4 j');

  // 5. Étape 2 : la charge partagée du portefeuille compte par part, comme l'onglet « Charge » (et non 10 j à la personne du champ).
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await page.getByRole('tab', { name: 'Charge partagée' }).click();
  await expect(page.locator('tr[data-resource="Marie Durand"] td').last()).toContainText('6 j');
  await expect(page.locator('tr[data-resource="Paul Petit"] td').last()).toContainText('4 j');
  await shot(page, 'bao5-03-charge-partagee');
  await app.close();
});

test('en équipe : un Responsable limité à un projet voit les affectations et la charge, ni taux ni aucun coût ; aucun refus n’est inscrit au Journal', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const { chantier, serveurs, marie, paul } = await createSpace(page, join(s.workspaces, 'Equipe'), 'Équipe ressources', 'Marc Petit');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  await api(page, 'resources.setRate', { personId: marie, amount: 457, currency: '€', unit: 'j' });
  await api(page, 'resources.setRate', { personId: paul, amount: 311, currency: '€', unit: 'j' });
  await api(page, 'resources.assign', { projectId: chantier.id, itemId: serveurs.id, parts: [{ personId: marie, percent: 60 }, { personId: paul, percent: 40 }] });
  const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Responsable (essai)', fromPreset: 'responsable-projet' });
  const rita = await api<{ id: string }>(page, 'access.createAccount', { name: 'Rita Chef' });
  await api(page, 'access.assign', { accountId: rita.id, roleId: role.id, scope: { kind: 'project', projectId: chantier.id } });
  const denials = async () => (await api<{ entityKind: string }[]>(page, 'history.list', { limit: 500 })).filter((e) => e.entityKind === 'access_denial').length;
  const before = await denials();
  const as = async (id: string, name: string) => {
    await nav.getByRole('button', { name: 'Aide', exact: true }).click();
    await api(page, 'access.selectAccount', { accountId: id });
    await expect(page.getByTestId('current-account')).toContainText(name);
  };

  // L'Administrateur voit taux et coûts.
  await openTab(page, 'Ressources');
  const tab = page.locator('[data-resources="onglet"]');
  await expect(tab.locator('[data-resources="cout-total"]')).toContainText(/Coût total : 3\s986 €/);

  // Rita, Responsable du seul projet « Chantier ».
  await as(rita.id, 'Rita Chef');
  await openTab(page, 'Ressources');
  await expect(tab.locator('tr[data-item="A-1"] [data-resources="parts-element"]')).toHaveText('Marie Durand 60 %, Paul Petit 40 %');
  await expect(tab.getByText('Les taux et les coûts ne sont visibles que de l’Administrateur et du Responsable de projet de l’espace')).toBeVisible();
  await expect(tab.locator('[data-resources="cout-prevu"]')).toHaveCount(0);
  await expect(tab.locator('[data-resources="taux"]')).toHaveCount(0);
  await expect(tab.locator('[data-resources="cout"]')).toHaveCount(0);
  await expect(tab.locator('[data-resources="personnes"] tr[data-person="Marie Durand"]')).toContainText('6');
  for (const secret of ['457', '311', '2 742', '1 244', '3 986', '2 742', '1 244', '3 986']) await expect(tab).not.toContainText(secret);
  // Elle affecte dans son projet (même droit que « Modifier une capacité du projet »).
  await expect(tab.getByRole('button', { name: 'Affecter A-1 Serveurs' })).toBeVisible();
  // Sa fiche ressource : ni taux ni coût, pas de saisie.
  await tab.getByRole('button', { name: 'Ouvrir la fiche ressource de Marie Durand' }).click();
  const card = page.getByRole('dialog', { name: 'Fiche ressource — Marie Durand' });
  await expect(card.locator('[data-resources="fiche-projets"] tr[data-project="Chantier"]')).toContainText('6 j');
  await expect(card.getByText('Les taux et les coûts ne sont visibles que de l’Administrateur et du Responsable de projet de l’espace')).toBeVisible();
  await expect(card.getByLabel('Taux (montant)')).toHaveCount(0);
  await expect(card.locator('[data-resources="fiche-cout"]')).toHaveCount(0);
  for (const secret of ['457', '2 742', '2 742']) await expect(card).not.toContainText(secret);
  await shot(page, 'bao5-03-sans-le-droit-des-taux');
  await card.getByRole('button', { name: 'Fermer' }).click();
  await expect(card).toBeHidden();

  // Aucun refus inscrit au Journal par l'onglet « Ressources » ni par la fiche ressource. (L'onglet « Charge », lui, lit la capacité partagée
  // sans contrôle préalable et inscrit un refus pour ce compte : défaut d'avant ce chantier, hors de ses fichiers — demande D2 de la fiche.)
  await as(owner.currentAccount.id, 'Marc Petit');
  expect(await denials()).toBe(before);
  await app.close();
});
