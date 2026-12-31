/**
 * Journal de chantier dans l'application assemblée (D-1340 à D-1343 ; UC-16) : une journée se note en une fenêtre, se retrouve au lieu de se
 * doubler, un incident se suit, un jour oublié se rattrape, le journal s'exporte ; un projet sans le réglage ne montre rien ; un projet clos se lit.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { withRecommendedSitelog } from '../../src/core/sitelog';
import { isoToday, launch, sandbox, shot } from './app';
import { lisibleClairEtSombre } from './helpers/accessibilite';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';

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

async function espace(page: Page, dossier: string, nom: string): Promise<void> {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(dossier, nom));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
}

async function ouvrir(page: Page, nom: string): Promise<void> {
  await ouvrirProjet(page, nom);
  await expect(page.getByRole('heading', { level: 1, name: nom })).toBeVisible();
}

const fr = (iso: string) => iso.split('-').reverse().join('/');

test('noter, retrouver, rattraper, suivre un incident, exporter ; rien dans un projet sans journal', async () => {
  test.setTimeout(150_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s.workspaces, 'Journal');
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.journal', name: 'Méthode de test' });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedSitelog(draft.definition) });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  const projectId = (await api<{ id: string }>(page, 'projects.create', { name: 'Accueil rénové', methodKey: 'test.journal' })).id;
  await api(page, 'projects.create', { name: 'Projet ordinaire', methodKey: 'builtin.simple' });
  await page.reload();
  const today = isoToday();
  const week = addDays(today, -7);

  // Sans le réglage : ni rubrique, ni encart.
  await ouvrir(page, 'Projet ordinaire');
  await expect(page.getByText('Journal de chantier')).toHaveCount(0);

  // Avec le réglage, rien de noté : pas d'encart sur le tableau de bord.
  await ouvrir(page, 'Accueil rénové');
  await expect(page.locator('[data-cockpit="sitelog"]')).toBeHidden();
  await ongletProjet(page, 'Journal de chantier', { exact: true });
  await expect(page.getByText('Aucune journée notée dans ce projet.')).toBeVisible();
  await shot(page, 'd1340-01-vide');

  // Une journée d'il y a une semaine.
  await page.getByRole('button', { name: 'Noter la journée', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel(/^Date/)).toHaveValue(today);
  await dialog.getByLabel(/^Date/).fill('0202-01-04');
  await expect(dialog.getByText('Vérifiez l’année.')).toBeVisible();
  await dialog.getByLabel(/^Date/).fill(addDays(today, 1));
  await expect(dialog.getByText('Le journal note ce qui s’est passé')).toBeVisible();
  await dialog.getByLabel(/^Date/).fill(week);
  await dialog.getByLabel('Météo du matin').selectOption({ label: 'Pluie' });
  await dialog.getByLabel('Météo de l’après-midi').selectOption({ label: 'Nuages' });
  await dialog.getByLabel('Température la plus basse (°C)').fill('4');
  await dialog.getByLabel('Température la plus haute (°C)').fill('2');
  await expect(dialog.getByText('La température la plus basse dépasse la plus haute.')).toBeVisible();
  await dialog.getByLabel('Température la plus haute (°C)').fill('11,5');
  await dialog.getByLabel('Heures perdues à cause du temps').fill('2');
  await dialog.getByLabel('Entreprise 1', { exact: true }).fill('Maçonnerie');
  await expect(dialog.getByText('Indiquez le nombre de personnes de « Maçonnerie »')).toBeVisible();
  await dialog.getByLabel('Personnes : Maçonnerie').fill('4');
  await dialog.getByRole('button', { name: 'Ajouter une entreprise' }).click();
  await expect(dialog.getByLabel('Entreprise 2', { exact: true })).toBeFocused();
  await dialog.getByLabel('Entreprise 2', { exact: true }).fill('Électricité');
  await dialog.getByLabel('Personnes : Électricité').fill('2');
  await dialog.getByLabel('Travaux du jour').fill('Coulage de la dalle');
  await dialog.getByLabel('Livraisons').fill('8 h 30, sable, 2 m³\nCiment, 20 sacs');
  await dialog.getByLabel('Incidents').fill('Vitre cassée à l’entrée');
  await expect(dialog.getByLabel('Incidents')).toHaveAccessibleDescription(/Sans le nom ni la blessure d’une personne\.$/);
  await shot(page, 'd1340-02-noter');
  await lisibleClairEtSombre(page, 'Noter la journée');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  const row = page.locator(`[data-day="${week}"]`);
  await expect(row).toContainText('Pluie le matin, nuages l’après-midi, de 4 à 11,5 °C');
  await expect(row).toContainText('6 personnes');
  const [saved] = (await api<Item[]>(page, 'items.list', { projectId })).filter((i) => i.typeKey === 'journee_chantier');
  expect(saved).toMatchObject({ title: `Journal du ${fr(week)}`, fields: { jour: week, meteo_matin: 'pluie', temperature_haute: 11.5, effectifs: 'Maçonnerie : 4\nÉlectricité : 2' } });

  // Aujourd'hui : les entreprises se reprennent, pas leurs nombres.
  await page.getByRole('button', { name: 'Noter la journée', exact: true }).click();
  await dialog.getByRole('button', { name: `Reprendre les entreprises du ${fr(week)}` }).click();
  await expect(dialog.getByLabel('Entreprise 2', { exact: true })).toHaveValue('Électricité');
  await expect(dialog.getByLabel('Personnes : Électricité')).toHaveValue('');
  await dialog.getByLabel('Personnes : Maçonnerie').fill('3');
  await dialog.getByLabel('Personnes : Électricité').fill('0');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();

  // La date d'une journée déjà notée : elle s'ouvre, rien n'est doublé.
  await page.locator('[data-missing] .link-button').first().click();
  await dialog.getByLabel(/^Date/).fill(week);
  await expect(dialog.getByText('Cette journée est déjà notée')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await dialog.getByLabel('Travaux du jour').fill('Ferraillage');
  await dialog.getByRole('button', { name: `Ouvrir la journée du ${fr(week)} avec ma saisie` }).click();
  await expect(dialog.getByLabel('Travaux du jour')).toHaveValue('Coulage de la dalle\nFerraillage');
  await expect(dialog.getByText('Votre saisie est ajoutée à cette journée.')).toBeVisible();

  // Une autre personne change la fiche pendant la saisie : rien n'est écrasé.
  await api(page, 'items.update', { id: saved!.id, rev: saved!.rev, fields: { travaux: 'Coulage repris' } });
  await dialog.getByLabel('Livraisons').fill('Rien');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /sans enregistrer|Abandonner|Fermer sans/ }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toContainText('Coulage repris');
  await expect(row).toContainText('Ciment, 20 sacs');

  // L'incident devient une action, créée par la personne.
  await row.getByRole('button', { name: /^Suivre l’incident/ }).click();
  await dialog.getByRole('button', { name: 'Créer', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(row.getByRole('button', { name: /^Suivre l’incident/ })).toHaveCount(0);
  await expect(row.getByRole('button', { name: /^Ouvrir .*suite de : Vitre cassée/ })).toBeVisible();
  await shot(page, 'd1340-03-journal');
  await lisibleClairEtSombre(page, 'Journal de chantier');

  await page.getByRole('button', { name: 'Exporter…' }).click();
  await expect(dialog.getByLabel('Un seul mois')).toHaveValue('');
  await shot(page, 'd1340-04-exporter');
  await page.keyboard.press('Escape');

  await ongletProjet(page, 'Tableau de bord');
  await page.getByText(/^Voir le détail \(/).click();
  const card = page.locator('[data-cockpit="sitelog"]');
  await expect(card).toContainText('Journées notées');
  await card.scrollIntoViewIfNeeded();
  await shot(page, 'd1340-05-encart');

  const { project } = await api<{ project: { rev: number } }>(page, 'projects.get', { id: projectId });
  await api(page, 'projects.close', { id: projectId, rev: project.rev, kind: 'approved', comment: 'Terminé' });
  await ongletProjet(page, 'Journal de chantier', { exact: true });
  await expect(row).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: /^(Noter|Compléter|Modifier|Suivre)/ })).toHaveCount(0);
  await app.close();
});

test('Studio : le réglage se pose, se change et se retire', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await espace(page, s.workspaces, 'Studio');
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: 'Créer une méthode vide' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nom de la méthode').fill('Méthode à régler');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Types d’éléments' }).click();
  const insert = page.getByTestId('sitelog-studio');
  await insert.locator('summary').click();
  await insert.getByRole('button', { name: 'Partir de l’exemple recommandé' }).click();
  await expect(insert.getByLabel('Date', { exact: true })).toHaveValue('jour');
  await insert.getByLabel('Livraisons').selectOption('');
  await insert.scrollIntoViewIfNeeded();
  await shot(page, 'd1340-06-studio');
  await lisibleClairEtSombre(page, 'Journal de chantier au Studio');
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const draft = (await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', { includeDrafts: true })).find((d) => d.status === 'draft')!;
  const read = async () => (await api<{ definition: MethodDefinition }>(page, 'methods.get', { key: draft.key, version: draft.version })).definition.modules?.sitelog;
  expect(await read()).toMatchObject({ typeKey: 'journee_chantier', incidentsField: 'incidents' });
  expect(await read()).not.toHaveProperty('deliveriesField');
  await insert.getByRole('button', { name: 'Retirer ce réglage de la méthode' }).click();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect.poll(read).toBeUndefined();
  await app.close();
});
