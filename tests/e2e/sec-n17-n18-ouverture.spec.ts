/**
 * Audit du 16/12/2026, lot C2 (D-377) — ouverture d'un document reçu, par les écrans.
 * Seul l'appel système (`shell.openPath`, `shell.showItemInFolder` d'Electron) est simulé : il note le chemin demandé.
 * - SEC-N17 : un document Word dont le modèle attaché est distant affiche un avis avant l'ouverture ; « Ne pas ouvrir »
 *   ne confie rien au système, « Ouvrir quand même » ouvre la copie de travail.
 * - SEC-N18 : un fichier .py gardé comme document n'est jamais ouvert : le bouton dit « Afficher dans le dossier » et le
 *   fichier est montré dans son dossier.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { noteMethod } from '../fixtures/documents/method';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { nouveauProjet } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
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
const ouverts = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __opened: string[] }).__opened);
const montres = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as { __shown: string[] }).__shown);

const SETTINGS_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/attachedTemplate" Target="file://serveur.exemple/partage/modele.dotm" TargetMode="External"/></Relationships>`;

test('document reçu : avis avant d’ouvrir un contenu actif ; type non ouvrable montré dans son dossier', async () => {
  const s = sandbox();
  const piege = writeDocx(join(s.root, 'Pièce reçue.docx'), undefined, undefined, [{ name: 'word/_rels/settings.xml.rels', text: SETTINGS_RELS }]);
  const script = join(s.root, 'outil.py');
  writeFileSync(script, 'print("bonjour")\n');
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Reçus');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Reçus'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Reçus');
  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode de test documentaire/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Projet reçus');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  const dialog = page.getByRole('dialog');
  await simulerSysteme(app);

  // SEC-N17 : document à modèle attaché distant.
  await ongletProjet(page, 'Documents', { exact: true });
  await page.getByRole('button', { name: 'Ajouter un document…' }).first().click();
  await dialog.getByLabel('Fichier').fill(piege);
  await dialog.getByLabel('Titre du document').fill('Pièce reçue');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden();
  const doc = page.locator('.documents-document[data-document-ref="N-1"]');
  await expect(doc.locator('.documents-header')).toContainText('Version 1');
  await doc.getByRole('button', { name: 'Ouvrir pour modifier' }).click();
  await expect(dialog).toContainText('Ressource externe chargée à l’ouverture');
  await dialog.getByRole('button', { name: 'Ne pas ouvrir' }).click();
  await expect(dialog).toBeHidden();
  expect(await ouverts(app)).toEqual([]);
  await doc.getByRole('button', { name: 'Ouvrir pour modifier' }).click();
  await dialog.getByRole('button', { name: 'Ouvrir quand même' }).click();
  await expect.poll(() => ouverts(app)).toHaveLength(1);

  // SEC-N18 : un script gardé comme document n'est jamais confié au système.
  await ongletProjet(page, 'Documents', { exact: true });
  await page.getByRole('button', { name: 'Ajouter un document…' }).first().click();
  await dialog.getByLabel('Fichier').fill(script);
  await dialog.getByLabel('Titre du document').fill('Outil reçu');
  await dialog.getByRole('button', { name: 'Ajouter', exact: true }).click();
  await expect(dialog).toBeHidden();
  const outil = page.locator('.documents-document[data-document-ref="N-2"]');
  await expect(outil.locator('.documents-header')).toContainText('Version 1');
  await outil.getByRole('button', { name: 'Afficher dans le dossier' }).click();
  await expect.poll(() => montres(app)).toHaveLength(1);
  expect((await montres(app))[0]).toMatch(/Outil reçu\.py$/);
  expect(await ouverts(app)).toHaveLength(1);
  await app.close();
});
