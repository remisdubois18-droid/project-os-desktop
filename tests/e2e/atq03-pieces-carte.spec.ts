/**
 * ATQ-03 (audit du 21/12/2026) — pièces jointes d'une carte qui peuvent lancer un programme, dans l'application assemblée. Seuls
 * les appels système (choix du fichier, `shell.showItemInFolder`, `shell.openPath`) sont simulés.
 * - Un nom qui inverse l'ordre d'affichage (« Compte-rendu‮fdp.chm », affiché « Compte-rendumhc.pdf ») est refusé : rien n'est joint.
 * - Une aide compilée `.chm` jointe n'est jamais ouverte : « Ouvrir » la montre dans son dossier, après avoir demandé la marque
 *   « venu d'Internet » (sans effet sous Linux, posée sous Windows), et un avis VISIBLE le dit (avant : lu seulement par un
 *   lecteur d'écran).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { DIRECTION_CONTROL_REFUSAL } from '../../src/core/domain/card-notes';
import { NOT_OPENABLE_SHOWN } from '../../src/core/documents/program-files';
import { launch, sandbox } from './app';
import { nouveauProjet } from './helpers/espaces';
import { applyHostedDisplay } from './helpers/kanban';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(method as never, params as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

async function simulerSysteme(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ shell }) => {
    const g = globalThis as unknown as { __opened: string[]; __shown: string[] };
    g.__opened = [];
    g.__shown = [];
    (shell as unknown as Record<string, unknown>).openPath = async (p: string) => {
      g.__opened.push(p);
      return '';
    };
    (shell as unknown as Record<string, unknown>).showItemInFolder = (p: string) => {
      g.__shown.push(p);
    };
  });
}
async function choisir(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}
const ouverts = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened);
const montres = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __shown: string[] }).__shown);

test('ATQ-03 — pièce .chm : jamais ouverte, avis visible ; nom à l’affichage inversé : refusé', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await applyHostedDisplay(app);
  await page.getByLabel('Nom de l’espace').fill('Pièces');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Pièces'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet pièces');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByTitle(/Méthode du projet : Méthode simple,/)).toBeVisible();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Projet pièces')!.id;
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Carte reçue' });
  await ongletProjet(page, 'Kanban');
  await simulerSysteme(app);

  await page.locator('.kanban-card[data-item-ref="A-1"] .kanban-card-open').click();
  const dialog = page.getByRole('dialog');
  const block = dialog.getByTestId('files-block');

  // Nom à l'affichage inversé : refus en français, rien n'est joint.
  const inverse = join(s.root, 'Compte-rendu\u202efdp.chm');
  writeFileSync(inverse, 'ITSF');
  await choisir(app, inverse);
  await block.getByRole('button', { name: 'Ajouter un fichier…' }).click();
  await expect(dialog.getByRole('alert')).toContainText(DIRECTION_CONTROL_REFUSAL);
  await expect(block).toContainText('Aucune pièce jointe.');

  // Aide compilée au nom honnête : jointe (le type reste accepté, voir la question au propriétaire), jamais ouverte.
  const aide = join(s.root, 'aide.chm');
  writeFileSync(aide, 'ITSF');
  await choisir(app, aide);
  await block.getByRole('button', { name: 'Ajouter un fichier…' }).click();
  await expect(block.locator('[data-file-name="aide.chm"]')).toBeVisible();
  await block.getByRole('button', { name: 'Ouvrir aide.chm' }).click();
  await expect.poll(() => montres(app)).toHaveLength(1);
  expect((await montres(app))[0]).toMatch(/files[\\/]cards[\\/].+-aide\.chm$/);
  expect(await ouverts(app)).toEqual([]);
  // L'avis est visible à l'écran, en ton d'alerte.
  const avis = block.getByTestId('files-status');
  await expect(avis).toBeVisible();
  await expect(avis).toHaveText(NOT_OPENABLE_SHOWN);
  await expect(avis).toHaveClass(/banner-warning/);
  await app.close();
});
