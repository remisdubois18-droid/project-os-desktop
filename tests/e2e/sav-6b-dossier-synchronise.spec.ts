/**
 * SAV-6b (UC-02, UC-03, REV-DE-3 e ; chantier SAV-FINALISATION, tranche T-B) — application de bureau assemblée : un dossier
 * d'espace choisi sous `~/Dropbox` d'un profil simulé (`HOME` du bac à sable) est signalé, à l'accueil comme à la
 * restauration, avec le bouton « Utiliser <dossier du PC> » qui remplace le dossier ; aucun avertissement hors d'un dossier
 * synchronisé ; jamais un refus (l'espace se crée ou se restaure là où la personne l'a choisi). En équipe, un Observateur
 * appelle la vérification sans qu'aucun refus soit inscrit au Journal.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { ensureTestVault, launch, sandbox, sansCodeSurCePoste, type Sandbox } from './app';

const PW = 'mot-de-passe-sav-6b-e2e';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as unknown;
    },
    { method, params },
  ) as Promise<T>;
}

/**
 * Lancement avec le profil simulé du bac à sable comme dossier personnel (`HOME`, `USERPROFILE`) : variables du système lues
 * par `os.homedir()`, jamais une variable propre aux essais. Le harnais commun ne les renvoie qu'en empaqueté (CH-88) ; elles
 * sont posées ici le temps du lancement seulement (l'environnement de l'application est copié à l'appel).
 */
async function lancerAvecProfil(s: Sandbox, opts: Parameters<typeof launch>[1] = {}) {
  mkdirSync(join(s.profile, 'Dropbox'), { recursive: true });
  const avant = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  process.env.HOME = s.profile;
  process.env.USERPROFILE = s.profile;
  try {
    return await launch(s, opts);
  } finally {
    for (const [k, v] of Object.entries(avant)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

const avis = (page: Page | Locator) => page.getByTestId('synced-folder-notice');

test('accueil : dossier sous ~/Dropbox signalé, « Utiliser <dossier du PC> » le remplace ; rien hors d’un dossier synchronisé', async () => {
  const poste = sandbox();
  const { app, page } = await lancerAvecProfil(poste);
  try {
    const dossier = page.getByLabel('Dossier de l’espace');
    await page.getByLabel('Nom de l’espace').fill('Mon espace');
    // Dossier proposé par défaut (dossier des espaces du bac à sable) : aucun avis.
    await expect(dossier).toHaveValue(join(poste.workspaces, 'Mon espace'));
    await page.waitForTimeout(800);
    await expect(avis(page)).toHaveCount(0);

    await dossier.fill(join(poste.profile, 'Dropbox', 'Projets', 'Mon espace'));
    await expect(avis(page)).toBeVisible();
    await expect(avis(page)).toContainText('synchronisé par Dropbox');
    const local = join(poste.profile, 'Project OS', 'Mon espace');
    await avis(page).getByRole('button', { name: `Utiliser ${local}` }).click();
    await expect(dossier).toHaveValue(local);
    await expect(avis(page)).toHaveCount(0);

    // Jamais un refus : le dossier synchronisé reste permis (choix de la personne).
    await dossier.fill(join(poste.profile, 'Dropbox', 'Espace gardé'));
    await expect(avis(page)).toBeVisible();
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon espace');
  } finally {
    await app.close();
  }
});

test('restauration : dossier sous ~/Dropbox signalé, « Utiliser <dossier du PC> » le remplace, la restauration s’y fait', async () => {
  test.setTimeout(120_000);
  const source = sandbox();
  const archive = join(source.root, 'espace-dsi.posbackup');
  {
    const { app, page } = await launch(source);
    try {
      await page.getByLabel('Nom de l’espace').fill('Espace DSI');
      await page.getByLabel('Dossier de l’espace').fill(join(source.workspaces, 'Espace DSI'));
      await page.getByLabel('Votre nom').fill('Camille Test');
      await page.getByRole('button', { name: 'Créer l’espace' }).click();
      await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace DSI');
      await api(page, 'backup.create', { destination: archive, password: PW });
    } finally {
      await app.close();
    }
  }

  const poste = sandbox();
  const { app, page } = await lancerAvecProfil(poste);
  try {
    await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
    const restore = page.getByRole('dialog', { name: 'Restaurer une sauvegarde' });
    await restore.getByLabel('Fichier de sauvegarde').fill(archive);
    await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await restore.getByLabel('Mot de passe de la sauvegarde').fill(PW);
    await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
    await expect(restore.getByText('Sauvegarde valide.')).toBeVisible();
    const dossier = restore.getByLabel('Dossier du nouvel espace');
    await expect(dossier).toHaveValue(join(poste.workspaces, 'Espace DSI (restauré)'));
    await page.waitForTimeout(800);
    await expect(avis(restore)).toHaveCount(0);

    await dossier.fill(join(poste.profile, 'Dropbox', 'Espace DSI (restauré)'));
    await expect(avis(restore)).toBeVisible();
    await expect(avis(restore)).toContainText('synchronisé par Dropbox');
    const local = join(poste.profile, 'Project OS', 'Espace DSI (restauré)');
    await avis(restore).getByRole('button', { name: `Utiliser ${local}` }).click();
    await expect(dossier).toHaveValue(local);
    await expect(avis(restore)).toHaveCount(0);

    await restore.getByRole('button', { name: 'Restaurer', exact: true }).click();
    const fait = page.getByRole('dialog', { name: 'Espace restauré' });
    await expect(fait).toContainText(local);
  } finally {
    await app.close();
  }
});

test('Observateur : la vérification du dossier répond, aucun refus inscrit au Journal', async () => {
  test.setTimeout(120_000);
  const poste = sandbox();
  const { app, page } = await lancerAvecProfil(poste, { noKeyring: true });
  try {
    await page.getByLabel('Nom de l’espace').fill('Equipe observée');
    await page.getByLabel('Dossier de l’espace').fill(join(poste.workspaces, 'Equipe observée'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Equipe observée');
    await ensureTestVault(page);
    const owner = (await api<{ currentAccount: { id: string } }>(page, 'access.enableTeam', { confirm: true })).currentAccount;
    await sansCodeSurCePoste(page);
    const eve = await api<{ id: string }>(page, 'access.createAccount', { name: 'Ève' });
    const role = await api<{ id: string }>(page, 'access.createRole', { name: 'Observateur', fromPreset: 'observateur' });
    await api(page, 'access.assign', { accountId: eve.id, roleId: role.id, scope: { kind: 'workspace' } });
    const seq0 = (await api<{ seq: number }[]>(page, 'history.list', { limit: 1 }))[0]?.seq ?? 0;

    await api(page, 'access.selectAccount', { accountId: eve.id });
    await expect(page.getByTestId('current-account')).toContainText('Ève');
    const r = await api<{ synced: { service: string } | null; alternative: string | null }>(page, 'backup.checkDirectory', { path: join(poste.profile, 'Dropbox', 'X') });
    expect(r).toEqual({ synced: { service: 'Dropbox', root: join(poste.profile, 'Dropbox') }, alternative: join(poste.profile, 'Project OS', 'X') });

    await api(page, 'access.selectAccount', { accountId: owner.id });
    const news = (await api<{ seq: number; action: string; data: { capability?: string } }[]>(page, 'history.list', { limit: 200 })).filter((e) => e.seq > seq0);
    expect(news.filter((e) => e.action === 'access.denied')).toEqual([]);
  } finally {
    await app.close();
  }
});
