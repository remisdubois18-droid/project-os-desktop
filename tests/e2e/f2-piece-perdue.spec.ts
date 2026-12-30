/**
 * F2 (audit du 17/12/2026, DATA-R01) — parcours réel : une version de document disparaît sans aucune copie ; la sauvegarde
 * se fait, se dit incomplète et nomme la pièce (D-1032) ; « Je n’ai aucune copie… » puis « Déclarer la pièce perdue » (deux gestes) :
 * la suivante ne la réclame plus.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ensureTestVault, launch, sandbox, shot } from './app';
import { autresGestes } from './helpers/autres-gestes';
import { rubrique } from './helpers/espaces';
import { seulContenuGarde } from './helpers/magasin';
import { appelPont } from './helpers/pont';

test('pièce perdue sans copie : déclarée perdue en deux gestes, la sauvegarde du reste passe', async () => {
  const s = sandbox();
  const dossier = join(s.workspaces, 'Espace F2');
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace F2');
  await page.getByLabel('Dossier de l’Espace de travail').fill(dossier);
  await page.getByLabel('Votre nom').fill('Camille Essai');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace F2');

  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Rénovation du siège', methodKey: 'builtin.phases' });
  const sorties = join(s.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  const source = join(sorties, 'compte-rendu.txt');
  writeFileSync(source, 'Compte rendu de la réunion de chantier du 12 décembre.');
  await appelPont(page, 'documents.importFile', { projectId: projet.id, typeKey: 'document', sourcePath: source, title: 'Compte rendu de chantier' });
  await app.close();

  // La version conservée disparaît (nettoyage du dossier, antivirus) : aucune sauvegarde n'a jamais été faite.
  rmSync(seulContenuGarde(dossier));

  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace F2');
  const archive = join(sorties, 'reste.posbackup');
  const incomplete = await appelPont<{ leftOut?: string[] }>(page, 'backup.create', { destination: join(sorties, 'incomplete.posbackup'), password: 'sauvegarde-essai' });
  expect(incomplete.leftOut).toHaveLength(1);
  expect(incomplete.leftOut![0]).toContain('« Compte rendu de chantier »');
  // Programmée : l'écran « Sauvegarde et restauration » le dit.
  const programmees = join(s.root, 'programmees');
  mkdirSync(programmees);
  await ensureTestVault(page);
  await appelPont(page, 'backup.scheduleSet', { destination: programmees, rhythm: { kind: 'daily', time: '12:00' }, keep: 2, password: 'sauvegarde-essai' });
  await appelPont(page, 'backup.scheduleRunNow', undefined);
  await rubrique(page, 'Sauvegarde et restauration');
  await autresGestes(page);
  const manque = page.getByTestId('backup-schedule-state').getByTestId('backup-left-out');
  await expect(manque).toContainText('La dernière sauvegarde programmée est incomplète.');
  await expect(manque).toContainText('« Compte rendu de chantier »');
  await shot(page, 'd1032-sauvegarde-incomplete');

  const panneau = page.getByTestId('files-to-check');
  await expect(panneau).toContainText('pièce absente');
  await panneau.getByRole('button', { name: 'Je n’ai aucune copie : Compte rendu de chantier' }).click();
  const choix = panneau.getByRole('group', { name: 'Je n’ai aucune copie de cette pièce' });
  await expect(choix).toContainText('Rien n’est effacé');
  await shot(page, 'f2-1-aucune-copie');
  await choix.getByRole('button', { name: 'Déclarer la pièce perdue et sauvegarder le reste' }).click();
  await expect(page.getByTestId('files-to-check')).toHaveCount(0);
  await expect(page.getByText('Pièce déclarée perdue : Compte rendu de chantier')).toBeVisible();
  await expect(manque).toHaveCount(0);

  expect((await appelPont<{ leftOut?: string[] }>(page, 'backup.create', { destination: archive, password: 'sauvegarde-essai' })).leftOut).toBeUndefined();
  expect(statSync(archive).size).toBeGreaterThan(0);
  await app.close();
});
