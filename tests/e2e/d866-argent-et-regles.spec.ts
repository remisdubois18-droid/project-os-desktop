/**
 * D-865 à D-867 (UC-18) dans l'application assemblée : un avenant pas encore signé est montré à part, une facture dont la date de paiement est
 * écrite sur la fiche finit son geste d'un clic, la valeur acquise nomme la référence du planning et la laisse au choix, un financement à demander a son chiffre.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { addDays } from '../../src/core/domain/dates';
import { withRecommendedIncome } from '../../src/core/income/recommended';
import { isoToday, launch, sandbox, shot } from './app';
import { deplierDetailBudget } from './helpers/blocs-replies';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const api = <T,>(page: Page, method: string, params: unknown = {}): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
type Row = { id: string; rev: number; state: string };

test('avenant à part, facture passée à « Payée », référence de la valeur acquise au choix', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Argent');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Argent'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  const draft = await api<{ key: string; version: string; definition: MethodDefinition }>(page, 'methods.createDraft', { from: { key: 'builtin.phases', version: '1.16.0' }, key: 'test.d866e', name: 'Argent et règles' });
  await api(page, 'methods.updateDraft', { key: draft.key, version: draft.version, definition: withRecommendedIncome(draft.definition) });
  await api(page, 'methods.publish', { key: draft.key, version: draft.version });
  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Renouveler les écrans', methodKey: draft.key });
  const add = (typeKey: string, title: string, fields: object) => api<Row>(page, 'items.create', { projectId: p.id, typeKey, title, fields });
  const marche = await add('marche', 'Fourniture', { montant_initial: 10000 });
  await add('avenant', 'Écrans en plus', { marche: marche.id, montant: 2000 });
  const facture = await add('facture', 'Facture des écrans', { marche: marche.id, montant: 1500 });
  const bon = (await api<{ to: string; label: string; allowed: boolean }[]>(page, 'items.availableTransitions', { id: facture.id })).find((t) => /^Bon à payer/.test(t.label))!;
  const accorde = await api<Row>(page, 'items.transition', { id: facture.id, rev: facture.rev, to: bon.to });
  await api(page, 'items.update', { id: facture.id, rev: accorde.rev, fields: { date_paiement: isoToday() } });
  await add('financement', 'Subvention', { montant: 3000 });

  await ouvrirProjet(page, 'Renouveler les écrans');
  await ongletProjet(page, 'Marchés et achats', { exact: true });
  const carte = page.locator('[data-procurement="marche"]');
  await expect(carte.locator('[data-procurement="avenants-en-attente"]')).toContainText('2 000,00');
  await expect(carte.locator('[data-procurement="actuel"]')).toContainText('10 000,00');
  await expect(carte).toContainText('1 facture reçue alors que le marché n’est pas encore signé');
  await shot(page, 'd866-01-marche');
  await page.locator('[data-register-tabs="procurement"]').getByRole('tab', { name: 'Factures' }).click();
  const ligne = page.locator('tr', { hasText: 'Facture des écrans' });
  await expect(ligne.getByRole('button', { name: /^Payer/ })).toHaveCount(0);
  await shot(page, 'd866-02-facture');
  await ligne.getByRole('button', { name: /^Passer à «\sPayée\s»/ }).click();
  await expect(ligne.getByRole('button', { name: /^Passer à/ })).toHaveCount(0);
  await expect(ligne).toContainText('Payée');

  await ongletProjet(page, 'Argent à recevoir', { exact: true });
  await expect(page.getByText('Pas encore demandé')).toBeVisible();
  await expect(page.getByText('Demandé, pas encore accordé')).toHaveCount(0);

  await add('ligne_budgetaire', 'Licences', { montant_prevu: 1000, date_commande: addDays(isoToday(), -10) });
  await ongletProjet(page, 'Budget', { exact: true });
  await deplierDetailBudget(page);
  const reference = page.locator('[data-finance="valeur-acquise-reference"]');
  await expect(reference).toContainText('Aucune référence du planning n’est enregistrée');
  await api(page, 'baselines.capture', { projectId: p.id, label: 'Plan accepté' });
  await page.reload();
  await ouvrirProjet(page, 'Renouveler les écrans');
  await ongletProjet(page, 'Budget', { exact: true });
  await deplierDetailBudget(page);
  const choix = reference.getByLabel('Prévu calculé sur');
  await expect(choix.locator('option:checked')).toHaveText(/Référence n° 1 «\sPlan accepté\s»/);
  await reference.scrollIntoViewIfNeeded();
  await shot(page, 'd865-01-valeur-acquise');
  await choix.selectOption({ label: 'Dates actuelles du planning' });
  await expect(reference).toContainText('à votre choix');
  await expect(choix).toHaveValue('');
  await app.close();
});
