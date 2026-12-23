/**
 * Écart EC-24 dans l'application assemblée : un espace ouvert sur un autre poste (verrou déposé par le test) est
 * signalé avec le poste, la personne et la date ; la reprise exige une confirmation explicite, ouvre l'espace et
 * apparaît dans le journal ; l'espace se rouvre ensuite normalement.
 */
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

test('espace ouvert sur un autre poste : reprise confirmée, tracée, puis réouverture normale', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  const wsDir = join(s.workspaces, 'Partage');
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace partagé');
  await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toContainText('Espace partagé');
  // Espace local : aucun avertissement « dossier réseau ».
  await expect(page.locator('[data-network-share]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();

  // Un autre poste a laissé un verrou au protocole nonce (arrêt brutal, fermeture oubliée).
  const nonce = randomUUID();
  // L'espace se ferme dans la partie locale (processus séparé) : son verrou disparaît un peu après l'accueil, plus
  // tard sous Windows (recette du 2026-12-16 : EEXIST sans cette attente).
  await expect(page.locator('.recent-open', { hasText: 'Espace partagé' })).toBeVisible();
  await expect.poll(() => existsSync(join(wsDir, '.project-os.lock')), { timeout: 15_000 }).toBe(false);
  mkdirSync(join(wsDir, ".project-os.lock"));
  writeFileSync(
    join(wsDir, '.project-os.lock', `${nonce}.json`),
    JSON.stringify({ nonce, pid: 4242, host: 'poste-bureau-2', since: '2026-09-26T17:30:00.000Z', appVersion: '0.9.2', user: 'Camille', account: true }),
  );
  await page.locator('.recent-open', { hasText: 'Espace partagé' }).click();
  const panel = page.locator('[data-lock-takeover]');
  await expect(panel).toContainText('Espace de travail ouvert sur un autre poste');
  // FDP-15 (choix du propriétaire du 21/12/2026) : le compte est nommé, jamais l'ordinateur.
  await expect(panel).toContainText('est ouvert sur un autre poste par le compte « Camille » depuis le');
  await expect(panel).not.toContainText('poste-bureau-2');
  await expect(panel).toContainText('Un Espace de travail s’utilise par une seule personne à la fois.');
  const takeOver = panel.getByRole('button', { name: 'Reprendre l’Espace de travail sur ce poste' });
  await expect(takeOver).toBeDisabled();
  await shot(page, 'ec24-reprise-verrou');
  await panel.getByLabel('Je confirme que l’autre poste (compte « Camille ») n’utilise plus cet Espace de travail').check();
  await takeOver.click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toContainText('Espace partagé');

  // La reprise est inscrite au journal.
  await rubrique(page, 'Journal');
  const journal = page.locator('.history-audit-table');
  const row = journal.locator('tr', { hasText: 'Reprise de l’Espace de travail' });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Détail' }).click();
  await expect(journal).toContainText('il était ouvert sur un autre poste par le compte « Camille »');

  // Fermer et relancer : l'espace se rouvre sans demande (le verrou de ce poste a été libéré).
  await app.close();
  ({ app, page } = await launch(s));
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toContainText('Espace partagé');
  await expect(page.locator('[data-lock-takeover]')).toHaveCount(0);
  await app.close();
});
