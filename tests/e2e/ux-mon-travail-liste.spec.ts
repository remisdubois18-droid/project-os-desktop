/**
 * CH-76 tranche D — UI-09/CH-71 sur le produit assemblé : « Mon travail », encarts tronqués à douze lignes.
 * « Voir les N éléments » ouvre le dialogue complet de la catégorie : périmètre rappelé, recherche sur
 * référence/titre/projet, filtre par projet avec réinitialisation, total « N affichés sur M », distinction entre
 * « aucun élément ne correspond aux filtres » et l'encart vide, navigation vers la fiche par le même chemin que les
 * cartes (le dialogue se ferme, la fiche s'ouvre dans son projet).
 * État « aucun élément dans ce périmètre » du dialogue : non atteignable par l'écran (le bouton n'existe qu'au-delà
 * de douze lignes) — couvert par le rendu statique de `tests/unit-web/ux-mon-travail-liste.test.ts`. Lecture
 * partielle/échouée du projet : même couverture unitaire (`skipped`/`failed`), sans rejeu e2e ici.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { addDays } from '../../src/core/domain/dates';
import { documentsSimpleMethod } from '../fixtures/example-methods';
import { isoToday, launch, sandbox, shot } from './app';
import { ongletProjet, ongletsProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${m as string} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

/** Espace neuf, panneau de premier lancement (UI-08) écarté sans rien graver, arrivée sur « Mon travail ». */
async function freshWorkspace(page: Page, name: string, dir: string): Promise<void> {
  await page.getByLabel('Nom de l’espace').fill(name);
  await page.getByLabel('Dossier de l’espace').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByTestId('menu-model-choice').getByRole('button', { name: 'Décider plus tard' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();
}

test('UI-09 — « Voir les N éléments » : dialogue complet, recherche, filtre, total, navigation vers la fiche', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await freshWorkspace(page, 'Listes', join(s.workspaces, 'Listes'));

  // Deux projets réels (méthode simple) : 13 retards + 14 décisions sur « Chantier nord », 12 retards sur « Suivi sud ».
  const nord = await api<{ id: string }>(page, 'projects.create', { name: 'Chantier nord', methodKey: 'builtin.simple' });
  const sud = await api<{ id: string }>(page, 'projects.create', { name: 'Suivi sud', methodKey: 'builtin.simple' });
  for (let i = 1; i <= 13; i++)
    await api(page, 'items.create', { projectId: nord.id, typeKey: 'action', title: `Relance fournisseur ${i}`, fields: { echeance: addDays(today, -i) } });
  for (let i = 1; i <= 12; i++)
    await api(page, 'items.create', { projectId: sud.id, typeKey: 'action', title: `Point d’étape ${i}`, fields: { echeance: addDays(today, -i) } });
  for (let i = 1; i <= 14; i++) await api(page, 'items.create', { projectId: nord.id, typeKey: 'decision', title: `Arbitrage ${i}` });

  // Encart « En retard » : douze lignes affichées, le surplus s'ouvre par « Voir les 25 éléments ».
  const card = page.locator('[data-cockpit="my-work-overdue"]');
  await expect(card.locator('li[data-item-ref]')).toHaveCount(12);
  await card.getByRole('button', { name: 'Voir les 25 éléments' }).click();

  // Le dialogue complet de la catégorie : périmètre rappelé, tous les identifiants atteignables.
  const dialog = page.getByRole('dialog', { name: 'En retard' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Éléments des projets actifs accessibles à votre compte.');
  const list = dialog.getByTestId('my-work-overdue-full-list');
  await expect(list.locator('li[data-item-id]')).toHaveCount(25);
  await expect(dialog.getByTestId('my-work-overdue-full-total')).toHaveText('25 éléments');

  // Recherche : titre (« Relance 13 »), référence (« A-13 »), nom de projet (« Suivi sud ») — même champ.
  const search = dialog.getByLabel('Rechercher');
  await search.fill('Relance fournisseur 13');
  await expect(list.locator('li[data-item-id]')).toHaveCount(1);
  await expect(dialog.getByTestId('my-work-overdue-full-total')).toHaveText('1 élément affiché sur 25');
  await search.fill('A-13');
  await expect(list.locator('li[data-item-id]')).toHaveCount(1);
  await search.fill('Suivi sud');
  await expect(list.locator('li[data-item-id]')).toHaveCount(12);
  await expect(list.locator(`li[data-project-id="${sud.id}"]`)).toHaveCount(12);
  await expect(list.locator(`li[data-project-id="${nord.id}"]`)).toHaveCount(0);

  // Filtre par projet puis réinitialisation : la liste complète revient, non destructif.
  await search.fill('');
  await dialog.getByLabel('Projet').selectOption({ label: 'Suivi sud' });
  await expect(list.locator('li[data-item-id]')).toHaveCount(12);
  await expect(dialog.getByTestId('my-work-overdue-full-total')).toHaveText('12 éléments affichés sur 25');
  await dialog.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
  await expect(list.locator('li[data-item-id]')).toHaveCount(25);
  await expect(dialog.getByTestId('my-work-overdue-full-total')).toHaveText('25 éléments');
  await expect(dialog.getByRole('button', { name: 'Réinitialiser les filtres' })).toBeDisabled();

  // Aucun résultat distingué du vide : le message nomme les filtres, jamais « dans ce périmètre » (état vide réel).
  await search.fill('introuvable');
  await expect(list).toHaveCount(0);
  await expect(dialog.getByText('Aucun élément ne correspond aux filtres.')).toBeVisible();
  await expect(dialog.getByText('Aucun élément dans ce périmètre.')).toHaveCount(0);
  await expect(dialog.getByTestId('my-work-overdue-full-total')).toHaveText('0 élément affiché sur 25');
  await dialog.getByRole('button', { name: 'Réinitialiser les filtres' }).click();

  // Échap ferme le dialogue seul ; la page reste sur « Mon travail ».
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  // Navigation vers la fiche depuis la liste — même chemin que les cartes : fiche de l'élément dans son projet.
  await card.getByRole('button', { name: 'Voir les 25 éléments' }).click();
  await expect(list.locator('li[data-item-id]')).toHaveCount(25);
  await list.getByRole('button', { name: /Relance fournisseur 13/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: /A-13 — Relance fournisseur 13/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Chantier nord/ })).toBeVisible();
  await app.close();
});

test('UI-09 — encart vide sans bouton ; « Décisions à prendre » : même dialogue, vide vs aucun résultat', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await freshWorkspace(page, 'Décisions', join(s.workspaces, 'Decisions'));

  // Un seul projet, quatorze décisions, aucun retard : l'encart vide n'a aucun bouton « Voir les… ».
  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Projet décisions', methodKey: 'builtin.simple' });
  for (let i = 1; i <= 14; i++) await api(page, 'items.create', { projectId: projet.id, typeKey: 'decision', title: `Arbitrage ${i}` });

  const overdue = page.locator('[data-cockpit="my-work-overdue"]');
  await expect(overdue.getByText('Aucun élément en retard.')).toBeVisible();
  await expect(overdue.getByRole('button', { name: /Voir les/ })).toHaveCount(0);

  const decisions = page.locator('[data-cockpit="my-work-decisions"]');
  await expect(decisions.locator('li[data-item-ref]')).toHaveCount(12);
  await decisions.getByRole('button', { name: 'Voir les 14 éléments' }).click();
  const dialog = page.getByRole('dialog', { name: 'Décisions à prendre' });
  await expect(dialog).toBeVisible();
  const list = dialog.getByTestId('my-work-decisions-full-list');
  await expect(list.locator('li[data-item-id]')).toHaveCount(14);
  await expect(dialog.getByTestId('my-work-decisions-full-total')).toHaveText('14 éléments');
  // Le filtre par projet ne propose que les projets présents dans la liste (« Tous les projets » + Projet décisions).
  await expect(dialog.getByLabel('Projet').locator('option')).toHaveCount(2);

  // Recherche sans résultat : message des filtres, total ramené ; réinitialisation rend la liste entière.
  await dialog.getByLabel('Rechercher').fill('Arbitrage 7');
  await expect(list.locator('li[data-item-id]')).toHaveCount(1);
  await dialog.getByLabel('Rechercher').fill('zzz');
  await expect(dialog.getByText('Aucun élément ne correspond aux filtres.')).toBeVisible();
  await expect(dialog.getByText('Aucun élément dans ce périmètre.')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
  await expect(list.locator('li[data-item-id]')).toHaveCount(14);

  // Navigation vers la fiche de la décision : le dialogue se ferme, l'éditeur s'ouvre sur le bon élément.
  await list.getByRole('button', { name: /Arbitrage 9/ }).click();
  await expect(page.getByRole('dialog', { name: /D-9 — Arbitrage 9/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Projet décisions/ })).toBeVisible();
  await app.close();
});

/**
 * UI-16 — captures du guide (tranche D) : panneau de premier lancement compacté (hauteur mesurée),
 * six familles d'onglets du projet, dialogue complet « Mon travail », réunion en trois zones,
 * synthèse « Priorités par projet » du portefeuille. Les images sont réduites pour `docs/guide/images/`.
 */
test('UI-16 — captures du guide : panneau compact, six familles, liste complète, réunion, portefeuille', async () => {
  const s = sandbox();
  const today = isoToday();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Captures');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Captures'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // Panneau de premier choix compacté : choix visibles, aperçus repliés par défaut, hauteur bornée.
  const choix = page.getByTestId('menu-model-choice');
  await expect(choix).toBeVisible();
  await expect(choix.getByRole('button', { name: 'Choisir « Essentiel »' })).toBeVisible();
  await expect(choix.getByRole('button', { name: 'Choisir « Complet »' })).toBeVisible();
  await expect(choix.getByText('Conseillé pour débuter')).toBeVisible();
  const box = await choix.boundingBox();
  console.log(`[capture] hauteur du panneau replié : ${box?.height}px (cible ~200 px)`);
  // ~189 px mesuré sous Windows ; garde-fou contre la régression (~500 px avant la compaction).
  expect(box!.height).toBeLessThan(280);
  // L'aperçu réel reste atteignable : ouverture au clic, rubriques du modèle affichées.
  await choix.locator('[data-model="essentiel"] summary').click();
  await expect(choix.locator('[data-model="essentiel"]')).toContainText('Mon travail');
  await shot(page, 'ui-d-01-premier-choix-menu', { hideNotifications: true });
  await choix.getByRole('button', { name: 'Décider plus tard' }).click();
  await expect(page.getByRole('heading', { name: 'Mon travail', exact: true })).toBeVisible();

  // Méthode d'exemple documentaire : les six familles sont toutes présentes (dont « Documents »).
  await api(page, 'methods.importDefinition', { definition: documentsSimpleMethod() });
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  const wizard = page.getByRole('dialog', { name: /Nouveau projet/ });
  await wizard.getByRole('radio', { name: /exemple documentaire/ }).check();
  await wizard.getByRole('button', { name: 'Continuer' }).click();
  await wizard.getByLabel('Nom du projet').fill('Refonte intranet');
  await wizard.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
  await expect.poll(async () => (await ongletsProjet(page)).map((f) => f.famille)).toEqual(['Synthèse', 'Travail', 'Pilotage', 'Réunions', 'Documents', 'Projet', 'Suivi']);
  await shot(page, 'ui-d-02-six-familles', { hideNotifications: true });

  // Réunion en trois zones nommées : avant / pendant / après.
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Objet').fill('Comité de suivi');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await expect(r1.locator('.tab-group-label')).toHaveText([/Avant/, /Pendant/, /Après/]);
  await shot(page, 'ui-d-04-reunion-zones', { hideNotifications: true });

  // « Mon travail » : 13 retards + décisions sur ce projet pour un dialogue complet significatif.
  const projects = await api<{ id: string; name: string }[]>(page, 'projects.list', {});
  const projet = projects.find((p) => p.name === 'Refonte intranet')!;
  for (let i = 1; i <= 13; i++)
    await api(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: `Relance fournisseur ${i}`, fields: { echeance: addDays(today, -i) } });
  for (let i = 1; i <= 3; i++) await api(page, 'items.create', { projectId: projet.id, typeKey: 'decision', title: `Arbitrage ${i}` });
  await page.getByRole('button', { name: 'Mon travail', exact: true }).click();
  const card = page.locator('[data-cockpit="my-work-overdue"]');
  await card.getByRole('button', { name: 'Voir les 13 éléments' }).click();
  const full = page.getByRole('dialog', { name: 'En retard' });
  await expect(full.getByTestId('my-work-overdue-full-list').locator('li[data-item-id]')).toHaveCount(13);
  await expect(full.getByTestId('my-work-overdue-full-total')).toHaveText('13 éléments');
  await shot(page, 'ui-d-03-mon-travail-liste', { hideNotifications: true });
  await page.keyboard.press('Escape');
  await expect(full).toHaveCount(0);

  // Portefeuille : synthèse « Priorités par projet » en premier, recherche et filtres visibles.
  await page.getByRole('button', { name: 'Portefeuille', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Priorités par projet' })).toBeVisible();
  await expect(page.locator('[data-portfolio="priorites"] [data-synthese]')).toHaveCount(1);
  await shot(page, 'ui-d-05-portefeuille-priorites', { hideNotifications: true });
  await app.close();
});
