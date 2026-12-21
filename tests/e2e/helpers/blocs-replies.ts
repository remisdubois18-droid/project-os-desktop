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
