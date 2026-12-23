/**
 * Audit du 21/12/2026 : blocs repliés par défaut — dans l'onglet Préparation d'une réunion (NOV-06, ERG-02 : « Enregistrer la
 * réunion (facultatif) », « Dossier de séance », « Éléments du projet à proposer ») et dans le Budget (NOV-12 : « Détail des
 * calculs »). Les parcours qui s'en servent les déplient d'abord, comme la personne : clic sur l'intitulé, seulement s'il est replié.
 */
import { expect, type Locator, type Page } from '@playwright/test';

export async function deplier(bloc: Locator): Promise<void> {
  await expect(bloc).toHaveCount(1);
  if (!(await bloc.evaluate((e) => (e as unknown as { open: boolean }).open))) await bloc.locator(':scope > summary').click();
  await expect(bloc).toHaveAttribute('open', '');
}

/** Bloc « Enregistrer la réunion (facultatif) » de la réunion donnée. */
export const blocEnregistrer = (reunion: Locator): Locator => reunion.locator('[data-before-recording]');
/** Bloc « Dossier de séance » de la réunion donnée. */
export const blocDossierSeance = (reunion: Locator): Locator => reunion.locator('[data-seance-dossier]');
/** Budget (NOV-12) : déplie « Détail des calculs » (indicateurs, prévision, graphiques, ventilations). */
export const deplierDetailBudget = (page: Page): Promise<void> => deplier(page.locator('[data-finance="detail-calculs"]'));
/**
 * Réunion (NOV-06, choix du propriétaire du 21/12) : le bloc « Enregistrement, transcription, sondages et envois » est replié hors
 * de l'onglet « Tenue ». Le déplier une fois garde ce choix sur le poste : les parcours qui se servent des panneaux (transcription,
 * sondages, envois) l'appellent dès qu'une réunion est affichée.
 */
export const deplierOutilsReunion = (page: Page): Promise<void> => deplier(page.locator('.meetings-meeting details.meetings-tools').first());
/**
 * Tableau de bord par défaut (ERG-11, audit du 21/12) : encarts des modules (météo, risques, budget, documents…) et activité
 * récente sous « Voir le détail ». Sans effet sur un tableau composé ou personnalisé (pas de bloc).
 */
export async function deplierDetailTableauDeBord(page: Page): Promise<void> {
  const bloc = page.getByTestId('cockpit-voir-detail');
  await page.locator('[data-cockpit]:not([hidden])').first().waitFor();
  if ((await bloc.count()) === 1) await deplier(bloc);
}
/** Fiche d'un élément (NOV-17, ERG-03) : copier, modèle, automatismes et répétition sous « Plus d'options ». */
export const deplierPlusOptions = (fiche: Locator): Promise<void> => deplier(fiche.getByTestId('item-more'));
