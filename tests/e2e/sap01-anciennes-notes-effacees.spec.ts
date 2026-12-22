/**
 * V-01 (vérification du 22/12/2026 des corrections de l'audit) — SAP-01, SAP-11 : une note laissée en clair par une version précédente est
 * reprise dans l'espace chiffré, puis son texte ne se lit plus dans **aucun** fichier du profil dès le lancement suivant ; les préférences
 * de l'interface restent. Tant qu'elle attend d'être reprise, elle n'est pas effacée.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { launch, reglagesDuPoste, sandbox } from './app';
import { nouveauProjet, ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

type Stockage = { localStorage: { setItem(cle: string, valeur: string): void; getItem(cle: string): string | null } };

/** Valeur du stockage de l'interface. */
const lire = (page: Page, cle: string) => page.evaluate((c) => (globalThis as unknown as Stockage).localStorage.getItem(c), cle);

/** Fichiers d'un dossier (récursif) où `texte` se lit en clair (UTF-8 ou UTF-16, comme le stockage de Chromium). */
const lisibleDans = (dossier: string, texte: string): string[] =>
  readdirSync(dossier, { recursive: true, withFileTypes: true })
    .filter((entree) => entree.isFile())
    .map((entree) => join(entree.parentPath, entree.name))
    .filter((chemin) => {
      const octets = readFileSync(chemin);
      return octets.includes(Buffer.from(texte, 'utf8')) || octets.includes(Buffer.from(texte, 'utf16le'));
    });

test('SAP-01 : une ancienne note reprise dans l’espace ne se lit plus dans les fichiers du profil', async () => {
  test.setTimeout(120_000);
  const texte = `Ancienne note ${randomUUID()}`;
  const motDePasse = randomUUID();
  const s = sandbox();
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Notes');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Notes'));
  await page.locator('#ws-password').fill(motDePasse);
  await page.locator('#ws-password2').fill(motDePasse);
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Portail');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  const dialogue = page.getByRole('dialog');
  await dialogue.getByLabel('Objet').fill('Comité');
  await dialogue.getByRole('button', { name: 'Planifier' }).click();
  const reunion = () => page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await reunion().getByLabel('Nouveau point').fill('Budget');
  await reunion().getByRole('button', { name: 'Ajouter le point' }).click();
  await reunion().getByRole('tab', { name: 'Tenue' }).click();

  // Copie en clair, comme la laissait une version précédente.
  const point = (await reunion().locator('li.meetings-point textarea').first().getAttribute('id'))!.replace(/^meetings-notes-/, '');
  const cle = `project-os.meetings.unsaved.notes:${point}`;
  await page.evaluate(([c, v]) => (globalThis as unknown as Stockage).localStorage.setItem(c, JSON.stringify({ value: v, at: '2026-12-01T08:00:00.000Z' })), [cle, texte] as const);
  await page.evaluate(() => (globalThis as unknown as Stockage).localStorage.setItem('projectos.ui.theme', 'sombre'));
  await app.close();
  const profil = reglagesDuPoste(s);
  // Profil d'une version précédente, déjà passé par la reprise des préférences (SAP-11) mais jamais nettoyé.
  const etat = join(profil, 'interface-origin.json');
  writeFileSync(etat, JSON.stringify({ reprise: 'terminee' }));
  expect(lisibleDans(profil, texte)).not.toEqual([]);

  // Lancement sans ouvrir la réunion : la note attend, seule trace de la saisie ; rien n'est effacé.
  ({ app, page } = await launch(s, { profilDAvant: true }));
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  expect(await lire(page, cle)).toContain(texte);
  await app.close();
  expect(JSON.parse(readFileSync(etat, 'utf8'))).toEqual({ reprise: 'terminee' });

  // Reprise : la réunion est ouverte, la note proposée, la clé retirée.
  ({ app, page } = await launch(s, { profilDAvant: true }));
  await ouvrirProjet(page, 'Portail');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await reunion().getByRole('tab', { name: 'Tenue' }).click();
  await expect(reunion().locator('.meetings-recovered').first()).toBeVisible();
  await expect.poll(() => lire(page, cle)).toBeNull();
  await app.close();

  // Lancement suivant : le texte a quitté le disque avant même que la fenêtre s'ouvre, les préférences sont là.
  ({ app, page } = await launch(s, { profilDAvant: true }));
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  expect(lisibleDans(profil, texte)).toEqual([]);
  expect(lisibleDans(profil, 'meetings.unsaved')).toEqual([]);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await app.close();
  expect(lisibleDans(profil, texte)).toEqual([]);
  expect(readFileSync(join(profil, 'interface-preferences.json'), 'utf8')).toContain('projectos.ui.theme');

  // Puis clôture : préférences relues du disque, fichier à part retiré ; la note reprise est toujours proposée.
  ({ app, page } = await launch(s, { profilDAvant: true }));
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(JSON.parse(readFileSync(etat, 'utf8'))).toEqual({ reprise: 'terminee', nettoyage: 'fait' });
  expect(existsSync(join(profil, 'interface-preferences.json'))).toBe(false);
  await ouvrirProjet(page, 'Portail');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await reunion().getByRole('tab', { name: 'Tenue' }).click();
  await expect(reunion().locator('.meetings-recovered').first()).toBeVisible();
  await app.close();
  expect(lisibleDans(profil, texte)).toEqual([]);
});
