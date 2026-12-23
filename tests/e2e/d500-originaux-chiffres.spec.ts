/**
 * D-500, à l'écran : une pièce jointe ajoutée à une carte reste lisible à sa place ; l'original gardé par l'application est chiffré, sous un
 * nom qui ne dit rien. Abîmé, il n'empêche pas la sauvegarde, qui nomme la pièce ; ajouté de nouveau, il est réparé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { chmodSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { autresGestes } from './helpers/autres-gestes';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const PASSWORD = 'essai-originaux-chiffres';
const TEXT = 'Le site de Zorglub fermera au printemps.\n'.repeat(50);
const SHA = createHash('sha256').update(TEXT).digest('hex');

async function api<T = unknown>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, q]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, q as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    [method, params] as [string, unknown],
  );
}
const choose = (app: ElectronApplication, open: string, save: string) =>
  app.evaluate(
    ({ dialog }, q) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [q.open] });
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: q.save });
    },
    { open, save },
  );

test('original d’une pièce jointe : chiffré, abîmé puis nommé à la sauvegarde, réparé par un nouvel ajout', async () => {
  const s = sandbox();
  const source = join(s.root, 'fermeture.txt');
  writeFileSync(source, TEXT);
  const dir = join(s.workspaces, 'Structure');
  const originals = () => readdirSync(join(dir, 'files', '.contents'));
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Structure');
    await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
    await page.locator('#ws-password').fill(PASSWORD);
    await page.locator('#ws-password2').fill(PASSWORD);
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Structure');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'École', methodKey: 'builtin.simple' });
    const item = await api<{ id: string }>(page, 'items.create', { projectId: project.id, typeKey: 'action', title: 'Prévenir' });
    await choose(app, source, join(s.root, 'structure.posbackup'));

    const openCard = async () => {
      await rubrique(page, 'Projets');
      await ouvrirProjet(page, 'École');
      await ongletProjet(page, 'Kanban');
      await page.locator('.kanban-card-open').click();
      return page.getByRole('dialog').getByTestId('files-block');
    };
    let block = await openCard();
    await block.getByRole('button', { name: 'Ajouter un fichier…' }).click();
    await expect(block.locator('[data-file-name="fermeture.txt"]')).toHaveCount(1);
    const [card] = (await api<{ files: { absolutePath: string }[] }>(page, 'cardfile.list', { itemId: item.id })).files;
    expect(readFileSync(card!.absolutePath, 'utf8')).toBe(TEXT);
    expect(originals()).toEqual([expect.stringMatching(/^[0-9a-f]{64}\.project-os$/)]);
    const original = join(dir, 'files', '.contents', originals()[0]!);
    expect(original).not.toContain(SHA);
    expect(readFileSync(original, 'latin1')).not.toMatch(new RegExp(`Zorglub|fermeture|${SHA}`));

    const bytes = readFileSync(original);
    bytes[bytes.length - 1]! ^= 1;
    chmodSync(original, 0o644);
    writeFileSync(original, bytes);
    const backup = async () => {
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await rubrique(page, 'Sauvegarde et restauration');
      await autresGestes(page);
      const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Sauvegarder cet Espace de travail' }) });
      await section.getByLabel('Mot de passe de la sauvegarde').fill(PASSWORD);
      await section.getByLabel('Confirmation').fill(PASSWORD);
      await section.getByRole('button', { name: 'Créer une sauvegarde…' }).click();
      await expect(page.getByRole('heading', { name: 'Sauvegarde créée et vérifiée' })).toBeVisible();
    };
    await backup();
    await expect(page.getByTestId('backup-damaged-originals')).toContainText('abîmé pour cette pièce jointe : fermeture.txt. Il n’est pas dans cette sauvegarde');
    if (process.env.PROJECT_OS_CAPTURE) await page.screenshot({ path: process.env.PROJECT_OS_CAPTURE });

    block = await openCard();
    await block.getByRole('button', { name: 'Ajouter un fichier…' }).click();
    await expect(block.locator('[data-file-name="fermeture.txt"]')).toHaveCount(2);
    await choose(app, source, join(s.root, 'structure-2.posbackup'));
    await backup();
    await expect(page.getByTestId('backup-damaged-originals')).toHaveCount(0);
  } finally {
    await app.close();
  }
});
