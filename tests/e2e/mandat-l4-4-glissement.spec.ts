/**
 * Mandat D-288, tranche l4-4 (situation 10 ; S10-b en partie, S10-a) sur l'application assemblée — le chef de projet du « Réseau » voit, dans
 * l'onglet « Dépendances », que des éléments d'autres projets dépendent de la « Fibre » ; il ouvre « Simuler un glissement », saisit 3 jours de
 * travail et lit, sans rien écrire :
 * - la Fibre et, à « École Ferry », les Baies et la Recette repoussées, la réunion « Point d'étape » (jalon) repoussée d'un bloc, le « Relevé »
 *   terminé non déplacé ; « École Jaurès » : le Câblage a assez de marge, il ne bouge pas ;
 * - la fin de chaque projet avant et après ; la source de chaque lien (projet qui le tient, date, auteur, type) ;
 * - la charge que portent aujourd'hui les éléments déplacés (Claire), puis la charge de chaque personne après le glissement (tranche l4-4b).
 * À la fermeture, rien n'a changé : éléments (`items.get`), dépendances (`portfolio.dependencies`) et charge partagée (`portfolio.workload`).
 * Dates fixes d'octobre 2031 (13 lundi, 17 vendredi, 20 lundi, 24 vendredi, 27 lundi ; aucun jour férié), loin devant le jour de l'essai.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, shot } from './app';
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
type ItemLite = { id: string; ref: string; rev: number };

test('simuler un glissement : la Fibre du Réseau glisse de 3 jours de travail ; avals, jalon, fins, sources, charge portée ; rien n’est écrit', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Programme');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Programme'));
  await page.getByLabel('Votre nom').fill('Camille');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const create = (name: string) => api<{ id: string }>(page, 'projects.create', { name, methodKey: 'exemple.simple_pilotage', fields: {} });
  const reseau = await create('Réseau');
  const ferry = await create('École Ferry');
  const jaures = await create('École Jaurès');
  const action = (projectId: string, title: string, fields: Record<string, string | number>) => api<ItemLite>(page, 'items.create', { projectId, typeKey: 'action', title, fields });
  const fibre = await action(reseau.id, 'Fibre', { responsable: 'Marc', charge: 5, debut: '2031-10-13', echeance: '2031-10-17' });
  const baies = await action(ferry.id, 'Baies', { responsable: 'Claire', charge: 3, debut: '2031-10-20', echeance: '2031-10-22' });
  const recette = await action(ferry.id, 'Recette des baies', { responsable: 'Claire', charge: 1, debut: '2031-10-23', echeance: '2031-10-23' });
  const point = await api<ItemLite>(page, 'items.create', { projectId: ferry.id, typeKey: 'reunion', title: 'Point d’étape', fields: { date_reunion: '2031-10-27' } });
  const releve0 = await action(ferry.id, 'Relevé des locaux', { debut: '2031-10-15', echeance: '2031-10-15' });
  const releve = await api<ItemLite>(page, 'items.transition', { id: releve0.id, rev: releve0.rev, to: 'terminee' });
  const cablage = await action(jaures.id, 'Câblage', { responsable: 'Claire', charge: 3, debut: '2031-11-17', echeance: '2031-11-21' });
  const dep = (projectId: string, fromId: string, toId: string) => api<{ id: string }>(page, 'links.create', { projectId, fromId, toId, kind: 'depends_on' });
  const toBaies = await dep(ferry.id, baies.id, fibre.id);
  await dep(ferry.id, recette.id, baies.id);
  await dep(ferry.id, point.id, recette.id);
  await dep(ferry.id, releve.id, fibre.id);
  const toCablage = await dep(jaures.id, cablage.id, fibre.id);
  const ids = [fibre, baies, recette, point, releve, cablage].map((x) => x.id);
  const snapshot = async () =>
    JSON.stringify([
      await Promise.all(ids.map((id) => api<{ fields: unknown; rev: number; state: unknown }>(page, 'items.get', { id }))),
      await api(page, 'portfolio.dependencies', { today: isoToday() }),
      await api(page, 'portfolio.workload', { period: 'week' }),
    ]);
  const before = await snapshot();

  // Geste du chef de projet : projet « Réseau », onglet « Dépendances », ligne « Nécessaire à » des Baies.
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Réseau');
  await ongletProjet(page, 'Dépendances');
  const incoming = page.locator('[data-portfolio="necessaire-a"]');
  await expect(incoming.getByRole('button', { name: `Simuler un glissement de ${fibre.ref} Fibre` })).toHaveCount(3);
  await incoming.locator(`tr[data-link="${toBaies.id}"]`).getByRole('button', { name: `Simuler un glissement de ${fibre.ref} Fibre` }).click();
  const dialog = page.getByRole('dialog', { name: `Simuler un glissement — ${fibre.ref} Fibre` });
  await expect(dialog.locator('[data-slip="rien-ecrit"]')).toContainText('Simulation : rien n’est écrit.');
  // Au clavier : le champ a le focus ; borne dite et bouton grisé hors de 1 à 130 ; Entrée lance la simulation.
  const days = dialog.getByLabel(`Glissement de ${fibre.ref} (jours de travail, de 1 à 130)`);
  await expect(days).toBeFocused();
  await days.fill('131');
  await expect(dialog.locator('[data-slip="bornes"]')).toContainText('Saisissez un nombre entier de 1 à 130 jours de travail.');
  await expect(dialog.getByRole('button', { name: 'Simuler' })).toBeDisabled();
  await days.fill('3');
  await days.press('Enter');

  const result = dialog.locator('[data-slip="resultat"]');
  await expect(result).toContainText(`${fibre.ref} Fibre glissé de 3 jours de travail : 3 éléments qui en dépendent sont repoussés (3 dans un autre projet).`);
  await expect(dialog.locator('[data-slip="annonce"]')).toHaveText(`${fibre.ref} Fibre glissé de 3 jours de travail : 3 éléments qui en dépendent sont repoussés (3 dans un autre projet).`);
  const reseauBlock = dialog.locator('[data-slip-project="Réseau"]');
  await expect(reseauBlock).toContainText(`${fibre.ref} Fibre : glissé de 3 jours de travail, du 16/10/2031 au 22/10/2031 (avant : du 13/10/2031 au 17/10/2031)`);
  await expect(reseauBlock.locator('[data-slip="fin"]')).toHaveText('fin du projet : 17/10/2031 → 22/10/2031');
  const ferryBlock = dialog.locator('[data-slip-project="École Ferry"]');
  await expect(ferryBlock.locator(`[data-slip-move="${baies.ref}"]`)).toContainText(`${baies.ref} Baies : repoussé de 3 jours de travail, du 23/10/2031 au 27/10/2031 (avant : du 20/10/2031 au 22/10/2031)`);
  await expect(ferryBlock.locator(`[data-slip-move="${recette.ref}"]`)).toContainText(`${recette.ref} Recette des baies : repoussé de 3 jours de travail, le 28/10/2031 (avant : le 23/10/2031)`);
  await expect(ferryBlock.locator(`[data-slip-move="${point.ref}"]`)).toHaveAttribute('data-slip-role', 'milestone');
  await expect(ferryBlock.locator(`[data-slip-move="${point.ref}"]`)).toContainText(`${point.ref} Point d’étape : jalon repoussé de 1 jour de travail, le 28/10/2031 (avant : le 27/10/2031)`);
  await expect(ferryBlock.locator(`[data-slip-kept="${releve.ref}"]`)).toContainText('Relevé des locaux : terminé : non déplacé (ses dates réelles comptent), à vérifier');
  await expect(ferryBlock.locator('[data-slip="fin"]')).toHaveText('fin du projet : 27/10/2031 → 28/10/2031');
  // Jaurès : aucun élément déplacé ; le lien du Câblage dit la marge.
  await expect(dialog.locator('[data-slip-project="École Jaurès"]')).toHaveCount(0);
  const cablageLink = dialog.locator(`[data-slip="liens"] tr[data-slip-link="${toCablage.id}"]`);
  await expect(cablageLink).toHaveAttribute('data-slip-outcome', 'margin');
  await expect(cablageLink).toContainText('non repoussé : la marge suffit');
  // S10-a : source de chaque lien.
  const baiesLink = dialog.locator(`[data-slip="liens"] tr[data-slip-link="${toBaies.id}"]`);
  await expect(baiesLink).toContainText(/lien posé dans le projet École Ferry le \d\d\/\d\d\/\d{4} par Camille \(fin → début, 0 j\)/);
  await expect(baiesLink).toContainText('entre projets');
  await expect(cablageLink).toContainText(/lien posé dans le projet École Jaurès le \d\d\/\d\d\/\d{4} par Camille/);
  // Charge portée aujourd'hui par les éléments déplacés : Claire (Baies 3 j + Recette 1 j) ; puis la charge après glissement (tranche l4-4b).
  const load = dialog.locator('[data-slip="charge"]');
  await expect(load.locator('[data-slip-load="Claire"]')).toHaveText('Claire : 4 j portés par les éléments déplacés');
  await expect(load.locator('[data-slip-load="Marc"]')).toHaveText('Marc : 5 j portés par les éléments déplacés');
  await expect(dialog.locator('[data-slip="charge-apres"] [data-scenario-person="Claire"]')).toHaveCount(1);
  await expect(dialog).not.toContainText('non simulée');
  await result.scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l4-4-01-glissement', { hideNotifications: true });
  await dialog.locator('[data-slip="liens"]').scrollIntoViewIfNeeded();
  await shot(page, 'mandat-l4-4-02-liens-et-charge', { hideNotifications: true });

  // Échap ferme ; rien n'a été écrit.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  expect(await snapshot()).toBe(before);
  await app.close();
});
