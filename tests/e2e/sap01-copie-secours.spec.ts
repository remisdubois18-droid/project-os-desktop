/**
 * Constat SAP-01 (audit du 21/12/2026), dans l'application assemblée : une note de séance tapée sans être enregistrée, puis
 * l'application fermée, n'est **plus** copiée en clair dans le profil du navigateur (`<userData>/Local Storage`) ; elle est
 * gardée dans la base chiffrée de l'espace (absente en clair du dossier de l'espace) et proposée à la reprise après réouverture.
 * Une copie laissée en clair par une version précédente est reprise dans la base, puis effacée du stockage du navigateur.
 */
import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
import { nouveauProjet, ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

/** Stockage du navigateur, vu depuis la page (types du navigateur absents des essais). */
type LocalStore = { setItem(key: string, value: string): void; getItem(key: string): string | null };

const CANARI = 'NOTE-NON-ENREGISTREE-SAP01 sanction disciplinaire envisagee';
const ANCIEN = 'ANCIENNE-COPIE-SAP01 point sensible';

/** Fichiers d'un dossier (récursif) qui contiennent `mark` en clair (UTF-8 ou UTF-16, comme le stockage de Chromium). */
function filesContaining(dir: string, mark: string): string[] {
  const out: string[] = [];
  const utf16 = Buffer.from(mark, 'utf16le');
  const walk = (d: string) => {
    let names: string[];
    try {
      names = readdirSync(d);
    } catch {
      return;
    }
    for (const n of names) {
      const p = join(d, n);
      const st = statSync(p, { throwIfNoEntry: false });
      if (!st) continue;
      if (st.isDirectory()) walk(p);
      else if (st.isFile()) {
        const b = readFileSync(p);
        if (b.includes(Buffer.from(mark, 'utf8')) || b.includes(utf16)) out.push(p);
      }
    }
  };
  walk(dir);
  return out;
}

test('note de séance non enregistrée : jamais en clair dans le profil, retrouvée après fermeture (SAP-01)', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace secours');
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’espace').fill('Espace secours');
  await page.getByLabel('Dossier de l’espace').fill(wsDir);
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet secours');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('button', { name: 'Planifier une réunion' }).click();
  await dialog.getByLabel('Objet').fill('Comité RH');
  await dialog.getByRole('button', { name: 'Planifier' }).click();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByLabel('Nouveau point').fill('Situation d’un agent');
  await r1.getByRole('button', { name: 'Ajouter le point' }).click();
  await r1.getByRole('tab', { name: 'Tenue' }).click();

  // Copie laissée en clair par une version précédente pour le point (même clé qu'avant SAP-01).
  const textareaId = await r1.locator('li.meetings-point').first().locator('textarea').getAttribute('id');
  const pointId = textareaId?.replace(/^meetings-notes-/, '');
  expect(pointId).toBeTruthy();
  await page.evaluate(
    ([key, value]) => (globalThis as unknown as { localStorage: LocalStore }).localStorage.setItem(key, JSON.stringify({ value, at: '2026-12-01T08:00:00.000Z' })),
    [`project-os.meetings.unsaved.notes:${pointId}`, ANCIEN] as const,
  );

  // Note générale tapée, jamais enregistrée, puis fermeture immédiate de l'application.
  await page.locator('#meetings-general-notes').fill(CANARI);
  await app.close();

  // Témoin : la recherche voit bien ce qui est écrit dans le stockage du navigateur (l'ancienne copie déposée plus haut).
  expect(filesContaining(join(s.userData, 'Local Storage'), ANCIEN).length).toBeGreaterThan(0);
  // Le texte n'est nulle part en clair : ni dans le profil (stockage du navigateur), ni dans le dossier de l'espace.
  expect(filesContaining(s.userData, CANARI)).toEqual([]);
  expect(filesContaining(wsDir, CANARI)).toEqual([]);

  ({ app, page } = await launch(s));
  await ouvrirProjet(page, 'Projet secours');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  const again = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await again.getByRole('tab', { name: 'Tenue' }).click();
  // Note générale : retrouvée depuis la base chiffrée.
  const general = again.locator('.meetings-block').filter({ has: page.locator('#meetings-general-notes') });
  await expect(general.locator('.meetings-recovered')).toContainText('Saisie non enregistrée retrouvée');
  await general.getByRole('button', { name: 'Reprendre la saisie' }).click();
  await expect(page.locator('#meetings-general-notes')).toHaveValue(CANARI);
  await general.getByRole('button', { name: 'Enregistrer les notes générales' }).click();
  await expect(general.locator('.meetings-recovered')).toHaveCount(0);
  // Ancienne copie du point : reprise (bandeau), puis effacée du stockage du navigateur.
  const point = again.locator('li.meetings-point').first();
  await expect(point.locator('.meetings-recovered')).toContainText('Saisie non enregistrée retrouvée');
  await expect.poll(() => page.evaluate((key) => (globalThis as unknown as { localStorage: LocalStore }).localStorage.getItem(key), `project-os.meetings.unsaved.notes:${pointId}`)).toBeNull();
  await point.getByRole('button', { name: 'Reprendre la saisie' }).click();
  await expect(point.getByRole('textbox')).toHaveValue(ANCIEN);
  await shot(page, 'sap01-reprise-depuis-la-base');
  await app.close();
});
