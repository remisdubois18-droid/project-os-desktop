/**
 * RES-PERS2 sur l'application assemblée (UC-18, UC-16) — suites de RES-PERS (D-255) :
 *   1. refus mémorisé : « Ce sont deux personnes différentes » dans la fenêtre de fusion ; la proposition ne revient pas (charge du projet,
 *      charge partagée, après rechargement) ; « Proposer à nouveau » dans la liste la rend ; rien n'est jamais fusionné ;
 *   2. en équipe : un Responsable de projet attribué sur UN projet tient la liste (inscrire, renommer, fusion confirmée, fusion défaite,
 *      refus) et retire une personne, avec confirmation (D-256) ; un Observateur la consulte seulement (ni bouton ni accès) ; l'Administrateur garde tout.
 * Dates calculées à partir du jour (semaine du prochain lundi, `testWeek`, R5-D1) : l'attendu est écrit, jamais recalculé par la fonction essayée.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { holidayDates } from '../../src/core/domain/public-holidays';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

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

// D-319 : les noms saisis sont des fiches ; « rien n'est fusionné » : deux fiches, aucune autre écriture.
const NO_MERGE = [{ name: 'J. Martin', aliases: [] }, { name: 'Jean Martin', aliases: [] }];
type People = {
  people: { id: string; name: string; accountId: string | null; aliases: { name: string; confirmedBy: string }[] }[];
  distinct: { names: [string, string]; decidedBy: string }[];
};
const PAIR = 'J. Martin | Jean Martin';

async function createSpace(page: Page, dir: string, space: string, profile: string) {
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’Espace de travail').fill(space);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.getByLabel('Votre nom').fill(profile);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const chantier = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const autre = await api<{ id: string }>(page, 'projects.create', { name: 'Autre', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  await action(chantier.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: W.wed });
  await action(chantier.id, 'Bascule', { responsable: 'J. Martin', charge: 4, echeance: W.thu });
  await action(autre.id, 'Recette', { responsable: 'J. Martin', charge: 2, echeance: W.tue });
  return { chantier, autre };
}

test('refus mémorisé : refuser, recharger (la proposition ne revient pas), lever (elle revient) ; rien n’est fusionné', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await createSpace(page, join(s.workspaces, 'Refus'), 'Refus', 'Léa Test');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  const openCharge = async () => {
    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Chantier');
    await ongletProjet(page, 'Charge', { exact: true });
    await expect(page.locator(`tr[data-resource="Jean Martin"] td[data-period="${W.mon}"]`)).toContainText('3 j');
  };
  const openShared = async () => {
    await rubrique(nav, 'Vue d’ensemble');
    await vuePortefeuille(page, 'Charge partagée');
    await expect(page.locator(`tr[data-resource="Jean Martin"] td[data-period="${W.mon}"]`)).toContainText('3 j');
  };
  const proposals = page.locator('[data-people="propositions"]');
  const dialog = page.getByRole('dialog');

  // 1. Charge du projet : la fusion est proposée ; la fenêtre offre le refus, « Ne rien fusionner » garde le focus.
  await openCharge();
  await expect(proposals.locator(`[data-people-proposal="${PAIR}"]`)).toBeVisible();
  await proposals.getByRole('button', { name: 'Fusionner « J. Martin » et « Jean Martin »…' }).click();
  await expect(dialog.getByRole('heading', { name: 'Fusionner ces deux écritures ?' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Ne rien fusionner' })).toBeFocused();
  await expect(dialog.locator('[data-people="texte-refus"]')).toContainText('rien n’est fusionné, et la fusion ne sera plus proposée pour « J. Martin » et « Jean Martin »');
  await shot(page, 'res-pers2-01-fenetre-refus');
  // « Ne rien fusionner » n'écrit toujours rien.
  await dialog.getByRole('button', { name: 'Ne rien fusionner' }).click();
  await expect(dialog).toBeHidden();
  expect(await api<People>(page, 'people.list')).toMatchObject({ people: NO_MERGE, distinct: [] });

  // 2. « Ce sont deux personnes différentes » : la proposition disparaît, les deux ressources restent, rien n'est fusionné.
  await proposals.getByRole('button', { name: 'Fusionner « J. Martin » et « Jean Martin »…' }).click();
  await dialog.getByRole('button', { name: 'Ce sont deux personnes différentes' }).click();
  await expect(dialog).toBeHidden();
  await expect(proposals).toHaveCount(0);
  await expect(page.locator(`tr[data-resource="J. Martin"] td[data-period="${W.mon}"]`)).toContainText('4 j');
  await expect(page.locator(`tr[data-resource="Jean Martin"] td[data-period="${W.mon}"]`)).toContainText('3 j');
  const refused = await api<People>(page, 'people.list');
  expect(refused.people).toMatchObject(NO_MERGE);
  expect(refused.distinct).toMatchObject([{ names: ['J. Martin', 'Jean Martin'], decidedBy: 'Léa Test' }]);
  await shot(page, 'res-pers2-02-proposition-tue');

  // 3. Charge partagée : ni proposition, ni signalement « Écritures voisines » ; les deux ressources restent distinctes (6 j et 3 j).
  await openShared();
  await expect(page.locator(`tr[data-resource="J. Martin"] td[data-period="${W.mon}"]`)).toContainText('6 j');
  await expect(proposals).toHaveCount(0);
  await expect(page.getByText('Écritures voisines comptées comme des ressources distinctes')).toHaveCount(0);

  // 4. Rechargement de l'écran : la proposition ne revient pas (le refus est enregistré, pas seulement retenu par l'écran).
  await page.reload();
  await expect(nav).toBeVisible({ timeout: 30_000 });
  await openCharge();
  await expect(page.locator('[data-people="barre"]')).toBeVisible();
  await expect(proposals).toHaveCount(0);
  await openShared();
  await expect(page.locator('[data-people="barre"]')).toBeVisible();
  await expect(proposals).toHaveCount(0);
  await expect(page.getByText('Écritures voisines comptées comme des ressources distinctes')).toHaveCount(0);

  // 5. Liste des personnes : section « Personnes distinctes », la règle et sa limite ; « Proposer à nouveau » rend la proposition.
  const people = page.getByRole('dialog', { name: 'Liste des personnes' });
  await page.locator('[data-people="barre"]').getByRole('button', { name: 'Liste des personnes…' }).click();
  const distinct = people.locator('[data-people="distinctes"]');
  await expect(distinct.getByRole('heading', { name: 'Personnes distinctes (1)' })).toBeVisible();
  await expect(distinct).toContainText('Le choix vaut pour ces deux noms écrits ainsi');
  await expect(distinct.locator(`[data-people-distinct="${PAIR}"]`)).toContainText('noté par Léa Test');
  await shot(page, 'res-pers2-03-personnes-distinctes');
  await distinct.getByRole('button', { name: 'Proposer à nouveau la fusion de « J. Martin » et « Jean Martin »' }).click();
  await expect(distinct).toHaveCount(0);
  await people.getByRole('button', { name: 'Fermer' }).click();
  await expect(people).toBeHidden();
  await expect(proposals.locator(`[data-people-proposal="${PAIR}"]`)).toBeVisible();
  await expect(page.getByText('Écritures voisines comptées comme des ressources distinctes')).toHaveCount(1);
  expect(await api<People>(page, 'people.list')).toMatchObject({ people: NO_MERGE, distinct: [] });

  // 6. Un refus n'empêche pas une fusion volontaire, confirmée : refuser de nouveau, puis fusionner depuis la liste (saisie libre).
  await proposals.getByRole('button', { name: 'Fusionner « J. Martin » et « Jean Martin »…' }).click();
  await dialog.getByRole('button', { name: 'Ce sont deux personnes différentes' }).click();
  await expect(proposals).toHaveCount(0);
  await page.locator('[data-people="barre"]').getByRole('button', { name: 'Liste des personnes…' }).click();
  // Saisie libre repliée (S4) : déplier dans la fenêtre « Liste des personnes ».
  await page.getByRole('dialog', { name: 'Liste des personnes' }).getByRole('button', { name: 'Fusionner deux autres écritures…' }).click();
  await people.getByLabel('Première écriture').fill('Jean Martin');
  await people.getByLabel('Seconde écriture').fill('J. Martin');
  await people.locator('[data-people="fusion-libre"]').getByRole('button', { name: 'Fusionner…' }).click();
  const confirm = page.getByRole('dialog', { name: 'Fusionner ces deux écritures ?' });
  // La paire est déjà refusée : le refus n'est pas offert une seconde fois ; la fusion se confirme comme toujours.
  await expect(confirm.getByRole('button', { name: 'Ce sont deux personnes différentes' })).toHaveCount(0);
  await confirm.getByRole('button', { name: 'Fusionner', exact: true }).click();
  await expect(confirm).toBeHidden();
  await expect(people.locator('[data-people="liste"] tr[data-person="Jean Martin"] li[data-alias="J. Martin"]')).toBeVisible();
  await people.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.locator(`tr[data-resource="Jean Martin"] td[data-period="${W.mon}"]`)).toContainText('9 j');
  await expect(page.locator('tr[data-resource="J. Martin"]')).toHaveCount(0);
  await app.close();
});
