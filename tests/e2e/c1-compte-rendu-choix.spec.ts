/**
 * C1-COMPTE-RENDU-CHOIX (UC-32, UC-31, UC-42) — parcours réel dans l'application assemblée : transcription locale par le
 * **moteur embarqué factice** (`tests/helpers/stt-worker-stub.cjs`, un seul passage de 1 s) → onglet « Compte rendu » →
 * choix « Le texte parlé » → repère de point → correction d'un passage → brouillon généré → texte repris sous le point →
 * publication → export Word ; puis espace d'équipe : seul « Mes notes » est proposé. Aucun vrai enregistrement, aucun vrai moteur.
 */
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_SAMPLE_RATE, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { launch, sandbox, shot } from './app';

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

test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'aiguillages POS_STT_* ignorés en empaqueté : moteur factice non injectable (CH-88)');

test('compte rendu au choix : texte parlé classé par point, correction, publication, export Word ; équipe : notes seules', async () => {
  const s = sandbox();
  const engine = join(s.root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of Object.values(LOCAL_STT_MODEL_FILES)) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', LOCAL_STT_VAD_FILE), 'factice');
  const saved = { dir: process.env.POS_STT_ENGINE_DIR, worker: process.env.POS_STT_WORKER };
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = resolve('tests/helpers/stt-worker-stub.cjs');
  const audio = join(s.root, 'comite.wav');
  writeFileSync(audio, Buffer.from(encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE), LOCAL_STT_SAMPLE_RATE)));
  try {
    const { app, page } = await launch(s);
    await page.getByLabel('Nom de l’espace').fill('Espace CR');
    await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Espace CR'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.getByRole('button', { name: 'Créer l’espace' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace CR');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Refonte', methodKey: 'builtin.simple' });
    const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-10-01' });
    await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Budget' });
    await api(page, 'recordings.setNotice', { notice: { purpose: 'CR du comité.', controller: 'Direction', recipients: 'Membres', contact: 'c@x.invalid', other: '' } });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });

    // 1. Moteur embarqué : auto-test, activation consentie (comme tests/e2e/local-stt.spec.ts).
    const nav = page.getByRole('navigation', { name: 'Navigation de l’espace' });
    await nav.getByRole('button', { name: 'Fournisseurs', exact: true }).click();
    await page.locator('[data-provider="transcription-local"]').getByRole('button', { name: 'Configurer…' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Tester le moteur embarqué' }).click();
    await expect(dialog.locator('[data-test-ok="oui"]')).toContainText('Test réussi', { timeout: 60_000 });
    await dialog.getByRole('button', { name: 'Fermer', exact: true }).last().click();
    const configRow = page.locator('tr[data-provider-config]').filter({ hasText: 'Transcription locale' });
    await configRow.getByRole('button', { name: 'Activer…' }).click();
    const consent = page.getByRole('dialog');
    await consent.getByLabel('J’accepte ce traitement de ces données sur ce poste.').check();
    await consent.getByRole('button', { name: 'Activer', exact: true }).click();
    await expect(configRow).toContainText('Activée');

    // 2. Import de l'audio puis transcription locale.
    await nav.getByRole('button', { name: 'Enregistrements', exact: true }).click();
    await page.getByLabel('Projet', { exact: true }).selectOption({ label: 'Refonte' });
    await page.getByLabel('Réunion', { exact: true }).selectOption({ index: 1 });
    await app.evaluate(({ dialog: d }, p) => {
      (d as unknown as Record<string, unknown>).showOpenDialog = async () => ({ canceled: false, filePaths: [p] });
    }, audio);
    await page.getByRole('button', { name: 'Importer un fichier audio…' }).click();
    const card = page.locator('[data-recording="comite.wav"]');
    await card.getByRole('button', { name: 'Voir le traitement local' }).click();
    const preview = card.locator('.recordings-preview');
    await preview.getByLabel('Je lance la transcription de cet audio sur ce poste, pour cette fois.').check();
    await preview.getByRole('button', { name: 'Transcrire sur ce poste' }).click();
    await expect(card.locator('[data-transcript="1"]')).toContainText('modèle « whisper-small-int8 »', { timeout: 60_000 });

    // 3. Onglet « Compte rendu » de la réunion : le bloc de choix, déplié (un texte parlé existe), « Mes notes » par défaut.
    await page.getByRole('link', { name: /Refonte/ }).first().click().catch(() => nav.getByText('Refonte').first().click());
    await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1.getByRole('tab', { name: 'Compte rendu' }).click();
    const mode = r1.locator('[data-minutes-mode]');
    await expect(mode).toHaveAttribute('open', '');
    await expect(mode.getByLabel('Mes notes')).toBeChecked();
    await shot(page, 'c1-01-bloc-choix-deplie');

    // 4. Choix « Le texte parlé » ; le résumé par une IA est grisé avec sa raison.
    await expect(mode.getByLabel('Un résumé rédigé par une IA')).toBeDisabled();
    await expect(mode).toContainText('Aucun service d’IA n’est activé pour les résumés');
    await mode.getByLabel('Le texte parlé').click(); // case contrôlée : l'état change après la réponse du module
    await expect(mode.getByLabel('Le texte parlé')).toBeChecked();
    const spoken = mode.locator('[data-spoken]');
    await expect(spoken).toContainText('Enregistrement retenu : comite.wav.');
    await expect(spoken.locator('[data-marks-summary]')).toContainText('Aucun repère de point');
    await expect(spoken).toContainText('transcription locale simulée');

    // 5. Repère : le point 1 commence au premier passage.
    await spoken.getByRole('button', { name: 'Un point commence ici' }).click();
    await spoken.getByRole('button', { name: '1. Budget' }).click();
    await expect(spoken.locator('[data-marks-summary]')).toContainText('1 point sur 1 a un repère.');
    await expect(spoken).toContainText('1. Budget — commence à 0:00');

    // 6. Correction d'un passage : une nouvelle version, l'original est gardé.
    await spoken.getByRole('button', { name: 'Corriger' }).click();
    await spoken.getByLabel('Texte du passage 1').fill('transcription locale corrigée à la main');
    await spoken.getByRole('button', { name: 'Enregistrer la correction' }).click();
    await expect(page.getByText(/Correction enregistrée : une nouvelle version du texte a été créée/)).toBeVisible();
    await expect(spoken).toContainText('corrigé à la main');
    await expect(spoken).toContainText('transcription locale corrigée à la main');
    await shot(page, 'c1-02-texte-parle-repere-correction');

    // 7. Brouillon : le texte repéré figure sous le point.
    await r1.getByRole('button', { name: 'Générer le brouillon' }).click();
    await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/1\. Budget\n\s+Texte parlé :\n\s+transcription locale corrigée à la main/);
    await expect(r1.getByLabel('Faits et échanges')).not.toHaveValue(/Texte parlé non classé/);
    await expect(mode).toContainText('Le brouillon actuel a été préparé à partir du texte parlé.');
    await shot(page, 'c1-03-brouillon-texte-parle');

    // 8. Un repère retiré rend le brouillon périmé : la publication est refusée jusqu'à la régénération.
    await spoken.getByRole('button', { name: 'Retirer le repère' }).click();
    await expect(r1.locator('[data-source-changed]')).toBeVisible();
    await expect(r1.getByRole('button', { name: 'Publier la version 1' })).toBeDisabled();
    await r1.getByRole('button', { name: 'Régénérer à partir de la réunion' }).click();
    await r1.getByRole('button', { name: 'Confirmer la régénération' }).click();
    await expect(r1.getByLabel('Faits et échanges')).toHaveValue(/Texte parlé non classé\n\s+transcription locale corrigée à la main/);

    // 9. Publication puis export Word.
    await r1.getByRole('button', { name: 'Publier la version 1' }).click();
    const version = r1.locator('details[data-version="1"]');
    await expect(version).toContainText('Figée');
    await expect(version).toContainText('transcription locale corrigée à la main');
    await version.getByLabel('Format').selectOption('docx');
    await version.getByRole('button', { name: 'Ranger dans la réunion' }).click();
    await expect(page.getByText(/Copie rangée dans la réunion : .*\.docx/)).toBeVisible();

    // 10. Espace d'équipe : seul « Mes notes » est proposé, le texte parlé n'est plus lu.
    await api(page, 'access.enableTeam', { confirm: true, accountName: 'Camille' });
    const info = await api<{ team: boolean; recordings: unknown[]; effectiveMode: string }>(page, 'meetings.minutesSource', { meetingId: meeting.id });
    expect(info).toMatchObject({ team: true, recordings: [], effectiveMode: 'notes' });
    await page.reload();
    await page.getByRole('link', { name: /Refonte/ }).first().click().catch(() => nav.getByText('Refonte').first().click());
    await page.getByRole('tab', { name: 'Réunions', exact: true }).click();
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    await r1.getByRole('tab', { name: 'Compte rendu' }).click();
    const team = r1.locator('[data-minutes-mode]');
    await expect(team.getByLabel('Mes notes')).toBeChecked();
    await expect(team.getByLabel('Le texte parlé')).toBeDisabled();
    await expect(team.getByLabel('Un résumé rédigé par une IA')).toBeDisabled();
    await expect(team).toContainText('Espace d’équipe');
    await expect(team.locator('[data-spoken]')).toHaveCount(0);
    await shot(page, 'c1-04-equipe-notes-seules');
    await app.close();
  } finally {
    if (saved.dir === undefined) delete process.env.POS_STT_ENGINE_DIR;
    else process.env.POS_STT_ENGINE_DIR = saved.dir;
    if (saved.worker === undefined) delete process.env.POS_STT_WORKER;
    else process.env.POS_STT_WORKER = saved.worker;
  }
});
