/**
 * Audit du 21/12/2026 (NOV-06, ERG-02) : dans l'onglet Préparation d'une réunion, les blocs facultatifs sont repliés
 * (« Enregistrer la réunion (facultatif) », « Dossier de séance », « Éléments du projet à proposer »). Les parcours qui s'en
 * servent les déplient d'abord, comme la personne : clic sur l'intitulé, seulement s'il est replié.
 */
import { expect, type Locator } from '@playwright/test';

export async function deplier(bloc: Locator): Promise<void> {
  await expect(bloc).toHaveCount(1);
  if (!(await bloc.evaluate((e) => (e as HTMLDetailsElement).open))) await bloc.locator(':scope > summary').click();
  await expect(bloc).toHaveAttribute('open', '');
}

/** Bloc « Enregistrer la réunion (facultatif) » de la réunion donnée. */
export const blocEnregistrer = (reunion: Locator): Locator => reunion.locator('[data-before-recording]');
/** Bloc « Dossier de séance » de la réunion donnée. */
export const blocDossierSeance = (reunion: Locator): Locator => reunion.locator('[data-seance-dossier]');
