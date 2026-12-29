/**
 * US-041, D-355 — parcours réel dans l'application assemblée (données fictives) : une transcription Teams téléchargée en
 * Word (`.docx`) est choisie dans le dialogue « Importer une transcription », importée avec sa provenance, montrée avec
 * ses intervenants, puis reprise dans le brouillon du compte rendu par « Le texte parlé ». Un faux `.docx` est refusé.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { TEAMS_RECENT, teamsDocx } from '../helpers/teams-docx';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

const NOTICE = { purpose: 'Rédiger le compte rendu.', controller: 'Direction de projet', recipients: 'Équipe projet', contact: 'Claire', other: '' };

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ([m, p]) => {
      const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
      if (!r.ok) throw new Error(r.error.message);
      return r.data as T;
    },
    [method, params] as const,
  );
}

async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
  }, path);
}

test('transcription Teams en Word : importée, intervenants repris, brouillon par le texte parlé ; faux .docx refusé', async () => {
  const s = sandbox();
  mkdirSync(join(s.root, 'recus'), { recursive: true });
  const docx = join(s.root, 'recus', 'COPIL du partenaire.docx');
  writeFileSync(docx, teamsDocx(TEAMS_RECENT));
  const faux = join(s.root, 'recus', 'faux.docx');
  writeFileSync(faux, 'pas une archive');
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace partenaire');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace partenaire'));
    await page.getByLabel('Votre nom').fill('Claire');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace partenaire');
    if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Partenariat', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'COPIL du partenaire', date: '2026-12-08' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Ouverture' });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Partenariat');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 / }).click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await panel.getByLabel('Les participants ont reçu l’information ci-dessus').check();

    await panel.getByRole('button', { name: 'Importer une transcription…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Importer une transcription' });
    await expect(dialog).toContainText('.docx');
    await dialog.getByLabel('Plateforme').fill('Teams');
    await dialog.getByLabel('Autorisée par').fill('Marie Martin (hôte)');

    // Un faux document Word : refus dit dans le dialogue, rien d'ajouté.
    await stubOpenDialog(app, faux);
    await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
    await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
    await expect(dialog.locator('[data-import-error]')).toContainText('pas un document Word lisible');
    expect(await api<unknown[]>(page, 'recordings.list', { meetingId: meeting.id })).toEqual([]);

    // La vraie transcription Teams en Word.
    await stubOpenDialog(app, docx);
    await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
    await expect(dialog.locator('[data-import-file]')).toHaveText('COPIL du partenaire.docx');
    await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const card = panel.locator('[data-recording="COPIL du partenaire.docx"]');
    await expect(card).toContainText('Transcription importée (sans son)');
    await expect(card.locator('[data-provenance]')).toContainText('Provenance : Teams — autorisée par Marie Martin (hôte)');
    await expect(card.locator('[data-transcript-text]')).toContainText('Paul Durand : Le budget révisé est prêt.');
    await expect(card.locator('[data-transcript-text]')).not.toContainText('démarré la transcription');
    await card.scrollIntoViewIfNeeded();
    await shot(page, 'us041-01-transcription-teams-docx');

    // Reprise dans le compte rendu par « Le texte parlé ».
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1.getByRole('tab', { name: 'Compte rendu' }).click();
    const mode = r1.locator('[data-minutes-mode]');
    await mode.getByLabel('Le texte parlé').click();
    const spoken = mode.locator('[data-spoken]');
    await expect(spoken).toContainText('Enregistrement retenu : COPIL du partenaire.docx.');
    await spoken.getByRole('button', { name: 'Un point commence ici' }).nth(1).click();
    await spoken.getByRole('button', { name: '1. Ouverture' }).click();
    await r1.getByRole('button', { name: 'Commencer le compte rendu' }).click();
    await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/Marie Martin\s: Bonjour à tous, nous ouvrons le COPIL du partenaire\./);
    await shot(page, 'us041-02-brouillon');
  } finally {
    await app.close();
  }
});
