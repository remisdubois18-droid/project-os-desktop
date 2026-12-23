/**
 * Aide des essais de l'application installée (`choisirRacinesEssaiEmpaquete`, `app.ts`), jouée sur les sources avec la règle du
 * produit entière (`cheminsLibres: false`). Sans ce parcours, un changement de la garde des chemins (SEC-N11, SAP-03) ne se
 * voyait qu'à la recette Windows suivante, par plus de cent parcours refusés (22/12/2026).
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { choisirRacinesEssaiEmpaquete, launch, sandbox } from './app';
import { appelPont } from './helpers/pont';

test('aide des essais installés : fichiers du dossier temporaire lus et écrits après l’accord du produit, à la suite et ensemble', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aide déjà posée par `launch` sur l’application installée');
  const s = sandbox();
  // Comme sur l'application installée : dossier personnel simulé sous le dossier d'essai, qui est donc trop large à autoriser.
  mkdirSync(s.profile, { recursive: true });
  const { app, page } = await launch(s, { cheminsLibres: false, env: { HOME: s.profile, USERPROFILE: s.profile } });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace aide');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace aide'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace aide');
    const projet = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Projet aide', code: 'AIDE', methodKey: 'builtin.simple', fields: {} });
    const fichiers = ['un.txt', 'deux.txt', 'trois.txt'].map((nom) => join(s.root, nom));
    for (const f of fichiers) writeFileSync(f, `contenu de ${f}`);
    const importer = (sourcePath: string) => appelPont<DocumentDetail>(page, 'documents.importFile', { projectId: projet.id, typeKey: 'document', sourcePath, title: basename(sourcePath) });

    // Règle du produit : refusé tant que rien n'est autorisé.
    await expect(importer(fichiers[0]!)).rejects.toThrow('n’a pas été choisi dans une fenêtre du système');

    await choisirRacinesEssaiEmpaquete(app);
    // Trois appels ensemble : chacun est refusé, puis autorisé à son tour.
    const recus = await Promise.all(fichiers.map(importer));
    expect(new Set(recus.map((r) => r.item.id)).size).toBe(3);
    // Écriture hors de l'espace, avec le même accord.
    const planning = join(s.root, 'planning.xml');
    await appelPont(page, 'items.create', { projectId: projet.id, typeKey: 'action', title: 'Commander le matériel', fields: { debut: '2026-12-01', echeance: '2026-12-04' } });
    await appelPont(page, 'documents.exportProjectPlanXml', { projectId: projet.id, viewKey: 'planning', targetPath: planning });
    expect(readFileSync(planning, 'utf8')).toContain('<Project');
  } finally {
    await app.close();
  }
});
