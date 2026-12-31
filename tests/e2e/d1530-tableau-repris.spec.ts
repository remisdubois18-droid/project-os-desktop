/**
 * Reprise d'un tableau Trello entier (D-1530 à D-1533 ; FN-07, MC-13), dans l'application : l'export JSON choisi dans l'import ordinaire mène à
 * la reprise, le bilan propose tout, et le tableau repris s'ouvre avec ses colonnes et ses cartes.
 */
import { expect, test, type ElectronApplication } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox } from './app';
import { rubrique } from './helpers/espaces';

const SHOTS = process.env.POS_CAPTURES_16;

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

test('un export de Trello devient un projet avec son tableau', async () => {
  const s = sandbox();
  const file = join(s.root, 'fete.json');
  writeFileSync(file, JSON.stringify({
    id: 'b1', name: 'Fête du quartier',
    lists: [{ id: 'l1', name: 'À faire', pos: 1 }, { id: 'l2', name: 'Chez le traiteur', pos: 2 }, { id: 'l3', name: 'Fait', pos: 3 }],
    labels: [{ id: 'e1', name: 'Budget', color: 'green' }],
    members: [{ id: 'm1', fullName: 'Camille Martin' }, { id: 'm2', fullName: 'Alex Petit' }],
    cards: [
      { id: 'c1', name: 'Réserver la salle', idList: 'l1', pos: 1, idLabels: ['e1'], idMembers: ['m1'], due: '2027-01-20T10:00:00.000Z' },
      { id: 'c2', name: 'Goûter le menu', idList: 'l2', pos: 1, idMembers: ['m2'] },
      { id: 'c3', name: 'Choisir la date', idList: 'l3', pos: 1, dueComplete: true, due: '2026-12-10T10:00:00.000Z' },
      { id: 'c4', name: 'Vieille idée', idList: 'l1', pos: 2, closed: true },
    ],
    checklists: [{ id: 'k1', idCard: 'c1', name: 'Devis', checkItems: [{ name: 'Salle A', state: 'complete', pos: 1 }, { name: 'Salle B', state: 'incomplete', pos: 2 }] }],
    actions: [{ type: 'commentCard', date: '2026-12-01T13:05:00.000Z', memberCreator: { fullName: 'Alex Petit' }, data: { card: { id: 'c1' }, text: 'Voir aussi la cour' } }],
  }));
  const { app, page } = await launch(s);
  const shot = async (name: string) => {
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), animations: 'disabled' });
  };
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace reprise');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace reprise'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await rubrique(page, 'Import');
  await stubOpenDialog(app, file);

  // MC-13 : l'import ordinaire reconnaît le fichier et mène à la reprise.
  await page.getByRole('radio', { name: /Nouveau projet/ }).check();
  await page.getByLabel('Nom du nouveau projet').fill('Essai');
  await page.getByRole('button', { name: 'Parcourir…' }).click();
  await page.getByRole('button', { name: 'Analyser le fichier' }).click();
  await expect(page.getByRole('alert')).toContainText('Ce fichier est un tableau Trello entier');
  await shot('1-import-ordinaire');
  await page.getByRole('button', { name: 'Reprendre ce tableau en entier…' }).click();

  await expect(page.getByLabel('Fichier du tableau')).toHaveValue(file);
  await page.getByLabel('Méthode').selectOption('builtin.simple');
  await shot('2-fichier');
  await page.getByRole('button', { name: 'Lire le tableau' }).click();
  await expect(page.getByText('3 cartes à reprendre')).toBeVisible();
  await shot('3-bilan');
  await page.getByRole('checkbox', { name: /carte archivée/ }).check();
  await expect(page.getByText('4 cartes à reprendre')).toBeVisible();
  await page.getByRole('button', { name: 'Reprendre 4 cartes' }).click();
  await expect(page.getByRole('status').filter({ hasText: '4 cartes reprises' })).toBeVisible();
  await shot('4-fini');

  await page.getByRole('button', { name: 'Ouvrir le tableau' }).click();
  for (const name of ['À faire', 'Chez le traiteur', 'Fait']) await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Goûter le menu')).toBeVisible();
  await expect(page.getByText('Vieille idée')).toHaveCount(0);
  await shot('5-tableau');
  await app.close();
});
