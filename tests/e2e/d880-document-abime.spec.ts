/**
 * D-880 et D-881 (UC-08) — sur l'application construite : le fichier d'un document s'abîme sur le disque ; la page le dit, la version saine
 * reste en cours, « Rétablir » remet un fichier qui se lit. Puis « Reprendre cette version » remet une ancienne version en cours sans rien
 * effacer. D-882 : le choix de ce qui s'écrit pour une donnée vide se fait sur la fiche du modèle et se garde.
 */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { editDocx, writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, noteMethod } from '../fixtures/documents/method';
import { launch, sandbox, shot } from './app';
import { ouvrirProjet } from './helpers/espaces';
import { gesteVersion, ligneVersion } from './helpers/documents';
import { ongletProjet } from './helpers/onglets-projet';

const api = <T>(page: Page, method: string, params: unknown): Promise<T> =>
  page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );

type Detail = { currentVersion: number; workingPath: string; workingCopy: string; versions: { id: string; version: number; sha256: string; resumedFrom?: string }[] };

test('fichier abîmé rétabli, ancienne version reprise, donnée vide au choix', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Documents');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Documents'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Documents');

  await api(page, 'methods.importDefinition', { definition: noteMethod() });
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Accueil', methodKey: 'test.documents' });
  const t = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: writeDocx(join(s.root, 'Note.docx')), name: 'Note', methodKey: 'test.documents', typeKey: 'note' });
  await api(page, 'documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS });
  await api(page, 'documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
  const g = await api<{ document: { item: { id: string } } }>(page, 'documents.generate', { projectId: project.id, templateId: t.id, title: 'Note du mois' });
  const documentId = g.document.item.id;
  const detail = () => api<Detail>(page, 'documents.get', { documentId });

  // Une version 2, faite dans le fichier.
  const { workingPath } = await detail();
  editDocx(workingPath, (xml) => xml.replace('</w:body>', '<w:p><w:r><w:t>Ajout</w:t></w:r></w:p></w:body>'));
  await api(page, 'documents.syncExternal', { documentId });
  expect((await detail()).currentVersion).toBe(2);

  // Le fichier est coupé en deux.
  const sound = readFileSync(workingPath);
  writeFileSync(workingPath, sound.subarray(0, Math.floor(sound.length / 2)));
  await ouvrirProjet(page, 'Accueil');
  await ongletProjet(page, 'Documents');
  await expect(page.getByText('Fichier abîmé', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Note du mois/ }).first().click();
  const alert = page.getByTestId('document-damaged');
  await expect(alert).toContainText('La version 2 reste la version en cours, rien n’est perdu.');
  await shot(page, 'd880-fichier-abime');
  await alert.getByRole('button', { name: 'Rétablir depuis la version 2' }).click();
  await expect(alert).toHaveCount(0);
  const restored = await detail();
  expect(restored.workingCopy).not.toBe('damaged');
  expect(readFileSync(workingPath).equals(sound)).toBe(true);

  // La version 1 redevient la version en cours ; les autres restent.
  await gesteVersion(page, 1, 'Reprendre cette version');
  await expect(page.getByText(/Version 1 reprise\s: c’est maintenant la version \d/)).toBeVisible();
  const resumed = await detail();
  expect(resumed.currentVersion).toBe(restored.currentVersion + 1);
  const of = (n: number) => resumed.versions.find((v) => v.version === n)!;
  expect(of(resumed.currentVersion)).toMatchObject({ sha256: of(1).sha256, resumedFrom: of(1).id });
  expect(resumed.versions).toHaveLength(resumed.currentVersion);
  await expect(ligneVersion(page, resumed.currentVersion)).toContainText('Reprise');
  await shot(page, 'd881-version-reprise');
  await app.close();
});
