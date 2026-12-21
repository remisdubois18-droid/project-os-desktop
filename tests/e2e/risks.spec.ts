/**
 * UC-17 — risques dans l'application assemblée : méthode de test créée par l'API (configuration recommandée),
 * même risque dans le registre et la matrice, cotation modifiée → case mise à jour, évolution dans l'historique
 * de l'objet, fermeture et relance.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedRisks } from '../../src/core/risks/recommended';
import { pilotageSimpleMethod } from '../fixtures/example-methods';
import { launch, sandbox, shot } from './app';
import { ongletProjet, ongletsProjet, rubriqueProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { fermerFiche } from './helpers/fiche';

async function publishTestMethod(page: Page): Promise<void> {
  const draft = await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.risques', name: 'Méthode de test risques' });
    if (!r.ok) throw new Error(r.error.message);
    return r.data as { key: string; version: string; definition: MethodDefinition };
  });
  const definition = withRecommendedRisks(draft.definition);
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
}

test('registre et matrice : mêmes risques, cotation modifiée, historique, relance', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Risques');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Risques'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await publishTestMethod(page);

  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test risques/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet à risques');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');

  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  await expect(page.locator('[data-raid-section="risks"]')).toContainText('Aucun risque dans cette sélection');

  const createRisk = async (title: string, probability?: string, impact?: string) => {
    // D3 (D-434) : un seul bouton crée un risque, le bouton bleu de l'en-tête.
    await expect(page.getByRole('button', { name: 'Nouvel élément : Risque' })).toHaveCount(0);
    await page.locator('.create-group').getByRole('button', { name: /^\+ Risque/ }).click();
    await dialog.getByLabel('Titre').fill(title);
    if (probability) await dialog.getByLabel('Probabilité').selectOption({ label: probability });
    if (impact) await dialog.getByLabel('Impact', { exact: true }).selectOption({ label: impact });
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  };
  await createRisk('Retard de livraison du prestataire', 'Probable', 'Fort'); // RQ-1 : 3 × 3 = 9 → Élevé
  await createRisk('Départ d’un expert', 'Rare', 'Critique'); // RQ-2 : 1 × 4 = 4 → Moyen
  await createRisk('Budget incertain', 'Possible'); // RQ-3 : non coté

  // Même risque dans le registre et dans la matrice.
  const register = page.locator('[data-raid-section="risks"]');
  const row = register.locator('tr[data-item-ref="RQ-1"]');
  // D3 : liste courte d'abord (cinq colonnes, les plus graves en haut) ; la cotation est dans le tableau replié.
  const detail = register.locator('tr[data-risk-detail="RQ-1"]');
  await expect(row).toContainText('Retard de livraison du prestataire');
  await expect(detail).toContainText('9');
  await expect(row).toContainText('Élevé');
  await expect(register.locator('[data-raid="liste-risques"] tbody tr')).toHaveCount(3);
  await expect(register.locator('[data-raid="liste-risques"] tbody tr').first()).toHaveAttribute('data-item-ref', 'RQ-1');
  await expect(register.locator('[data-raid="liste-risques"] thead th')).toHaveText(['Risque', 'Niveau', 'Responsable', 'Échéance', 'État']);
  // La matrice est repliée : on la déplie.
  await expect(page.locator('[data-risks="matrice"]')).toBeHidden();
  await register.getByText('Voir la matrice des risques').click();
  const cell = (p: string, i: string) => page.locator(`td.risks-cell[data-probability="${p}"][data-impact="${i}"]`);
  await expect(cell('probable', 'fort')).toHaveAttribute('data-count', '1');
  await expect(cell('probable', 'fort')).toContainText('1 risque');
  await expect(cell('probable', 'fort')).toContainText('Élevé'); // niveau écrit, pas seulement coloré
  await expect(cell('probable', 'fort').getByRole('button', { name: /RQ-1/ })).toBeVisible();
  await expect(cell('rare', 'critique')).toContainText('RQ-2');
  await expect(page.locator('[data-risks="non-cotes"]')).toContainText('RQ-3 Budget incertain');
  await shot(page, 'e01-risques-matrice');

  // Clic sur la case → fiche du même risque ; cotation modifiée → case mise à jour.
  await cell('probable', 'fort').getByRole('button', { name: /RQ-1/ }).click();
  await expect(dialog.getByLabel('Titre')).toHaveValue('Retard de livraison du prestataire');
  await dialog.getByLabel('Impact', { exact: true }).selectOption({ label: 'Critique' });
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await expect(cell('probable', 'fort')).toHaveAttribute('data-count', '0');
  await expect(cell('probable', 'critique')).toHaveAttribute('data-count', '1');
  await expect(cell('probable', 'critique')).toContainText('Critique');
  await expect(detail).toContainText('12');

  // Évolution de la cotation dans l'historique de l'objet.
  await row.getByRole('button', { name: 'Retard de livraison du prestataire' }).click();
  const history = dialog.locator('.history-list');
  await expect(history).toContainText('Impact');
  await expect(history).toContainText('Fort');
  await expect(history).toContainText('Critique');
  await fermerFiche(dialog);

  // Sélection « tous » : un risque clos reste visible dans les deux présentations.
  await register.locator('.raid-table').getByRole('button', { name: 'Départ d’un expert' }).click();
  await dialog.getByLabel('Stratégie de traitement').selectOption({ label: 'Accepter' });
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await register.locator('.raid-table').getByRole('button', { name: 'Départ d’un expert' }).click();
  await dialog.getByRole('button', { name: 'Clore' }).click();
  await dialog.getByLabel(/Commentaire pour « Clore »/).fill('Binôme formé');
  await dialog.getByRole('button', { name: 'Confirmer' }).click();
  await expect(dialog.locator('[data-state="clos"]')).toBeVisible();
  await fermerFiche(dialog);
  await expect(register.locator('tr[data-item-ref="RQ-2"]')).toHaveCount(0);
  await expect(cell('rare', 'critique')).toHaveAttribute('data-count', '0');
  await page.getByLabel('Sélection').selectOption('all');
  await expect(register.locator('tr[data-item-ref="RQ-2"]')).toContainText('Clos');
  await expect(cell('rare', 'critique')).toHaveAttribute('data-count', '1');
  await shot(page, 'e02-risques-tous');

  // Fermer et relancer : tout est conservé.
  await app.close();
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet à risques');
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  await expect(page.locator('[data-raid-section="risks"] tr[data-item-ref="RQ-1"]')).toContainText('Critique');
  await expect(page.locator('td.risks-cell[data-probability="probable"][data-impact="critique"]')).toHaveAttribute('data-count', '1');
  await expect(page.locator('[data-risks="non-cotes"]')).toContainText('RQ-3');
  await app.close();
});

test('exemple de pilotage appliqué explicitement : risques, budget et charge, synthèse au tableau de bord', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Simple');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Simple'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  // La méthode simple fournie (depuis la 1.7.0) a le registre des risques, échelles d'exemple (FUN-01, D-312) ; depuis la 1.12.0
  // (D-393, FUN-N17), un budget générique : rubrique « Budget » et encart du tableau de bord.
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet fourni');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle('Méthode du projet : Méthode simple, version 1.15.0.')).toBeVisible();
  // Audit US-020 : les risques sont dans l'onglet « RAID » (l'onglet « Risques » y est fusionné).
  // D6 (D-479) : en Méthode simple 1.15.0, outils avancés éteints, la page s'appelle « Risques » (« Risques et points ouverts » avec eux).
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain('Risques');
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).not.toContain('Risques et points ouverts');
  await expect.poll(async () => (await ongletsProjet(page)).flatMap((f) => f.onglets)).toContain('Budget');
  await expect(page.locator('[data-cockpit="budget"]')).toHaveCount(1);

  // Méthode d'exemple importée : configurations recommandées appliquées explicitement.
  await page.evaluate(async (definition) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.importDefinition', { definition });
    if (!r.ok) throw new Error(r.error.message);
  }, pilotageSimpleMethod());
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /exemple de pilotage/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet simple');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Projet simple' })).toBeVisible();

  // Configuration d'exemple : probabilité « Probable » (3) × impact « Critique » (4) = 12 → niveau « Critique ».
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Risques et points ouverts', { exact: true });
  await page.locator('.create-group').getByRole('button', { name: /^\+ Risque/ }).click();
  // D-373 : le focus entre dans le titre, comme pour une action, malgré le lien d'aide des champs placé avant lui.
  await expect(dialog.getByLabel('Titre')).toBeFocused();
  await dialog.getByLabel('Titre').fill('Indisponibilité du prestataire');
  await dialog.getByLabel('Probabilité').selectOption({ label: 'Probable' });
  await dialog.getByLabel('Impact', { exact: true }).selectOption({ label: 'Critique' });
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('td.risks-cell[data-probability="probable"][data-impact="critique"]')).toHaveAttribute('data-count', '1');
  await expect(page.locator('[data-raid-section="risks"] tr[data-risk-detail="RQ-1"]')).toContainText('12');

  // Budget et charge : onglets disponibles avec la méthode d'exemple ; une ligne dont l'engagé dépasse le prévu.
  await ongletProjet(page, 'Budget', { exact: true });
  await page.getByRole('button', { name: '+ Ligne budgétaire' }).click();
  await dialog.getByLabel('Objet de la dépense').fill('Serveurs');
  await dialog.getByLabel('Montant prévu').fill('10000');
  await dialog.getByLabel('Montant commandé').fill('12500');
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-finance="lignes"] tr[data-item-ref="B-1"]')).toContainText('Dépassement (commandé)');
  await ongletProjet(page, 'Charge', { exact: true });
  await expect(rubriqueProjet(page, 'Charge', { exact: true })).toHaveAttribute('aria-current', 'page');

  // Tableau de bord (E-4) : risque le plus critique et dépassement budgétaire, avec accès aux onglets détaillés.
  await ongletProjet(page, 'Tableau de bord');
  const risksCard = page.locator('[data-cockpit="risques"]');
  await expect(risksCard.locator('[data-item-ref="RQ-1"]')).toContainText('Critique');
  await expect(risksCard).toContainText('1 au niveau le plus élevé');
  const budgetCard = page.locator('[data-cockpit="budget"]');
  await expect(budgetCard.locator('[data-measure="planned"]')).toHaveText(/10\s000\s€/);
  await expect(budgetCard.locator('[data-measure="committed"]')).toHaveText(/12\s500\s€/);
  await expect(budgetCard).toContainText('B-1 « Serveurs » : commandé');
  await shot(page, '15-cockpit-risques-budget');
  await risksCard.getByRole('button', { name: 'Voir tous les risques' }).click();
  await expect(rubriqueProjet(page, 'Risques et points ouverts', { exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('[data-raid="liste-risques"] tr[data-item-ref="RQ-1"]')).toBeVisible();
  await ongletProjet(page, 'Tableau de bord');
  await budgetCard.getByRole('button', { name: 'Voir le budget détaillé' }).click();
  await expect(rubriqueProjet(page, 'Budget', { exact: true })).toHaveAttribute('aria-current', 'page');
  await app.close();
});
