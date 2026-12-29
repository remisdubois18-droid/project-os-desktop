/**
 * DATA-N02 (D-379) dans l'application assemblée : verrou resté sur ce poste avec le numéro d'un programme vivant (cas d'un
 * numéro réattribué après un arrêt brutal), sans repère qui prouve qu'il est périmé : panneau « Espace peut-être encore
 * ouvert sur ce poste », reprise après confirmation, tracée au Journal.
 * Seconde partie (D-840) : marque illisible après une coupure.
 */
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

test('verrou resté sur ce poste avec un numéro vivant : reprise confirmée et tracée', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  const wsDir = join(s.workspaces, 'Bureau');
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace du bureau');
  await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toContainText('Espace du bureau');
  await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
  await expect(page.locator('.recent-open', { hasText: 'Espace du bureau' })).toBeVisible();
  await expect.poll(() => existsSync(join(wsDir, '.project-os.lock')), { timeout: 15_000 }).toBe(false);

  // Verrou de ce poste, numéro d'un programme vivant (le lanceur d'essais), sans heure de démarrage ni de lancement.
  const nonce = randomUUID();
  mkdirSync(join(wsDir, '.project-os.lock'));
  writeFileSync(
    join(wsDir, '.project-os.lock', `${nonce}.json`),
    JSON.stringify({ nonce, pid: process.pid, host: hostname(), since: '2026-12-16T17:30:00.000Z', appVersion: '0.9.0', user: 'Camille' }),
  );
  await page.locator('.recent-open', { hasText: 'Espace du bureau' }).click();
  const panel = page.locator('[data-lock-takeover="same-host"]');
  await expect(panel).toContainText('Espace de travail peut-être encore ouvert sur ce poste');
  await expect(panel).toContainText('Vérifiez qu’aucune autre fenêtre du logiciel n’est ouverte');
  const takeOver = panel.getByRole('button', { name: 'Reprendre l’Espace de travail' });
  await expect(takeOver).toBeDisabled();
  await panel.getByLabel('Je confirme qu’aucune autre fenêtre du logiciel n’utilise cet Espace de travail').check();
  await takeOver.click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toContainText('Espace du bureau');

  await rubrique(page, 'Journal');
  const journal = page.locator('.history-audit-table');
  const row = journal.locator('tr', { hasText: 'Reprise de l’Espace de travail' });
  await expect(row).toHaveCount(1);
  await row.getByRole('button', { name: 'Détail' }).click();
  await expect(journal).toContainText('il semblait encore ouvert sur ce poste par « Camille »');

  // D-840 : marque vidée par une coupure de courant, on ne sait plus qui l'avait posée : même reprise, avec ses propres mots.
  await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
  await expect.poll(() => existsSync(join(wsDir, '.project-os.lock')), { timeout: 15_000 }).toBe(false);
  mkdirSync(join(wsDir, '.project-os.lock'));
  writeFileSync(join(wsDir, '.project-os.lock', `${randomUUID()}.json`), '');
  await page.locator('.recent-open', { hasText: 'Espace du bureau' }).click();
  const damaged = page.locator('[data-lock-takeover="damaged"]');
  await expect(damaged).toContainText('Espace de travail peut-être encore ouvert');
  await expect(damaged.getByRole('button', { name: 'Reprendre l’Espace de travail' })).toBeDisabled();
  await damaged.getByLabel('Je confirme que personne n’utilise cet Espace de travail').check();
  if (process.env.CAPTURE_D840) await page.screenshot({ path: process.env.CAPTURE_D840 });
  await damaged.getByRole('button', { name: 'Reprendre l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toContainText('Espace du bureau');
  await app.close();
});
