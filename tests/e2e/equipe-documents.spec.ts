/**
 * D-538 : ce que la personne lit quand deux versions d'un document ont été écrites en même temps, et quand un fichier n'est pas encore arrivé.
 * L'équipe est simulée (`helpers/equipe.ts`) ; l'échange réel est prouvé par `equipe-versions.test.ts` et `equipe-fichiers.test.ts`.
 */
import { expect, test } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DocumentDetail } from '../../src/core/contracts/api/documents';
import { launch, sandbox, shot } from './app';
import { dernierAppel, installerEquipe, repondre } from './helpers/equipe';
import { ouvrirProjet } from './helpers/espaces';
import { ongletProjet } from './helpers/onglets-projet';
import { appelPont } from './helpers/pont';
import { phrasesARevoir } from './helpers/phrases';

test('deux versions faites en même temps : l’écran le dit, et « Garder » règle la question', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(8_000);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Bureau');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Bureau'));
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' })).toBeVisible();
    const { id: projectId } = await appelPont<{ id: string }>(page, 'projects.create', { name: 'Refonte du portail', methodKey: 'builtin.simple', fields: {} });
    const sourcePath = join(s.workspaces, 'note.txt');
    writeFileSync(sourcePath, 'Départ');
    const seul = await appelPont<DocumentDetail>(page, 'documents.importFile', { projectId, typeKey: 'document', sourcePath, title: 'Note de cadrage' });
    const [v1] = seul.versions as [DocumentDetail['versions'][number]];
    const versions = [v1, { ...v1, id: `${v1.id}-2`, version: 2, createdBy: 'Nadia Leroy' }, { ...v1, id: `${v1.id}-3`, version: 3, createdBy: 'Hugo Bernard', intact: false, awaited: 'coming' as const }];
    const apart = [{ versionId: versions[1]!.id, version: 2, createdBy: 'Nadia Leroy', createdAt: v1.createdAt, common: 1 }];
    const resume = (await appelPont<object[]>(page, 'documents.list', { projectId }))[0]!;
    await installerEquipe(app, {
      'documents.get': { data: { ...seul, currentVersion: 3, versions, apart } },
      'documents.list': { data: [{ ...resume, apart }] },
      'documents.keepCurrentVersion': { data: { ...seul, versions } },
    });

    await ouvrirProjet(page, 'Refonte du portail');
    await ongletProjet(page, 'Documents');
    await expect(page.getByText('Versions faites en même temps')).toBeVisible();
    await page.getByRole('navigation', { name: 'Documents du projet' }).getByRole('button', { name: /Note de cadrage/ }).click();
    const bandeau = page.getByTestId('document-apart');
    await expect(bandeau).toContainText('Nadia Leroy');
    await expect(bandeau.getByRole('button', { name: 'Ouvrir la version 2 dans l’éditeur du poste' })).toBeEnabled();
    await expect(page.getByText('fichier en chemin', { exact: true })).toBeVisible();
    // Tant que son fichier n'est pas là, la version 3 ne s'ouvre pas et ne se choisit pas : l'écran dit pourquoi.
    await expect(bandeau.getByRole('button', { name: 'Garder la version 3' })).toBeDisabled();
    await expect(bandeau).toContainText('Le fichier de la version 3 est en chemin');
    await expect(page.getByRole('button', { name: /^(Ouvrir pour modifier|Afficher dans le dossier)$/ })).toBeDisabled();
    await expect(page.getByTestId('document-awaited')).toContainText('n’est pas encore arrivé sur cet ordinateur');
    expect(await phrasesARevoir(page)).toEqual([]);
    await shot(page, 'equipe-document-a-part');

    // Son fichier arrive. Le changement simulé ne prévient pas l'écran : un vrai changement du projet le fait relire.
    const arrivees = versions.map((v) => ({ ...v, intact: true, awaited: undefined }));
    await repondre(app, { 'documents.get': { data: { ...seul, currentVersion: 3, versions: arrivees, apart } } });
    await appelPont(page, 'items.create', { projectId, typeKey: 'action', title: 'Relire' });
    await expect(bandeau.getByRole('button', { name: 'Garder la version 3' })).toBeEnabled();
    await expect(page.getByTestId('document-awaited')).toHaveCount(0);

    await repondre(app, { 'documents.get': { data: { ...seul, versions: arrivees } } });
    await bandeau.getByRole('button', { name: 'Garder la version 3' }).click();
    await expect.poll(() => dernierAppel(app, 'documents.keepCurrentVersion')).toEqual({ documentId: seul.item.id, versionId: versions[2]!.id, seen: [versions[1]!.id] });
    await appelPont(page, 'items.create', { projectId, typeKey: 'action', title: 'Relire encore' });
    await expect(bandeau).toHaveCount(0);
  } finally {
    await app.close();
  }
});
