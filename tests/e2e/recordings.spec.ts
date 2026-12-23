/**
 * Chantier M, mission 2 — parcours réel de la section « Enregistrements » dans l'application assemblée (UC-30, UC-31) :
 * aucune durée de conservation réglée d'office (12 mois proposés, D-421) → notice rédigée par l'utilisateur → règle de conservation justifiée →
 * import refusé tant qu'aucun accord → accord d'enregistrement (participants informés) → import d'un fichier audio
 * (boîte de dialogue simulée) sous `files/recordings/<réunion>/` → moteur de transcription externe configurable contre un
 * serveur simulé local, mais NON activable ici : le coffre réel du poste (Electron `safeStorage`) n'est pas disponible
 * dans ce parcours, donc aucune clé ne peut être enregistrée et aucun audio ne peut partir. L'envoi, la transcription et
 * l'extraction d'actions sont prouvés par `tests/integration/recordings.test.ts` (coffre de test).
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { ouvrirProjet, rubrique } from './helpers/espaces';

import { autresGestes } from './helpers/autres-gestes';
import { deplierOutilsReunion } from './helpers/blocs-replies';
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

test('enregistrements : pas de durée par défaut, notice, accord, import audio, moteur non activable sans coffre', async () => {
  const server = await startSimulatedAssistantServer({ key: 'cle-factice' });
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace enregistrements');
  const audio = join(s.root, 'comite.wav');
  writeFileSync(audio, Buffer.concat([Buffer.from('RIFF....WAVEfmt '), Buffer.alloc(2048, 7)]));
  try {
    let { app, page } = await launch(s);
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace enregistrements');
    await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace enregistrements');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de pilotage', date: '2026-10-01' });
    await api(page, 'meetings.addParticipant', { meetingId: meeting.id, name: 'Alice', role: 'Cheffe de projet' });

    // 1. Section « Enregistrements » : aucune règle de conservation, aucune notice.
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Enregistrements');
    await autresGestes(page, 'Réglages : notice et conservation');
    await expect(page.getByRole('heading', { level: 1, name: 'Enregistrements' })).toBeVisible();
    await expect(page.getByText('une durée de conservation de 12 mois est proposée', { exact: false }).first()).toBeVisible();
    for (const k of ['audio', 'transcript']) await expect(page.locator(`[data-retention="${k}"]`)).toContainText('aucune (rien n’est supprimé)');

    // 2. Règle de conservation : durée sans justification refusée, puis enregistrée ; aperçu sans suppression.
    const audioRule = page.locator('[data-retention="audio"]');
    await audioRule.getByLabel('Durée (jours) — vide : aucune règle').fill('90');
    await audioRule.getByRole('button', { name: 'Enregistrer la règle' }).click();
    await expect(audioRule.getByRole('alert')).toContainText('incomplète');
    await audioRule.getByLabel('Justification (finalité)').fill('Rédaction du compte rendu');
    await audioRule.getByRole('button', { name: 'Enregistrer la règle' }).click();
    await expect(page.locator('[data-retention="audio"]')).toContainText('90 jours — « Rédaction du compte rendu »');
    await expect(page.locator('[data-retention="transcript"]')).toContainText('aucune (rien n’est supprimé)');
    await page.locator('[data-retention="audio"]').getByRole('button', { name: 'Aperçu de ce qui serait supprimé' }).click();
    await expect(page.getByLabel('Aperçu de la conservation : Audio des enregistrements')).toContainText('Rien ne serait supprimé maintenant.');

    // 3. Réunion : sans notice, pas d'accord possible.
    await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte intranet' });
    await page.getByLabel('Réunion', { exact: true }).selectOption({ index: 1 });
    await expect(page.getByRole('heading', { name: 'Réunion « Comité de pilotage »' })).toBeVisible();
    await expect(page.getByText('Aucune notice : renseignez-la')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Importer un fichier audio…' })).toBeDisabled();
    await expect(page.getByText('Participants : Alice (Cheffe de projet).')).toBeVisible();

    // 4. Notice rédigée par l'utilisateur (aucun texte fourni par Project OS).
    const form = page.getByRole('group', { name: 'Notice aux participants' });
    await form.getByLabel('Finalité', { exact: true }).fill('Rédiger le compte rendu du comité.');
    await pickPerson(form.getByLabel('Responsable', { exact: true }), 'Direction de projet');
    await form.getByLabel('Destinataires (dont un moteur de transcription externe, s’il est utilisé)').fill('Équipe projet');
    await form.getByLabel('À qui s’adresser', { exact: true }).fill('Camille Test');
    await form.getByRole('button', { name: 'Enregistrer la notice' }).click();
    const notice = page.locator('dl[aria-label="Notice aux participants"]');
    await expect(notice).toContainText('Rédiger le compte rendu du comité.');

    // 5. Accord : exige que les participants aient été informés ; puis import d'un fichier audio.
    await expect(page.getByRole('button', { name: 'Accorder l’enregistrement' })).toBeDisabled();
    await page.getByLabel('Les participants ont reçu l’information ci-dessus').check();
    await page.getByRole('button', { name: 'Accorder l’enregistrement' }).click();
    await expect(page.getByText('Enregistrement accordé le')).toBeVisible();
    // RW3-M-1, MC81-M-2 : accord en vigueur → « Accorder » n'est plus proposé ; la case vise alors le retrait ou le refus.
    await expect(page.getByRole('button', { name: 'Accorder l’enregistrement' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Retirer l’accord' })).toBeVisible();
    await expect(page.getByLabel('Les participants sont informés de ce retrait ou de ce refus')).toBeVisible();
    // MC83-M-3 : la case est décochée après l'accord ; un retrait ou un refus demande un nouveau geste.
    await expect(page.getByLabel('Les participants sont informés de ce retrait ou de ce refus')).not.toBeChecked();
    await stubOpenDialog(app, audio);
    await page.getByRole('button', { name: 'Importer un fichier audio…' }).click();
    const card = page.locator('[data-recording="comite.wav"]');
    await expect(card).toContainText('par Camille Test');
    // Application installée : le moteur local est livré dans le paquet (fichiers épinglés par empreinte) ; la carte propose la
    // transcription sur ce poste, jamais « non installé » (seconde recette Windows, run 43733136882, D-231). Sources : le
    // moteur n'y est pas, la carte dit quoi faire.
    if (process.env.PROJECT_OS_E2E_EXECUTABLE) {
      await expect(card).toContainText('La transcription se fait sur ce poste : le son et le texte ne sont envoyés nulle part.');
      await expect(card.getByRole('button', { name: 'Transcrire', exact: true })).toBeVisible();
      await expect(card).not.toContainText('non installé');
    } else {
      await expect(card).toContainText('Moteur de transcription non installé : voici comment faire');
    }
    const recs = await api<{ id: string }[]>(page, 'recordings.list', { projectId: project.id });
    expect(recs).toHaveLength(1);
    expect(readFileSync(join(wsDir, 'files', 'recordings', meeting.id, `${recs[0]!.id}-comite.wav`))).toEqual(readFileSync(audio));
    await shot(page, 'm04-enregistrement');

    // 6. Retrait de l'accord : plus d'import possible ; historique tracé.
    await page.getByLabel('Les participants sont informés de ce retrait ou de ce refus').check();
    await page.getByRole('button', { name: 'Retirer l’accord' }).click();
    await expect(page.getByText('Aucun accord d’enregistrement en vigueur')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Importer un fichier audio…' })).toBeDisabled();
    await page.getByText(/Historique des accords \(2\)/).click();
    await expect(page.getByText('enregistrement : retiré')).toBeVisible();

    // 7. Moteur de transcription externe : configurable contre le serveur simulé, jamais activable sans clé.
    await rubrique(nav, 'Services d’IA');
    // Moteur embarqué (R-34) : implémenté et activable après auto-test ; le parcours local est dans local-stt.spec.ts.
    await expect(page.locator('[data-provider="transcription-local"] .badge')).toHaveText('Testé (tests automatisés du dépôt)');
    await expect(page.locator('[data-provider="transcription-local"]').getByRole('button', { name: 'Configurer…' })).toBeVisible();
    const external = page.locator('li[data-provider="transcription-external"]');
    await expect(external.locator('.badge')).toHaveText('Testé sur serveur simulé');
    await external.getByRole('button', { name: 'Configurer…' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Adresse du point d’accès').fill(server.base.openai);
    await dialog.getByLabel('Modèle', { exact: true }).fill('modele-simule-a');
    await dialog.getByRole('button', { name: 'Tester la connexion' }).click();
    await expect(dialog.locator('[data-test-ok="non"]')).toBeVisible();
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    const row = page.locator('tr[data-provider-config]').filter({ hasText: 'Transcription externe' });
    await expect(row).toContainText('Désactivée');
    await expect(row.getByRole('button', { name: 'Activer…' })).toBeDisabled();
    expect(server.uploads).toHaveLength(0);

    // 8. Relance : règle, accords et enregistrement conservés ; aucun audio envoyé.
    await app.close();
    ({ app, page } = await launch(s));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace enregistrements');
    const st = await api<{ recordings: unknown[]; consents: unknown[]; recordingConsent: unknown }>(page, 'recordings.meeting', { meetingId: meeting.id });
    expect(st.recordings).toHaveLength(1);
    expect(st.consents).toHaveLength(2);
    expect(st.recordingConsent).toBeNull();
    const settings = await api<{ retention: { audio: { days: number | null }; transcript: { days: number | null } } }>(page, 'recordings.settings', {});
    expect(settings.retention.audio.days).toBe(90);
    expect(settings.retention.transcript.days).toBeNull();
    expect(existsSync(join(wsDir, 'files', 'recordings', meeting.id))).toBe(true);
    expect(server.uploads).toHaveLength(0);
    await app.close();
  } finally {
    await server.close();
  }
});

test('capture du micro depuis l’écran de la réunion (source audio simulée) : accord, démarrage, pause, arrêt, fichier WebM', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace capture');
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace capture');
    await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace capture');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de pilotage', date: '2026-10-01' });
    await api(page, 'recordings.setNotice', { notice: { purpose: 'Rédiger le compte rendu.', controller: 'Direction de projet', recipients: 'Équipe projet', contact: 'Camille Test', other: '' } });
    // Sans accord : le micro n'est jamais armé, le bouton est inactif.
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 Comité de pilotage/ }).click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await expect(panel).toContainText('Aucun accord d’enregistrement en vigueur');
    await expect(panel.getByRole('button', { name: 'Démarrer l’enregistrement' })).toBeDisabled();
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await expect(panel).toContainText('Enregistrement accordé le');
    // Démarrage : indicateur visible, morceaux écrits.
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    const live = panel.locator('[data-capture]');
    await expect(live).toHaveAttribute('data-capture', 'en-cours');
    await expect(live).toContainText('Enregistrement en cours');
    await expect.poll(async () => (await api<{ bytes: number }[]>(page, 'recordings.captures', { meetingId: meeting.id }))[0]?.bytes ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
    await shot(page, 'm05-capture');
    await panel.getByRole('button', { name: 'Pause' }).click();
    await expect(live).toHaveAttribute('data-capture', 'pause');
    await panel.getByRole('button', { name: 'Reprendre' }).click();
    await expect(live).toHaveAttribute('data-capture', 'en-cours');
    await page.waitForTimeout(1500); // attente voulue : un peu de son enregistré après la reprise
    await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
    await expect(panel.locator('[data-capture]')).toHaveCount(0);
    const card = panel.locator('[data-recording^="capture-"]');
    await expect(card).toBeVisible();
    const recs = await api<{ id: string; size: number; mimeType: string; fileName: string }[]>(page, 'recordings.list', { meetingId: meeting.id });
    expect(recs).toHaveLength(1);
    expect(recs[0]!.mimeType).toBe('audio/webm');
    const dir = join(wsDir, 'files', 'recordings', meeting.id);
    const files = readdirSync(dir);
    expect(files.filter((f) => f.endsWith('.webm'))).toHaveLength(1);
    expect(files.some((f) => f.endsWith('.project-os-partial'))).toBe(false);
    const bytes = readFileSync(join(dir, files.find((f) => f.endsWith('.webm'))!));
    expect(bytes.length).toBe(recs[0]!.size);
    expect([...bytes.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]); // en-tête EBML (WebM)
    const caps = await api<{ status: string; seconds: number }[]>(page, 'recordings.captures', { meetingId: meeting.id });
    expect(caps[0]).toMatchObject({ status: 'finished' });
    await shot(page, 'm06-capture-terminee');
    // LM3-2 : retrait pendant une pause : panneau remis à zéro (micro libéré), cause affichée.
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect(live).toHaveAttribute('data-capture', 'en-cours');
    await expect.poll(async () => (await api<{ bytes: number }[]>(page, 'recordings.captures', { meetingId: meeting.id }))[1]?.bytes ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
    await panel.getByRole('button', { name: 'Pause' }).click();
    await expect(live).toHaveAttribute('data-capture', 'pause');
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'withdrawn', participantsInformed: true });
    await expect(panel.locator('[data-capture]')).toHaveCount(0);
    await expect(panel).toContainText('Capture arrêtée : accord d’enregistrement retiré');
    expect(readdirSync(dir).some((f) => f.endsWith('.project-os-partial'))).toBe(false);
  } finally {
    await app.close();
  }
});

