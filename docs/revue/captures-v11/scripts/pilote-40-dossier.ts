/** UC-02 / UC-03 — dossier partagé des documents : invite à l'ouverture, refus, choix, rubrique « Dossier des documents », poste neuf (restauration). */
import { test, type ElectronApplication } from '@playwright/test';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { writeDocx } from '../../../../tests/fixtures/documents/docx-builder';
import { NOTE_BINDINGS, noteMethod } from '../../../../tests/fixtures/documents/method';
import { sandbox } from '../../../../tests/e2e/app';
import { api, createSpace, launch, log, snap, snapAt, step } from './lib';

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => { (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] }); }, path);
}

test('UC-02/03 : dossier partagé', async () => {
  const a = sandbox();
  const wsDir = join(a.workspaces, 'Espace partage');
  const share = join(a.root, 'partage');
  mkdirSync(share, { recursive: true });
  const archive = join(a.root, 'complete.zip');
  let documentId = '';
  {
    const { app, page } = await launch(a);
    try {
      await step('poste A : espace, document dans le dossier partagé, sauvegarde', async () => {
        await createSpace(page, a, 'Espace partage');
        await api(page, 'methods.importDefinition', { definition: noteMethod() });
        const project = await api<{ id: string }>(page, 'projects.create', { name: 'Projet', methodKey: 'test.documents' });
        const template = writeDocx(join(a.root, 'Note.docx'));
        const t = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: template, name: 'Note', methodKey: 'test.documents', typeKey: 'note' });
        await api(page, 'documents.setBindings', { versionId: t.versions[0]!.id, bindings: NOTE_BINDINGS });
        await api(page, 'documents.publishTemplateVersion', { versionId: t.versions[0]!.id });
        // Avant réglage : la rubrique « Dossier des documents » d'un espace neuf.
        await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Dossier des documents' }).click();
        await snap(page, 'uc02-01-rubrique-dossier-non-regle');
        await api(page, 'documents.setFolder', { folderPath: share });
        const g = await api<{ document: { item: { id: string } } }>(page, 'documents.generate', { projectId: project.id, templateId: t.id, title: 'Note' });
        documentId = g.document.item.id;
        await api(page, 'backup.create', { destination: archive });
        await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Projets', exact: true }).click();
        await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Dossier des documents' }).click();
        await snap(page, 'uc02-02-rubrique-dossier-regle');
      }, page, 'uc02-01-echec-poste-a');
    } finally { await app.close(); }
  }
  log(`      document présent dans le partage : ${existsSync(join(share, documentId))}`);

  // Poste B : ouverture d'un espace existant dont les documents sont dans le dossier partagé non réglé.
  const b = sandbox();
  const elsewhere = join(b.root, 'autre-partage');
  mkdirSync(elsewhere, { recursive: true });
  {
    const { app, page } = await launch(b);
    try {
      await step('poste B : accueil, ouverture de l’espace existant → invite', async () => {
        await snap(page, 'uc02-03-accueil-poste-b');
        await page.getByLabel('Chemin d’un espace existant').fill(wsDir);
        await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
        const prompt = page.getByRole('region', { name: 'Les documents de cet espace sont-ils dans un dossier partagé de l’entreprise ?' });
        await prompt.waitFor();
        await snap(page, 'uc02-04-invite-dossier-partage');
        await prompt.getByText('Message d’origine').click();
        await snapAt(page, 'uc02-05-invite-message-origine', prompt, 'start');
        const folder = prompt.getByLabel('Dossier des documents partagé de l’entreprise');
        await folder.fill(elsewhere);
        await prompt.getByRole('button', { name: 'Ouvrir l’espace avec ce dossier' }).click();
        await page.waitForTimeout(800);
        log(`      alertes après refus : ${JSON.stringify(await page.getByRole('alert').allInnerTexts())}`);
        await page.getByRole('alert').first().evaluate((e) => (e as unknown as { scrollIntoView(o: object): void }).scrollIntoView({ block: 'center' })).catch(() => undefined);
        await snap(page, 'uc02-06-refus-mauvais-dossier');
        await stubChoose(app, share);
        await prompt.getByRole('button', { name: 'Parcourir…' }).click();
        await snap(page, 'uc02-07-dossier-choisi');
        await prompt.getByRole('button', { name: 'Ouvrir l’espace avec ce dossier' }).click();
        await page.locator('.sidebar-ws-name').waitFor();
        await snap(page, 'uc02-08-espace-ouvert');
        await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Dossier des documents' }).click();
        await snap(page, 'uc02-09-rubrique-dossier-apres');
      }, page, 'uc02-04-echec-poste-b');
    } finally { await app.close(); }
  }

  // Poste neuf : restauration d'une sauvegarde.
  const c = sandbox();
  {
    const { app, page } = await launch(c);
    try {
      await step('poste neuf : restauration, dossier demandé, refus, choix', async () => {
        await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
        const dialog = page.getByRole('dialog');
        await dialog.getByLabel('Fichier de sauvegarde').fill(archive);
        await dialog.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
        await dialog.getByText('Sauvegarde valide.').waitFor();
        await dialog.getByRole('radio', { name: 'À l’identique' }).check();
        await snap(page, 'uc03-01-sauvegarde-verifiee');
        await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
        const folder = dialog.getByLabel('Dossier des documents partagé de l’entreprise');
        await folder.waitFor();
        await snap(page, 'uc03-02-dossier-demande');
        await folder.fill(join(c.root, 'absent'));
        await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
        await dialog.getByRole('alert').waitFor();
        await snap(page, 'uc03-03-dossier-introuvable');
        await stubChoose(app, share);
        await dialog.getByRole('button', { name: 'Parcourir…' }).last().click();
        await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
        await dialog.getByRole('heading', { name: 'Espace restauré' }).waitFor();
        await snap(page, 'uc03-04-espace-restaure');
        await dialog.getByRole('button', { name: 'Ouvrir l’espace restauré' }).click();
        await page.locator('.sidebar-ws-name').waitFor();
        await snap(page, 'uc03-05-espace-ouvert');
      }, page, 'uc03-05-echec');
    } finally { await app.close(); }
  }
});
