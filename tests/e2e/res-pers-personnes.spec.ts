/**
 * RES-PERS et fiches de personnes uniques (D-319) sur l'application assemblée (UC-18, UC-16) — la liste des personnes (fenêtre ouverte depuis la charge), le choix dans un champ « personne », la fusion proposée
 * et **confirmée**, la charge du projet et la charge partagée regroupées par personne, la fusion défaite. Espace individuel, dates
 * calculées à partir du jour (semaine du prochain lundi, `testWeek`, R5-D1) : l'attendu est écrit, jamais recalculé par la fonction essayée.
 *   « Jean Martin » : 3 j dans Chantier ; « J. Martin » : 4 j dans Chantier et 2 j dans Autre ; capacité de « Jean Martin » : 5 j par semaine
 *   (projet et portefeuille). Avant la fusion : aucune surcharge. Après : 7 j dans Chantier (surcharge), 9 j au portefeuille (surcharge).
 * D-319 : chaque nom choisi dans un champ « personne » est une fiche ; la fusion réécrit les champs de la fiche absorbée ; défaire la fusion
 * libère l'écriture sans retoucher les éléments ; renommer une fiche réécrit ses champs, la charge suit.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { holidayDates } from '../../src/core/domain/public-holidays';
import { setPersonCapacity } from './helpers/capacite';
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

type People = { people: { id: string; name: string; accountId: string | null; aliases: { name: string; confirmedBy: string }[] }[] };

test('liste des personnes, choix dans un champ, fusion confirmée, charge du projet et charge partagée regroupées, fusion défaite', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1280, height: 813 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Personnes');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Personnes'));
  await page.getByLabel('Votre nom').fill('Léa Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });

  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const chantier = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier', methodKey: 'exemple.simple_pilotage', fields: {} });
  const autre = await api<{ id: string }>(page, 'projects.create', { name: 'Autre', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<{ id: string; rev: number }>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  await action(chantier.id, 'Serveurs', { responsable: 'Jean Martin', charge: 3, echeance: W.wed });
  const bascule = await action(chantier.id, 'Bascule', { responsable: 'J. Martin', charge: 4, echeance: W.thu });
  await action(autre.id, 'Recette', { responsable: 'J. Martin', charge: 2, echeance: W.tue });
  await setPersonCapacity(page, 'Jean Martin', 5);

  // 1. Charge du projet avant toute fusion : deux ressources, aucune surcharge, et la fusion est proposée (jamais faite).
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  await ongletProjet(page, 'Charge', { exact: true });
  const jean = page.locator('tr[data-resource="Jean Martin"]');
  const jm = page.locator('tr[data-resource="J. Martin"]');
  await expect(jean.locator(`td[data-period="${W.mon}"]`)).toContainText('3 j');
  await expect(jm.locator(`td[data-period="${W.mon}"]`)).toContainText('4 j');
  await expect(page.locator('[data-finance="surcharges"]')).toContainText('Aucune surcharge');
  const proposals = page.locator('[data-people="propositions"]');
  await expect(proposals.locator('[data-people-proposal="J. Martin | Jean Martin"]')).toContainText('« J. Martin » et « Jean Martin » : écritures voisines (une initiale à la place d’un prénom).');
  await shot(page, 'res-pers-01-fusion-proposee');

  // 2. « Ne rien fusionner » : rien n'est écrit, rien ne change.
  const dialog = page.getByRole('dialog');
  await proposals.getByRole('button', { name: 'Fusionner « J. Martin » et « Jean Martin »…' }).click();
  await expect(dialog.getByRole('heading', { name: 'Fusionner ces deux écritures ?' })).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Jean Martin', exact: true })).toBeChecked();
  await expect(dialog.locator('[data-people="texte-fusion"]')).toContainText('Seule l’écriture « J. Martin » est déplacée : elle deviendra une autre écriture de « Jean Martin ». « J. Martin » quittera la liste des personnes. Les champs « personne » des projets qui citent « J. Martin » prendront le nom « Jean Martin », et défaire la fusion n’y remettra pas l’ancien nom.');
  await expect(dialog.locator('[data-people="texte-fusion"]')).toContainText('« J. Martin » redeviendra un nom à part');
  await shot(page, 'res-pers-02-confirmation');
  await dialog.getByRole('button', { name: 'Ne rien fusionner' }).click();
  await expect(dialog).toBeHidden();
  // D-319 : les deux noms choisis dans les champs sont deux fiches ; rien n'a changé.
  expect((await api<People>(page, 'people.list')).people.map((p) => p.name)).toEqual(['J. Martin', 'Jean Martin']);
  await expect(jm).toHaveCount(1);

  // 3. Fusion confirmée : une seule ressource, 7 j pour 5 j de capacité, surcharge ; la proposition disparaît, la règle est dite.
  await proposals.getByRole('button', { name: 'Fusionner « J. Martin » et « Jean Martin »…' }).click();
  await dialog.getByRole('button', { name: 'Fusionner', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(jm).toHaveCount(0);
  await expect(jean.locator(`td[data-period="${W.mon}"]`)).toContainText('7 j');
  await expect(jean.locator(`td[data-period="${W.mon}"]`)).toContainText('surcharge');
  await expect(page.locator('[data-finance="surcharges"]')).toContainText(`Jean Martin — Semaine du ${W.monFr} : 7 j pour une capacité de 5 j`);
  await expect(proposals).toHaveCount(0);
  await shot(page, 'res-pers-03-charge-projet-regroupee');
  // D-319 : la fiche absorbée est réécrite dans l'élément (une révision de plus).
  const kept = await api<{ rev: number; fields: Record<string, unknown> }>(page, 'items.get', { id: bascule.id });
  expect({ rev: kept.rev, responsable: kept.fields.responsable }).toEqual({ rev: bascule.rev + 1, responsable: 'Jean Martin' });
  const merged = await api<People>(page, 'people.list');
  expect(merged.people).toMatchObject([{ name: 'Jean Martin', aliases: [{ name: 'J. Martin', confirmedBy: 'Léa Test' }] }]);

  // 4. Charge partagée du portefeuille : la même personne sur les deux projets, 9 j pour 5 j.
  await rubrique(nav, 'Vue d’ensemble');
  await vuePortefeuille(page, 'Charge partagée');
  const sJean = page.locator('tr[data-resource="Jean Martin"]');
  await expect(sJean.locator(`td[data-period="${W.mon}"]`)).toContainText('9 j');
  await expect(page.locator('tr[data-resource="J. Martin"]')).toHaveCount(0);
  await expect(page.locator('[data-portfolio="surcharges"]')).toContainText(`Jean Martin — Semaine du ${W.monFr} : 9 j sur 2 projets pour une capacité de 5 j`);
  await expect(page.locator('[data-people="propositions"]')).toHaveCount(0);
  await shot(page, 'res-pers-04-charge-partagee-regroupee');

  // 5. Fenêtre « Liste des personnes », ouverte depuis la charge partagée : la personne, son autre écriture et qui a confirmé ;
  //    inscription d'une personne.
  const people = page.getByRole('dialog', { name: 'Liste des personnes' });
  await page.locator('[data-people="barre"]').getByRole('button', { name: 'Liste des personnes…' }).click();
  await expect(people).toBeVisible();
  const row = people.locator('[data-people="liste"] tr[data-person="Jean Martin"]');
  await expect(row.locator('li[data-alias="J. Martin"]')).toContainText('confirmée par Léa Test');
  await page.getByLabel('Personne à inscrire').fill('Ana Prestataire');
  await page.getByRole('button', { name: 'Inscrire dans la liste' }).click();
  await expect(people.locator('[data-people="liste"] tr[data-person="Ana Prestataire"]')).toBeVisible();
  // D-319 : la note dit que le nouveau nom suit la fiche dans les champs et que l'ancien reste une autre écriture.
  await people.getByRole('button', { name: 'Renommer Ana Prestataire' }).click();
  await expect(people.locator('[data-people="note-renommer"]')).toContainText('Le nouveau nom remplace l’ancien dans tous les champs « personne »');
  await people.getByLabel('Nouveau nom de Ana Prestataire').fill('Ana Presta');
  await people.getByRole('button', { name: 'Enregistrer le nom' }).click();
  // D-319 : l'ancien nom reste une autre écriture de la fiche, signée.
  await expect(people.locator('[data-people="liste"] tr[data-person="Ana Presta"] li[data-alias="Ana Prestataire"]')).toContainText('confirmée par Léa Test');
  expect((await api<People>(page, 'people.list')).people.find((p) => p.name === 'Ana Presta')).toMatchObject({ aliases: [{ name: 'Ana Prestataire' }] });
  await people.getByRole('button', { name: 'Renommer Ana Presta' }).click();
  await people.getByLabel('Nouveau nom de Ana Presta').fill('Ana Prestataire');
  await people.getByRole('button', { name: 'Enregistrer le nom' }).click();
  await expect(people.locator('[data-people="liste"] tr[data-person="Ana Prestataire"] li[data-alias="Ana Presta"]')).toBeVisible();
  // Un doublon est refusé, en français.
  await page.getByLabel('Personne à inscrire').fill('J. Martin');
  await page.getByRole('button', { name: 'Inscrire dans la liste' }).click();
  await expect(page.getByRole('alert').filter({ hasText: '« J. Martin » est déjà une autre écriture de « Jean Martin ».' }).first()).toBeVisible();
  await page.getByLabel('Personne à inscrire').fill('');
  await shot(page, 'res-pers-05-liste-des-personnes');
  await people.getByRole('button', { name: 'Fermer' }).click();
  await expect(people).toBeHidden();

  // 6. Champ « personne » d'une action (D-319) : une liste, sans saisie libre ; « Ajouter une personne… » reconnaît une autre écriture
  //    et propose un nom voisin avant d'inscrire une fiche.
  await rubrique(nav, 'Projets');
  await ouvrirProjet(page, 'Chantier');
  // D-434 (S2) : « + Action » est sur le tableau de bord, pas sur une rubrique qui ne crée rien.
  await ongletProjet(page, 'Tableau de bord');
  await page.getByRole('button', { name: '+ Action' }).click();
  await dialog.getByLabel('Titre').fill('Câblage');
  const responsable = dialog.getByLabel('Responsable', { exact: true });
  expect(await responsable.evaluate((el) => el.tagName)).toBe('SELECT');
  // NOV-10 (audit du 21/12/2026, demande 151) : la personne qui utilise l'application est proposée en tête, « Moi (nom) ».
  expect(await responsable.locator('option').allTextContents()).toEqual(['—', 'Moi (Léa Test)', 'Ana Prestataire', 'Jean Martin', 'Ajouter une personne…']);
  const newName = dialog.getByLabel('Nom de la nouvelle personne');
  await responsable.selectOption({ label: 'Ajouter une personne…' });
  await newName.fill('J. Martin');
  await expect(dialog.getByText('« J. Martin » est une autre écriture de « Jean Martin » dans la liste des personnes.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Choisir « Jean Martin »' }).click();
  await expect(responsable).toHaveValue('Jean Martin');
  // Une initiale non fusionnée est seulement proposée.
  await responsable.selectOption({ label: 'Ajouter une personne…' });
  await newName.fill('A. Prestataire');
  await expect(dialog.getByText('Vouliez-vous dire « Ana Prestataire » ?')).toBeVisible();
  await dialog.getByRole('button', { name: 'Choisir « Ana Prestataire »' }).click();
  await expect(responsable).toHaveValue('Ana Prestataire');
  await expect(newName).toHaveCount(0);
  await shot(page, 'res-pers-06-champ-personne');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  const items = await api<{ title: string; fields: Record<string, unknown> }[]>(page, 'items.list', { projectId: chantier.id });
  expect(items.find((i) => i.title === 'Câblage')?.fields.responsable).toBe('Ana Prestataire');

  // 7. Fusion défaite dans la liste, ouverte depuis la charge du projet (D-319) : l'écriture est libérée, les éléments gardent « Jean Martin ».
  await ongletProjet(page, 'Charge', { exact: true });
  await page.locator('[data-people="barre"]').getByRole('button', { name: 'Liste des personnes…' }).click();
  await people.getByRole('button', { name: 'Défaire la fusion de « J. Martin » avec « Jean Martin »' }).click();
  const undo = page.getByRole('dialog', { name: 'Défaire cette fusion ?' });
  await undo.getByRole('button', { name: 'Défaire la fusion', exact: true }).click();
  await expect(undo).toBeHidden();
  await expect(people.locator('[data-people="liste"] tr[data-person="Jean Martin"] li[data-alias="J. Martin"]')).toHaveCount(0);
  await people.getByRole('button', { name: 'Fermer' }).click();
  await expect(people).toBeHidden();
  await expect(page.locator('tr[data-resource="J. Martin"]')).toHaveCount(0);
  await expect(page.locator(`tr[data-resource="Jean Martin"] td[data-period="${W.mon}"]`)).toContainText('7 j');

  // 8. Renommer la fiche (D-319) : ses champs prennent le nouveau nom, la charge suit sans aucune ressource perdue.
  await page.locator('[data-people="barre"]').getByRole('button', { name: 'Liste des personnes…' }).click();
  await people.getByRole('button', { name: 'Renommer Jean Martin' }).click();
  await people.getByLabel('Nouveau nom de Jean Martin').fill('Jean Martin-Durand');
  await people.getByRole('button', { name: 'Enregistrer le nom' }).click();
  await expect(people.locator('[data-people="liste"] tr[data-person="Jean Martin-Durand"]')).toBeVisible();
  await people.getByRole('button', { name: 'Fermer' }).click();
  await expect(page.locator(`tr[data-resource="Jean Martin-Durand"] td[data-period="${W.mon}"]`)).toContainText('7 j');
  await expect(page.locator('tr[data-resource="Jean Martin"]')).toHaveCount(0);
  const renamed = await api<{ fields: Record<string, unknown> }>(page, 'items.get', { id: bascule.id });
  expect(renamed.fields.responsable).toBe('Jean Martin-Durand');
  await shot(page, 'res-pers-07-fiche-renommee');
  await app.close();
});
