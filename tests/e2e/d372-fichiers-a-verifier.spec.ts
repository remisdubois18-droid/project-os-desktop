/**
 * D-372 (DATA-N01, chantier B4) — parcours réel : une version de document conservée est modifiée d'un octet pendant que
 * l'application est fermée ; à la relance l'espace se rouvre, « Fichiers à vérifier » nomme le document, un fichier qui n'est
 * pas la pièce est refusé, puis « Remplacer depuis une sauvegarde… » remet la pièce et le panneau disparaît.
 */
import { expect, test } from '@playwright/test';
import { appendFileSync, chmodSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { choisirFichier, launch, sandbox, shot } from './app';
import { appelPont } from './helpers/pont';

test('pièce conservée abîmée : espace ouvert, pièce nommée, remplacée depuis une sauvegarde', async () => {
  const s = sandbox();
  const dossier = join(s.workspaces, 'Espace B4');
  let { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace B4');
  await page.getByLabel('Dossier de l’Espace de travail').fill(dossier);
  await page.getByLabel('Votre nom').fill('Camille Essai');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace B4');

  const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Rénovation de la structure', methodKey: 'builtin.phases' });
  const sorties = join(s.root, 'sorties');
  mkdirSync(sorties, { recursive: true });
  const source = join(sorties, 'compte-rendu.txt');
  writeFileSync(source, 'Compte rendu de la réunion de chantier du 12 décembre.');
  await appelPont(page, 'documents.importFile', { projectId: projet.id, typeKey: 'document', sourcePath: source, title: 'Compte rendu de chantier' });
  expect(await appelPont<unknown[]>(page, 'backup.filesToCheck', {})).toEqual([]);
  const archive = join(sorties, 'avant.posbackup');
  await appelPont(page, 'backup.create', { destination: archive, password: 'sauvegarde-essai' });
  await app.close();

  // Un octet ajouté à la version conservée, application fermée (antivirus, outil de synchronisation…).
  const fichiers = (d: string, out: string[] = []): string[] => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) fichiers(p, out);
      else out.push(p);
    }
    return out;
  };
  const piece = fichiers(join(dossier, 'files', 'documents')).find((f) => f.split(/[\\/]/).includes('versions'))!;
  chmodSync(piece, 0o644);
  appendFileSync(piece, 'x');

  ({ app, page } = await launch(s));
  // L'espace se rouvre seul : plus d'accueil, le panneau nomme le document.
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace B4');
  const panneau = page.getByTestId('files-to-check');
  await expect(panneau.getByRole('heading', { name: 'Fichiers à vérifier' })).toBeVisible();
  await expect(panneau).toContainText('« Compte rendu de chantier », version 1');
  await expect(panneau).toContainText('pièce endommagée');
  await shot(page, 'd372-1-fichiers-a-verifier');

  // Un fichier qui n'est pas la pièce : refusé, la pièce reste dans la liste.
  const autre = join(sorties, 'autre.txt');
  writeFileSync(autre, 'Ce n’est pas le compte rendu.');
  await panneau.getByRole('button', { name: 'Remplacer par un fichier : Compte rendu de chantier' }).click();
  const formFichier = panneau.getByRole('form', { name: 'Remplacer par un fichier' });
  await choisirFichier(formFichier, autre, 'open');
  await formFichier.getByRole('button', { name: 'Remplacer la pièce' }).click();
  await expect(formFichier).toContainText('n’est pas la pièce « Compte rendu de chantier »');
  await formFichier.getByRole('button', { name: 'Annuler' }).click();

  // Depuis la sauvegarde faite avant : la pièce revient, le panneau disparaît.
  await panneau.getByRole('button', { name: 'Remplacer depuis une sauvegarde : Compte rendu de chantier' }).click();
  const formSauvegarde = panneau.getByRole('form', { name: 'Remplacer depuis une sauvegarde' });
  await choisirFichier(formSauvegarde, archive, 'open');
  await formSauvegarde.getByLabel('Mot de passe de la sauvegarde').fill('sauvegarde-essai');
  await shot(page, 'd372-2-remplacer-depuis-sauvegarde');
  await formSauvegarde.getByRole('button', { name: 'Remplacer la pièce' }).click();
  await expect(page.getByTestId('files-to-check')).toHaveCount(0);
  expect(await appelPont<unknown[]>(page, 'backup.filesToCheck', {})).toEqual([]);
  await app.close();
});
