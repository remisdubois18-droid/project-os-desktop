/**
 * D-1150 à D-1153 (UC-18) dans l'application assemblée : la TVA se met en route depuis le budget sans changer un total, une fiche dit qu'elle
 * est en TTC, puis une facture écrite en HT se paie en TTC, en deux fois.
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

test('la TVA d’un projet : réglage, fiche en TTC, facture payée en TTC', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’Espace de travail').fill('Mes projets');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'TVA'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();

  const p = await api<{ id: string }>(page, 'projects.create', { name: 'Renouveler les écrans', methodKey: 'builtin.phases', methodVersion: '1.16.0', fields: { enveloppe_budgetaire: 20000 } });
  const ligne = await api<{ id: string }>(page, 'items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Écrans', fields: { montant_prevu: 10000 } });
  await api(page, 'items.create', { projectId: p.id, typeKey: 'ligne_budgetaire', title: 'Pose', fields: { montant_prevu: 1200 } });
  const f = await api<{ id: string; rev: number }>(page, 'items.create', { projectId: p.id, typeKey: 'facture', title: 'Facture des écrans', fields: { montant: 1000, ligne_budgetaire: ligne.id } });
  await api(page, 'items.transition', { id: f.id, rev: f.rev, to: 'bon_a_payer' });
  await ouvrirProjet(page, 'Renouveler les écrans');
  await ongletProjet(page, 'Budget');
  const dialog = page.getByRole('dialog');

  await page.getByRole('button', { name: 'Gérer la TVA…' }).click();
  await expect(dialog).toContainText('Aucun total ne change.');
  await dialog.getByLabel('Un montant sans précision est écrit en').selectOption('ttc');
  await expect(dialog.locator('[data-vat-total="planned"]')).toContainText('9 333,33');
  await shot(page, 'd1150-01-reglage');
  await dialog.getByLabel('Un montant sans précision est écrit en').selectOption('ht');
  await dialog.getByLabel('Taux habituel (%)').fill('200');
  await expect(dialog.getByRole('button', { name: 'Enregistrer' })).toBeDisabled();
  await dialog.getByLabel('Taux habituel (%)').fill('20');
  await dialog.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-vat="rule"]')).toHaveText('Montants en HT, TVA habituelle de 20 %.');

  // La pose est écrite en TTC, à 10 %.
  await page.getByRole('button', { name: 'Pose', exact: true }).click();
  await dialog.getByTestId('item-vat').getByRole('button', { name: 'Changer la TVA de cette fiche…' }).click();
  const tva = page.getByRole('dialog', { name: /^TVA de / });
  await tva.getByLabel('Montants écrits en').selectOption('ttc');
  await tva.getByLabel('Taux (%)').fill('10');
  await tva.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(tva).toBeHidden();
  await expect(page.getByTestId('item-vat').locator('[data-vat-field="montant_prevu"]')).toContainText('1 090,91');
  await shot(page, 'd1150-02-fiche');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('tr[data-item-ref]', { hasText: 'Pose' })).toContainText('1 090,91 € HT');
  await shot(page, 'd1150-03-budget');

  await ongletProjet(page, 'Marchés et achats', { exact: true });
  await page.locator('[data-register-tabs="procurement"]').getByRole('tab', { name: 'Factures' }).click();
  const facture = page.locator('tr[data-paid]');
  await expect(facture).toContainText('1 200,00 € TTC');
  await facture.getByRole('button', { name: /^Payer/ }).click();
  await dialog.getByLabel('Somme payée (€ TTC)').fill('500');
  await shot(page, 'd1150-04-paiement');
  await dialog.getByRole('button', { name: 'Écrire le paiement' }).click();
  await expect(facture).toContainText('700,00 € TTC');
  await facture.getByRole('button', { name: /^Payer/ }).click();
  await dialog.getByRole('button', { name: 'Écrire le paiement' }).click();
  await expect(facture).toHaveAttribute('data-paid', 'true');
  await shot(page, 'd1150-05-facture');
  const b = await api<{ totals: { planned: number; actual: number } }>(page, 'finance.budget', { projectId: p.id });
  expect(b.totals).toMatchObject({ planned: 11090.91, actual: 1000 });
  expect(erreurs).toEqual([]);
  await app.close();
});
