/**
 * BAO-8 étapes 1 et 4a — prévision du budget dans l'application assemblée (UC-18, UC-15) : la date, la nature, le montant
 * du devis, le coût et la cause du dépassement des lignes sont choisis dans le Studio (bloc Finance, sans JSON), la
 * méthode est publiée, des lignes sont saisies dans un projet ; l'onglet Budget montre la section « Prévision » (coût
 * final estimé, restes, écart, règle écrite), les alertes de prévision à part, le graphique et le tableau par année, le
 * tableau par nature et les colonnes des lignes (origine du coût final estimé, dépassement du commandé) ; l'alerte
 * « dépassement à expliquer » est vue dans l'onglet et dans l'encart du tableau de bord, puis disparaît une fois la cause
 * écrite ; l'export du budget est relu.
 * Valeurs attendues écrites à la main (cas A, B, C de la fiche BAO-8, et D : devis de 9 000 € sur 10 000 € prévus).
 * Recalé par la relance 1 de 4a (D-271) : le Studio ne choisit plus de champ de coût ni de cause ; il coche « Cause du
 * dépassement obligatoire » ; la cause s'écrit dans la boîte de l'onglet Budget (parcours complet :
 * `bao8-depassement-outil.spec.ts`). Mots de l'exemple : « Montant commandé », « Montant payé ».
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import { readSheet } from '../../src/core/imports/xlsx';
import { zipEntries } from '../fixtures/formats/odf-builder';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { launch, sandbox, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { deplierDetailBudget, deplierDetailTableauDeBord } from './helpers/blocs-replies';
import { enregistrerFicheProjet } from './helpers/fiche';

/** Montant tel qu'affiché (séparateur de milliers : espace insécable). */
const eur = (s: string) => new RegExp(s.replace(' ', '\\s') + (s.includes(',') ? '' : ',00') + '\\s€');

/** Brouillon avec l'exemple du budget, SANS date, nature, devis ni dépassement désignés : le Studio les choisira. */
async function draftWithoutNature(page: Page): Promise<{ key: string; version: string }> {
  const draft = await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.bao8', name: 'Méthode budget complet' });
    if (!r.ok) throw new Error(r.error.message);
    return r.data as { key: string; version: string; definition: MethodDefinition };
  });
  const definition = withRecommendedFinance(draft.definition);
  const budget = (definition.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget;
  for (const k of ['natureField', 'dateField', 'quoteAmountField', 'overrunCostField', 'overrunCauseField']) delete budget.types[0]![k];
  await page.evaluate(
    async ({ key, version, definition }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke('methods.updateDraft', { key, version, definition });
      if (!r.ok) throw new Error(r.error.message);
    },
    { key: draft.key, version: draft.version, definition },
  );
  return { key: draft.key, version: draft.version };
}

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

test('prévision du budget : champs choisis au Studio, coût final estimé, restes, années, natures, dépassement à expliquer', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’Espace de travail').fill('Budget complet');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Budget complet'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  const draft = await draftWithoutNature(page);

  // Studio : la date et la nature des lignes se choisissent dans le bloc Finance.
  await rubrique(page, 'Méthodes');
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Modifier .*Méthode budget complet/ }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Modules' }).click();
  const finance = page.getByRole('region', { name: 'Module Budget et charge' });
  await expect(finance.getByLabel('Nature (liste)')).toHaveValue('');
  await finance.getByLabel('Nature (liste)').selectOption({ label: 'Nature' });
  await finance.getByLabel('Date de la ligne').selectOption({ label: 'Date de commande' });
  await expect(finance.getByLabel('Montant du devis')).toHaveValue('');
  await finance.getByLabel('Montant du devis').selectOption({ label: 'Montant du devis' });
  await expect(finance.getByLabel('Coût du dépassement')).toHaveCount(0);
  await finance.getByLabel('Cause du dépassement obligatoire').check();
  await expect(page.getByText('Validation : aucune erreur bloquante.')).toBeVisible();
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click();
  await expect(page.getByText('Toutes les modifications sont enregistrées')).toBeVisible();
  const saved = await page.evaluate(async ({ key, version }) => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.publish', { key, version });
    if (!r.ok) throw new Error(r.error.message);
    const got = await b.invoke('methods.get', { key, version });
    if (!got.ok) throw new Error(got.error.message);
    return ((got.data as { definition: MethodDefinition }).definition.modules!.finance as { budget: { types: unknown[] } }).budget.types[0];
  }, draft);
  expect(saved).toMatchObject({ natureField: 'nature', dateField: 'date_commande', quoteAmountField: 'montant_devis', overrunCauseRequired: true });

  // Projet et lignes.
  await rubrique(page, 'Projets');
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode budget complet/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet prévision');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Fiche projet');
  await page.getByLabel('Enveloppe budgétaire').fill('10000');
  await enregistrerFicheProjet(page);
  await ongletProjet(page, 'Budget', { exact: true });
  const dialog = page.getByRole('dialog');
  const createLine = async (title: string, l: { planned?: string; committed?: string; actual?: string; date?: string; nature?: string; quote?: string }) => {
    await page.getByRole('button', { name: '+ Ligne budgétaire' }).click();
    await dialog.getByLabel('Objet de la dépense').fill(title);
    if (l.nature) await dialog.getByLabel('Nature').selectOption({ label: l.nature });
    if (l.planned) await dialog.getByLabel('Montant prévu').fill(l.planned);
    if (l.committed) await dialog.getByLabel('Montant commandé').fill(l.committed);
    if (l.actual) await dialog.getByLabel('Montant payé').fill(l.actual);
    if (l.quote) await dialog.getByLabel('Montant du devis').fill(l.quote);
    if (l.date) await dialog.getByLabel('Date de commande').fill(l.date);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  };
  await createLine('Serveurs', { planned: '1000', committed: '600', actual: '200', date: '2026-12-31', nature: 'Investissement' }); // A
  await createLine('Maintenance', { planned: '500', committed: '700', actual: '750', date: '2027-01-01', nature: 'Fonctionnement' }); // B
  await createLine('Formation', { committed: '300' }); // C
  await createLine('Licences', { planned: '10000', quote: '9000' }); // D

  // Coût final estimé : A 600 (commandé) + B 750 (relevé au payé) + C 300 (commandé) + D 9 000 (devis) = 10 650 ;
  // reste à commander 400 + 0 + 0 + 10 000 = 10 400 ; reste à payer 400 + 0 + 300 + 0 = 700 ;
  // écart 400 − 250 − 300 + 1 000 = 850.
  // NOV-12 (audit du 21/12) : prévision, graphiques et ventilations sous « Détail des calculs », replié.
  await deplierDetailBudget(page);
  const prevision = page.locator('[data-finance="prevision"]');
  await expect(prevision.locator('[data-finance="prevision-forecast"]')).toContainText(eur('10 650'));
  await expect(prevision.locator('[data-finance="prevision-forecast"]')).toContainText('sinon le montant du devis');
  await expect(prevision.locator('[data-finance="prevision-to_commit"]')).toContainText('Reste à commander');
  await expect(prevision.locator('[data-finance="prevision-to_commit"]')).toContainText(eur('10 400'));
  await expect(prevision.locator('[data-finance="prevision-to_pay"]')).toContainText(eur('700'));
  await expect(prevision.locator('[data-finance="prevision-to_pay"]')).toContainText('1 ligne dont le payé dépasse le commandé, ramenée à 0');
  await expect(prevision.locator('[data-finance="prevision-forecast_variance"]')).toContainText(eur('850'));
  await expect(prevision).toContainText('Coût final estimé d’une ligne : la valeur saisie, sinon le montant commandé');
  const outlookAlerts = page.locator('[data-finance="prevision-alertes"]');
  await expect(outlookAlerts).toContainText('Alertes de prévision (1)');
  await expect(outlookAlerts).toContainText('Coût final estimé au-delà de l’enveloppe');
  // Les alertes existantes ne contiennent pas les alertes de prévision ; elles portent le dépassement à expliquer de B.
  const alertes = page.locator('[data-finance="alertes"]');
  await expect(alertes).not.toContainText('Coût final estimé');
  await expect(alertes).toContainText('B-2 « Maintenance » : payé 750,00 € au-delà du commandé 700,00 € — dépassement à expliquer (50,00 €)');
  await expect(alertes.locator('.finance-flag', { hasText: 'Dépassement à expliquer' })).toHaveCount(1);
  await expect(page.locator('div.finance').first()).not.toContainText(/atterrissage/i);

  // Par année (2027 lu sans fuseau), par nature, colonnes des lignes.
  const years = page.locator('[data-finance="par-annee"]');
  await expect(years.locator('tbody tr').nth(0)).toContainText('2026');
  await expect(years.locator('tbody tr').nth(1)).toContainText('2027');
  await expect(years.locator('tbody tr').nth(2)).toContainText('Sans année');
  await expect(page.locator('[data-chart="budget-annee"]')).toBeVisible();
  const natures = page.locator('[data-finance="par-nature"]');
  await expect(natures).toContainText('Investissement');
  await expect(natures).toContainText('Fonctionnement');
  await expect(natures).toContainText('Sans nature');
  const lineB = page.locator('[data-finance="lignes"] tr[data-item-ref="B-2"]');
  await expect(lineB).toContainText('2027');
  await expect(lineB).toContainText('Fonctionnement');
  await expect(lineB).toContainText(eur('750'));
  await expect(lineB.locator('[data-finance-col="estimateSource"]')).toHaveText('Payé');
  await expect(lineB.locator('[data-finance="depassement-etat"]')).toHaveText('Dépassement à expliquer (50,00 €)');
  await expect(lineB.locator('[data-finance="depassement-cout"]')).toHaveText('coût 50,00 € (calculé)');
  await expect(lineB.getByRole('button', { name: 'Marquer vu' })).toHaveCount(0);
  const lineD = page.locator('[data-finance="lignes"] tr[data-item-ref="B-4"]');
  await expect(lineD.locator('[data-finance-col="forecast"]')).toContainText(eur('9 000'));
  await expect(lineD.locator('[data-finance-col="estimateSource"]')).toHaveText('Devis');
  await expect(lineD.locator('[data-finance-col="committed"]')).toHaveText('—');
  await expect(lineD.locator('[data-finance-col="toCommit"]')).toContainText(eur('10 000'));
  await prevision.scrollIntoViewIfNeeded();
  await shot(page, 'bao8-prevision', { hideNotifications: true });
  await years.scrollIntoViewIfNeeded();
  await shot(page, 'bao8-par-annee', { hideNotifications: true });

  // Export du budget relu : coût final estimé, origine, dépassement et alerte nommée.
  const projectId = await api<{ id: string; name: string }[]>(page, 'projects.list', {}).then((ps) => ps.find((p) => p.name === 'Projet prévision')!.id);
  const target = join(s.root, 'budget-4a.xlsx');
  await api(page, 'finance.exportBudget', { projectId, format: 'xlsx', targetPath: target });
  const sheet = zipEntries(target).find((e) => e.name === 'xl/worksheets/sheet1.xml')!.data.toString('utf8');
  const rows = readSheet(sheet, [], new Set(), false).records.map((r) => r.cells);
  const head = rows.findIndex((r) => r[0] === 'Réf.' && r.includes('Origine du coût final estimé'));
  const cell = (ref: string, col: string) => rows.find((r) => r[0] === ref)![rows[head]!.indexOf(col)];
  expect([cell('B-4', 'Coût final estimé'), cell('B-4', 'Origine du coût final estimé')]).toEqual(['9000', 'Devis']);
  expect([cell('B-2', 'Coût final estimé'), cell('B-2', 'Dépassement du commandé'), cell('B-2', 'Coût du dépassement'), cell('B-2', 'Origine du coût du dépassement')]).toEqual(['750', 'Dépassement à expliquer (50,00 €)', '50', 'Calculé']);
  expect(rows.find((r) => r[1]?.startsWith('B-2 « Maintenance » : payé') && r[1].includes('au-delà du commandé'))?.[0]).toBe('Dépassement à expliquer');

  // Encart « Budget » du tableau de bord : l'alerte, puis plus d'alerte une fois la cause écrite sur la ligne.
  await ongletProjet(page, 'Tableau de bord');
  const card = page.locator('[data-cockpit="budget"]');
  await expect(card).toContainText('dépassement à expliquer (50,00 €)');
  await ongletProjet(page, 'Budget', { exact: true });
  await page.locator('[data-finance="lignes"] tr[data-item-ref="B-2"]').getByRole('button', { name: 'Écrire la cause…' }).click();
  await dialog.getByLabel('Cause du dépassement').fill('Pièces de rechange ajoutées');
  await dialog.getByRole('button', { name: 'Enregistrer la cause' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-finance="alertes"]')).not.toContainText('dépassement à expliquer');
  await expect(page.locator('[data-finance="lignes"] tr[data-item-ref="B-2"] [data-finance="depassement-etat"]')).toHaveText('Dépassement expliqué');
  await ongletProjet(page, 'Tableau de bord');
  await deplierDetailTableauDeBord(page); // ERG-11 (audit du 21/12) : encarts des modules sous « Voir le détail »
  await expect(page.locator('[data-cockpit="budget"]')).toBeVisible();
  await expect(page.locator('[data-cockpit="budget"]')).not.toContainText('dépassement à expliquer');
  await app.close();
});
