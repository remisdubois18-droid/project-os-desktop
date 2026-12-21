/**
 * P8b (UC-03, REV-DE-1) — sauvegarde programmée dans l'application de bureau assemblée : réglage (dossier, rythme, mot de
 * passe au coffre) → « Sauvegarder maintenant » (passage forcé) → fichier chiffré relisible → bandeau « sauvegarde
 * ancienne » quand la dernière réussite date de plus de 7 jours → il disparaît après une nouvelle sauvegarde. Le minuteur
 * lui-même (5 min, premier passage à 2 min) est éprouvé en intégration, horloge injectée : pas d'attente réelle ici.
 * Non qualifié sous Windows (clé USB, OneDrive, antivirus, trousseau du système).
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTestVault, launch, sandbox, type Sandbox } from './app';
import { rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
/** Réglages du poste : `userData` de l'essai sur les sources ; en empaqueté `PROJECT_OS_USER_DATA` est ignoré, c'est le profil simulé (CH-88). */
const reglagesDuPoste = (p: Sandbox): string => (process.env.PROJECT_OS_E2E_EXECUTABLE ? join(p.profile, 'AppData', 'Roaming', 'Project OS') : p.userData);
const PW = 'mot-de-passe-programme-e2e';
const nav = (page: Page, name: string) => rubrique(page, name);

test('réglage → passage forcé → fichier chiffré → bandeau après 7 jours → bandeau levé', async () => {
  const poste = sandbox();
  const cle = join(poste.root, 'cle-usb');
  mkdirSync(cle, { recursive: true });
  const { app, page } = await launch(poste, { noKeyring: true });
  try {
    await page.getByLabel('Nom de l’espace').fill('Espace programmé');
    await page.getByLabel('Dossier de l’espace').fill(join(poste.workspaces, 'Espace programmé'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace programmé');
    await ensureTestVault(page);

    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    const card = page.getByTestId('backup-schedule');
    await expect(card).toContainText('Aucune sauvegarde programmée sur ce PC');
    // Rythme par défaut proposé : vendredi 12:00.
    await expect(card.getByLabel('Jour de la semaine')).toHaveValue('5');
    await expect(card.getByLabel('Heure de la sauvegarde')).toHaveValue('12:00');

    // Dossier absent : l'enregistrement est refusé avec une explication.
    await card.getByLabel('Dossier des sauvegardes').fill(join(poste.root, 'absent'));
    await card.getByLabel('Mot de passe de la programmation', { exact: true }).fill(PW);
    await card.getByLabel('Confirmer le mot de passe de la programmation').fill(PW);
    await card.getByRole('button', { name: 'Enregistrer la programmation' }).click();
    await expect(card.getByRole('alert')).toContainText('n’existe pas');

    await card.getByLabel('Dossier des sauvegardes').fill(cle);
    await card.getByRole('button', { name: 'Enregistrer la programmation' }).click();
    const state = card.getByTestId('backup-schedule-state');
    await expect(state).toContainText('chaque vendredi à 12:00');
    // Nouveau réglage : « garder les 10 dernières » proposé (décision du propriétaire du 21/12/2026, audit FSE-02 b).
    await expect(state).toContainText('les 10 dernières sont gardées');
    await expect(state.getByTestId('backup-schedule-last')).toHaveText('aucune pour le moment');
    // Le mot de passe n'est ni dans le réglage du poste ni dans le dossier choisi.
    const reglage = readFileSync(join(reglagesDuPoste(poste), 'backup', 'programmation.json'), 'utf8');
    expect(reglage).not.toContain(PW);
    // Valeur décodée, jamais le texte brut : sous Windows, JSON.stringify double chaque barre oblique inverse du chemin.
    const lu = JSON.parse(reglage) as { workspaces: Record<string, { destination: string }> };
    expect(Object.values(lu.workspaces).map((e) => e.destination)).toContain(cle);

    // Passage forcé : un fichier chiffré apparaît, l'état le dit.
    await card.getByRole('button', { name: 'Sauvegarder maintenant' }).click();
    await expect(state.getByTestId('backup-schedule-last')).toContainText('(programmée).posbackup');
    const ecrits = readdirSync(cle).filter((n) => n.endsWith('.posbackup'));
    expect(ecrits).toHaveLength(1);
    const brut = readFileSync(join(cle, ecrits[0]!));
    expect(JSON.parse(brut.subarray(0, brut.indexOf(0x0a)).toString('utf8'))).toMatchObject({ format: 'project-os/encrypted', kind: 'posbackup' });
    expect(brut.includes(PW)).toBe(false);
    await expect(card.getByTestId('backup-schedule-error')).toHaveCount(0);

    // Pas de bandeau : la dernière réussite est du jour.
    await nav(page, 'Projets');
    await expect(page.getByTestId('backup-fresh-banner')).toHaveCount(0);

    // La dernière réussite « date » de 10 jours (le réglage du poste est lu à chaque appel) : le bandeau s'affiche.
    const fichier = join(reglagesDuPoste(poste), 'backup', 'programmation.json');
    const data = JSON.parse(readFileSync(fichier, 'utf8')) as { workspaces: Record<string, { lastSuccessAt: string; configuredAt: string }> };
    const vieux = new Date(Date.now() - 10 * 86_400_000).toISOString();
    for (const e of Object.values(data.workspaces)) {
      e.lastSuccessAt = vieux;
      e.configuredAt = vieux;
    }
    writeFileSync(fichier, JSON.stringify(data));
    await page.reload();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace programmé');
    await nav(page, 'Projets');
    const bandeau = page.getByTestId('backup-fresh-banner');
    await expect(bandeau).toContainText('Sauvegarde ancienne');
    await expect(bandeau).toContainText('10 jours');

    // Messages de rotation (D-30) : « garder 2 » + une entrée gelée (date reculée) → le nombre exact à l'écran, rien d'effacé.
    const etat = JSON.parse(readFileSync(fichier, 'utf8')) as { workspaces: Record<string, { keep: number | null; files: Array<{ createdAt: string }> }> };
    for (const e of Object.values(etat.workspaces)) {
      e.keep = 2;
      e.files[0]!.createdAt = new Date(Date.now() + 30 * 86_400_000).toISOString();
    }
    writeFileSync(fichier, JSON.stringify(etat));
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    await expect(page.getByTestId('backup-schedule-frozen')).toContainText('1 ancienne sauvegarde ne sera pas effacée automatiquement');
    await expect(page.getByTestId('backup-schedule-list-full')).toHaveCount(0);
    for (const e of Object.values(etat.workspaces)) e.keep = null;
    writeFileSync(fichier, JSON.stringify(etat));

    // Nouvelle sauvegarde forcée : le bandeau disparaît.
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    await page.getByTestId('backup-schedule').getByRole('button', { name: 'Sauvegarder maintenant' }).click();
    await expect(page.getByTestId('backup-schedule-state').getByTestId('backup-schedule-last')).not.toHaveText(/aucune/);
    await expect.poll(() => readdirSync(cle).filter((n) => n.endsWith('.posbackup')).length).toBe(2);
    await nav(page, 'Projets');
    await expect(page.getByTestId('backup-fresh-banner')).toHaveCount(0);
    expect(existsSync(cle)).toBe(true);
  } finally {
    await app.close();
  }
});
