/**
 * Mandat D-288, tranche x-b1 (EXT-B1, EXT-B5) — « PV visé rouvert après restauration », sur l'application construite.
 *
 * Poste d'origine : espace « Interventions réseau », « Dossier des documents » partagé réglé, PV de recette (généré depuis un modèle publié, puis régénéré) de l'« École des
 * Tilleuls » en version 2, visa « Favorable » reçu inscrit sur la version 2 (fiche du document, comme documents-natif-pv), un
 * plan de câblage, sauvegarde chiffrée avec mot de passe. Panne : le plan de câblage est retiré du partage. Poste neuf (second
 * bac à sable, autres réglages) : « Restaurer une sauvegarde… », mot de passe, « À l'identique », dossier partagé ; l'écran
 * « Espace restauré » dit 1 pièce manquante et la nomme ; l'espace s'ouvre ; le PV visé se relit dans Project OS (contenu,
 * version 2, visa « Favorable » sur la version 2). Réouverture : application fermée puis relancée, l'espace se rouvre, le PV
 * et son visa sont là. Partage indisponible : dossier renommé, l'ouverture de la version dit « introuvable … injoignable » ;
 * rétabli, la version se relit.
 *
 * Limites : le vrai partage SMB et le poste Windows restent à qualifier (Q12) ; la partie « compte limité » est hors V1
 * (D-291 Q25 : pas de comptes).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { writeDocx } from '../fixtures/documents/docx-builder';
import { NOTE_BINDINGS, NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';

async function api<T>(page: Page, method: string, params?: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(`${r.error.code} : ${r.error.message}`);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function stubChoose(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, dir) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
  }, path);
}

const para = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
const PASSWORD = 'Claire-sauvegarde-2026';

/** Ouvre le PV dans l'onglet Documents du projet « École des Tilleuls » et rend sa vue. */
async function openPv(page: Page, ref: string) {
  await page.getByRole('button', { name: 'École des Tilleuls' }).first().click();
  await ongletProjet(page, 'Documents', { exact: true, cle: 'tab:documents' });
  await page.locator(`.documents-row[data-item-ref="${ref}"]`).click();
  return page.locator(`.documents-document[data-document-ref="${ref}"]`);
}

/** Le PV se relit dans Project OS : version 2, contenu de la version 2, visa « Favorable » sur la version 2. */
async function expectPvVise(page: Page, ref: string) {
  const doc = await openPv(page, ref);
  await expect(doc.locator('.documents-header')).toContainText('Version 2');
  await doc.getByTestId('document-native').click();
  const editor = page.getByTestId('native-editor');
  await expect(editor.getByTestId('native-read')).toContainText('Décision : réception prononcée sans réserve');
  await page.keyboard.press('Escape');
  await doc.getByRole('button', { name: 'Fiche et statut' }).click();
  const sheet = page.getByRole('dialog');
  const visas = sheet.getByTestId('visa-panel');
  await expect(visas).toContainText('Circuit ouvert — 1 visa sur 1 · version 2');
  await expect(visas).toContainText(/Visa de Marie Martin : Favorable, inscrit sur ce poste par Claire .*, source : courriel du 3 décembre/);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
}

test('PV visé rouvert après restauration : diagnostic des pièces, PV et visa relus, réouverture, partage indisponible puis rétabli', async () => {
  test.setTimeout(420_000);
  const a = sandbox();
  const share = join(a.root, 'Documents ProjectOS');
  mkdirSync(share, { recursive: true });
  const archive = join(a.root, 'Interventions réseau 2026-12-04.posbackup');
  let pvRef = '';
  let planPath = '';

  // 1. Poste d'origine.
  {
    const { app, page } = await launch(a);
    try {
      await page.getByLabel('Nom de l’espace').fill('Interventions réseau');
      await page.getByLabel('Dossier de l’espace').fill(join(a.workspaces, 'Interventions réseau'));
      await page.getByLabel('Votre nom').fill('Claire');
      await page.locator('#ws-password').fill('essai-chiffrement');
      await page.locator('#ws-password2').fill('essai-chiffrement');
      await page.locator('#ws-remember').check();
      await page.getByRole('button', { name: 'Créer l’espace' }).click();
      await expect(page.locator('.sidebar-ws-name')).toHaveText('Interventions réseau');
      await api(page, 'documents.setFolder', { folderPath: share });
      // PV **généré** depuis un modèle publié (chemin de documents-dossier-poste-neuf) ; la version 2 est une régénération après
      // l'inscription de la décision dans le projet.
      await api(page, 'methods.importDefinition', { definition: noteMethod() });
      const project = await api<{ id: string; rev: number }>(page, 'projects.create', { name: 'École des Tilleuls', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Décision : à compléter' } });
      const tpl = await api<{ id: string; versions: { id: string }[] }>(page, 'documents.importTemplate', { sourcePath: writeDocx(join(a.root, 'Modèle PV.docx')), name: 'Procès-verbal de recette', methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
      await api(page, 'documents.setBindings', { versionId: tpl.versions[0]!.id, bindings: NOTE_BINDINGS });
      await api(page, 'documents.publishTemplateVersion', { versionId: tpl.versions[0]!.id });
      const pv = await api<{ document: { item: { id: string; ref: string } } }>(page, 'documents.generate', { projectId: project.id, templateId: tpl.id, title: 'PV de recette' });
      pvRef = pv.document.item.ref;
      await api(page, 'projects.update', { id: project.id, rev: project.rev, fields: { objectif: 'Décision : réception prononcée sans réserve' } });
      await api(page, 'documents.generate', { projectId: project.id, templateId: tpl.id, documentId: pv.document.item.id });
      const plan = await api<{ item: { id: string } }>(page, 'documents.importFile', { projectId: project.id, typeKey: 'note', sourcePath: writeDocx(join(a.root, 'Plan.docx'), para('Plan de câblage du préau')), title: 'Plan de câblage' });
      const planDetail = await api<{ versions: { absolutePath: string }[] }>(page, 'documents.get', { documentId: plan.item.id });
      planPath = planDetail.versions[0]!.absolutePath;
      expect(planPath.startsWith(share)).toBe(true);
      const choice = page.getByTestId('menu-model-choice');
      if (await choice.isVisible().catch(() => false)) await choice.getByRole('button', { name: 'Décider plus tard' }).click();

      // Visa « Favorable » reçu, inscrit sur la version 2 depuis la fiche du document.
      const doc = await openPv(page, pvRef);
      await expect(doc.locator('.documents-header')).toContainText('Version 2');
      await doc.getByRole('button', { name: 'Fiche et statut' }).click();
      const sheet = page.getByRole('dialog');
      const visas = sheet.getByTestId('visa-panel');
      await visas.getByTestId('visa-open').click();
      const openForm = visas.getByTestId('visa-open-form');
      await openForm.getByLabel('Version à viser').selectOption({ label: 'Version 2' });
      await openForm.getByLabel('Relecteur', { exact: true }).fill('Marie Martin');
      await openForm.getByTestId('visa-open-add').click();
      await openForm.getByTestId('visa-open-submit').click();
      await expect(visas.getByTestId('visa-notice')).toHaveText('Circuit de visa ouvert.');
      await visas.getByRole('button', { name: 'Inscrire le visa reçu de Marie Martin' }).click();
      const visaForm = visas.getByTestId('visa-form');
      await visaForm.getByTestId('visa-verdict-favorable').check();
      await visaForm.getByLabel('Source du visa reçu').fill('courriel du 3 décembre');
      await visaForm.getByTestId('visa-submit').click();
      await expect(visas.getByTestId('visa-notice')).toHaveText('Le visa reçu est inscrit.');
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();

      // Sauvegarde chiffrée, avec mot de passe (documents non inclus : ils sont dans le partage).
      await api(page, 'backup.create', { destination: archive, password: PASSWORD });
    } finally {
      await app.close();
    }
  }

  // 2. Panne : le plan de câblage est retiré du partage.
  rmSync(planPath);

  // 3. Poste neuf.
  const b = sandbox();
  {
    const { app, page } = await launch(b);
    try {
      await page.getByRole('button', { name: 'Restaurer une sauvegarde…' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Fichier de sauvegarde').fill(archive);
      await dialog.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
      await dialog.getByLabel('Mot de passe de la sauvegarde').fill(PASSWORD);
      await dialog.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
      await expect(dialog.getByText('Sauvegarde valide.')).toBeVisible();
      await expect(dialog.getByRole('radio', { name: 'À l’identique' })).toBeChecked();
      await expect(dialog.getByRole('radio', { name: 'Comme copie' })).toBeDisabled();
      await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();
      const folder = dialog.getByLabel('Dossier des documents partagé de l’entreprise');
      await expect(folder).toBeVisible();
      await stubChoose(app, share);
      await dialog.getByRole('button', { name: 'Parcourir…' }).last().click();
      await expect(folder).toHaveValue(share);
      await dialog.getByRole('button', { name: 'Restaurer', exact: true }).click();

      // Écran « Espace restauré » : diagnostic des pièces.
      await expect(dialog.getByRole('heading', { name: 'Espace restauré' })).toBeVisible();
      const diag = dialog.getByTestId('restore-diagnostic');
      await expect(diag).toContainText('0 pièce restaurée depuis la sauvegarde');
      await expect(diag).toContainText('3 pièces présentes dans le dossier partagé');
      await expect(diag).toContainText('1 pièce manquante ou différente');
      const list = diag.getByRole('list', { name: 'Pièces manquantes ou différentes' });
      await expect(list.getByRole('listitem')).toHaveCount(1);
      await expect(list).toContainText(/École des Tilleuls — Plan de câblage \(N-\d+\), version 1 : introuvable/);
      await expect(diag).toContainText('Demandez au responsable du dossier partagé');
      await list.focus();
      await expect(list).toBeFocused();

      await dialog.getByRole('button', { name: 'Ouvrir l’espace restauré' }).click();
      await expect(page.locator('.sidebar-ws-name')).toHaveText('Interventions réseau');
      const choice = page.getByTestId('menu-model-choice');
      if (await choice.isVisible().catch(() => false)) await choice.getByRole('button', { name: 'Décider plus tard' }).click();
      await expectPvVise(page, pvRef);
    } finally {
      await app.close();
    }
  }

  // 4. Réouverture : l'application est relancée sur le même poste neuf.
  {
    const { app, page } = await launch(b);
    try {
      // D-315 : restauré sans cocher « Se souvenir sur ce poste » : relancé, l'espace demande son mot de passe.
      const keyPrompt = page.locator('[data-workspace-key-prompt]');
      await expect(keyPrompt).toBeVisible();
      await keyPrompt.getByLabel('Mot de passe de l’espace').fill('essai-chiffrement');
      await keyPrompt.getByRole('button', { name: 'Ouvrir l’espace' }).click();
      await expect(page.locator('.sidebar-ws-name')).toHaveText('Interventions réseau');
      await expectPvVise(page, pvRef);

      // 5. Partage indisponible : la version ne s'ouvre pas et le dit ; rétabli, elle se relit.
      const cut = `${share}-coupe`;
      renameSync(share, cut);
      try {
        await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Dossier des documents', exact: true }).click();
        await page.getByRole('button', { name: 'Contrôler le dossier' }).click();
        await expect(page.locator('.badge', { hasText: 'dossier injoignable' })).toBeVisible();
        const doc = await openPv(page, pvRef);
        await doc.getByRole('button', { name: 'Ouvrir pour modifier' }).click();
        await expect(doc.getByRole('alert')).toContainText('Le fichier de la version 2 est introuvable dans le dossier des documents, qui est injoignable');
        await page.keyboard.press('Escape');
      } finally {
        renameSync(cut, share);
      }
      expect(existsSync(share)).toBe(true);
      await page.getByRole('navigation', { name: 'Navigation de l’espace' }).getByRole('button', { name: 'Dossier des documents', exact: true }).click();
      await page.getByRole('button', { name: 'Contrôler le dossier' }).click();
      await expect(page.locator('.badge').getByText('joignable', { exact: true })).toBeVisible();
      await expect(page.locator('.badge', { hasText: 'dossier injoignable' })).toHaveCount(0);
      await expectPvVise(page, pvRef);
    } finally {
      await app.close();
    }
  }
});
