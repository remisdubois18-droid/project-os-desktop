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
import { defaultWorkspacesDir, launch, sandbox, type Sandbox } from './app';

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
    const dossier = page.getByLabel('Dossier de l’Espace de travail');
    await page.getByLabel('Nom de l’Espace de travail').fill('Mon Espace de travail');
    // Dossier proposé par défaut (dossier des espaces du bac à sable) : aucun avis.
    await expect(dossier).toHaveValue(join(defaultWorkspacesDir(poste), 'Mon Espace de travail'));
    await page.waitForTimeout(800); // attente voulue : vérification négative : aucun avis pour ce dossier
    await expect(avis(page)).toHaveCount(0);

    await dossier.fill(join(poste.profile, 'Dropbox', 'Projets', 'Mon Espace de travail'));
    await expect(avis(page)).toBeVisible();
    await expect(avis(page)).toContainText('synchronisé par Dropbox');
    const local = join(poste.profile, 'Project OS', 'Mon Espace de travail');
    await avis(page).getByRole('button', { name: `Utiliser ${local}` }).click();
    await expect(dossier).toHaveValue(local);
    await expect(avis(page)).toHaveCount(0);

    // Jamais un refus : le dossier synchronisé reste permis (choix de la personne), après une confirmation explicite (FSE-07,
    // audit du 21/12/2026) : « Créer l'espace » sans la case la demande, sans rien créer.
    await dossier.fill(join(poste.profile, 'Dropbox', 'Espace de travail gardé'));
    await expect(avis(page)).toBeVisible();
    const garder = page.getByLabel(/Je garde ce dossier quand même/);
    await expect(garder).not.toBeChecked();
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    const refus = page.getByText('Ce dossier est synchronisé : choisissez un dossier du PC, ou cochez la case pour le garder quand même.');
    await expect(refus).toBeVisible();
    await expect(garder).toBeFocused();
    await expect(page.locator('.sidebar-ws-name')).toHaveCount(0);
    // Autre dossier synchronisé collé puis Entrée aussitôt, avant la vérification différée de l'avis : la création la fait
    // elle-même et redemande la case (revue du chantier, FSE-07).
    await garder.check();
    await dossier.fill(join(poste.profile, 'Dropbox', 'Autre Espace de travail'));
    await expect(refus).toHaveCount(0);
    await dossier.press('Enter');
    await expect(refus).toBeVisible();
    await expect(page.locator('.sidebar-ws-name')).toHaveCount(0);
    await expect(garder).not.toBeChecked();
    await dossier.fill(join(poste.profile, 'Dropbox', 'Espace de travail gardé'));
    await expect(avis(page)).toBeVisible();
    await garder.check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Mon Espace de travail');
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
      await page.getByLabel('Nom de l’Espace de travail').fill('Espace DSI');
      await page.getByLabel('Dossier de l’Espace de travail').fill(join(source.workspaces, 'Espace DSI'));
      await page.getByLabel('Votre nom').fill('Camille Test');
      await page.locator('#ws-password').fill('essai-chiffrement');
      await page.locator('#ws-password2').fill('essai-chiffrement');
      await page.locator('#ws-remember').check();
      await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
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
    const dossier = restore.getByLabel('Dossier du nouvel Espace de travail');
    await expect(dossier).toHaveValue(join(defaultWorkspacesDir(poste), 'Espace DSI (restauré)'));
    await page.waitForTimeout(800); // attente voulue : vérification négative : aucun avis pour ce dossier
    await expect(avis(restore)).toHaveCount(0);

    await dossier.fill(join(poste.profile, 'Dropbox', 'Espace DSI (restauré)'));
    await expect(avis(restore)).toBeVisible();
    await expect(avis(restore)).toContainText('synchronisé par Dropbox');
    const local = join(poste.profile, 'Project OS', 'Espace DSI (restauré)');
    await avis(restore).getByRole('button', { name: `Utiliser ${local}` }).click();
    await expect(dossier).toHaveValue(local);
    await expect(avis(restore)).toHaveCount(0);

    await restore.getByRole('button', { name: 'Restaurer', exact: true }).click();
    const fait = page.getByRole('dialog', { name: 'Espace de travail restauré' });
    await expect(fait).toContainText(local);
  } finally {
    await app.close();
  }
});
