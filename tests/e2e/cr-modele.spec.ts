/**
 * CR-MODELE étape 2 (UC-32, UC-23, UC-25) — parcours de Léa dans l'application assemblée : importer le modèle Word de
 * l'organisation à l'écran des modèles, le publier, créer le Word avec ce modèle depuis le compte rendu publié, l'exporter
 * (pièce rangée et fichier choisi hors de l'espace) ; le modèle neutre est proposé dans l'écran des modèles ; le PDF seulement
 * si LibreOffice est présent (sinon il est grisé avec son message). L'export sans modèle reste proposé et inchangé.
 * Les correspondances sont posées par l'API (leur éditeur est prouvé par `b2-modeles-champs`).
 */
import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { p, readPart, writeDocx } from '../fixtures/documents/docx-builder';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, q]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, q as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

test('Léa : modèle de compte rendu importé, publié, Word créé avec le modèle et exporté', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  const outside = join(s.root, 'hors-espace');
  mkdirSync(outside, { recursive: true });
  const modele = writeDocx(join(s.root, 'cr-structure.docx'), [p('COMPTE RENDU {{ref}} — {{objet}}'), p('Participants : {{participants}}'), p('Faits : {{faits}}'), p('Version {{version}}'), '<w:sectPr/>'].join(''), 'Compte rendu');

  const { app, page } = await launch(s);
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace CR');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace CR'));
  await page.getByLabel('Votre nom').fill('Léa Test');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace CR');
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
  const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de lancement', date: '2026-11-02' });
  const meetingId = meeting.id;
  await api(page, 'meetings.addParticipant', { meetingId, name: 'Alice', attendance: 'present' });
  await api(page, 'meetings.updateNotes', { meetingId, generalNotes: 'Décision DE-LEA prise\nSuite à donner' });
  await api(page, 'meetings.generateMinutes', { meetingId });
  await api(page, 'meetings.publishMinutes', { meetingId });

  // 1. Écran des modèles : import d'un modèle de compte rendu (sans méthode), puis modèle neutre proposé à côté.
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Modèles de documents');
  const section = page.locator('[data-minutes-templates]');
  await section.getByRole('button', { name: 'Importer un modèle de compte rendu…' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-minutes-import]')).toBeVisible();
  await expect(dialog.getByText('Destination')).toHaveCount(0); // ni méthode ni bibliothèque : un modèle de compte rendu n'a pas de rattachement
  await dialog.getByLabel(/Fichier modèle/).fill(modele);
  await dialog.getByLabel('Nom du modèle').fill('CR Structure');
  await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
  await expect(dialog).toBeHidden();
  const imported = await api<{ id: string; versions: { id: string }[] }[]>(page, 'documents.listTemplates', {}).then((l) => l.find((t) => (t as unknown as { name: string }).name === 'CR Structure')!);
  const detail = await api<{ id: string; versions: { id: string; slots: { slot: string }[] }[] }>(page, 'documents.getTemplate', { templateId: imported.id });
  const sources: Record<string, [string, string]> = {
    ref: ['reunion.ref', 'Réunion — Référence'],
    objet: ['reunion.title', 'Réunion — Objet'],
    participants: ['cr.participants', 'Compte rendu — Participants'],
    faits: ['cr.section.faits', 'Compte rendu — Faits'],
    version: ['cr.version', 'Compte rendu — Numéro de version'],
  };
  await api(page, 'documents.setBindings', {
    versionId: detail.versions[0]!.id,
    bindings: detail.versions[0]!.slots.map((x) => ({ slot: x.slot, kind: 'scalar', source: (sources[x.slot] ?? sources.ref!)[0], label: (sources[x.slot] ?? sources.ref!)[1] })),
  });
  // La fiche (ouverte à l'import avec le catalogue du compte rendu) se relit : publication à l'écran.
  await rubrique(nav, 'Modèles de documents');
  // Audit de simplicité (S4, D-449) : le modèle de compte rendu est dans la liste unique, marqué « Compte rendu ».
  await page.locator('[data-minutes-template="CR Structure"]').click();
  await expect(page.locator('[data-minutes-note]')).toBeVisible();
  await page.getByLabel('Réunion de l’aperçu').selectOption({ index: 1 });
  await expect(page.locator('.documents-preview')).toContainText('Décision DE-LEA prise');
  await expect(page.locator('.documents-preview')).toContainText('Alice');
  await shot(page, 'cr-modele-01-apercu-reunion');
  await page.getByRole('button', { name: 'Publier la version 1' }).click();
  await expect(page.locator('[data-minutes-template="CR Structure"]')).toContainText('Publiée v1');

  // Modèle neutre : proposé dans cet écran, ajouté en un geste.
  await section.getByRole('button', { name: 'Ajouter le modèle neutre de compte rendu' }).click();
  await expect(page.locator('[data-minutes-template]')).toHaveCount(2);

  // 2. Compte rendu publié : l'export sans modèle reste proposé ; avec le modèle, le Word est créé et rangé.
  await ouvrirProjet(page, 'Refonte');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByRole('tab', { name: 'Compte rendu' }).click();
  const version = r1.locator('details[data-version="1"]');
  await expect(version.getByLabel('Format').first()).toBeVisible(); // export sans modèle, inchangé
  await version.getByLabel('Avec un modèle de l’organisation').check();
  // Le dernier publié est présélectionné ; le choix se fait à chaque création.
  const choice = version.locator('[data-minutes-template-choice]');
  await expect(choice.locator('select').first()).toHaveValue(imported.id); // seul modèle publié : présélectionné (le neutre n'est pas encore publié)
  await expect(choice.getByLabel('Format avec le modèle')).toHaveValue('docx');
  await version.getByRole('button', { name: 'Ranger dans la réunion' }).click();
  await expect(page.getByText(/Copie rangée dans la réunion : CR-R-1-v1-CR Structure-m1-[0-9a-f]{8}\.docx/)).toBeVisible();
  await shot(page, 'cr-modele-02-export-modele');

  // 3. Fichier choisi hors de l'espace.
  const out = join(outside, 'CR-Structure.docx');
  await app.evaluate(({ dialog: d }, target) => {
    d.showSaveDialog = (async () => ({ canceled: false, filePath: target })) as typeof d.showSaveDialog;
  }, out);
  await version.getByRole('button', { name: 'Enregistrer sous…' }).click();
  await expect.poll(() => existsSync(out), { timeout: 15_000 }).toBe(true);
  expect(readFileSync(out).subarray(0, 2).toString()).toBe('PK');
  const xml = readPart(out);
  for (const wanted of ['COMPTE RENDU', 'Comité de lancement', 'Alice', 'Décision DE-LEA prise']) expect(xml).toContain(wanted);

  // 4. PDF : proposé seulement si LibreOffice est présent ; sinon grisé, avec son message.
  const pdf = choice.getByLabel('Format avec le modèle').locator('option[value="pdf"]');
  const available = !(await pdf.isDisabled());
  if (!available) await expect(version.getByText(/il faut Word ou LibreOffice/)).toBeVisible();
  await app.close();
});
