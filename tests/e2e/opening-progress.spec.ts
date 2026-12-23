/**
 * Écart EC-25 (réponse A-9) : un espace à mettre à jour est rouvert au démarrage avec l'écran « Mise à jour de
 * l'espace » (progression de la sauvegarde de sécurité), qui s'annule sans rien modifier ; ouvert ensuite depuis
 * l'accueil, il est sauvegardé puis mis à jour, et la sauvegarde automatique est listée.
 * L'espace « d'une version antérieure » est simulé en retirant la table et la trace d'une migration livrée
 * (`resources.0002_capacities`) ; 30 000 petits fichiers rendent la sauvegarde assez longue pour être observée.
 */
import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { openWorkspaceDbWithPassword } from '../helpers/backend';
import { rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
const MIGRATION = 'resources.0002_capacities';

function pendingMigrationPresent(dir: string): boolean {
  // Base chiffrée (D-315) : ouverte avec le mot de passe de l'espace.
  const db = openWorkspaceDbWithPassword(dir, 'essai-chiffrement', { readOnly: true });
  try {
    return db.get('SELECT id FROM _migrations WHERE id = ?', MIGRATION) !== undefined;
  } finally {
    db.close();
  }
}

test('mise à jour d’un espace à l’ouverture : progression, annulation sans modification, puis sauvegarde et ouverture (EC-25)', async () => {
  // 30 000 fichiers → sauvegarde chiffrée longue par nature (blocs authentifiés + relecture) ; les bornes
  // laissent de la marge aux postes lents (indexation, antivirus) sans masquer un vrai blocage.
  test.setTimeout(300_000);
  const s = sandbox();
  const dir = join(s.workspaces, 'Ancien espace');
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Ancien espace');
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Ancien espace');
  await ensureTestVault(page);
  const appVault = await page.evaluate(async () => {
    const r = await (globalThis as unknown as { projectOs: import('../../src/core/contracts/bridge').ProjectOsBridge }).projectOs.invoke('vault.status', undefined);
    if (!r.ok) throw new Error(r.error.message);
    return (r.data as { status: string }).status === 'app-vault-unlocked';
  });
  await app.close();

  const db = openWorkspaceDbWithPassword(dir, 'essai-chiffrement');
  db.exec(`DROP TABLE resources_capacities; DELETE FROM _migrations WHERE id = '${MIGRATION}';`);
  db.close();
  const many = join(dir, 'files', 'pieces');
  mkdirSync(many, { recursive: true });
  const content = Buffer.alloc(1024, 'x');
  for (let i = 0; i < 30_000; i++) writeFileSync(join(many, `piece-${i}.txt`), content);

  // Réouverture au démarrage : écran de mise à jour, progression, annulation.
  ({ app, page } = await launch(s));
  const overlay = page.locator('[data-opening]');
  if (appVault) {
    // La sauvegarde de migration requiert la clé : un coffre applicatif reste verrouillé au redémarrage.
    // Éprouver ce refus, puis le même parcours de progression/annulation après déverrouillage explicite.
    await expect(page.getByRole('alert')).toContainText('coffre');
    expect(pendingMigrationPresent(dir)).toBe(false);
    expect(existsSync(join(dir, 'files', 'backup'))).toBe(false);
    await ensureTestVault(page);
    await page.locator('.recent-open', { hasText: 'Ancien espace' }).click();
  }
  await expect(overlay).toBeVisible();
  await expect(overlay.getByRole('dialog', { name: 'Mise à jour de l’Espace de travail' })).toBeVisible();
  await expect(overlay).toContainText(dir);
  await expect(overlay.locator('[data-opening-phase]')).toHaveText('Sauvegarde de sécurité avant mise à jour…');
  await expect(overlay.locator('[data-opening-percent]')).toBeVisible();
  await shot(page, 'ec25-mise-a-jour-espace');
  await overlay.getByRole('button', { name: 'Annuler l’ouverture' }).click();
  await expect(overlay).toHaveCount(0);
  if (appVault) await expect(page.getByRole('status').filter({ hasText: 'Ouverture annulée à votre demande' })).toBeVisible();
  else await expect(page.locator('[data-startup-cancelled]')).toContainText('Réouverture du dernier Espace de travail annulée à votre demande');
  await shot(page, 'ec25-reouverture-annulee');
  expect(existsSync(join(dir, 'files', 'backup'))).toBe(false);
  expect(existsSync(join(dir, '.project-os.lock'))).toBe(false);
  expect(pendingMigrationPresent(dir)).toBe(false);

  // Ouverture depuis les espaces récents, menée à son terme.
  await page.locator('.recent-open', { hasText: 'Ancien espace' }).click();
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('[data-opening-phase]')).toHaveText('Sauvegarde de sécurité avant mise à jour…');
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Ancien espace', { timeout: 240_000 });
  await expect(overlay).toHaveCount(0);
  expect(pendingMigrationPresent(dir)).toBe(true);
  await rubrique(page, 'Sauvegarde et restauration');
  await autresGestes(page);
  const autos = page.locator('.backup-autos');
  // La liste valide chaque sauvegarde automatique en entier (30 000 fichiers ici, archive chiffrée dont la clé coûte
  // une dérivation scrypt N = 2^17 depuis la décision 4C) : environ 9,5 s mesurées le 2026-10-15, soit la limite
  // par défaut de 10 s — la ligne apparaît seulement quand la validation est finie. Délai explicite, comportement inchangé.
  await expect(autos.locator('tbody tr')).toHaveCount(1, { timeout: 60_000 });
  await expect(autos.locator('tbody tr')).toContainText(MIGRATION);
  await app.close();

  // Réouverture sans mise à jour en attente : aucun écran de mise à jour.
  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Ancien espace');
  await expect(page.locator('[data-opening]')).toHaveCount(0);
  await app.close();
  rmSync(s.root, { recursive: true, force: true });
});
