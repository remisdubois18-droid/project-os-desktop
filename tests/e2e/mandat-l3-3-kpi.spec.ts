/**
 * Mandat D-288, lot 3, point 7 (tranche l3-3) sur l'application assemblée — le chef de projet lit, dans l'encart « Avancement » du
 * tableau de bord, quatre mesures distinctes : éléments terminés (en nombre), part de la charge prévue portée par les actions
 * terminées, charge réalisée (temps saisis), reste à faire.
 *   - Recette : deux actions prévues à 1 j et 9 j ; il termine la première depuis sa fiche → 50 % des actions, 10 % de la charge ;
 *   - il saisit 2 j dans l'onglet « Temps » : la charge réalisée et le reste suivent, ni le nombre ni la part ne bougent (S11-b) ;
 *   - donnée manquante : une action sans charge prévue est comptée à part et dite, la part des autres reste juste (L3.7-e) ;
 *   - il découpe l'action de 9 j en une sous-action sans charge (section « Découpage » de la fiche) : les 9 j restent dans la part.
 * Semaine écrite en dur (lundi 16 au dimanche 22 novembre 2026), choisie à l'écran par « Aller à la semaine du ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { fermerFiche, plusDOptions } from './helpers/fiche';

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

const WED = '2026-11-18';

test('mandat-l3-3 : quatre mesures distinctes au tableau de bord — 50 % des actions, 10 % de la charge, temps saisis, donnée manquante', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByLabel('Nom de l’espace').fill('Indicateurs');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Indicateurs'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await api(page, 'methods.importDefinition', { definition: pilotageSimpleMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Recette KPI', methodKey: 'exemple.simple_pilotage', fields: {} });
  const action = (title: string, fields: Record<string, string | number>) => api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title, fields });
  await action('Cadrer', { responsable: 'Claire', charge: 1 });
  await action('Réaliser', { responsable: 'Claire', charge: 9 });
  await api(page, 'people.add', { name: 'Claire' });

  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Recette KPI');
  await ongletProjet(page, 'Tableau de bord');
  const card = page.locator('[data-cockpit="avancement"]');
  const measure = (key: string) => card.locator(`[data-measure="${key}"]`);
  await expect(measure('termines')).toHaveText('Actions : 0 sur 2 (0 %)');
  await expect(measure('part-charge')).toHaveText('0 % (0 j sur 10 j prévus)');
  await expect(measure('charge-realisee')).toHaveText('Aucun temps saisi');
  await expect(measure('reste')).toHaveText('10 j');
  // Quatre libellés distincts ; la part de la charge n'est pas présentée comme la valeur acquise en euros.
  await expect(card.locator('.cockpit-measures dt')).toHaveText([
    'Éléments terminés (en nombre)',
    'Part de la charge prévue portée par les actions terminées',
    'Charge réalisée (temps saisis)',
    'Reste à faire',
  ]);
  await expect(measure('distinctes')).toContainText('pas l’avancement');
  await expect(measure('distinctes')).toContainText('ce n’est pas la valeur acquise du budget');

  // Geste : terminer « Cadrer » depuis sa fiche.
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Cadrer' }).click();
  await dialog.getByRole('button', { name: 'Terminée' }).click();
  await fermerFiche(dialog);
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Tableau de bord');
  await expect(measure('termines')).toHaveText('Actions : 1 sur 2 (50 %)');
  await expect(measure('part-charge')).toHaveText('10 % (1 j sur 10 j prévus)');
  await expect(measure('reste')).toHaveText('9 j');
  await shot(page, 'mandat-l3-3-01-recette', { hideNotifications: true });

  // Temps saisis dans l'onglet « Temps » : 2 j sur « Réaliser ».
  await ongletProjet(page, 'Temps', { exact: true });
  await page.getByLabel('Aller à la semaine du').fill(WED);
  await expect(page.locator('[data-timesheets="titre-semaine"]')).toContainText('Semaine du 16 au 22 novembre 2026');
  await page.getByLabel('Personne', { exact: true }).selectOption({ label: 'Claire' });
  await page.getByLabel('A-2 Réaliser, lundi 16 novembre, temps en j').fill('2');
  await page.getByRole('button', { name: 'Enregistrer la semaine' }).click();
  await expect(page.getByText('Temps de la semaine enregistrés (1 case modifiée)')).toBeVisible();

  await ongletProjet(page, 'Tableau de bord');
  await expect(measure('charge-realisee')).toHaveText('2 j');
  await expect(measure('reste')).toHaveText('7 j');
  // Les heures consommées ne sont pas de l'avancement : nombre et part inchangés.
  await expect(measure('termines')).toHaveText('Actions : 1 sur 2 (50 %)');
  await expect(measure('part-charge')).toHaveText('10 % (1 j sur 10 j prévus)');

  // Donnée manquante : une action sans charge prévue.
  await action('Sans charge', { responsable: 'Claire' });
  await expect(measure('termines')).toHaveText('Actions : 1 sur 3 (33 %)');
  await expect(measure('part-charge')).toHaveText('10 % (1 j sur 10 j prévus)');
  await expect(measure('notes')).toContainText('1 élément sans charge prévue : hors de la part de la charge.');
  await expect(measure('notes')).toContainText('1 élément ouvert sans prévu ni réestimation : son reste à faire est inconnu et n’est pas compté.');
  await expect(measure('reste')).toHaveText('7 j');
  await shot(page, 'mandat-l3-3-02-donnee-manquante', { hideNotifications: true });

  // Geste : découper « Réaliser » (9 j) depuis sa fiche, section « Découpage », en une sous-action sans charge. La charge du parent
  // reste dans la part (rien n'est perdu) ; la sous-action, couverte par elle, n'est pas dite « sans charge prévue ».
  await ongletProjet(page, 'Actions');
  await page.getByRole('button', { name: 'Réaliser' }).click();
  await plusDOptions(dialog); // D5 : sections secondaires sous « Plus d’options »
  const section = dialog.getByTestId('wbs-section');
  await section.getByTestId('wbs-add-title').fill('Préparer le jeu d’essai');
  await section.getByTestId('wbs-add').click();
  await expect(page.getByRole('heading', { name: /Préparer le jeu d’essai/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await ongletProjet(page, 'Tableau de bord');
  await expect(measure('termines')).toHaveText('Actions : 1 sur 4 (25 %)');
  await expect(measure('part-charge')).toHaveText('10 % (1 j sur 10 j prévus)');
  await expect(measure('notes')).toContainText('1 élément sans charge prévue : hors de la part de la charge.');
  await expect(measure('notes')).toContainText('2 éléments ouverts sans prévu ni réestimation : leur reste à faire est inconnu et n’est pas compté.');
  await expect(measure('reste')).toHaveText('7 j');
  await shot(page, 'mandat-l3-3-03-parent-decoupe', { hideNotifications: true });
  await app.close();
});
