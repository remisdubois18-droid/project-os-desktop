/**
 * V-01 (vérification du 22/12/2026 des corrections de l'audit) — SAP-01, SAP-11 : une note laissée en clair par une version précédente est
 * reprise dans l'espace chiffré, puis son texte ne se lit plus dans **aucun** fichier du profil dès le lancement suivant ; les préférences
 * de l'interface restent. Une note que rien ne peut reprendre attend : la personne la copie ou la supprime, jamais l'application seule.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { launch, reglagesDuPoste, sandbox, shot } from './app';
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
  // Et une note dont la réunion n'existe plus : aucun espace ne peut la reprendre.
  const orpheline = `Note orpheline ${randomUUID()}`;
  const cleOrpheline = `project-os.meetings.unsaved.notes:${randomUUID()}`;
  await page.evaluate(([c, v]) => (globalThis as unknown as Stockage).localStorage.setItem(c, JSON.stringify({ value: v, at: '2026-11-20T08:00:00.000Z' })), [cleOrpheline, orpheline] as const);
  await page.evaluate(() => (globalThis as unknown as Stockage).localStorage.setItem('projectos.ui.theme', 'sombre'));
  await app.close();
  const profil = reglagesDuPoste(s);
  // Profil d'une version précédente, déjà passé par la reprise des préférences (SAP-11) mais jamais nettoyé.
  const etat = join(profil, 'interface-origin.json');
  writeFileSync(etat, JSON.stringify({ reprise: 'terminee' }));
  expect(lisibleDans(profil, texte)).not.toEqual([]);

  // Ouverture de l'espace : sa note est reprise. L'autre attend ; seule trace d'une saisie, elle n'est ni effacée ni nettoyée.
  const encadre = () => page.locator('[data-old-notes]');
  ({ app, page } = await launch(s, { profilDAvant: true }));
  await expect(encadre()).toContainText('Une ancienne note de réunion attend sur ce poste.');
  expect(await lire(page, cle)).toBeNull();
  await encadre().getByRole('button', { name: 'Plus tard' }).click();
  await expect(encadre()).toHaveCount(0);
  await app.close();
  ({ app, page } = await launch(s, { profilDAvant: true }));
  await expect(encadre()).toBeVisible();
  expect(await lire(page, cleOrpheline)).toContain(orpheline);
  expect(JSON.parse(readFileSync(etat, 'utf8'))).toEqual({ reprise: 'terminee' });

  // Montrée à la demande, puis supprimée par la personne seulement, après confirmation.
  await encadre().getByRole('button', { name: 'Voir cette note' }).click();
  const note = page.locator('[data-unsaved-copy="old"]');
  await expect(note).toContainText(orpheline);
  await expect(note.getByRole('button', { name: /^Copier/ })).toBeVisible();
  await shot(page, 'v01-ancienne-note');
  await note.getByRole('button', { name: 'Supprimer cette note…' }).click();
  await page.getByRole('button', { name: 'Garder', exact: true }).click();
  expect(await lire(page, cleOrpheline)).toContain(orpheline);
  await note.getByRole('button', { name: 'Supprimer cette note…' }).click();
  await page.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(note).toHaveCount(0);
  await expect(encadre()).toHaveCount(0);
  expect(await lire(page, cleOrpheline)).toBeNull();
  await app.close();

  // Lancement suivant : le texte a quitté le disque avant même que la fenêtre s'ouvre, les préférences sont là.
  ({ app, page } = await launch(s, { profilDAvant: true }));
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  expect(lisibleDans(profil, texte)).toEqual([]);
  expect(lisibleDans(profil, orpheline)).toEqual([]);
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
  // Proposée à la date où elle a été écrite, pas à celle de sa reprise.
  await expect(reunion().locator('.meetings-recovered').first()).toContainText('01/12/2026');
  await app.close();
  expect(lisibleDans(profil, texte)).toEqual([]);
});
