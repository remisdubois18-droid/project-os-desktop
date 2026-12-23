/** QA-003 : vrai MediaRecorder Chromium, source simulée, fin des pistes avant le clic (aucun matériel). */
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(async ([m, p]) => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!r.ok) throw new Error(r.error.message);
    return r.data as T;
  }, [method, params] as const);
}

type AudioStream = { getTracks(): { stop(): void }[] };
type MediaTestGlobal = { navigator: { mediaDevices: { getUserMedia(constraints: unknown): Promise<AudioStream> } }; auditStream: AudioStream };
type Captures = { status: string; bytes: number; seconds: number; recordingId: string | null }[];
for (const paused of [false, true]) for (const keep of [true, false]) {
  test(`fin des pistes ${paused ? 'en pause' : 'en cours'} puis ${keep ? 'conserver' : 'abandonner'} : arrêt observable, boutons utilisables, fragment cohérent`, async () => {
    const s = sandbox();
    const ws = join(s.workspaces, 'micro-interrompu');
    const { app, page } = await launch(s, { fakeMedia: true });
    try {
      await page.getByLabel('Nom de l’Espace de travail').fill('Micro interrompu');
      await page.getByLabel('Dossier de l’Espace de travail').fill(ws);
      await page.getByLabel('Votre nom').fill('Test audio');
      await page.locator('#ws-password').fill('essai-chiffrement');
      await page.locator('#ws-password2').fill('essai-chiffrement');
      await page.locator('#ws-remember').check();
      await page.getByRole('button', { name: 'Créer l’Espace de travail', exact: true }).click();
      await expect(page.locator('.sidebar-ws-name')).toBeVisible();
      if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
      const project = await api<{ id: string }>(page, 'projects.create', { name: 'Test interruption', methodKey: 'builtin.simple' });
      const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Réunion fictive', date: '2026-10-12' });
      await api(page, 'recordings.setNotice', { notice: { purpose: 'Test interruption', controller: 'Test', recipients: 'Test', contact: 'test@example.invalid', other: '' } });
      await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
      await rubrique(page, 'Projets');
      await ouvrirProjet(page, 'Test interruption', { exact: true });
      await ongletProjet(page, 'Réunions', { exact: true });
      await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 Réunion fictive/ }).click();
      await page.evaluate(() => {
        const host = globalThis as unknown as MediaTestGlobal;
        const original = host.navigator.mediaDevices.getUserMedia.bind(host.navigator.mediaDevices);
        host.navigator.mediaDevices.getUserMedia = async (constraints) => {
          const stream = await original(constraints);
          (globalThis as unknown as MediaTestGlobal).auditStream = stream;
          return stream;
        };
      });
      await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
      const panel = page.locator(`[data-recording-panel="${meeting.id}"]`);
      await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
      const caps = () => api<Captures>(page, 'recordings.captures', { meetingId: meeting.id });
      await expect.poll(async () => (await caps())[0]?.bytes ?? 0).toBeGreaterThan(0);
      if (paused) {
        await panel.getByRole('button', { name: 'Pause', exact: true }).click();
        await expect(panel.locator('[data-capture]')).toHaveAttribute('data-capture', 'pause');
      }
      await page.evaluate(() => (globalThis as unknown as MediaTestGlobal).auditStream.getTracks().forEach((track) => track.stop()));
      await expect(panel.locator('[data-capture]')).toHaveAttribute('data-capture', 'interrompue');
      await expect(panel).toContainText('Capture interrompue (micro fermé)');
      await expect(panel.getByRole('button', { name: 'Pause', exact: true })).toHaveCount(0);
      await expect(panel.getByRole('button', { name: 'Reprendre', exact: true })).toHaveCount(0);
      await expect(panel.getByRole('button', { name: 'Arrêter et conserver' })).toBeEnabled();
      await expect(panel.getByRole('button', { name: 'Abandonner', exact: true })).toBeEnabled();
      await expect.poll(async () => (await caps())[0]?.status).toBe('paused');
      const before = (await caps())[0]!;
      await page.waitForTimeout(1100); // attente voulue : vérification négative : la durée n'avance plus pendant 1,1 s
      expect((await caps())[0]!.seconds).toBe(before.seconds);
      await shot(page, `audit-audio-interruption-${paused ? 'pause' : 'active'}-${keep ? 'garder' : 'abandonner'}`);
      await panel.getByRole('button', { name: keep ? 'Arrêter et conserver' : 'Abandonner', exact: true }).click();
      await expect(panel.locator('[data-capture]')).toHaveCount(0);
      await expect.poll(async () => (await caps())[0]?.status).toBe(keep ? 'finished' : 'aborted');
      await expect(panel.getByRole('button', { name: 'Démarrer l’enregistrement' })).toBeEnabled();
      const recs = await api<{ size: number }[]>(page, 'recordings.list', { meetingId: meeting.id });
      expect(recs).toHaveLength(keep ? 1 : 0);
      const files = readdirSync(join(ws, 'files', 'recordings', meeting.id));
      expect(files.some((f) => f.endsWith('.project-os-partial'))).toBe(false);
      if (keep) {
        const audio = readFileSync(join(ws, 'files', 'recordings', meeting.id, files.find((f) => f.endsWith('.webm'))!));
        expect(audio.length).toBe(recs[0]!.size);
        expect(audio.length).toBe((await caps())[0]!.bytes);
        expect([...audio.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
      } else expect(files.filter((f) => f.endsWith('.webm'))).toEqual([]);
    } finally { await app.close(); }
  });
}
