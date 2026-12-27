/**
 * Écarts EC-09 et EC-16 dans l'application assemblée : le niveau de risque calculé par le module Risques s'affiche
 * dans une vue Liste (colonne configurée par la méthode) et sur les cartes d'un Kanban, se met à jour après une
 * modification, se trie, et reste affiché après relance. Méthode de test créée par l'API (configuration recommandée).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedRisks } from '../../src/core/risks/recommended';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';
import { enregistrerEtFermer } from './helpers/fiche';

async function publishTestMethod(page: Page): Promise<string> {
  const draft = await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.colonnes', name: 'Méthode de test colonnes' });
    if (!r.ok) throw new Error(r.error.message);
    return r.data as { key: string; version: string; definition: MethodDefinition };
  });
  const base = withRecommendedRisks(draft.definition);
  const definition: MethodDefinition = {
    ...base,
    views: [
      ...base.views,
      { key: 'registre', label: 'Registre', kind: 'list', typeKeys: ['risque'], columns: ['ref', 'title', 'risks.level'] },
      { key: 'suivi_risques', label: 'Suivi des risques', kind: 'kanban', typeKeys: ['risque'] },
    ],
  };
  await page.evaluate(
    async ({ key, version, definition }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      for (const [method, params] of [
        ['methods.updateDraft', { key, version, definition }],
        ['methods.publish', { key, version }],
      ] as const) {
        const r = await b.invoke(method, params);
        if (!r.ok) throw new Error(r.error.message);
      }
    },
    { key: draft.key, version: draft.version, definition },
  );
  return draft.version;
}

test('niveau de risque dans une vue Liste et sur les cartes Kanban : mis à jour, trié, conservé après relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Colonnes');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Colonnes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const version = await publishTestMethod(page);

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test colonnes/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet suivi');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');

  await ongletProjet(page, 'Registre', { exact: true });
  const createRisk = async (title: string, probability?: string, impact?: string) => {
    await page.getByRole('button', { name: 'Autre élément… : créer un autre type d’élément' }).click();
    await page.getByRole('menuitem', { name: 'Risque', exact: true }).click();
    await dialog.getByLabel('Titre').fill(title);
    if (probability) await dialog.getByLabel('Probabilité', { exact: true }).selectOption({ label: probability });
    if (impact) await dialog.getByLabel('Impact', { exact: true }).selectOption({ label: impact });
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  };
  await createRisk('Retard de livraison du prestataire', 'Probable', 'Fort'); // RQ-1 : 3 × 3 = 9 → Élevé
  await createRisk('Départ d’un expert', 'Rare', 'Faible'); // RQ-2 : 1 → Faible
  await createRisk('Budget incertain', 'Possible'); // RQ-3 : non coté

  const list = page.locator('.view-list[data-view="registre"]');
  const level = (ref: string) => list.locator(`tr[data-item-ref="${ref}"] [data-module-column="risks.level"]`);
  await expect(list.getByRole('columnheader', { name: /Niveau de risque/ })).toBeVisible();
  await expect(level('RQ-1')).toHaveText('Élevé');
  await expect(level('RQ-1')).toHaveAttribute('title', 'Criticité 9');
  await expect(level('RQ-2')).toHaveText('Faible');
  await expect(level('RQ-3')).toHaveText('Non coté');

  // Tri par niveau (criticité) : les non cotés en dernier, dans les deux sens.
  await list.getByRole('button', { name: /Niveau de risque/ }).click();
  await expect(list.locator('tbody tr').first()).toHaveAttribute('data-item-ref', 'RQ-2');
  await expect(list.locator('tbody tr').last()).toHaveAttribute('data-item-ref', 'RQ-3');
  await list.getByRole('button', { name: /Niveau de risque/ }).click();
  await expect(list.locator('tbody tr').first()).toHaveAttribute('data-item-ref', 'RQ-1');
  await expect(list.locator('tbody tr').last()).toHaveAttribute('data-item-ref', 'RQ-3');
  await shot(page, 'ec09-liste-niveau');

  // Modification de la cotation → niveau mis à jour dans la vue, sans rechargement.
  await list.getByRole('button', { name: 'Retard de livraison du prestataire' }).click();
  await dialog.getByLabel('Impact', { exact: true }).selectOption({ label: 'Critique' });
  await enregistrerEtFermer(dialog);
  await expect(dialog).toBeHidden();
  await expect(level('RQ-1')).toHaveText('Critique');

  // Même niveau sur les cartes du Kanban.
  await ongletProjet(page, 'Suivi des risques', { exact: true });
  const card = page.locator('.kanban[data-view="suivi_risques"] .kanban-card[data-item-ref="RQ-1"]');
  await expect(card.locator('[data-module-column="risks.level"]')).toHaveText('Critique');
  await expect(page.locator('.kanban-card[data-item-ref="RQ-3"] [data-module-column="risks.level"]')).toHaveText('Non coté');
  await shot(page, 'ec09-kanban-niveau');

  // Studio : la colonne calculée n'est proposée que pour les vues qui affichent des risques.
  await rubrique(page, 'Méthodes');
  await page.getByRole('button', { name: `Copier « Méthode de test colonnes » v${version}` }).click();
  await dialog.getByLabel('Nom de la méthode').fill('Méthode colonnes bis');
  await dialog.getByRole('button', { name: 'Créer le brouillon' }).click();
  await expect(page.getByRole('heading', { name: /Méthode colonnes bis/ })).toBeVisible();
  await ouvrirReglagesSiEditeur(page);
  await page.getByRole('tab', { name: 'Vues' }).click();
  // Une seule vue est affichée à la fois : on la choisit dans la liste « Vues de la méthode ».
  const vues = page.getByRole('navigation', { name: 'Vues de la méthode' });
  await vues.getByRole('button', { name: /^Registre Liste$/ }).click();
  await expect(page.getByRole('group', { name: 'Colonnes de la vue Registre', exact: true })).toContainText('Niveau de risque (calculée par le module)');
  await vues.getByRole('button', { name: /^Actions (Liste|Kanban)$/ }).click();
  await expect(page.getByLabel('Colonne à ajouter à la vue Actions', { exact: true }).locator('option', { hasText: 'Niveau de risque' })).toHaveCount(0);
  await vues.getByRole('button', { name: /^Registre Liste$/ }).click();
  await page.getByRole('group', { name: 'Colonnes de la vue Registre', exact: true }).getByRole('button', { name: 'Retirer la colonne Niveau de risque (calculée par le module)' }).click();
  await page.getByLabel('Colonne à ajouter à la vue Registre', { exact: true }).selectOption({ label: 'Niveau de risque (calculée par le module)' });
  await page.getByRole('group', { name: 'Vue Registre', exact: true }).getByRole('button', { name: 'Ajouter la colonne' }).click();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();

  // Fermer et relancer : valeurs recalculées par le module, identiques.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet suivi');
  await ongletProjet(page, 'Registre', { exact: true });
  await expect(page.locator('.view-list[data-view="registre"] tr[data-item-ref="RQ-1"] [data-module-column="risks.level"]')).toHaveText('Critique');
  await app.close();
});
