/**
 * Chantier O (UC-42, lot C6) — écran « Point sur ce poste » dans l'application assemblée : point
 * du chantier K lancé en processus séparé par l'exécutable de l'application (`ELECTRON_RUN_AS_NODE`), jeton
 * d'amorçage affiché une seule fois, arrêt, sauvegarde du dossier du point, relance à la même adresse, arrêt du point
 * à la fermeture de l'application.
 */
import { expect, test, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot, passerEnEquipe } from './app';

const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name, exact: true }).click();

test.beforeAll(() => {
  // En attendant l'appel depuis `scripts/build.mjs` (demande O-2), le point est construit ici dans `dist/point`.
  execFileSync(process.execPath, ['scripts/build-point.mjs'], { stdio: 'pipe' });
});

test('point sur ce poste : création, jeton affiché une seule fois, arrêt, sauvegarde, relance, arrêt à la fermeture', async () => {
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Équipe');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Equipe'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();

  // Espace individuel : création refusée avec un message clair.
  await nav(page, 'Point sur ce poste');
  // Titre identique à l'entrée du menu ; état de vérification en badge court, sans détail à l'écran (U-4, guide du ton).
  await expect(page.getByRole('heading', { name: 'Point sur ce poste', exact: true })).toBeVisible();
  await expect(page.locator('.badge', { hasText: 'Non vérifié sous Windows' })).toBeVisible();
  await expect(page.getByText('tests automatisés du dépôt')).toHaveCount(0);
  await expect(page.getByText('aucun point sur ce poste')).toBeVisible();
  // L6-a : la responsabilité de l'hébergement est dite et la confirmation est exigée avant le lancement.
  await expect(page.getByText(/hébergera les données de l’équipe sous votre responsabilité/)).toBeVisible();
  const dir = join(s.root, 'point');
  await page.getByLabel('Dossier du point').fill(dir);
  const createButton = page.getByRole('button', { name: 'Créer et démarrer le point' });
  await expect(createButton).toBeDisabled();
  await page.getByRole('checkbox', { name: /hébergera les données de l’équipe sous ma responsabilité/ }).check();
  await expect(createButton).toBeEnabled();
  await createButton.click();
  await expect(page.getByRole('alert')).toContainText('Passez d’abord l’espace en équipe');

  await nav(page, 'Membres et rôles');
  await passerEnEquipe(page);
  await expect(page.getByRole('heading', { name: 'Espace d’équipe' })).toBeVisible();

  await nav(page, 'Point sur ce poste');
  await page.getByLabel('Dossier du point').fill(dir);
  await page.getByRole('checkbox', { name: /hébergera les données de l’équipe sous ma responsabilité/ }).check();
  await page.getByRole('button', { name: 'Créer et démarrer le point' }).click();
  const tokenCard = page.getByRole('region', { name: 'Jeton d’amorçage du point' });
  await expect(tokenCard).toBeVisible({ timeout: 60_000 });
  const token = await tokenCard.getByLabel('Jeton d’amorçage').inputValue();
  expect(token.length).toBeGreaterThanOrEqual(24);
  await expect(page.getByText('en marche', { exact: true })).toBeVisible();
  const point = page.getByRole('region', { name: 'Point de ce poste' });
  await expect(point).toContainText(/http:\/\/127\.0\.0\.1:\d+/);
  const url = /http:\/\/127\.0\.0\.1:\d+/.exec((await point.textContent()) ?? '')![0];
  // Le point répond réellement (protocole 2 de K, lot L2) avec le jeton affiché.
  const health = await fetch(`${url}/v1/health`, { headers: { authorization: `Bearer ${token}` } });
  expect(await health.json()).toMatchObject({ protocol: 'project-os-sync/2' });
  await shot(page, 'hosting-01-jeton');

  // Jeton affiché une seule fois : masqué après « J'ai noté », jamais réaffiché (ni après navigation).
  await tokenCard.getByRole('button', { name: 'J’ai noté le jeton' }).click();
  await expect(tokenCard).toHaveCount(0);
  await nav(page, 'Membres et rôles');
  await nav(page, 'Point sur ce poste');
  await expect(page.getByRole('region', { name: 'Jeton d’amorçage du point' })).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(token);

  // L6-c : la sauvegarde planifiée est dite à l'écran (prochaine échéance, aucune archive encore).
  const plan = page.getByRole('region', { name: 'Sauvegarde planifiée du point' });
  await expect(plan).toBeVisible();
  await expect(plan).toContainText('seule copie complète');
  await expect(plan).toContainText('Prochaine sauvegarde');
  await expect(plan).toContainText('aucune encore');

  // Arrêt, sauvegarde du dossier du point, relance à la même adresse.
  await page.getByRole('button', { name: 'Arrêter le point' }).click();
  await expect(page.getByText('arrêté', { exact: true })).toBeVisible({ timeout: 20_000 });

  // SEC-C-6 : le jeton renouvelé, affiché une seule fois, est oublié de l'état (et de l'écran) passé le délai borné
  // (60 s, `HOSTING_TOKEN_DISPLAY_MS`) — horloge simulée installée avant l'affichage, puis avancée au-delà du délai.
  await page.clock.install();
  await page.getByRole('button', { name: 'Renouveler le jeton d’amorçage' }).click();
  await page.getByRole('dialog', { name: 'Remplacer le jeton d’amorçage ?' }).getByRole('button', { name: 'Remplacer le jeton' }).click();
  const renewedCard = page.getByRole('region', { name: 'Jeton d’amorçage du point' });
  await expect(renewedCard).toBeVisible();
  const token2 = await renewedCard.getByLabel('Jeton d’amorçage').inputValue();
  expect(token2).not.toBe(token);
  await page.clock.fastForward(65_000);
  await expect(renewedCard).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(token2);

  const archive = join(s.root, 'point.zip');
  await page.getByLabel('Archive à créer').fill(archive);
  await page.getByRole('button', { name: 'Sauvegarder', exact: true }).click();
  await expect(page.getByText(/Dossier du point sauvegardé/)).toBeVisible();
  expect(existsSync(archive)).toBe(true);
  // L6-a : confirmation explicite exigée avant le lancement (boîte de dialogue de confirmation).
  await page.getByRole('button', { name: 'Démarrer le point' }).click();
  await page.getByRole('dialog', { name: 'Démarrer le point ?' }).getByRole('button', { name: 'Démarrer le point' }).click();
  await expect(page.getByText('en marche', { exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(point).toContainText(url);
  await shot(page, 'hosting-02-en-marche');

  // Fermeture de l'application : le point s'arrête (verrou de lancement retiré).
  await app.close();
  const lock = join(dir, 'point-admin.lock');
  for (let i = 0; i < 100 && existsSync(lock); i++) await new Promise((r) => setTimeout(r, 100));
  expect(existsSync(lock)).toBe(false);

  // Relance de l'application : point connu, arrêté, redémarrable.
  ({ app, page } = await launch(s));
  await nav(page, 'Point sur ce poste');
  await expect(page.getByText('arrêté', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Point de ce poste' })).toContainText(url);
  await app.close();
});
