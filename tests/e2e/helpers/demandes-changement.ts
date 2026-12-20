/**
 * Audit du 18/12/2026 (chantier C7, REG-07) — aide commune d'essai pour la page « Demandes de changement » (espace « Risques et
 * décisions ») : une seule page, avec deux onglets (« Suivi des demandes » : cumul, éléments concernés ; « Changements » : la liste
 * de la méthode) et les effets (comparer, reporter au planning et au budget) repliés dessous. Remplace les anciennes rubriques
 * « Changements » et « Impacts et fins réelles » ; les dates réelles de fin ont leur rubrique dans « Planning ».
 */
import { expect, type Page } from '@playwright/test';
import { ongletProjet } from './onglets-projet';

/**
 * Ouvre la page des demandes de changement sur l'onglet voulu : `suivi` (cumul, éléments concernés, lignes `data-change-ref`) ou
 * `liste` (liste « Changements » de la méthode, lignes `data-item-ref`).
 */
export async function demandesDeChangement(page: Page, onglet: 'suivi' | 'liste' = 'suivi'): Promise<void> {
  await ongletProjet(page, 'Demandes de changement', { exact: true });
  const nom = onglet === 'liste' ? 'Changements' : 'Suivi des demandes';
  const tab = page.locator('[data-register-tabs="changes"]').getByRole('tab', { name: nom, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute('aria-selected', 'true');
}

/** Ouvre la page sur « Suivi des demandes » et déplie les effets (comparer deux options, reporter au planning et au budget). */
export async function effetsDesChangements(page: Page): Promise<void> {
  await demandesDeChangement(page, 'suivi');
  const effets = page.locator('[data-changes="effets"]');
  if (!(await effets.evaluate((e) => (e as unknown as { open: boolean }).open))) await effets.locator('summary').click();
  await expect(effets).toHaveJSProperty('open', true);
}
