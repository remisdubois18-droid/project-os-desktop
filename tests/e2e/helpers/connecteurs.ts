/**
 * Audit de simplicité (S4, D-450) : la page « Connecteurs » n'a qu'un bouton « Nouvelle connexion », qui demande ce que
 * l'on relie. Un fichier est le choix proposé ; un outil, un compte ou un dossier se choisit ensuite.
 */
import { expect, type Page } from '@playwright/test';

const GENRES = {
  fichier: 'Un fichier (tableur ou agenda)',
  outil: 'Un outil (GLPI, Jira…)',
  agenda: 'Un agenda, dans les deux sens (Nextcloud, Outlook…)',
  messagerie: 'Un compte de messagerie',
  microsoft: 'Un compte Microsoft 365',
  google: 'Un compte Google (Agenda, Drive)',
  dossier: 'Un dossier Nextcloud ou WebDAV',
  canal: 'Un canal de discussion (Teams, Slack, autre outil…)',
} as const;

export async function nouvelleConnexion(page: Page, genre: keyof typeof GENRES = 'fichier'): Promise<void> {
  const choix = page.locator('[data-connection-genre]');
  if (!(await choix.isVisible())) await page.getByRole('button', { name: 'Nouvelle connexion', exact: true }).click();
  await choix.getByLabel(GENRES[genre]).check();
  await expect(choix.getByLabel(GENRES[genre])).toBeChecked();
}
