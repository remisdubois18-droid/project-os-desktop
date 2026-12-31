/**
 * D-1455 à D-1461 (UC-18) dans l'application assemblée : une facture payée puis augmentée se paie pour le reste, un doublon se voit et s'écarte,
 * et l'argent payé qui sort du budget se dit avant et après le geste.
 */
import { expect, test, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet } from './helpers/espaces';

const api = <T,>(page: Page, method: string, params: unknown = {}): Promise<T> =>
  page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;

test('facture augmentée, doublon, argent payé qui sort du budget', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Argent'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Renouveler les écrans', methodKey: 'builtin.phases', methodVersion: '1.17.0', fields: { outil_tva_suivi: 'ttc', outil_tva_saisie: 'ttc', outil_tva_taux: 20 } });
  type Made = { id: string; ref: string; rev: number };
  const make = (typeKey: string, title: string, fields: Record<string, unknown> = {}) => api<Made>(page, 'items.create', { projectId: p.id, typeKey, title, fields });
  const ligne = await make('ligne_budgetaire', 'Écrans', { montant_prevu: 20000 });
  const lumen = await make('fournisseur', 'Lumen');
  const facture = async (title: string, fields: Record<string, unknown>) => {
    const f = await make('facture', title, { fournisseur: lumen.id, ...fields });
    await api(page, 'items.transition', { id: f.id, rev: f.rev, to: 'bon_a_payer' });
    return f;
  };
  const f = await facture('Facture des écrans', { montant: 10000, numero_facture: 'F-1', ligne_budgetaire: ligne.id });
  await facture('Facture de la pose', { montant: 300, numero_facture: 'F-7' });
  const double = await facture('Pose des écrans', { montant: 300, numero_facture: 'f-7' });

  await ouvrirProjet(page, 'Renouveler les écrans');
  await ongletProjet(page, 'Marchés et achats', { exact: true });
  await page.locator('[data-register-tabs="procurement"]').getByRole('tab', { name: 'Factures' }).click();
  const dialog = page.getByRole('dialog');
  const row = (ref: string) => page.locator(`tr[data-item-ref="${ref}"]`);

  // Le doublon se lit sur la rangée, puis s'écarte.
  await expect(row(double.ref)).toContainText('Même numéro que');
  await row(double.ref).getByRole('button', { name: /^Payer/ }).click();
  await expect(dialog.getByTestId('same-number')).toBeVisible();
  await shot(page, 'd1455-01-doublon');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await row(double.ref).getByRole('button', { name: /^Ce n’est pas un doublon/ }).click();
  await expect(page.locator('[data-invoice="same-number"]')).toHaveCount(0);

  // Payée, puis augmentée dans sa fiche : le montant y dit sa base, et le reste se paie.
  await row(f.ref).getByRole('button', { name: /^Payer/ }).click();
  await dialog.getByRole('button', { name: 'Écrire le paiement' }).click();
  await expect(row(f.ref)).toHaveAttribute('data-paid', 'true');
  await row(f.ref).getByRole('button', { name: /Facture des écrans/ }).click();
  const montant = dialog.getByLabel('Montant (€ TTC)', { exact: false }).first();
  await montant.fill('12000');
  await montant.press('Tab');
  await expect(dialog).toContainText(/Reste à payer\s:\s+2\s000,00/);
  await shot(page, 'd1455-02-fiche');
  await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(row(f.ref)).toHaveAttribute('data-paid', 'false');
  await expect(row(f.ref)).toContainText('payée, mais il reste une somme à payer');
  await expect(row(f.ref)).toContainText(/2\s000,00/);
  await shot(page, 'd1455-03-reste');
  await row(f.ref).getByRole('button', { name: /^Redonner l’accord/ }).click();
  await dialog.getByRole('button', { name: 'Donner l’accord' }).click();
  await row(f.ref).getByRole('button', { name: /^Payer le reste/ }).click();
  await dialog.getByRole('button', { name: 'Écrire le paiement' }).click();
  await expect(row(f.ref)).toHaveAttribute('data-paid', 'true');

  // La ligne s'annule : la fenêtre prévient, puis le budget garde l'alerte et nomme la facture.
  await ongletProjet(page, 'Budget');
  await expect(page.locator('[data-finance="remarque"]')).toContainText('2 factures à payer ne sont rattachées à aucune ligne du budget');
  await shot(page, 'd1455-04-remarque');
  const l = await api<Made>(page, 'items.get', { id: ligne.id });
  const options = await api<{ to: string; warning?: string }[]>(page, 'items.availableTransitions', { id: l.id });
  const annulee = options.find((o) => o.to.startsWith('annul'))!;
  expect(annulee.warning).toContain('sont déjà payés sur cette ligne');
  await api(page, 'items.transition', { id: l.id, rev: l.rev, to: annulee.to, comment: 'Autre budget' });
  const alertes = page.locator('.finance-alert-warning', { hasText: 'est annulée, mais 1 facture liée est payée' });
  await expect(alertes).toContainText(/12\s000,00/);
  await expect(alertes.getByRole('button', { name: f.ref })).toBeVisible();
  await shot(page, 'd1455-05-ligne-annulee');
  expect(erreurs).toEqual([]);
  await app.close();
});
