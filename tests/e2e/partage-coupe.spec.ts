/**
 * D-490 — un dossier de projet dont le serveur se tait, dans l'application assemblée. Le serveur muet est joué en gelant les programmes des
 * dossiers partagés : comme sur un vrai serveur muet, ils ne répondent plus et l'ordre de s'arrêter ne les finit pas. La personne travaille
 * ailleurs, ferme et relance l'application ; au retour, le dossier est de nouveau joignable.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { noteMethod } from '../fixtures/documents/method';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';

test.skip(process.platform === 'win32', 'Geler un programme passe par SIGSTOP, absent de Windows ; le vrai partage Windows a son passage à part (tests/reseau).');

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

/** Gèle tout programme des dossiers partagés, présent ou à venir, jusqu'à `retour`. */
function serveurMuet(app: ElectronApplication) {
  const geles = new Set<number>();
  const gele = async () => {
    const pids = await app.evaluate(({ app: a }) => a.getAppMetrics().filter((m) => m.name === 'Dossiers partagés' || m.serviceName === 'Dossiers partagés').map((m) => m.pid)).catch(() => []);
    for (const pid of pids) {
      if (geles.has(pid)) continue;
      process.kill(pid, 'SIGSTOP');
      geles.add(pid);
    }
  };
  let muet = true;
  const veille = (async () => {
    while (muet) {
      await gele();
      await new Promise((done) => setTimeout(done, 20));
    }
  })();
  return {
    geles,
    retour: async () => {
      muet = false;
      await veille;
      for (const pid of geles) {
        try {
          process.kill(pid, 'SIGCONT');
        } catch {
          /* fini */
        }
      }
    },
  };
}

const card = (page: Page) => page.getByTestId('project-folder');
const openSheet = async (page: Page, name: string) => {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, name);
  await ongletProjet(page, 'Fiche projet');
  await expect(card(page)).toBeVisible();
};
/** Durée d'un geste de l'écran, attente du résultat comprise. */
const duree = async (geste: () => Promise<unknown>) => {
  const debut = Date.now();
  await geste();
  return Date.now() - debut;
};

test('serveur muet : le dossier le dit, le reste de l’application répond, elle se ferme et se relance, le dossier revient', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const folder = join(s.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  let { app, page } = await launch(s);
  let muet: ReturnType<typeof serveurMuet> | null = null;
  try {
    await api(page, 'workspace.create', { directory: join(s.workspaces, 'Structure'), name: 'Structure', password: 'essai-coupure', rememberOnStation: true });
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const ecole = await api<{ id: string }>(page, 'projects.create', { name: 'École', methodKey: 'test.documents' });
    await api(page, 'projects.create', { name: 'Piscine', methodKey: 'test.documents' });
    await api(page, 'projectfolder.move', { projectId: ecole.id, folderPath: folder });
    await page.reload();
    await openSheet(page, 'École');
    await expect(card(page)).toContainText('Dossier joignable');

    // Le serveur se tait pendant un contrôle : la page ne se fige pas.
    muet = serveurMuet(app);
    await expect.poll(() => muet!.geles.size).toBeGreaterThan(0);
    await rubrique(page, 'Projets');
    const attend = api(page, 'projectfolder.state', { projectId: ecole.id, retry: true });
    expect(await duree(() => api(page, 'projects.list'))).toBeLessThan(1_000);
    expect(await duree(() => openSheet(page, 'Piscine'))).toBeLessThan(3_000);
    await expect(card(page)).toContainText('Rangé dans l’Espace de travail');
    expect(await attend).toMatchObject({ status: 'unreachable' });

    await openSheet(page, 'École');
    await expect(card(page)).toContainText('ne répond pas');
    await shot(page, 'partage-coupe-dossier-muet');
    expect(muet.geles.size).toBeGreaterThan(0);

    // Fermer et relancer sans attendre le serveur.
    expect(await duree(() => app.close())).toBeLessThan(5_000);
    await muet.retour();
    ({ app, page } = await launch(s));
    await openSheet(page, 'École');
    await expect(card(page)).toContainText('Dossier joignable');
  } finally {
    await muet?.retour();
    await app.close().catch(() => undefined);
  }
});

test('le serveur revient sans relancer l’application', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const folder = join(s.root, 'entreprise', 'École');
  mkdirSync(folder, { recursive: true });
  const { app, page } = await launch(s);
  let muet: ReturnType<typeof serveurMuet> | null = null;
  try {
    await api(page, 'workspace.create', { directory: join(s.workspaces, 'Structure'), name: 'Structure', password: 'essai-coupure', rememberOnStation: true });
    await api(page, 'methods.importDefinition', { definition: noteMethod() });
    const ecole = await api<{ id: string }>(page, 'projects.create', { name: 'École', methodKey: 'test.documents' });
    await api(page, 'projectfolder.move', { projectId: ecole.id, folderPath: folder });
    await page.reload();
    muet = serveurMuet(app);
    // Un contrôle réussi sert encore quelques secondes.
    await expect.poll(async () => (await api<{ status: string }>(page, 'projectfolder.state', { projectId: ecole.id, retry: true })).status, { timeout: 20_000 }).toBe('unreachable');
    await openSheet(page, 'École');
    await expect(card(page)).toContainText('ne répond pas', { timeout: 15_000 });
    await muet.retour();
    // Un serveur muet n'est essayé de nouveau qu'au bout de quelques secondes.
    await expect(async () => {
      await card(page).getByRole('button', { name: 'Réessayer' }).click({ timeout: 1_000 });
      await expect(card(page)).toContainText('Dossier joignable', { timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
  } finally {
    await muet?.retour();
    await app.close().catch(() => undefined);
  }
});
