/**
 * IA-ANON, relance 1 (UC-31, UC-41) — dans l'application assemblée : avant d'envoyer un enregistrement à une
 * transcription **en ligne**, l'écran prévient que la voix part telle quelle (réponse du propriétaire : « Prévenir
 * avant »), au-dessus de la case d'accord ; rien ne part à l'aperçu ; pour le moteur de ce poste, l'avertissement n'est
 * pas montré. Même moyen d'essai « hors du poste » que les autres parcours du chantier (adresse réseau de la machine) ;
 * coffre applicatif pour la clé (poste sans trousseau), comme `fin-b2-transcription-externe`.
 */
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { VOICE_NOT_MASKED } from '../../src/core/providers/anonymize-voice';
import { LOCAL_STT_SAMPLE_RATE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { launch, sandbox, shot } from './app';
import { ok } from './helpers/fin-b2-api';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';

const lanAddress = (): string | null =>
  Object.values(networkInterfaces())
    .flat()
    .find((i) => i && !i.internal && i.family === 'IPv4')?.address ?? null;

/** Service de l'essai : liste de modèles seulement ; tout autre appel (un envoi d'audio) est compté. */
async function startOnlineServer() {
  const posts: string[] = [];
  const server = createServer((req, res) => {
    req.on('data', () => undefined);
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      if (req.method !== 'GET') posts.push(req.url ?? '');
      res.end(JSON.stringify({ data: [{ id: 'modele-simule-a' }] }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '0.0.0.0', resolve));
  return { port: (server.address() as AddressInfo).port, posts, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

test('transcription en ligne : « la voix part telle quelle » est dit avant la case d’accord ; absent pour le moteur de ce poste', async () => {
  test.setTimeout(180_000);
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillage PROJECT_OS_NO_KEYRING ignoré en empaqueté (CH-88) : essai joué sur les sources construites');
  const address = lanAddress();
  expect(address !== null || process.env.PROJECT_OS_REQUIRE_ACCESS !== '1', 'PROJECT_OS_REQUIRE_ACCESS=1 : ce parcours exige une interface réseau hors boucle locale (service « hors du poste ») ; aucune sur cette machine.').toBe(true);
  test.skip(address === null, 'Aucune interface réseau hors boucle locale sur cette machine : le service « hors du poste » ne peut pas être simulé.');
  const server = await startOnlineServer();
  const s = sandbox();
  const { app, page } = await launch(s, { noKeyring: true });
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace voix');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace voix'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace voix');
    const project = await ok<{ id: string }>(page, 'projects.create', { name: 'Projet voix', methodKey: 'builtin.simple' });
    const { meeting } = await ok<{ meeting: { id: string; ref: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité de pilotage', date: '2026-10-01' });
    await ok(page, 'recordings.setNotice', { notice: { purpose: 'Rédiger le compte rendu.', controller: 'Direction de projet', recipients: 'Équipe projet et moteur de transcription externe', contact: 'Camille Test', other: '' } });
    const dir = join(s.root, 'audio');
    mkdirSync(dir, { recursive: true });
    const wav = join(dir, 'comite.wav');
    writeFileSync(wav, Buffer.from(encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE * 2), LOCAL_STT_SAMPLE_RATE)));
    await ok(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
    await ok(page, 'recordings.importAudio', { meetingId: meeting.id, sourcePath: wav });
    await ok(page, 'vault.create', { password: 'mot-de-passe-coffre-ia-anon' });
    const created = await ok<{ id: string }>(page, 'providers.create', { providerId: 'transcription-external', baseUrl: `http://${address}:${server.port}/v1`, model: 'modele-simule-a', options: { allowInsecure: true } });
    await ok(page, 'providers.setKey', { id: created.id, key: 'sk-cle-factice-IAANON-voix' });
    await ok(page, 'providers.test', { id: created.id });
    const tested = await ok<{ id: string; rev: number }>(page, 'providers.get', { id: created.id });
    const config = await ok<{ id: string; sendsOutside: boolean }>(page, 'providers.enable', { id: tested.id, rev: tested.rev, consent: true });
    expect(config.sendsOutside).toBe(true);

    await rubrique(page, 'Projets');
    await ouvrirProjet(page, 'Projet voix');
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /Comité de pilotage/ }).click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const card = page.locator(`[data-recording-panel="${meeting.id}"]`).locator('[data-recording="comite.wav"]');
    await expect(card).toBeVisible();
    const where = card.getByLabel('Où transcrire ?');
    const hasLocal = (await where.count()) > 0;
    if (hasLocal) {
      // Moteur de ce poste : aucun avertissement sur la voix.
      await where.selectOption({ label: 'Sur ce poste' });
      await expect(card.locator('[data-voice-warning]')).toHaveCount(0);
      await where.selectOption({ index: 1 });
    }
    // Avant l'aperçu : rien n'est dit ni envoyé.
    await expect(card.locator('[data-voice-warning]')).toHaveCount(0);
    await card.getByRole('button', { name: 'Voir les données envoyées' }).click();
    const warning = card.locator('[data-voice-warning]');
    await expect(warning).toBeVisible();
    await expect(warning).toHaveText(VOICE_NOT_MASKED);
    const checkbox = card.getByRole('checkbox', { name: /J’accepte l’envoi de cet audio/ });
    await expect(checkbox).not.toBeChecked();
    // L'avertissement est au-dessus de la case d'accord, dans le même aperçu.
    const order = await card.locator('.recordings-preview').evaluate((el) => {
      const w = el.querySelector('[data-voice-warning]');
      const c = el.querySelector('input[type="checkbox"]');
      return w && c ? (w.compareDocumentPosition(c) & 4) !== 0 : false;
    });
    expect(order).toBe(true);
    await expect(card.getByRole('button', { name: 'Envoyer et transcrire' })).toBeDisabled();
    expect(server.posts).toHaveLength(0);
    await shot(page, 'ia-anon-13-voix-avertissement');
    if (hasLocal) {
      await where.selectOption({ label: 'Sur ce poste' });
      await expect(card.locator('[data-voice-warning]')).toHaveCount(0);
    }
  } finally {
    await app.close();
    await server.close();
  }
});
