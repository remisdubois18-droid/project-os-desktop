/**
 * FSE-01 et FSE-09 (audit du 21/12/2026, chantier Fiabilité des données) — application assemblée, écran d'accueil.
 *
 * FSE-01 : espace chiffré dont la clé n'est pas gardée sur ce poste, ouvert sur un autre poste (verrou déposé par l'essai,
 * comme l'essai S4b de l'audit). Avant : après « Reprendre », une alerte demandait le mot de passe sans champ, et le verrou de
 * l'autre poste était détruit ; au second essai, ouverture directe, sans trace. Attendu : le champ du mot de passe s'affiche ;
 * tant qu'il n'est pas juste, le verrou de l'autre poste reste ; avec lui, l'espace s'ouvre et la reprise est au journal.
 *
 * FSE-09 : `settings.json` tronqué puis vide (copie de secours abîmée aussi). Avant : retour muet au premier lancement.
 * Attendu : l'accueil dit que les réglages ont été repris de leur copie, puis, sans copie lisible, réinitialisés.
 */
import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, reglagesDuPoste, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';

test('FSE-01 : reprise d’un espace chiffré ouvert ailleurs, mot de passe demandé avant de toucher au verrou ; FSE-09 : réglages abîmés dits', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  let { app, page } = await launch(s);
  page.setDefaultTimeout(10_000);
  const wsDir = join(s.workspaces, 'Partage');
  const lockDir = join(wsDir, '.project-os.lock');
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace partagé');
    await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    // Clé non gardée sur ce poste : la réouverture demandera le mot de passe.
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toContainText('Espace partagé');
    await page.getByRole('button', { name: 'Changer d’Espace de travail' }).click();
    await expect(page.locator('.recent-open', { hasText: 'Espace partagé' })).toBeVisible();
    await expect.poll(() => existsSync(lockDir), { timeout: 15_000 }).toBe(false);
    const nonce = randomUUID();
    mkdirSync(lockDir);
    writeFileSync(join(lockDir, `${nonce}.json`), JSON.stringify({ nonce, pid: 4242, host: 'poste-bureau-2', since: '2026-12-21T08:00:00.000Z', appVersion: '0.9.2', user: 'Camille', account: true }));

    await page.locator('.recent-open', { hasText: 'Espace partagé' }).click();
    const panel = page.locator('[data-lock-takeover]');
    await panel.getByLabel('Je confirme que l’autre poste (compte « Camille ») n’utilise plus cet Espace de travail').check();
    await panel.getByRole('button', { name: 'Reprendre l’Espace de travail sur ce poste' }).click();
    // Le champ du mot de passe est là ; le verrou de l'autre poste n'a pas été touché.
    const prompt = page.locator('[data-workspace-key-prompt]');
    await expect(prompt.locator('[data-workspace-key-takeover]')).toContainText('rien n’est repris');
    await expect(panel).toHaveCount(0);
    expect(readdirSync(lockDir)).toEqual([`${nonce}.json`]);
    await shot(page, 'fiabilite-fse01-mot-de-passe-reprise', { hideNotifications: true });
    // Mot de passe faux : refus dit, verrou toujours intact.
    await prompt.getByLabel('Mot de passe de l’Espace de travail').fill('pas le bon');
    await prompt.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await expect(page.locator('.banner-error').first()).toBeVisible();
    expect(readdirSync(lockDir)).toEqual([`${nonce}.json`]);
    // Bon mot de passe : reprise faite, inscrite au journal.
    await prompt.getByLabel('Mot de passe de l’Espace de travail').fill('essai-chiffrement');
    await prompt.getByRole('button', { name: 'Ouvrir l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toContainText('Espace partagé');
    expect(readdirSync(lockDir)).not.toContain(`${nonce}.json`);
    await rubrique(page, 'Journal');
    await expect(page.locator('.history-audit-table tr', { hasText: 'Reprise de l’Espace de travail' })).toHaveCount(1);

    // FSE-09 : réglages tronqués à la relance : repris de la copie de secours, et dit.
    await app.close();
    writeFileSync(join(reglagesDuPoste(s), 'settings.json'), '{"version":1,"profile":{"id":"x","na');
    ({ app, page } = await launch(s));
    const notice = page.locator('[data-settings-repaired]');
    await expect(notice).toHaveAttribute('data-settings-repaired', 'copy');
    await expect(notice).toContainText('repris de leur copie de secours');
    // Dernier espace repris de la copie : sa réouverture au lancement demande son mot de passe (clé non gardée sur ce poste).
    await expect(page.locator('[data-workspace-key-prompt]')).toBeVisible();
    await app.close();
    // Fichier vide et copie abîmée : réinitialisés, et dit, avec « Rouvrir un espace… ».
    writeFileSync(join(reglagesDuPoste(s), 'settings.json'), '');
    writeFileSync(join(reglagesDuPoste(s), 'settings.copie.json'), '{');
    ({ app, page } = await launch(s));
    const reset = page.locator('[data-settings-repaired]');
    await expect(reset).toHaveAttribute('data-settings-repaired', 'reset');
    await expect(reset).toContainText('ils ont été réinitialisés. Vos Espaces de travail ne sont pas touchés');
    await expect(reset.getByRole('button', { name: 'Rouvrir un Espace de travail…' })).toBeVisible();
    await shot(page, 'fiabilite-fse09-reglages-reinitialises', { hideNotifications: true });
  } finally {
    await app.close();
  }
});
