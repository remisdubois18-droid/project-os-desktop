/**
 * F2 (audit du 17/12/2026, DATA-R01) — parcours réel : une version de document disparaît sans aucune copie ; la sauvegarde
 * est refusée avec un message qui nomme la pièce et « Fichiers à vérifier » ; « Je n’ai aucune copie… » puis « Déclarer la
 * pièce perdue » (deux gestes) rendent la sauvegarde de tout le reste possible, inscrite au Journal.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, sandbox, shot } from './app';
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

  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Rénovation de la structure', methodKey: 'builtin.phases' });
  const sorties = join(s.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  const source = join(sorties, 'compte-rendu.txt');
  writeFileSync(source, 'Compte rendu de la réunion de chantier du 12 décembre.');
  await appelPont(page, 'documents.importFile', { projectId: projet.id, typeKey: 'document', sourcePath: source, title: 'Compte rendu de chantier' });
  await app.close();

  // La version conservée disparaît (nettoyage du dossier, antivirus) : aucune sauvegarde n'a jamais été faite.
  const fichiers = (d: string, out: string[] = []): string[] => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) fichiers(p, out);
      else out.push(p);
    }
    return out;
  };
  rmSync(fichiers(join(dossier, 'files', 'documents')).find((f) => f.split(/[\\/]/).includes('versions'))!);

  ({ app, page } = await launch(s));
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace F2');
  const archive = join(sorties, 'reste.posbackup');
  const refus = await appelPont(page, 'backup.create', { destination: archive, password: 'sauvegarde-essai' }).then(
    () => ({ ok: true, message: '' }),
    (e: Error) => ({ ok: false, message: e.message }),
  );
  expect(refus.ok).toBe(false);
  expect(refus.message).toContain('« Compte rendu de chantier »');
  expect(refus.message).toContain('« Fichiers à vérifier »');

  const panneau = page.getByTestId('files-to-check');
  await expect(panneau).toContainText('pièce absente');
  await panneau.getByRole('button', { name: 'Je n’ai aucune copie : Compte rendu de chantier' }).click();
  const choix = panneau.getByRole('group', { name: 'Je n’ai aucune copie de cette pièce' });
  await expect(choix).toContainText('Rien n’est effacé');
  await shot(page, 'f2-1-aucune-copie');
  await choix.getByRole('button', { name: 'Déclarer la pièce perdue' }).click();
  await expect(page.getByTestId('files-to-check')).toHaveCount(0);
  await expect(page.getByText('Pièce déclarée perdue : Compte rendu de chantier')).toBeVisible();

  await appelPont(page, 'backup.create', { destination: archive, password: 'sauvegarde-essai' });
  expect(statSync(archive).size).toBeGreaterThan(0);
  await app.close();
});
