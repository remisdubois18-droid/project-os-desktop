/**
 * NOV-01 (audit du 21/12/2026) : « Créer un livrable (note de cadrage…) » → « Créer ce livrable : <livrable> » génère dans la même
 * fenêtre. Trois issues, selon le projet :
 * - des rubriques de la fiche reprises par le document sont vides : la fenêtre « Avant de générer : <livrable> » les nomme ;
 *   ici « Générer quand même » (le parcours qui veut remplir la fiche clique lui-même « Remplir la fiche projet ») ;
 * - la génération demande une saisie (champ obligatoire du type Document, signataires d'un procès-verbal) : la fenêtre « Générer un
 *   document » s'ouvre, `avantGenerer` la remplit, puis « Générer » ;
 * - sinon le document est généré tout de suite.
 * Rend `true` si la fenêtre « Générer un document » a été montrée.
 */
import { expect, type Locator, type Page } from '@playwright/test';
import { ajouterDocument } from './documents';

export const BOUTON_LIVRABLE = 'Créer un livrable (note de cadrage…)';

export async function ouvrirLivrables(page: Page): Promise<Locator> {
  await ajouterDocument(page, BOUTON_LIVRABLE);
  const choix = page.getByRole('dialog', { name: 'Créer un livrable', exact: true });
  await expect(choix).toBeVisible();
  return choix;
}

export async function creerLivrable(page: Page, label: string, opts: { avantGenerer?: (gen: Locator) => Promise<void> } = {}): Promise<boolean> {
  const choix = await ouvrirLivrables(page);
  await choix.getByRole('button', { name: `Créer ce livrable : ${label}` }).click();
  const avant = page.getByRole('dialog', { name: `Avant de générer : ${label}` });
  const gen = page.getByRole('dialog', { name: 'Générer un document' });
  const fait = page.locator('[data-deliverable-generated]');
  await expect(avant.or(gen).or(fait).first()).toBeVisible({ timeout: 20_000 });
  if (await avant.isVisible()) {
    await avant.getByRole('button', { name: 'Générer quand même' }).click();
    await expect(avant).toBeHidden();
    await expect(gen.or(fait).first()).toBeVisible({ timeout: 20_000 });
  }
  let montre = false;
  if (await gen.isVisible()) {
    montre = true;
    await expect(gen.getByLabel('Titre du document')).toHaveValue(label);
    if (opts.avantGenerer) await opts.avantGenerer(gen);
    await gen.getByRole('button', { name: 'Générer', exact: true }).click();
    await expect(gen).toBeHidden();
  }
  await expect(choix).toBeHidden();
  await expect(fait).toContainText(`« ${label} » est généré`);
  return montre;
}
