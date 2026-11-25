/**
 * BAO-8, relance 1 de 4a (D-271 ; UC-18, UC-15) — dépassement du payé au-delà du commandé dans l'application assemblée :
 * - la cause s'écrit **dans la boîte de l'onglet Budget** (« Écrire la cause… », plus par le pont) : l'alerte disparaît de
 *   l'onglet et de l'encart « Budget » du tableau de bord ;
 * - « Marquer vu » sur une cause facultative ;
 * - payé augmenté dans la fiche de la ligne : l'alerte revient avec la somme nouvelle (« revenue : traitée pour 500 € ») ;
 * - export relu (cause, coût en nombre, origine, « vu ») ;
 * - projet en équipe : un compte qui ne lit pas la ligne ne voit ni la ligne ni sa cause.
 * Relance 2 de 4a (D-271, réponse 15) : exemple 15 — « vu » pour 500 €, avoir saisi dans la fiche de la ligne (payé
 * 5 900 €), payé remonté (6 300 €) → alerte de 300 €, « nouveau : le précédent, traité pour 500 €, a disparu » ; l'historique
 * de la ligne montre le « vu », la somme d'avant et « Dépassement disparu ».
 * Méthode : l'exemple du budget (cause facultative par défaut). Valeurs écrites à la main.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import { launch, sandbox, sansCodeSurCePoste, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';

const api = async <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;

async function publishMethod(page: Page): Promise<string> {
  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.bao8.outil', name: 'Méthode dépassement' });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedFinance(draft.definition) });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  return draft.key;
}

async function openProject(page: Page, name: string) {
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name }).first().click();
}

const lineRow = (page: Page, title: string) => page.locator('[data-finance="lignes"] tbody tr', { hasText: title });

test('dépassement du payé : cause écrite dans l’onglet Budget, « vu », retour à la hausse, export, compte qui ne lit pas la ligne', async () => {
  const s = sandbox();
  const { app, page } = (await launch(s)) as { app: ElectronApplication; page: Page };
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Dépassement');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Dépassement'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const methodKey = await publishMethod(page);
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet dépassement', methodKey, fields: {} });
  const licences = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 } });
  const serveurs = await api<{ id: string; ref: string }>(page, 'items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Serveurs', fields: { montant_prevu: 1000, montant_engage: 100, montant_realise: 300 } });

  await page.reload();
  await openProject(page, 'Projet dépassement');
  await ongletProjet(page, 'Budget', { exact: true });
  const alertes = page.locator('[data-finance="alertes"]');
  await expect(alertes).toContainText(/« Licences » : payé 6\s500\s€ au-delà du commandé 6\s000\s€ — dépassement de 500\s€/);
  await expect(alertes.locator('.finance-flag', { hasText: 'Dépassement du commandé' })).toHaveCount(2);
  await expect(lineRow(page, 'Licences').locator('[data-finance="depassement-etat"]')).toHaveText(/^Dépassement de 500\s€$/);

  // Cause écrite dans la boîte de l'onglet Budget.
  await lineRow(page, 'Licences').getByRole('button', { name: 'Écrire la cause…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(/Dépassement calculé \(payé − commandé\) : 500\s€/);
  await dialog.getByLabel('Cause du dépassement').fill('Licences ajoutées en cours de projet');
  await dialog.getByLabel(/Coût du dépassement/).fill('450');
  await shot(page, 'bao8-depassement-boite', { hideNotifications: true });
  await dialog.getByRole('button', { name: 'Enregistrer la cause' }).click();
  await expect(dialog).toBeHidden();
  await expect(lineRow(page, 'Licences').locator('[data-finance="depassement-etat"]')).toHaveText('Dépassement expliqué');
  await expect(lineRow(page, 'Licences')).toContainText('Cause : « Licences ajoutées en cours de projet »');
  await expect(alertes).not.toContainText('« Licences »');
  await expect(alertes.locator('.finance-flag', { hasText: 'Dépassement du commandé' })).toHaveCount(1);

  // Encart « Budget » du tableau de bord : plus l'alerte des licences, encore celle des serveurs.
  await ongletProjet(page, 'Tableau de bord');
  const card = page.locator('[data-cockpit="budget"]');
  await expect(card).toContainText('« Serveurs »');
  await expect(card).not.toContainText('« Licences » : payé');

  // « Marquer vu » sur une cause facultative.
  await ongletProjet(page, 'Budget', { exact: true });
  await lineRow(page, 'Serveurs').getByRole('button', { name: 'Marquer vu' }).click();
  await expect(lineRow(page, 'Serveurs').locator('[data-finance="depassement-etat"]')).toHaveText('Dépassement vu');
  await expect(alertes.locator('.finance-flag', { hasText: 'Dépassement du commandé' })).toHaveCount(0);

  // Payé augmenté dans la fiche de la ligne : l'alerte revient, pour la somme nouvelle.
  await page.locator('[data-finance="lignes"]').getByRole('button', { name: 'Licences' }).click();
  await dialog.getByLabel('Montant payé').fill('6800');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await expect(lineRow(page, 'Licences').locator('[data-finance="depassement-etat"]')).toHaveText(/^Dépassement de 800\s€ — revenue : traitée pour 500\s€$/);
  await expect(alertes).toContainText(/« Licences » : payé 6\s800\s€ au-delà du commandé 6\s000\s€ — dépassement de 800\s€/);
  await lineRow(page, 'Licences').scrollIntoViewIfNeeded();
  await shot(page, 'bao8-depassement-revenu', { hideNotifications: true });

  // Export relu.
  const target = join(s.root, 'depassement.xlsx');
  await api(page, 'finance.exportBudget', { projectId: project.id, format: 'xlsx', targetPath: target });
  const rows = readSheet(zipEntries(target).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8'), [], new Set(), false).records.map((r) => r.cells);
  const head = rows.find((r) => r[0] === 'Réf.' && r.includes('Cause du dépassement'))!;
  const cell = (ref: string, col: string) => rows.find((r) => r[0] === ref)![head.indexOf(col)];
  expect([cell(licences.ref, 'Cause du dépassement'), cell(licences.ref, 'Coût du dépassement'), cell(licences.ref, 'Origine du coût du dépassement')]).toEqual(['Licences ajoutées en cours de projet', '450', 'Saisi dans l’outil']);
  expect([cell(serveurs.ref, 'Dépassement du commandé'), cell(serveurs.ref, 'Dépassement vu')]).toEqual(['Dépassement vu', 'Oui']);

  // Projet en équipe : un compte qui lit seulement un autre type ne voit ni la ligne ni sa cause.
  // Une action dans le projet : le compte la lit, donc voit le projet (sans lire ses lignes budgétaires).
  await api(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Préparer la commande', fields: {} });
  const owner = await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true });
  await sansCodeSurCePoste(page);
  const noe = await api<{ id: string }>(page, 'access.createAccount', { name: 'Noé' });
  const role = await api<{ id: string }>(page, 'access.createRole', {
    name: 'Budget sans lignes',
    permissions: [
      ...['projects', 'finance'].map((group) => ({ grant: { kind: 'group', group, nature: 'read' }, scope: { kind: 'workspace' } })),
      { grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'type', typeKey: 'action' } },
    ],
  });
  await api(page, 'access.assign', { accountId: noe.id, roleId: role.id, scope: { kind: 'workspace' } });
  await api(page, 'access.selectAccount', { accountId: noe.id });
  await page.reload();
  await expect(page.getByTestId('current-account')).toContainText('Noé');
  const budget = await api<{ lines: unknown[] }>(page, 'finance.budget', { projectId: project.id });
  expect(budget.lines).toEqual([]);
  expect(JSON.stringify(budget)).not.toContain('Licences ajoutées');
  await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Tous', exact: true }).click();
  await page.locator('.project-card', { hasText: 'Projet dépassement' }).click();
  // Lecteur partiel : la page du projet n'en montre rien (règle en vigueur du produit) ; ni la ligne, ni sa cause.
  await expect(page.getByText('Votre compte ne lit qu’une partie de ce projet.')).toBeVisible();
  await expect(page.locator('main, body').first()).not.toContainText('Licences ajoutées');
  await expect(page.locator('body')).not.toContainText('« Licences »');
  await api(page, 'access.selectAccount', { accountId: owner.currentAccount.id });
  await app.close();
});

test('relance 2 — exemple 15 : « vu », avoir, payé remonté → alerte de 300 € ; l’historique de la ligne garde tout', async () => {
  const s = sandbox();
  const { app, page } = (await launch(s)) as { app: ElectronApplication; page: Page };
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Avoir');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Avoir'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const methodKey = await publishMethod(page);
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet avoir', methodKey, fields: {} });
  await api(page, 'items.create', { projectId: project.id, typeKey: 'ligne_budgetaire', title: 'Licences', fields: { montant_prevu: 10000, montant_engage: 6000, montant_realise: 6500 } });

  await page.reload();
  await openProject(page, 'Projet avoir');
  await ongletProjet(page, 'Budget', { exact: true });
  const alertes = page.locator('[data-finance="alertes"]');
  const etat = lineRow(page, 'Licences').locator('[data-finance="depassement-etat"]');
  await lineRow(page, 'Licences').getByRole('button', { name: 'Marquer vu' }).click();
  await expect(etat).toHaveText('Dépassement vu');

  // Avoir saisi dans la fiche de la ligne : le dépassement disparaît (la marque est écrite avec la modification).
  const dialog = page.getByRole('dialog');
  const saisirPaye = async (montant: string) => {
    await page.locator('[data-finance="lignes"]').getByRole('button', { name: 'Licences' }).click();
    await dialog.getByLabel('Montant payé').fill(montant);
    await dialog.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(dialog).toBeHidden();
  };
  await saisirPaye('5900');
  await expect(lineRow(page, 'Licences').locator('[data-finance="depassement-commande"]')).toHaveCount(0);
  await expect(alertes).not.toContainText('« Licences »');

  // Payé remonté : nouveau dépassement, alerte pour 300 €.
  await saisirPaye('6300');
  await expect(etat).toHaveText(/^Dépassement de 300\s€ — nouveau : le précédent, traité pour 500\s€, a disparu ; sa trace reste dans l’historique de la ligne$/);
  await expect(alertes).toContainText(/« Licences » : payé 6\s300\s€ au-delà du commandé 6\s000\s€ — dépassement de 300\s€/);
  await lineRow(page, 'Licences').scrollIntoViewIfNeeded();
  await shot(page, 'bao8-depassement-nouveau', { hideNotifications: true });

  // Historique de la ligne : le « vu », la somme d'avant et la marque, en libellés.
  await page.locator('[data-finance="lignes"]').getByRole('button', { name: 'Licences' }).click();
  const historique = dialog.locator('.history-list');
  await expect(historique).toContainText('Dépassement vu : (vide) → Oui');
  await expect(historique).toContainText(/Dépassement traité pour : \(vide\) → 500/);
  await expect(historique).toContainText('Dépassement disparu : (vide) → Oui');
  await expect(historique).not.toContainText('outil_depassement');
  await app.close();
});
