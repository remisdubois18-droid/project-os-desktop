/** P3a — rappel de bureau au lancement (RC-14/RC-15), avec un double de notification : l'appel est prouvé, pas l'affichage par le système. */
import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { addDays } from '../../src/core/domain/dates';
import { isoToday, launch, sandbox, type Sandbox } from './app';

/** Prépare un espace avec une action en retard, puis ferme l'application (les lancements suivants réouvrent cet espace). */
async function prepareWorkspaceWithOverdue(s: Sandbox): Promise<void> {
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Rappels');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Rappels'));
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await page.getByRole('button', { name: 'Nouveau projet' }).click();
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet en retard');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await page.getByRole('button', { name: '+ Action' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titre').fill('Relancer le fournisseur');
  await dialog.getByLabel('Échéance').fill(addDays(isoToday(), -3));
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(dialog).toBeHidden();
  await app.close();
}

/** Lance l'application avec le double de notification : ligne JSON par notification émise dans `file`. */
async function launchWithFake(s: Sandbox, file: string, suffix = '') {
  process.env.PROJECT_OS_FAKE_NOTIFICATION = `${file}${suffix}`;
  try {
    return await launch(s);
  } finally {
    delete process.env.PROJECT_OS_FAKE_NOTIFICATION;
  }
}

const lines = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { title: string; body: string }) : []);

test('retard au lancement : une seule notification, nombres seulement, une fois par lancement', async () => {
  const s = sandbox();
  await prepareWorkspaceWithOverdue(s);
  const file = join(s.root, 'notifications.jsonl');
  const { app, page } = await launchWithFake(s, file);
  await expect.poll(() => lines(file), { timeout: 20_000 }).toHaveLength(1);
  expect(lines(file)[0]).toEqual({ title: 'Project OS', body: '1 élément en retard' });
  // Rechargement de l'interface (même lancement) : la garde du processus principal empêche une seconde notification.
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Navigation de l’espace' })).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(6_000);
  expect(lines(file)).toHaveLength(1);
  await app.close();
});

test('réglage « Rappels de bureau » coupé : aucune notification, ancien réglage conservé', async () => {
  const s = sandbox();
  await prepareWorkspaceWithOverdue(s);
  const settingsFile = join(s.userData, 'settings.json');
  const saved = JSON.parse(readFileSync(settingsFile, 'utf8'));
  // Ancien fichier : le réglage est absent tant qu'on ne l'a pas écrit ; ici coupé à la main.
  writeFileSync(settingsFile, JSON.stringify({ ...saved, desktopReminders: false }));
  const file = join(s.root, 'notifications.jsonl');
  const { app, page } = await launchWithFake(s, file);
  await expect(page.getByRole('navigation', { name: 'Navigation de l’espace' })).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(6_000);
  expect(lines(file)).toEqual([]);
  await app.close();
  expect(JSON.parse(readFileSync(settingsFile, 'utf8')).desktopReminders).toBe(false);
});

test('système sans notification : aucune émission, message à l’écran', async () => {
  const s = sandbox();
  await prepareWorkspaceWithOverdue(s);
  mkdirSync(s.root, { recursive: true });
  const file = join(s.root, 'notifications.jsonl');
  const { app, page } = await launchWithFake(s, file, ':unsupported');
  await expect(page.getByText(/rappels de bureau ne sont pas pris en charge/)).toBeVisible({ timeout: 20_000 });
  expect(lines(file)).toEqual([]);
  await app.close();
});
