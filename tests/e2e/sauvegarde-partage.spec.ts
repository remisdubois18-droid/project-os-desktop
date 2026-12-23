/**
 * Sauvegarder vers un serveur qui se tait, dans l'application assemblée : la page le dit, le reste de l'application répond, la sauvegarde
 * précédente n'a pas changé ; au retour, la même demande réussit et le serveur ne garde que la sauvegarde.
 * Un dossier du poste joue le serveur (`PROJECT_OS_E2E_SERVEURS`) ; le vrai partage a son passage à part (tests/reseau).
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { launch, sandbox, shot } from './app';
import { rubrique } from './helpers/espaces';
import { serveurMuet } from './helpers/serveur-muet';

test.skip(process.platform === 'win32', 'Geler un programme passe par SIGSTOP, absent de Windows ; le vrai partage Windows a son passage à part (tests/reseau).');

const PASSWORD = `essai-${crypto.randomUUID()}`;

async function api<T = any>(page: Page, method: string, params: unknown = {}): Promise<T> {
  return page.evaluate(
    async ([m, q]) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(m as never, q as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as never;
    },
    [method, params] as [string, unknown],
  ) as Promise<T>;
}

const duree = async (geste: () => Promise<unknown>) => {
  const debut = Date.now();
  await geste();
  return Date.now() - debut;
};

test('sauvegarder vers un serveur muet : dit, sans figer l’application ; au retour, la sauvegarde réussit', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const serveur = join(s.root, 'serveur');
  mkdirSync(serveur);
  const cible = join(serveur, 'structure.posbackup');
  const { app, page } = await launch(s, { env: { PROJECT_OS_E2E_SERVEURS: serveur } });
  let muet: ReturnType<typeof serveurMuet> | null = null;
  const sauvegarder = async () => {
    await page.locator('#backup-create-pw').fill(PASSWORD);
    await page.locator('#backup-create-pw2').fill(PASSWORD);
    await page.getByRole('button', { name: 'Créer une sauvegarde…' }).click();
  };
  try {
    await api(page, 'workspace.create', { directory: join(s.workspaces, 'Structure'), name: 'Structure', password: PASSWORD, rememberOnStation: true });
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    await api(page, 'projects.create', { name: 'École', methodKey: 'test.documents' });
    await page.reload();
    await app.evaluate(({ dialog }, p) => {
      (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => ({ canceled: false, filePath: p });
    }, cible);
    await rubrique(page, 'Sauvegarde et restauration');
    await sauvegarder();
    await expect(page.getByText('Sauvegarde chiffrée créée et vérifiée')).toBeVisible();
    const precedente = readFileSync(cible);

    // Le serveur se tait : la page attend sans se figer, un autre écran s'affiche et une saisie s'enregistre.
    muet = serveurMuet(app);
    await sauvegarder();
    await expect.poll(() => muet!.geles.size).toBeGreaterThan(0);
    expect(await duree(() => api(page, 'projects.list'))).toBeLessThan(1_000);
    expect(await duree(() => api(page, 'projects.create', { name: 'Piscine', methodKey: 'test.documents' }))).toBeLessThan(1_000);
    expect(await duree(() => rubrique(page, 'Projets'))).toBeLessThan(3_000);
    await expect(page.locator('#contenu').getByText('Piscine').first()).toBeVisible();

    // L'écran quitté, l'échec est dit quand même.
    await expect(page.getByText('Ce qui s’y trouvait déjà est intact').first()).toBeVisible({ timeout: 60_000 });

    // Demandée de nouveau, toujours muet : le refus est dit sur la page, et rien n'a changé sur le serveur.
    await rubrique(page, 'Sauvegarde et restauration');
    await expect(page.locator('#backup-create-pw')).toBeVisible();
    await sauvegarder();
    const refus = page.getByRole('alert').filter({ hasText: 'L’opération n’a pas abouti' });
    await expect(refus).toBeVisible({ timeout: 60_000 });
    await expect(refus).toContainText('Ce qui s’y trouvait déjà est intact');
    await shot(page, 'sauvegarde-serveur-muet');
    expect(readFileSync(cible).equals(precedente)).toBe(true);

    // Le serveur revient : la même demande réussit, contient le projet saisi pendant le silence, et ne laisse aucun reste.
    await muet.retour();
    await expect(async () => {
      await sauvegarder();
      await expect(page.getByText('Sauvegarde chiffrée créée et vérifiée')).toBeVisible({ timeout: 10_000 });
    }).toPass({ timeout: 60_000 });
    expect(readFileSync(cible).equals(precedente)).toBe(false);
    expect(await api(page, 'backup.inspect', { path: cible, password: PASSWORD })).toMatchObject({ valid: true });
    await expect.poll(() => readdirSync(serveur), { timeout: 20_000 }).toEqual(['structure.posbackup']);
  } finally {
    await muet?.retour();
    await app.close().catch(() => undefined);
  }
});
