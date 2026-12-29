/**
 * Mandat D-288, tranche anon-intervenants (CH-360) — parcours réel dans l'application assemblée (données fictives) :
 * Claire importe le VTT d'un COPIL d'un partenaire (« Paul Durand » parle : ni compte ni participant), pose deux repères,
 * génère le brouillon « texte parlé », publie la version 1, puis « Sauvegarde et restauration » → anonymisation cochée,
 * export en clair : « Paul Durand » n'est nulle part dans le fichier (transcription, brouillon, version publiée), remplacé par
 * un seul pseudonyme, le même partout. Panne : la fenêtre d'enregistrement annulée n'écrit rien et n'affiche aucune erreur.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
import { deplierOutilsReunion } from './helpers/blocs-replies';
const FIX = resolve('tests/fixtures/mandat-r1-sources');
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

async function stubSave(app: ElectronApplication, save: string | null): Promise<void> {
  await app.evaluate(({ dialog }, p) => {
    (dialog as unknown as Record<string, unknown>).showSaveDialog = async () => (p === null ? { canceled: true, filePath: undefined } : { canceled: false, filePath: p });
  }, save);
}

interface Dump {
  name: string;
  rows: Record<string, unknown>[];
}

test('VTT d’un partenaire, compte rendu publié, export anonymisé : « Paul Durand » remplacé partout par le même pseudonyme', async () => {
  const s = sandbox();
  mkdirSync(join(s.root, 'recus'), { recursive: true });
  mkdirSync(join(s.root, 'sorties'), { recursive: true });
  const vtt = join(s.root, 'recus', 'copil-partenaire.vtt');
  copyFileSync(join(FIX, 'copil-partenaire.vtt'), vtt);
  const { app, page } = await launch(s);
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
    await api(page, 'meetings.addParticipant', { meetingId: meeting.id, name: 'Marie Martin', attendance: 'present' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Ouverture' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget' });
    await api(page, 'recordings.setNotice', { notice: NOTICE });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });

    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Partenariat');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 / }).click();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await panel.getByRole('button', { name: 'Importer une transcription…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Importer une transcription' });
    await stubOpenDialog(app, vtt);
    await dialog.getByRole('button', { name: 'Choisir le fichier…' }).click();
    await dialog.getByLabel('Plateforme').fill('Teams');
    await dialog.getByLabel('Autorisée par').fill('Marie Martin (hôte)');
    await dialog.getByLabel('Date de l’autorisation').fill('2026-12-08');
    await dialog.getByRole('button', { name: 'Importer', exact: true }).click();
    await expect(dialog).toHaveCount(0);

    await r1.getByRole('tab', { name: 'Compte rendu' }).click();
    const mode = r1.locator('[data-minutes-mode]');
    await mode.getByLabel('Le texte parlé').click();
    const spoken = mode.locator('[data-spoken]');
    await spoken.getByRole('button', { name: 'Un point commence ici' }).first().click();
    await spoken.getByRole('button', { name: '1. Ouverture' }).click();
    await spoken.getByRole('button', { name: 'Un point commence ici' }).nth(1).click();
    await spoken.getByRole('button', { name: '2. Budget' }).click();
    await expect(spoken.locator('[data-marks-summary]')).toHaveText('2 points sur 2 ont un repère.');
    await r1.getByRole('button', { name: 'Commencer le compte rendu' }).click();
    const faits = r1.getByLabel('Faits et échanges');
    await expect(faits).toHaveValue(/Paul Durand : Le budget révisé est prêt\./);
    await r1.getByRole('button', { name: 'Valider le compte rendu' }).click();
    await expect(r1.locator('[data-publish-info]')).toContainText('La version 1 est publiée');

    // Export anonymisé par l'écran de sauvegarde.
    await rubrique(page, 'Sauvegarde et restauration');
    await autresGestes(page);
    await page.getByRole('checkbox', { name: /Anonymiser les données des autres personnes/ }).check();
    await page.getByRole('radio', { name: /En clair/ }).check();
    // Panne : fenêtre d'enregistrement annulée → rien n'est écrit, aucune erreur.
    const out = join(s.root, 'sorties', 'export-anonyme.json');
    await stubSave(app, null);
    await page.getByRole('button', { name: 'Exporter les données en clair…' }).click();
    await page.getByRole('dialog', { name: 'Exporter en clair ?' }).getByRole('button', { name: 'Exporter en clair' }).click();
    await expect(page.getByRole('dialog', { name: 'Exporter en clair ?' })).toHaveCount(0);
    await page.waitForTimeout(500); // attente voulue : vérification négative : fenêtre annulée, rien n'est écrit
    expect(existsSync(out)).toBe(false);
    await expect(page.locator('.banner-error, [role="alert"]')).toHaveCount(0);
    // Export réel.
    await stubSave(app, out);
    await page.getByRole('button', { name: 'Exporter les données en clair…' }).click();
    const warning = page.getByRole('dialog', { name: 'Exporter en clair ?' });
    await expect(warning).toContainText('leurs noms seront remplacés par des pseudonymes');
    await warning.getByRole('button', { name: 'Exporter en clair' }).click();
    await expect(page.getByText('Données exportées (en clair) (autres personnes anonymisées)')).toBeVisible();
    await shot(page, 'anon-intervenants-01-export');

    const raw = readFileSync(out, 'utf8');
    expect(raw).not.toContain('Paul Durand');
    expect(raw).not.toContain('Durand');
    expect(raw).not.toContain('Marie Martin');
    const doc = JSON.parse(raw) as { anonymized?: boolean; tables: Dump[] };
    expect(doc.anonymized).toBe(true);
    const table = (n: string) => doc.tables.find((t) => t.name === n)!;
    const speakers = table('recording_transcripts').rows.flatMap((r) => (JSON.parse(r.segments as string) as { speaker?: string }[]).map((x) => x.speaker));
    expect(speakers).toHaveLength(3);
    const [marie, paul] = speakers as string[];
    expect(paul).toMatch(/^Personne \d+$/);
    expect(speakers[2]).toBe(paul);
    expect(marie).toBe(table('meeting_participants').rows[0]!.name);
    expect(marie).not.toBe(paul);
    const budget = new RegExp(`${paul}\\s: Le budget révisé est prêt\\.`);
    const faitsOf = (r: Record<string, unknown>) => ((typeof r.sections === 'string' ? JSON.parse(r.sections) : r.sections) as { key: string; body: string }[]).find((x) => x.key === 'faits')!.body;
    expect(table('meeting_minutes_drafts').rows.map(faitsOf).join('\n')).toMatch(budget);
    expect(table('meeting_minutes').rows.map(faitsOf).join('\n')).toMatch(budget);
  } finally {
    await app.close();
  }
});
