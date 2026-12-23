/**
 * Constat SAP-01 (audit du 21/12/2026), dans l'application assemblée : une note de séance tapée sans être enregistrée, puis
 * l'application fermée, n'est **plus** copiée en clair dans le profil du navigateur (`<userData>/Local Storage`) ; elle est
 * gardée dans la base chiffrée de l'espace (absente en clair du dossier de l'espace) et proposée à la reprise après réouverture.
 * Une copie laissée en clair par une version précédente est reprise dans la base, puis effacée du stockage du navigateur.
 */
import { expect, test, type Page } from '@playwright/test';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL } from '../../src/core/contracts/bridge';
import { launch, reglagesDuPoste, sandbox, shot } from './app';
import { nouveauProjet, ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { octetsDe } from '../helpers/lire-fichier';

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
        const b = octetsDe(p);
        if (b.includes(Buffer.from(mark, 'utf8')) || b.includes(utf16)) out.push(p);
      }
    }
  };
  walk(dir);
  return out;
}

/** Espace chiffré, projet, réunion R-1 avec un point, ouverte sur la Tenue. */
async function preparerReunion() {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace secours');
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace secours');
  await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
  await page.getByLabel('Votre nom').fill('Camille Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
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
  return { s, wsDir, app, page, r1 };
}

/** Réunion R-1 rouverte sur la Tenue après relance. */
async function rouvrirReunion(page: Page) {
  await ouvrirProjet(page, 'Projet secours');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  const again = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await again.getByRole('tab', { name: 'Tenue' }).click();
  return again;
}

test('note de séance non enregistrée : jamais en clair dans le profil, retrouvée après fermeture (SAP-01)', async () => {
  const prepared = await preparerReunion();
  const { s, wsDir, r1 } = prepared;
  let { app, page } = prepared;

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
  expect(filesContaining(join(reglagesDuPoste(s), 'Local Storage'), ANCIEN).length).toBeGreaterThan(0);
  // Le texte n'est nulle part en clair : ni dans le profil (stockage du navigateur), ni dans le dossier de l'espace.
  expect(filesContaining(reglagesDuPoste(s), CANARI)).toEqual([]);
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

/**
 * Course relevée sur GitHub (demande 166) : la dernière copie part pendant la fermeture et se perdait si la fenêtre était
 * détruite avant son écriture. Reproduite ici à coup sûr : l'écriture de la copie est ralentie de 1,5 s dans le processus
 * principal (essai seulement, le produit n'est pas modifié), puis l'application est fermée aussitôt après la frappe. La
 * fermeture doit attendre que la copie soit écrite dans la base chiffrée.
 */
for (const mode of ['arrêt de l’application', 'Fichier > Quitter'] as const) {
  test(`fermeture juste après la frappe (${mode}), écriture de la copie ralentie : la saisie est retrouvée (SAP-01)`, async () => {
    const prepared = await preparerReunion();
    const { s } = prepared;
    let { app, page } = prepared;
    await app.evaluate(({ ipcMain }, channel) => {
      type Handler = (event: unknown, payload: { method?: unknown }) => unknown;
      const original = (ipcMain as unknown as { _invokeHandlers: Map<string, Handler> })._invokeHandlers.get(channel)!;
      ipcMain.removeHandler(channel);
      ipcMain.handle(channel, async (event, payload: { method?: unknown }) => {
        if (payload?.method === 'meetings.saveRecovery') await new Promise((r) => setTimeout(r, 1500));
        return original(event, payload);
      });
    }, IPC_INVOKE_CHANNEL);
    await page.locator('#meetings-general-notes').fill(CANARI);
    if (mode === 'arrêt de l’application') await app.close();
    else {
      // Menu « Fichier > Quitter » : la fenêtre passe par la garde de fermeture, puis se ferme et l'application s'arrête.
      const closed = app.waitForEvent('close');
      await app.evaluate(({ Menu }) => {
        const file = Menu.getApplicationMenu()?.items.find((i) => i.label === 'Fichier');
        file?.submenu?.items.find((i) => i.label === 'Quitter')?.click();
      });
      await closed;
    }

    ({ app, page } = await launch(s));
    const again = await rouvrirReunion(page);
    const general = again.locator('.meetings-block').filter({ has: page.locator('#meetings-general-notes') });
    await expect(general.locator('.meetings-recovered')).toContainText('Saisie non enregistrée retrouvée');
    await general.getByRole('button', { name: 'Reprendre la saisie' }).click();
    await expect(page.locator('#meetings-general-notes')).toHaveValue(CANARI);
    await app.close();
  });
}
