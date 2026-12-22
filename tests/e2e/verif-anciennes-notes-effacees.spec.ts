/**
 * Vérification des corrections de l'audit du 21/12/2026 (`docs/qualite/audit-2112/VERIFICATION.md`, défaut V-01) — SAP-01 : une note laissée
 * en clair par une version précédente est reprise dans l'espace chiffré et sa clé retirée, mais son texte se lit encore dans les
 * fichiers du profil (`Local Storage/leveldb`), même après d'autres lancements.
 *
 * `test.fail()` n'est posé qu'avant la dernière attente : tout ce qui précède doit réussir. Quand le défaut est corrigé, l'essai rougit et
 * demande de retirer cette ligne.
 */
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launch, reglagesDuPoste, sandbox } from './app';
import { nouveauProjet, ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

type Stockage = { localStorage: { setItem(cle: string, valeur: string): void; getItem(cle: string): string | null } };

/** Fichiers d'un dossier (récursif) où `texte` se lit en clair (UTF-8 ou UTF-16, comme le stockage de Chromium). */
const lisibleDans = (dossier: string, texte: string): string[] =>
  readdirSync(dossier, { recursive: true, encoding: 'utf8' }).filter((nom) => {
    const chemin = join(dossier, nom);
    if (!statSync(chemin, { throwIfNoEntry: false })?.isFile()) return false;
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
  await app.close();
  const profil = reglagesDuPoste(s);
  expect(lisibleDans(profil, texte)).not.toEqual([]);

  // Reprise : la réunion est ouverte, la note proposée, la clé retirée.
  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Portail');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await reunion().getByRole('tab', { name: 'Tenue' }).click();
  await expect(reunion().locator('.meetings-recovered').first()).toBeVisible();
  await expect.poll(() => page.evaluate((c) => (globalThis as unknown as Stockage).localStorage.getItem(c), cle)).toBeNull();
  await app.close();

  // Un lancement de plus : le temps laissé à l'application pour nettoyer.
  ({ app, page } = await launch(s));
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await app.close();

  test.fail(true, 'Défaut V-01 connu : le texte reste dans Local Storage/leveldb.');
  expect(lisibleDans(profil, texte)).toEqual([]);
});
