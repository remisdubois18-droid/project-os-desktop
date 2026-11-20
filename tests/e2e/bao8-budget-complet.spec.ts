/**
 * BAO-8 étape 1 — prévision du budget dans l'application assemblée (UC-18) : la date et la nature des lignes sont
 * choisies dans le Studio (bloc Finance, sans JSON), la méthode est publiée, des lignes sont saisies dans un projet ;
 * l'onglet Budget montre la section « Prévision » (atterrissage, restes, écart, règle écrite), les alertes de
 * prévision à part, le graphique et le tableau par année, le tableau par nature et les colonnes des lignes.
 * Valeurs attendues écrites à la main (cas A, B, C de la fiche BAO-8).
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance/recommended';
import { launch, sandbox, shot } from './app';
import { ouvrirReglagesDetailles } from './helpers/studio-reglages';
import { ongletProjet } from './helpers/onglets-projet';

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navigation de l’espace' });
/** Montant tel qu'affiché (séparateur de milliers : espace insécable). */
const eur = (s: string) => new RegExp(s.replace(' ', '\\s') + '\\s€');

/** Brouillon avec l'exemple du budget, SANS date ni nature désignées : le Studio les choisira. */
async function draftWithoutNature(page: Page): Promise<{ key: string; version: string }> {
  const draft = await page.evaluate(async () => {
    const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
    const r = await b.invoke('methods.createDraft', { from: { key: 'builtin.simple', version: '1.3.0' }, key: 'test.bao8', name: 'Méthode budget complet' });
    if (!r.ok) throw new Error(r.error.message);
    return r.data as { key: string; version: string; definition: MethodDefinition };
  });
  const definition = withRecommendedFinance(draft.definition);
  const budget = (definition.modules!.finance as { budget: { types: Record<string, unknown>[] } }).budget;
  delete budget.types[0]!.natureField;
  delete budget.types[0]!.dateField;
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

test('prévision du budget : champs choisis au Studio, atterrissage, restes, années, natures', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.on('dialog', (d) => void d.accept());
  await page.getByLabel('Nom de l’espace').fill('Budget complet');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Budget complet'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  const draft = await draftWithoutNature(page);

  // Studio : la date et la nature des lignes se choisissent dans le bloc Finance.
  await nav(page).getByRole('button', { name: 'Méthodes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Méthodes', exact: true })).toBeVisible();
  await page.getByRole('button', { name: /^Modifier .*Méthode budget complet/ }).click();
  await ouvrirReglagesDetailles(page);
  await page.getByRole('tab', { name: 'Modules' }).click();
  const finance = page.getByRole('region', { name: 'Module Budget et charge' });
  await expect(finance.getByLabel('Nature (liste)')).toHaveValue('');
  await finance.getByLabel('Nature (liste)').selectOption({ label: 'Nature' });
  await finance.getByLabel('Date de la ligne').selectOption({ label: 'Date de commande' });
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
  expect(saved).toMatchObject({ natureField: 'nature', dateField: 'date_commande' });

  // Projet et lignes.
  await nav(page).getByRole('button', { name: 'Projets', exact: true }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode budget complet/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet prévision');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Fiche projet');
  await page.getByLabel('Enveloppe budgétaire').fill('2000');
  await page.getByRole('button', { name: 'Enregistrer la fiche' }).click();
  await ongletProjet(page, 'Budget', { exact: true });
  const dialog = page.getByRole('dialog');
  const createLine = async (title: string, l: { planned?: string; committed?: string; actual?: string; date?: string; nature?: string }) => {
    await page.getByRole('button', { name: 'Nouvel élément : Ligne budgétaire' }).click();
    await dialog.getByLabel('Objet de la dépense').fill(title);
    if (l.nature) await dialog.getByLabel('Nature').selectOption({ label: l.nature });
    if (l.planned) await dialog.getByLabel('Montant prévu').fill(l.planned);
    if (l.committed) await dialog.getByLabel('Montant engagé').fill(l.committed);
    if (l.actual) await dialog.getByLabel('Montant réalisé').fill(l.actual);
    if (l.date) await dialog.getByLabel('Date de commande').fill(l.date);
    await dialog.getByRole('button', { name: 'Créer' }).click();
    await expect(dialog).toBeHidden();
  };
  await createLine('Serveurs', { planned: '1000', committed: '600', actual: '200', date: '2026-12-31', nature: 'Investissement' }); // A
  await createLine('Maintenance', { planned: '500', committed: '700', actual: '750', date: '2027-01-01', nature: 'Fonctionnement' }); // B
  await createLine('Formation', { committed: '300' }); // C

  // Prévision : 1 000 + 750 + 300 = 2 050 ; reste à engager 400 ; reste à payer 400 + 0 + 300 = 700 ; écart −550.
  const prevision = page.locator('[data-finance="prevision"]');
  await expect(prevision.locator('[data-finance="prevision-forecast"]')).toContainText(eur('2 050'));
  await expect(prevision.locator('[data-finance="prevision-forecast"]')).toContainText('le plus grand des montants renseignés');
  await expect(prevision.locator('[data-finance="prevision-to_commit"]')).toContainText(eur('400'));
  await expect(prevision.locator('[data-finance="prevision-to_pay"]')).toContainText(eur('700'));
  await expect(prevision.locator('[data-finance="prevision-to_pay"]')).toContainText('1 ligne dont le réalisé dépasse l’engagé, ramenée à 0');
  await expect(prevision.locator('[data-finance="prevision-forecast_variance"]')).toContainText(/−\s?550|-550/);
  await expect(prevision).toContainText('Règles proposées en attendant la décision du propriétaire');
  const outlookAlerts = page.locator('[data-finance="prevision-alertes"]');
  await expect(outlookAlerts).toContainText('Alertes de prévision (2)');
  await expect(outlookAlerts).toContainText('Atterrissage au-delà du prévu');
  await expect(outlookAlerts).toContainText('Atterrissage au-delà de l’enveloppe');
  // Les alertes existantes ne contiennent pas les alertes de prévision.
  await expect(page.locator('[data-finance="alertes"]')).not.toContainText('Atterrissage');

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
  await prevision.scrollIntoViewIfNeeded();
  await shot(page, 'bao8-prevision', { hideNotifications: true });
  await years.scrollIntoViewIfNeeded();
  await shot(page, 'bao8-par-annee', { hideNotifications: true });
  await app.close();
});
