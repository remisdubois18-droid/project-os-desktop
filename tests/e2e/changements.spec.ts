/**
 * BAO-15, étape 1 (UC-19) — produit construit : régler les impacts des demandes de changement dans le Studio
 * (emplacement du module), créer puis approuver une demande à la main (transition existante, geste humain), voir le
 * cumul passer de « en attente » à « approuvées » dans l'onglet « Suivi des changements », lier un élément concerné.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ouvrirReglagesSiEditeur } from './helpers/studio-reglages';
import { enregistrerEtFermer, fermerFiche } from './helpers/fiche';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('impacts réglés dans le Studio, demande approuvée à la main, cumul et éléments concernés', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Changements suivis');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Changements suivis'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Changements suivis');

    // Studio : copie de la méthode par phases, réglage du bloc par l'emplacement du module.
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Méthodes');
    await page.getByRole('button', { name: /^Copier «\sMéthode par phases\s» v/ }).last().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Créer le brouillon' }).click();
    await ouvrirReglagesSiEditeur(page);
    await page.getByRole('tab', { name: 'Types d’éléments' }).click();
    const insert = page.getByTestId('changes-studio');
    await expect(insert).toContainText('non réglés');
    await insert.getByRole('button', { name: 'Impacts des demandes de changement…' }).click();
    await insert.getByLabel('Impact sur le délai (jours de travail)').selectOption('impact_delai');
    await insert.getByLabel('Impact sur le coût').selectOption('impact_cout');
    await insert.getByRole('button', { name: 'Appliquer au brouillon' }).click();
    await expect(insert).toContainText('Réglage appliqué au brouillon');
    await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
    await expect(page.getByText('Brouillon enregistré')).toBeVisible();
    const draft = (await api<{ key: string; version: string; status: string }[]>(page, 'methods.list', { includeDrafts: true })).find((m) => m.status === 'draft')!;
    const stored = await api<{ definition: { modules?: Record<string, unknown> } }>(page, 'methods.get', { key: draft.key, version: draft.version });
    expect(stored.definition.modules?.changes).toEqual({ types: [{ typeKey: 'changement', delayField: 'impact_delai', costField: 'impact_cout' }] });
    await api(page, 'methods.publish', { key: draft.key, version: draft.version });
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Portail usagers', methodKey: draft.key, methodVersion: draft.version });
    await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Recetter le paiement' });

    await rubrique(nav, 'Projets');
    await ouvrirProjet(page, 'Portail usagers');

    // Demande créée à la main dans la vue de la méthode, instruite avec ses impacts.
    const dialog = page.getByRole('dialog');
    await ongletProjet(page, 'Changements', { exact: true });
    await page.getByRole('button', { name: '+ Demande de changement' }).click();
    await dialog.getByLabel('Titre').fill('Ajouter le paiement en ligne');
    await dialog.getByLabel('Justification').fill('Demande du comité des usagers');
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
    const changeRow = page.locator('tr[data-item-ref="C-1"]');
    await changeRow.getByRole('button', { name: 'Ajouter le paiement en ligne' }).click();
    await dialog.getByRole('button', { name: 'Instruire' }).click();
    await dialog.getByLabel('Impact sur le délai (jours)').fill('14');
    await dialog.getByLabel('Impact sur le coût').fill('2500');
    await enregistrerEtFermer(dialog);
    await expect(dialog).toBeHidden();

    // En attente : compté à part, pas dans le cumul des approuvées.
    await ongletProjet(page, 'Suivi des changements', { exact: true });
    const cumul = page.locator('[data-changes="cumul"]');
    await expect(cumul.locator('[data-total="attente-delai"] [data-value]')).toHaveText('+14 jours de travail');
    await expect(cumul.locator('[data-total="approuve-delai"] [data-value]')).toHaveText('0 jour de travail');
    await expect(page.getByText('Les impacts sur le délai sont comptés en jours de travail.')).toBeAttached(); // D-437 : règle de calcul repliée sous « En savoir plus »

    // Approbation : la transition existante, faite par la personne, avec son commentaire.
    await ongletProjet(page, 'Changements', { exact: true });
    await changeRow.getByRole('button', { name: 'Ajouter le paiement en ligne' }).click();
    await dialog.getByRole('button', { name: 'Approuver' }).click();
    await dialog.getByLabel('Commentaire pour « Approuver »').fill('Accord du comité de pilotage');
    await dialog.getByRole('button', { name: 'Confirmer' }).click();
    await expect(dialog.getByRole('button', { name: 'Approuver' })).toHaveCount(0);
    await fermerFiche(dialog);
    await expect(changeRow).toContainText('Approuvée');

    await ongletProjet(page, 'Suivi des changements', { exact: true });
    await expect(cumul.locator('[data-total="approuve-delai"] [data-value]')).toHaveText('+14 jours de travail');
    // Étape 4 : devise du budget (« € » par défaut, demande 4 réglée).
    await expect(cumul.locator('[data-total="approuve-cout"] [data-value]')).toHaveText('+2\u00a0500,00\u00a0€');
    await expect(cumul.locator('[data-total="attente-delai"] [data-value]')).toHaveText('0 jour de travail');
    await expect(page.locator('tr[data-change-ref="C-1"]')).toHaveAttribute('data-status', 'approved');

    // Élément concerné : lié puis délié.
    const row = page.locator('tr[data-change-ref="C-1"]');
    await row.getByLabel('Élément concerné par C-1').selectOption({ label: 'A-1 — Recetter le paiement' });
    await row.getByRole('button', { name: 'Lier à C-1' }).click();
    await expect(row.locator('[data-affected="A-1"]')).toBeVisible();
    await shot(page, 'bao15-01-impacts');
    await row.getByRole('button', { name: 'Délier A-1 de C-1' }).click();
    await expect(row.locator('[data-affected="A-1"]')).toHaveCount(0);
  } finally {
    await app.close();
  }
});
