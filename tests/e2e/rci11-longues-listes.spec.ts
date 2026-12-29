/**
 * RCI-11, RCI-04 (audit du 21/12/2026) : une longue colonne et une longue liste s'affichent par tranches de 200, sans rien cacher (compte
 * entier, suite au bouton, au clavier et en défilant) ; une lecture sans réponse propose « Réessayer ».
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import { api } from '../qualite/aides';
import { launch, sandbox } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

const NOMBRE = 450;

async function projetRempli(page: Page, dossier: string): Promise<string> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Listes');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(dossier, 'Listes'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Listes');
  const { id } = await api<{ id: string }>(page, 'projects.create', { name: 'Longues listes', methodKey: 'builtin.simple', fields: {} });
  await page.evaluate(
    async ([projectId, nombre]) => {
      const b = (globalThis as unknown as { projectOs: { invoke(m: string, p?: unknown, o?: unknown): Promise<{ ok: boolean; data: { id: string } }> } }).projectOs;
      const batch = (await b.invoke('batch.begin')).data.id;
      for (let i = 1; i <= nombre; i++) await b.invoke('items.create', { projectId, typeKey: 'action', title: `Action ${i}` }, { batch });
      await b.invoke('batch.commit', { id: batch });
    },
    [id, NOMBRE] as const,
  );
  return id;
}

/** La première lecture de cette méthode ne répond jamais. */
const bloquerUneLecture = (app: ElectronApplication, methode: string) =>
  app.evaluate(({ ipcMain }, m) => {
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const real = handlers.get('pos:invoke')!;
    let bloquees = 0;
    // Gardées en mémoire : ramassée, une demande sans réponse deviendrait une erreur au lieu d'une attente.
    const gardees: unknown[] = ((globalThis as { __lecturesGardees?: unknown[] }).__lecturesGardees = []);
    handlers.set('pos:invoke', (event, payload) => ((payload as { method: string }).method === m && bloquees++ === 0 ? new Promise((repondre) => gardees.push(event, repondre)) : real(event, payload)));
  }, methode);

test('longue colonne et longue liste : par tranches, rien de caché ; lecture sans réponse : « Réessayer »', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const projectId = await projetRempli(page, s.workspaces);
  await ouvrirProjet(page, 'Longues listes');

  await ongletProjet(page, 'Actions', { exact: true });
  const lignes = page.locator('.view table tbody tr[data-item-ref]');
  await expect(lignes).toHaveCount(200);

  await ongletProjet(page, 'Kanban', { exact: true });
  const colonne = page.locator('.kanban-col').first();
  const cartes = colonne.locator('.kanban-card');
  await expect(cartes).toHaveCount(200);
  await expect(colonne).toContainText(String(NOMBRE));
  const plusDeCartes = colonne.getByRole('button', { name: 'Afficher plus de cartes (250 restantes)' });
  // Au clavier : la suite s'ajoute, et le focus passe à la première carte ajoutée.
  await plusDeCartes.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => cartes.count()).toBeGreaterThanOrEqual(400);
  await expect(cartes.nth(200).locator(':focus')).toHaveCount(1);
  // Une carte écrite ailleurs apparaît, sans refermer ce qui est déplié.
  await api(page, 'items.create', { projectId, typeKey: 'action', title: 'Écrite ailleurs' });
  await expect(colonne).toContainText(String(NOMBRE + 1));
  expect(await cartes.count()).toBeGreaterThanOrEqual(400);

  await ongletProjet(page, 'Actions', { exact: true });
  // En défilant : la fin de la liste arrive sans toucher au bouton.
  await expect
    .poll(async () => {
      await page.locator('.view table tbody tr').last().scrollIntoViewIfNeeded();
      return lignes.count();
    })
    .toBe(NOMBRE + 1);
  await expect(page.getByRole('button', { name: /Afficher plus de lignes/ })).toHaveCount(0);

  await bloquerUneLecture(app, 'documents.list');
  await ongletProjet(page, 'Documents', { exact: true });
  const attente = page.getByRole('status').filter({ hasText: 'C’est plus long que d’habitude.' });
  await expect(attente).toBeVisible({ timeout: 20_000 });
  await attente.getByRole('button', { name: 'Réessayer' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Chargement' })).toHaveCount(0);
  await expect(attente).toHaveCount(0);
  await app.close();
});
