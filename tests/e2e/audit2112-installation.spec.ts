/**
 * Audit du 21/12/2026, chantier « Installation » — application de bureau assemblée :
 * - RCD-09 / FSE-11 : un espace mis à jour à l'ouverture (migration livrée retirée, comme `opening-progress.spec.ts`)
 *   garde ses 3 sauvegardes de sécurité les plus récentes ; « Supprimer… » en retire une après confirmation ;
 * - FSE-02 : une échéance de la sauvegarde programmée manquée (réglage du poste daté en arrière) est dite en tête de
 *   l'écran avec l'âge de la dernière sauvegarde ; « Sauvegarder maintenant » la rattrape et un message le confirme.
 */
import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTestVault, launch, reglagesDuPoste, remplacerReglage, sandbox } from './app';
import { openWorkspaceDbWithPassword } from '../helpers/backend';
import { rubrique } from './helpers/espaces';
import { autresGestes } from './helpers/autres-gestes';

const MIGRATION = 'resources.0002_capacities';
const PW_ESPACE = 'essai-chiffrement';

async function creerEspace(page: import('@playwright/test').Page, nom: string, dir: string) {
  await page.getByLabel('Nom de l’Espace de travail').fill(nom);
  await page.getByLabel('Dossier de l’Espace de travail').fill(dir);
  await page.locator('#ws-password').fill(PW_ESPACE);
  await page.locator('#ws-password2').fill(PW_ESPACE);
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
  await ensureTestVault(page);
}

test('RCD-09 : après une mise à jour, 3 sauvegardes de sécurité gardées ; « Supprimer… » en retire une', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const dir = join(s.workspaces, 'Espace mis à jour');
  let { app, page } = await launch(s);
  await creerEspace(page, 'Espace mis à jour', dir);
  const appVault = await page.evaluate(async () => {
    const r = await (globalThis as unknown as { projectOs: import('../../src/core/contracts/bridge').ProjectOsBridge }).projectOs.invoke('vault.status', undefined);
    if (!r.ok) throw new Error(r.error.message);
    return (r.data as { status: string }).status === 'app-vault-unlocked';
  });
  await app.close();

  // Espace « d'une version antérieure » : une migration livrée retirée ; trois copies d'avant mises à jour plus anciennes.
  const db = openWorkspaceDbWithPassword(dir, PW_ESPACE);
  db.exec(`DROP TABLE resources_capacities; DELETE FROM _migrations WHERE id = '${MIGRATION}'; UPDATE _migrations SET app_version = '0.9.0';`);
  db.close();
  const auto = join(dir, 'files', 'backup', 'auto');
  mkdirSync(auto, { recursive: true });
  const anciennes = ['2026-01-01', '2026-02-01', '2026-03-01'].map((jour) => `avant-migration-${jour}T08-00-00-000Z.posbackup`);
  for (const nom of anciennes) writeFileSync(join(auto, nom), 'ancienne copie');

  ({ app, page } = await launch(s));
  try {
    if (appVault) {
      await expect(page.getByRole('alert')).toContainText('coffre');
      await ensureTestVault(page);
      await page.locator('.recent-open', { hasText: 'Espace mis à jour' }).click();
    }
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace mis à jour', { timeout: 120_000 });
    // La plus ancienne copie est effacée ; la nouvelle et les deux plus récentes restent.
    await expect.poll(() => readdirSync(auto).length).toBe(3);
    expect(existsSync(join(auto, anciennes[0]!))).toBe(false);
    expect(existsSync(join(auto, anciennes[1]!))).toBe(true);
    expect(existsSync(join(auto, anciennes[2]!))).toBe(true);

    // D-619 : la mise à jour est dite, « Voir les sauvegardes » mène à la carte dépliée, « Fermer » vaut pour de bon.
    const avis = page.getByTestId('backup-update-notice');
    await expect(avis).toContainText('Une copie de l’état d’avant, faite le');
    await avis.getByRole('button', { name: 'Voir les sauvegardes' }).click();
    const carte = page.locator('.backup-autos');
    await expect(carte).toBeFocused();
    await avis.getByRole('button', { name: 'Fermer' }).click();
    await expect(avis).toHaveCount(0);
    await expect(carte).toContainText('Les 3 plus récentes sont gardées');
    await expect(carte.getByTestId('backup-autos-local')).toContainText('ne remplacent pas une sauvegarde gardée hors du PC');
    await expect(carte.locator('tbody tr')).toHaveCount(3, { timeout: 60_000 });
    await expect(carte.locator('tbody tr').filter({ hasText: MIGRATION })).toHaveCount(1);

    // « Supprimer… » sur une copie illisible (simulée) : confirmation, puis effacée du disque et de la liste.
    await carte.locator('tbody tr').filter({ hasText: 'Illisible' }).first().getByRole('button', { name: /^Supprimer la sauvegarde automatique/ }).click();
    const fenetre = page.getByRole('dialog', { name: 'Supprimer cette sauvegarde de sécurité ?' });
    await expect(fenetre).toContainText('sans corbeille');
    await fenetre.getByRole('button', { name: 'Annuler' }).click();
    expect(readdirSync(auto)).toHaveLength(3);
    await carte.locator('tbody tr').filter({ hasText: 'Illisible' }).first().getByRole('button', { name: /^Supprimer la sauvegarde automatique/ }).click();
    await page.getByRole('dialog', { name: 'Supprimer cette sauvegarde de sécurité ?' }).getByRole('button', { name: 'Supprimer définitivement' }).click();
    await expect(page.getByText('Sauvegarde de sécurité supprimée')).toBeVisible();
    await expect(carte.locator('tbody tr')).toHaveCount(2, { timeout: 60_000 });
    expect(readdirSync(auto)).toHaveLength(2);
    // La copie de la mise à jour, vraie, est toujours là.
    await expect(carte.locator('tbody tr').filter({ hasText: MIGRATION })).toHaveCount(1);
  } finally {
    await app.close();
    rmSync(s.root, { recursive: true, force: true });
  }
});

/** Sauvegarde programmée dont l'échéance du jour est manquée : réglage du poste daté de 3 jours, rythme quotidien deux heures avant maintenant. */
async function mettreEnRetard(page: import('@playwright/test').Page, s: import('./app').Sandbox, nom: string) {
  const fichier = join(reglagesDuPoste(s), 'backup', 'programmation.json');
  const data = JSON.parse(readFileSync(fichier, 'utf8')) as { workspaces: Record<string, { rhythm: unknown; configuredAt: string; lastSuccessAt: string | null }> };
  const ilYa3Jours = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const avant = new Date(Date.now() - 2 * 3_600_000);
  const heure = `${String(avant.getHours()).padStart(2, '0')}:${String(avant.getMinutes()).padStart(2, '0')}`;
  for (const e of Object.values(data.workspaces)) {
    e.rhythm = { kind: 'daily', time: heure };
    e.configuredAt = ilYa3Jours;
    e.lastSuccessAt = ilYa3Jours;
  }
  remplacerReglage(fichier, data);
  await page.reload();
  await page.waitForLoadState('domcontentloaded');
  await expect(page.locator('.sidebar-ws-name')).toHaveText(nom);
}

async function programmer(carte: import('@playwright/test').Locator, dossier: string) {
  await carte.getByLabel('Dossier des sauvegardes').fill(dossier);
  await carte.getByLabel('Mot de passe de la programmation', { exact: true }).fill('mot-de-passe-retard-e2e');
  await carte.getByLabel('Confirmer le mot de passe de la programmation').fill('mot-de-passe-retard-e2e');
  await carte.getByRole('button', { name: 'Enregistrer la programmation' }).click();
}

test('FSE-02 : sauvegarde programmée en retard dite en tête, puis rattrapée avec un message', async () => {
  const s = sandbox();
  const cle = join(s.root, 'cle-usb');
  mkdirSync(cle, { recursive: true });
  const { app, page } = await launch(s, { noKeyring: true });
  try {
    await creerEspace(page, 'Espace en retard', join(s.workspaces, 'Espace en retard'));
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    const carte = page.getByTestId('backup-schedule');
    // Nouveau réglage : « garder les 10 dernières » proposé, la règle dite en clair (décision du propriétaire du 21/12/2026).
    await expect(carte.getByLabel('Nombre de sauvegardes programmées à garder')).toHaveValue('10');
    await expect(carte.getByRole('radio', { name: /Garder seulement les/ })).toBeChecked();
    await expect(carte.getByTestId('backup-schedule-keep-rule')).toContainText('Dès que 10 sauvegardes sont dans le dossier, la plus ancienne est effacée à chaque nouvelle sauvegarde.');
    await programmer(carte, cle);
    await expect(carte.getByTestId('backup-schedule-state')).toContainText('chaque vendredi à 12:00');
    await expect(carte.getByTestId('backup-schedule-state')).toContainText('les 10 dernières sont gardées');

    await mettreEnRetard(page, s, 'Espace en retard');
    await rubrique(page, 'Projets');
    const bandeau = page.getByTestId('backup-missed-banner');
    await expect(bandeau).toContainText('Sauvegarde programmée en retard.');
    await expect(bandeau).toContainText('Elle est faite d’elle-même dans les minutes qui suivent');
    await expect(bandeau.getByTestId('backup-missed-age')).toContainText('Dernière sauvegarde réussie il y a 3 jours');
    // Dernière réussite de 3 jours : pas de bandeau « Sauvegarde ancienne » (seuil de 7 jours, D-251).
    await expect(page.getByTestId('backup-fresh-banner')).toHaveCount(0);

    // Rattrapage à la main : le bandeau disparaît, un message confirme.
    await bandeau.getByRole('button', { name: 'Voir la sauvegarde programmée' }).click();
    const carte2 = page.getByTestId('backup-schedule');
    await expect(carte2.getByTestId('backup-schedule-last')).toContainText('il y a 3 jours');
    await carte2.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
    await expect(carte2.getByTestId('backup-schedule-last')).toContainText('il y a moins d’un jour');
    await expect(page.getByText('Sauvegarde en retard rattrapée : la copie a été écrite et vérifiée.')).toBeVisible();
    await expect(page.getByTestId('backup-missed-banner')).toHaveCount(0);
    expect(readdirSync(cle).filter((n) => n.endsWith('.posbackup'))).toHaveLength(1);
  } finally {
    await app.close();
    rmSync(s.root, { recursive: true, force: true });
  }
});

/**
 * Tape « 5 » à l'instant même où les champs s'ouvrent. Playwright n'y arrive qu'une fois sur vingt, sur une machine lente : le réglage
 * enregistré, arrivé juste après, remettait alors « 10 » (passages Windows 51293589378 et 51325032507).
 */
const CINQ_DES_L_OUVERTURE = `(() => {
  const guet = new MutationObserver(() => {
    const champs = document.querySelector('.backup-schedule-form');
    if (!champs || champs.disabled) return;
    guet.disconnect();
    const nombre = champs.querySelector('.backup-keep-n');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(nombre, '5');
    nombre.dispatchEvent(new Event('input', { bubbles: true }));
    document.body.dataset.cinqTape = 'oui';
  });
  guet.observe(document.body, { childList: true, subtree: true, attributes: true });
})()`;

test('V-04 : enregistrer un autre réglage pendant un retard fait la sauvegarde manquée', async () => {
  const s = sandbox();
  const cle = join(s.root, 'cle-usb');
  mkdirSync(cle, { recursive: true });
  const { app, page } = await launch(s, { noKeyring: true });
  try {
    await creerEspace(page, 'Espace réglé en retard', join(s.workspaces, 'Espace réglé en retard'));
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    const carte = page.getByTestId('backup-schedule');
    await programmer(carte, cle);
    await expect(carte.getByTestId('backup-schedule-state')).toContainText('chaque vendredi à 12:00');
    await mettreEnRetard(page, s, 'Espace réglé en retard');
    await expect(page.getByTestId('backup-missed-banner')).toBeVisible();
    await rubrique(page, 'Projets');
    await page.evaluate(CINQ_DES_L_OUVERTURE);
    await page.getByTestId('backup-missed-banner').getByRole('button', { name: 'Voir la sauvegarde programmée' }).click();
    expect(readdirSync(cle)).toEqual([]);

    await expect(page.locator('body')).toHaveAttribute('data-cinq-tape', 'oui');
    await expect(carte.getByLabel('Nombre de sauvegardes programmées à garder')).toHaveValue('5');
    await carte.getByRole('button', { name: 'Enregistrer la programmation' }).click();
    await expect(carte.getByTestId('backup-schedule-last')).toContainText('il y a moins d’un jour');
    await expect(carte.getByTestId('backup-schedule-state')).toContainText('les 5 dernières sont gardées');
    await expect(page.getByTestId('backup-missed-banner')).toHaveCount(0);
    expect(readdirSync(cle).filter((n) => n.endsWith('.posbackup'))).toHaveLength(1);
  } finally {
    await app.close();
    rmSync(s.root, { recursive: true, force: true });
  }
});
