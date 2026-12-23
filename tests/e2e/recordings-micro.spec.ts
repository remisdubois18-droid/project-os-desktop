/**
 * Chantier M, mission 4 (d) — vérification Linux automatique du micro (règle R-42, `UC30.verif-micro-simule`) :
 * l'application assemblée capte un **faux périphérique** de Chromium qui lit un fichier WAV produit par le test
 * (`--use-fake-ui-for-media-stream --use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav>`), depuis
 * l'écran de la réunion : accord → démarrage → pause (durée active arrêtée) → reprise → arrêt et conservation (fichier
 * WebM complet, aucun fichier partiel) → transcription simulée : le moteur externe pointe sur un serveur simulé local,
 * mais il n'est **pas activable** sans coffre du poste (sous Linux, le repli `basic_text` d'Electron est refusé,
 * `secrets.ts`) : aucune requête n'atteint le serveur. L'envoi et la transcription elle-même sont prouvés par
 * `tests/integration/recordings.test.ts` (coffre de test). Aucun micro réel, aucun réseau extérieur.
 *
 * Lancement propre à ce fichier (les options du faux périphérique ne sont pas dans `app.ts`, fichier de la coordination).
 */
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { startSimulatedAssistantServer } from '../helpers/simulated/assistant-server';
import { cheminsChoisisEnv, choisirRacinesEssaiEmpaquete, moteurLocalAbsentEnv, sandbox, shot, type Sandbox, optionsCreation } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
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

/** WAV PCM 16 bits mono 48 kHz : suite de tons (440 Hz puis 660 Hz), assez long pour être lu en boucle. */
function fakeWav(path: string, seconds: number): void {
  const rate = 48_000;
  const n = rate * seconds;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const f = i < n / 2 ? 440 : 660;
    data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * f * i) / rate) * 12_000), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([h, data]));
}

async function launchWithFakeMic(s: Sandbox, wav: string): Promise<{ app: ElectronApplication; page: Page }> {
  const executablePath = process.env.PROJECT_OS_E2E_EXECUTABLE;
  const args = [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-audio-capture=${wav}`,
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    ...(executablePath ? [] : [resolve('dist/main/main.js')]),
  ];
  const app = await electron.launch({
    ...(executablePath ? { executablePath } : {}),
    args,
    env: {
      ...process.env,
      PROJECT_OS_USER_DATA: s.userData,
      PROJECT_OS_WORKSPACES_DIR: s.workspaces,
      ...cheminsChoisisEnv(),
      ...(executablePath ? {} : moteurLocalAbsentEnv(s)),
      // CH-88 : en empaqueté, les aiguillages PROJECT_OS_* sont ignorés (SEC-A-1) ; l'isolement du poste passe
      // par les variables de profil du système — identique à `launch()` de app.ts. Sans elles, l'exécutable
      // empaqueté utiliserait le vrai profil utilisateur (constat CH-93 : réouverture du dernier espace).
      ...(executablePath
        ? {
            USERPROFILE: s.profile,
            HOME: s.profile,
            APPDATA: join(s.profile, 'AppData', 'Roaming'),
            LOCALAPPDATA: join(s.profile, 'AppData', 'Local'),
          }
        : {}),
    },
  });
  const page = await app.firstWindow();
  page.on('pageerror', (e) => console.error('[renderer error]', e));
  await page.waitForLoadState('domcontentloaded');
  if (executablePath) await choisirRacinesEssaiEmpaquete(app);
  return { app, page };
}

type Cap = { status: string; bytes: number; seconds: number; recordingId: string | null };

test('micro simulé (fichier WAV) : capture, pause, reprise, arrêt, fichier WebM ; transcription simulée non activable sans test réussi (coffre selon le poste)', async () => {
  const server = await startSimulatedAssistantServer({ key: 'cle-factice', transcript: 'Texte simulé de la réunion.' });
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace micro');
  const wav = join(s.root, 'reunion-simulee.wav');
  fakeWav(wav, 8);
  const { app, page } = await launchWithFakeMic(s, wav);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace micro');
    await optionsCreation(page);
    await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace micro');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte intranet', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de pilotage', date: '2026-10-01' });
    await api(page, 'recordings.setNotice', { notice: { purpose: 'Rédiger le compte rendu.', controller: 'Direction de projet', recipients: 'Équipe projet', contact: 'Camille Test', other: '' } });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Refonte intranet');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 Comité de pilotage/ }).click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
    await expect(panel).toContainText('Enregistrement accordé le');

    const caps = async () => api<Cap[]>(page, 'recordings.captures', { meetingId: meeting.id });
    // Démarrage : le faux périphérique livre le son du fichier ; des morceaux sont écrits.
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    const live = panel.locator('[data-capture]');
    await expect(live).toHaveAttribute('data-capture', 'en-cours');
    await expect.poll(async () => (await caps())[0]?.bytes ?? 0, { timeout: 15_000 }).toBeGreaterThan(0);
    await page.waitForTimeout(2_000); // attente voulue : quelques secondes d'enregistrement avant la pause

    // Pause : la durée active ne progresse plus pendant la pause.
    await panel.getByRole('button', { name: 'Pause' }).click();
    await expect(live).toHaveAttribute('data-capture', 'pause');
    await expect.poll(async () => (await caps())[0]?.status, { timeout: 10_000 }).toBe('paused');
    const atPause = (await caps())[0]!;
    await page.waitForTimeout(3_000); // attente voulue : vérification négative : la durée n'avance pas en pause
    const afterWait = (await caps())[0]!;
    expect(afterWait.seconds).toBeLessThanOrEqual(atPause.seconds + 1);

    // Reprise : de nouveaux morceaux arrivent.
    await panel.getByRole('button', { name: 'Reprendre' }).click();
    await expect(live).toHaveAttribute('data-capture', 'en-cours');
    await expect.poll(async () => (await caps())[0]?.bytes ?? 0, { timeout: 15_000 }).toBeGreaterThan(afterWait.bytes);
    await page.waitForTimeout(2_000); // attente voulue : quelques secondes d'enregistrement après la reprise
    await shot(page, 'm07-micro-simule');

    // Arrêt et conservation : un seul fichier WebM, complet, aucun fichier partiel ; durée active hors pause.
    await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
    await expect(panel.locator('[data-capture]')).toHaveCount(0);
    // L'arrêt se termine côté service après la disparition de l'indicateur : on attend l'état final.
    await expect.poll(async () => (await caps())[0]?.status, { timeout: 15_000 }).toBe('finished');
    const done = (await caps())[0]!;
    expect(done.recordingId).not.toBeNull();
    expect(done.seconds).toBeGreaterThanOrEqual(3);
    expect(done.seconds).toBeLessThan(30);
    const recs = await api<{ id: string; size: number; mimeType: string }[]>(page, 'recordings.list', { meetingId: meeting.id });
    expect(recs).toHaveLength(1);
    expect(recs[0]!.mimeType).toBe('audio/webm');
    const dir = join(wsDir, 'files', 'recordings', meeting.id);
    const files = readdirSync(dir);
    expect(files.filter((f) => f.endsWith('.webm'))).toHaveLength(1);
    expect(files.some((f) => f.endsWith('.project-os-partial'))).toBe(false);
    const bytes = readFileSync(join(dir, files.find((f) => f.endsWith('.webm'))!));
    expect(bytes.length).toBe(recs[0]!.size);
    expect(bytes.length).toBe(done.bytes);
    expect([...bytes.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]); // en-tête EBML (WebM)

    // Transcription simulée : moteur externe réglé sur le serveur simulé local. Attente selon la disponibilité réelle du
    // coffre lue par l'application (`vaultAvailable`, audit de recette Windows §4.2, MC32), stricte dans les deux cas :
    // sans coffre, la clé est refusée ; avec coffre, elle est enregistrée. Dans les deux cas, sans test réussi, la
    // connexion reste désactivée, l'aperçu d'envoi est refusé et rien ne part vers le serveur.
    const card = panel.locator('[data-recording^="capture-"]');
    await expect(card).toBeVisible();
    // Application installée : le moteur local est livré dans le paquet (fichiers épinglés par empreinte) ; la carte propose la
    // transcription sur ce poste, jamais « non installé » (seconde recette Windows, run 43733136882, D-231). Sources : le
    // moteur n'y est pas, la carte dit quoi faire.
    if (process.env.PROJECT_OS_E2E_EXECUTABLE) {
      await expect(card).toContainText('La transcription se fait sur ce poste : le son et le texte ne sont envoyés nulle part.');
      await expect(card.getByRole('button', { name: 'Transcrire', exact: true })).toBeVisible();
      await expect(card).not.toContainText('non installé');
    } else {
      await expect(card).toContainText('Aucun moteur de transcription activé');
    }
    const cfg = await api<{ id: string; rev: number; vaultAvailable: boolean }>(page, 'providers.create', { providerId: 'transcription-external', baseUrl: server.base.openai, model: 'modele-simule-a' });
    expect(typeof cfg.vaultAvailable).toBe('boolean');
    if (cfg.vaultAvailable) await expect(api(page, 'providers.setKey', { id: cfg.id, key: 'cle-factice' })).resolves.toBeDefined();
    else await expect(api(page, 'providers.setKey', { id: cfg.id, key: 'cle-factice' })).rejects.toThrow(/Aucun coffre chiffré n’est en service sur ce poste/);
    const after = await api<{ rev: number; hasKey: boolean; enabled: boolean; activationBlockers: string[] }>(page, 'providers.get', { id: cfg.id });
    expect(after.hasKey).toBe(cfg.vaultAvailable);
    expect(after.enabled).toBe(false);
    expect(after.activationBlockers).toContain('Lancez un test de connexion réussi sur ce réglage (adresse et modèle actuels).');
    expect(after.activationBlockers.includes('Enregistrez la clé du fournisseur (coffre du poste).')).toBe(!cfg.vaultAvailable);
    await expect(api(page, 'providers.enable', { id: cfg.id, rev: after.rev, consent: true })).rejects.toThrow(/ne peut pas être activée/);
    await expect(api(page, 'recordings.previewSend', { recordingId: recs[0]!.id, configId: cfg.id })).rejects.toThrow();
    expect(server.uploads).toHaveLength(0);
    expect(server.requests.filter((r) => r.path.endsWith('/audio/transcriptions'))).toHaveLength(0);
  } finally {
    await app.close();
    await server.close();
  }
});
