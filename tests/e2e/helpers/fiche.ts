/**
 * Fiche d'un élément existant (D-478) : plus de bouton « Enregistrer », chaque champ s'enregistre quand on le quitte.
 * Aucune attente fixe : ces aides attendent la phrase « Enregistré à … » du pied de la fiche.
 */
import { expect, type Locator, type Page } from '@playwright/test';

/** Phrase unique d'enregistrement de la fiche ouverte dans ce dialogue. */
export const phraseFiche = (fiche: Locator): Locator => fiche.getByTestId('item-save-state');

/** Quitte le champ en cours et attend que la fiche dise « Enregistré à … ». La fiche reste ouverte. */
export async function attendreEnregistre(fiche: Locator): Promise<void> {
  await quitterChamp(fiche);
  await expect(phraseFiche(fiche)).toHaveText(/^Enregistré à \d{1,2} h \d{2}$/);
}

/** Quitte le champ où se trouve le curseur, comme un clic à côté. */
export async function quitterChamp(fiche: Locator): Promise<void> {
  await fiche.page().evaluate('document.activeElement && document.activeElement.blur()');
}

/** Ferme la fiche par le bouton « Fermer » du pied (la croix du titre porte le même nom). */
export async function fermerFiche(fiche: Locator): Promise<void> {
  await fiche.locator('.modal-footer').getByRole('button', { name: 'Fermer', exact: true }).click();
  await expect(phraseFiche(fiche)).toHaveCount(0);
}

/** Laisse la fiche s'enregistrer, puis la ferme : remplace l'ancien clic sur « Enregistrer ». */
export async function enregistrerEtFermer(fiche: Locator): Promise<void> {
  await attendreEnregistre(fiche);
  await fermerFiche(fiche);
}

/** Fiche projet (UXE-16) : quitte le champ en cours et attend « Enregistré à … ». Remplace l'ancien clic sur « Enregistrer la fiche ». */
export async function enregistrerFicheProjet(page: Page): Promise<void> {
  await page.evaluate('document.activeElement && document.activeElement.blur()');
  await expect(page.getByTestId('sheet-save-state')).toHaveText(/^Enregistré à \d{1,2} h \d{2}$/);
}
