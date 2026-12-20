/**
 * Fiche d'un élément (chantier D5 de l'audit du 18/12/2026, GES-02) : la liste à cocher, le découpage, l'avancement réel, la répétition,
 * la copie, la provenance, l'historique et l'archivage sont rangés sous « Plus d'options », replié à l'ouverture de l'application.
 * `plusDOptions` le déplie s'il ne l'est pas déjà (il reste ouvert pour les fiches suivantes de la session).
 */
import { expect, type Locator, type Page } from '@playwright/test';

export async function plusDOptions(scope: Page | Locator): Promise<void> {
  const details = scope.getByTestId('item-more-options');
  await expect(details).toBeVisible();
  if ((await details.getAttribute('open')) === null) await details.locator('summary').click();
  await expect(details).toHaveAttribute('open', '');
}

/**
 * Geste qui était « Annuler » au pied d'une fenêtre : sur une fiche enregistrée, c'est désormais « Fermer » (la croix de la fenêtre porte
 * aussi ce nom) ; sur une fiche en cours de saisie ou une autre fenêtre, « Annuler » reste.
 */
export async function fermerFiche(scope: Page | Locator): Promise<void> {
  const fermer = scope.getByTestId('item-close');
  const annuler = scope.getByRole('button', { name: 'Annuler', exact: true });
  await expect(fermer.or(annuler).first()).toBeVisible();
  if ((await fermer.count()) > 0) await fermer.click();
  else await annuler.last().click();
}
