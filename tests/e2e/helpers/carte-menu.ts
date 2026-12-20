/**
 * C6 (audit du 18/12/2026) : « Étiquettes… » et « Archiver la carte » sont des entrées du menu « ⋯ » de la carte, plus des
 * boutons posés sur chaque carte. Ces aides ouvrent le menu comme une personne (clic sur « ⋯ »), puis rendent l'entrée voulue
 * (identifiants d'essai gardés : `kanban-labels-open`, `kanban-card-archive`).
 */
import type { Locator } from '@playwright/test';

/** Ouvre le menu « ⋯ » de la carte (s'il n'est pas déjà ouvert) et rend l'entrée qui porte cet identifiant d'essai. */
export async function cardMenuEntry(card: Locator, testId: 'kanban-labels-open' | 'kanban-card-archive'): Promise<Locator> {
  const button = card.getByTestId('kanban-card-menu');
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  return card.getByTestId(testId);
}

/** Ouvre le menu de la carte et choisit l'entrée. */
export async function chooseCardMenuEntry(card: Locator, testId: 'kanban-labels-open' | 'kanban-card-archive'): Promise<void> {
  await (await cardMenuEntry(card, testId)).click();
}
