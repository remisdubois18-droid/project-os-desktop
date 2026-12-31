/**
 * D-1388 (UC-21, UC-15), dans l'application construite : un rapport range les tickets et le temps passé par un champ de la méthode ; le tableau de bord d'un projet
 * montre son budget par lot ; une barre rend ses lignes ; tout est retrouvé après la relance.
 */
import { expect, test } from '@playwright/test';
import { join } from 'node:path';
import { assistanceMethod, plainMethod } from '../fixtures/encarts-champs';
import { launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ajouterEncart } from './helpers/encarts';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { appelPont } from './helpers/pont';

test('tickets et temps passé par service, budget par lot ; relance', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Essais');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Essais'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Essais');
  for (const definition of [assistanceMethod(), plainMethod()]) await appelPont(page, 'methods.importDefinition', { definition });
  const projectId = (await appelPont<{ id: string }>(page, 'projects.create', { name: 'Assistance', methodKey: 'exemple.assistance' })).id;
  await appelPont(page, 'projects.create', { name: 'Autre', methodKey: 'exemple.sobre' });
  const mk = (typeKey: string, title: string, fields: Record<string, unknown>) => appelPont<{ id: string }>(page, 'items.create', { projectId, typeKey, title, fields });
  const one = await mk('action', 'Mot de passe oublié', { service: 'accueil' });
  await mk('action', 'Badge perdu', { service: 'accueil' });
  const two = await mk('action', 'Imprimante bloquée', { service: 'technique' });
  const lot = await mk('lot', 'Gros œuvre', {});
  await mk('ligne_budgetaire', 'Béton', { montant_prevu: 1200, lot: lot.id });
  await mk('ligne_budgetaire', 'Acier', { montant_prevu: 300, lot: lot.id });
  const personId = (await appelPont<{ people: { id: string }[] }>(page, 'people.add', { name: 'Alex Martin' })).people[0]!.id;
  await appelPont(page, 'timesheets.setFor', { projectId, personId, entries: [{ itemId: one.id, day: '2026-11-16', quantity: 1 }, { itemId: one.id, day: '2026-11-17', quantity: 0.5 }, { itemId: two.id, day: '2026-11-16', quantity: 0.25 }] });

  // Un rapport : combien de tickets par service. L'autre projet n'a pas ce champ, et c'est dit.
  await rubrique(page, 'Rapports');
  await page.getByRole('button', { name: /^Rapport vide/ }).click();
  const modifier = page.getByRole('button', { name: 'Modifier', exact: true });
  if (await modifier.isVisible()) await modifier.click();
  const ajouter = page.getByRole('button', { name: 'Ajouter un encart' }).first();
  await ajouter.click();
  const dialog = page.getByRole('dialog', { name: 'Ajouter un encart' });
  await dialog.getByLabel('Ranger par').selectOption({ label: 'Service' });
  const preview = dialog.getByRole('group', { name: 'Aperçu' });
  await expect(preview).toContainText('Éléments par service : 2 valeurs. Accueil : 2. Technique : 1.');
  await expect(preview).toContainText('1 projet n’a pas le champ « Service » : rien n’y est compté.');
  // Ne garder qu'une partie : un choix que la méthode prévoit, même sans ticket.
  await dialog.getByLabel('Ne garder qu’une partie').selectOption({ label: 'Service' });
  await expect(dialog.getByRole('group', { name: /^Seulement : Service/ }).getByRole('checkbox')).toHaveCount(4);
  await dialog.getByRole('button', { name: 'Retirer le filtre Service' }).click();
  await shot(page, 'd1388-reglage');
  await lisibleClairEtSombre(page, 'encart rangé par un champ');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();

  // Le temps passé par service : jamais par personne.
  await ajouter.click();
  await dialog.getByLabel('Ranger par').selectOption({ label: 'Service' });
  await dialog.getByRole('checkbox', { name: 'Temps passé' }).check();
  await expect(dialog.getByLabel('Ranger par').getByRole('option', { name: 'Personne', exact: true })).toHaveCount(0);
  await expect(preview).toContainText(/Temps passé par service : 2 valeurs\. Accueil : 1,5\s*j\. Technique : 0,25\s*j\./);
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.getByRole('button', { name: 'Terminer' }).click();
  await page.getByRole('button', { name: 'Voir les lignes : Temps passé par service' }).click();
  const rows = page.getByRole('dialog', { name: 'Temps passé par service' });
  await expect(rows.getByRole('row')).toHaveCount(4);
  await expect(rows.getByRole('row', { name: /Mot de passe oublié/ })).toContainText(/1,5\s*j/);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await appelPont<{ definition: { widgets: { group: string; measures: string[] }[] } }[]>(page, 'portfolio.reports', undefined))[0]?.definition.widgets.map((w) => [w.group, w.measures[0]])).toEqual([
    ['field:enum:service', 'count'],
    ['field:enum:service', 'spent'],
  ]);

  // Le tableau de bord du projet : total du budget par lot.
  await ouvrirProjet(page, 'Assistance');
  await page.getByRole('button', { name: 'Personnaliser le tableau de bord' }).click();
  await ajouterEncart(page, 'Nouveau graphique…');
  await dialog.getByLabel('Compter un champ').selectOption({ label: 'Montant prévu' });
  await dialog.getByLabel('Ranger par').selectOption({ label: 'Lot' });
  await expect(preview).toContainText('LOT-1 — Gros œuvre');
  await expect(preview).toContainText(/1\s500,00\s€/);
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await page.getByRole('button', { name: 'Enregistrer le tableau de bord' }).click();
  await expect(page.getByRole('region', { name: 'Montant prévu par lot' })).toContainText(/1\s500,00\s€/);
  await app.close();

  ({ app, page } = await launch(s));
  await rubrique(page, 'Rapports');
  await expect(page.getByRole('region', { name: 'Temps passé par service' })).toContainText(/1,5\s*j/);
  await shot(page, 'd1388-rapport');
  await ouvrirProjet(page, 'Assistance');
  await expect(page.getByRole('region', { name: 'Montant prévu par lot' })).toContainText('LOT-1 — Gros œuvre');
  await shot(page, 'd1388-tableau-de-bord');
  await app.close();
});
