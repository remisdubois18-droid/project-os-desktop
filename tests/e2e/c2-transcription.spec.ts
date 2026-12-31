/**
 * C2 (UC-31) — chemin court de la transcription, application assemblée (Electron réel) avec le **faux moteur**
 * (`tests/helpers/stt-worker-stub.cjs`, fichiers de modèle factices) et le **faux micro** de Chromium. Aucun vrai moteur,
 * aucun vrai micro, aucun Windows : ce parcours prouve le chemin de l'écran, pas la qualité ni la vitesse du moteur réel.
 *
 * Parcours : espace neuf par le formulaire de l'accueil, projet « Méthode simple », deux réunions planifiées ;
 * - chemin par import : notice proposée (un passage reste à compléter : enregistrement refusé), notice complétée et
 *   enregistrée, case d'information, fichier importé (fenêtre de choix simulée), « Transcrire » prépare le moteur, la
 *   barre avance, résultat ; second fichier : quitter la réunion puis revenir pendant la transcription (le panneau se
 *   rattache), annulation confirmée dans la ligne, nouvelle tentative, résultat ;
 * - chemin par micro : démarrer, arrêter et conserver, « Transcrire », résultat ;
 * - le Journal montre l'annulation en français ; relance : transcriptions et accord conservés.
 * L'essai **compte ses propres clics** (de l'ouverture de l'écran de la réunion, notice enregistrée, au texte affiché) :
 * c'est un décompte de l'essai, pas un chronométrage ni une mesure sur une vraie personne.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_SAMPLE_RATE, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { encodeWavPcm16Mono } from '../../src/core/recordings/wav';
import { launch, sandbox, shot } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { rubrique } from './helpers/espaces';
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

// Les aiguillages `POS_STT_*` et `POS_STUB_*` sont ignorés par l'application installée (SEC-A-1, CH-88) : le faux moteur ne
// peut pas y être injecté ; l'essai est sauté, et le dit.
test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'SAUTÉ : aiguillages POS_STT_* ignorés en empaqueté, faux moteur non injectable (CH-88) ; essai joué sur les sources construites seulement');

/** Mots vus à l'écran pendant l'essai (observateur de mutations posé dans la page : une phrase brève n'est pas manquée). */
const WATCH = `(() => {
  window.__c2seen = window.__c2seen || [];
  const keys = ['Préparation du moteur (une seule fois)', 'Préparation du son', 'Repérage des passages parlés', 'Transcription en cours', 'Annulation en cours'];
  const look = () => { const t = document.body.innerText; for (const k of keys) if (t.includes(k) && !window.__c2seen.includes(k)) window.__c2seen.push(k); };
  new MutationObserver(look).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
  look();
})();`;
const seen = (page: Page) => page.evaluate('window.__c2seen || []') as Promise<string[]>;

async function openMeeting(page: Page, ref: string): Promise<void> {
  await rubrique(page, 'Projets');
  await page.getByRole('button', { name: 'Méthode simple' }).first().click();
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: new RegExp(`${ref} `) }).click();
}

test('transcription, chemin court : import et micro, moteur préparé en un geste, avancement, annulation, rattachement, Journal, relance', async () => {
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace court');
  const engine = join(s.root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of Object.values(LOCAL_STT_MODEL_FILES)) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', LOCAL_STT_VAD_FILE), 'factice');
  const saved = { dir: process.env.POS_STT_ENGINE_DIR, worker: process.env.POS_STT_WORKER, delay: process.env.POS_STUB_DELAY_MS };
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = resolve('tests/helpers/stt-worker-stub.cjs');
  process.env.POS_STUB_DELAY_MS = '6000'; // le faux moteur émet ses phases puis quatre lignes d'avancement sur ces 6 s
  // Un son par fichier : le même, importé deux fois, est reconnu et n'est pas ajouté.
  const wav = (name: string, sound = 0) => {
    const p = join(s.root, name);
    writeFileSync(p, Buffer.from(encodeWavPcm16Mono(new Float32Array(LOCAL_STT_SAMPLE_RATE * 2).fill(sound), LOCAL_STT_SAMPLE_RATE)));
    return p;
  };
  const first = wav('comite.wav');
  const second = wav('suite.wav', 0.01);

  let clicks = 0;
  const click = async (l: Locator) => {
    clicks++;
    await l.click();
  };
  const check = async (l: Locator) => {
    clicks++;
    await l.check();
  };

  try {
    let { app, page } = await launch(s, { fakeMedia: true });
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace court');
    await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace court');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Méthode simple', methodKey: 'builtin.simple' });
    const m1 = (await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité import', date: '2026-10-01' })).meeting.id;
    const m2 = (await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité micro', date: '2026-10-02' })).meeting.id;
    await page.evaluate(WATCH);

    // 1. Réunion 1 : le panneau « Transcription ». Le moteur est présent mais à préparer ; la notice proposée a des passages à compléter.
    await openMeeting(page, 'R-1');
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${m1}"]`);
    await expect(panel.getByRole('heading', { name: 'Transcription', exact: true })).toBeVisible();
    await expect(panel).toContainText('Moteur de transcription : à préparer');
    await expect(panel).toContainText('Prévenir les participants');
    await expect(panel).toContainText('Aucun accord d’enregistrement en vigueur');
    await expect(panel.getByRole('button', { name: 'Démarrer l’enregistrement' })).toBeDisabled();
    await expect(panel.getByRole('button', { name: 'Importer un fichier audio ou vidéo…' })).toBeDisabled();
    await panel.locator('[data-notice]').scrollIntoViewIfNeeded();
    await shot(page, 'c2-01-notice-proposee');
    const purpose = panel.getByLabel('Finalité');
    await expect(purpose).toHaveValue(/\[à compléter/);
    const save = panel.getByRole('button', { name: 'Enregistrer la notice' });
    await expect(save).toBeDisabled(); // enregistrement refusé : quatre passages à compléter
    await expect(panel).toContainText('À compléter avant d’enregistrer : Finalité, Base légale, Responsable, À qui s’adresser.');
    // D-1523 : la base légale se choisit d'un clic, puis se réécrit au besoin.
    await panel.getByRole('button', { name: 'Mission d’intérêt public' }).click();
    await expect(panel.getByLabel('Base légale', { exact: true })).toBeFocused();
    await expect(panel.getByLabel('Base légale', { exact: true })).toHaveValue(/^La mission d’intérêt public de notre organisation/);
    // Un clic de trop se corrige ; une phrase réécrite retire les boutons ; un champ vidé reste à compléter.
    await expect(panel.getByRole('button', { name: 'Mission d’intérêt public' })).toHaveAttribute('aria-pressed', 'true');
    await panel.getByLabel('Base légale', { exact: true }).fill('');
    await expect(panel).toContainText('À compléter avant d’enregistrer : Finalité, Base légale, Responsable, À qui s’adresser.');
    await panel.getByLabel('Base légale', { exact: true }).fill('La mission de service public du musée.');
    await expect(panel.getByRole('group', { name: 'Choisir la base légale' })).toHaveCount(0);
    await purpose.fill('Rédiger le compte rendu de la réunion.');
    await pickPerson(panel.getByLabel('Responsable'), 'Direction de projet');
    await expect(save).toBeDisabled(); // un passage reste : le contact
    await expect(panel).toContainText('À compléter avant d’enregistrer : À qui s’adresser.');
    await panel.getByLabel('À qui s’adresser').fill('Camille Test');
    await expect(save).toBeEnabled();
    await save.click();
    await expect(panel.locator('[data-notice="saved"]')).toBeVisible();
    await panel.locator('[data-notice]').scrollIntoViewIfNeeded();
    await shot(page, 'c2-02-accord-a-donner');

    // Mode de mesure (facultatif, désactivé par défaut) : activé avant de commencer, hors du décompte des clics.
    const measure = panel.locator('details.transcription-measure');
    await expect(measure).toHaveAttribute('data-measure', 'off');
    await expect(measure).toContainText('Garde, sur ce poste seulement, la durée et les erreurs de chaque transcription');
    await measure.locator('summary').click();
    await measure.getByLabel('Mesurer les prochaines transcriptions').click();
    await expect(measure).toHaveAttribute('data-measure', 'on');

    // 2. Chemin par import — clics comptés à partir d'ici (notice enregistrée) jusqu'au texte affiché.
    clicks = 0;
    await stubOpenDialog(app, first);
    await check(panel.getByLabel('Les participants ont reçu l’information ci-dessus'));
    await click(panel.getByRole('button', { name: 'Importer un fichier audio ou vidéo…' }));
    const card1 = panel.locator('[data-recording="comite.wav"]');
    await expect(card1).toBeVisible();
    await expect(panel).toContainText('Enregistrement accordé le');
    await expect(panel.getByLabel('Les participants ont reçu l’information ci-dessus')).toHaveCount(0); // case remise à faux, plus utile
    await expect(card1).toContainText('La transcription se fait sur ce poste : le son et le texte ne sont envoyés nulle part.');
    // Mandat D-288, r1-sources (RD-4d, CH-345) : une seule case, « Ne pas garder le son après la transcription », décochée ; aucun aperçu, aucune autre case.
    await expect(card1.getByRole('checkbox')).toHaveCount(1);
    await expect(card1.getByRole('checkbox', { name: 'Ne pas garder le son après la transcription' })).not.toBeChecked();
    await card1.scrollIntoViewIfNeeded();
    await shot(page, 'c2-03-pret');
    await click(card1.getByRole('button', { name: 'Transcrire', exact: true }));
    const bar = card1.locator('progress[aria-label="Avancement de la transcription"]');
    await expect(bar).toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => Number(await bar.getAttribute('value')), { timeout: 20_000 }).toBeGreaterThan(10);
    await card1.scrollIntoViewIfNeeded();
    await shot(page, 'c2-04-barre');
    await expect(card1.locator('[data-transcript="1"] [data-transcript-text]')).toContainText('transcription locale simulée', { timeout: 30_000 });
    await expect(card1.locator('[data-transcript="1"]')).toContainText('Transcription n° 1');
    await expect(card1.locator('[data-transcript="1"] [data-transcript-text]')).toBeFocused();
    await card1.scrollIntoViewIfNeeded();
    await shot(page, 'c2-05-resultat');
    const importClicks = clicks;
    console.log(`Décompte de l'essai (pas un chronométrage) : ${importClicks} clics, par import, de l'ouverture à l'affichage du texte (notice déjà enregistrée).`);
    expect(importClicks).toBeLessThanOrEqual(4);
    const mots = await seen(page);
    expect(mots).toEqual(expect.arrayContaining(['Préparation du moteur (une seule fois)', 'Préparation du son', 'Transcription en cours']));
    expect((await api<{ state: string }>(page, 'providers.localEngine', undefined)).state).toBe('ready');

    // 3. Second fichier : quitter la réunion pendant la transcription, revenir (le panneau se rattache), annuler, recommencer.
    await stubOpenDialog(app, second);
    await panel.getByRole('button', { name: 'Importer un fichier audio ou vidéo…' }).click();
    const card2 = panel.locator('[data-recording="suite.wav"]');
    await expect(card2).toBeVisible();
    await card2.getByRole('button', { name: 'Transcrire', exact: true }).click();
    const bar2 = card2.locator('progress[aria-label="Avancement de la transcription"]');
    await expect.poll(async () => Number(await bar2.getAttribute('value')), { timeout: 20_000 }).toBeGreaterThan(5);
    await rubrique(page, 'Projets');
    await openMeeting(page, 'R-1');
    const back = page.locator(`[data-recording-panel="${m1}"]`).locator('[data-recording="suite.wav"]');
    const bar3 = back.locator('progress[aria-label="Avancement de la transcription"]');
    await expect(bar3).toBeVisible({ timeout: 15_000 }); // rattaché : la vérité est le backend
    await back.scrollIntoViewIfNeeded();
    await shot(page, 'c2-06-rattachement');
    await back.getByRole('button', { name: 'Annuler la transcription' }).click();
    await expect(back).toContainText('Annuler la transcription ? Les passages déjà reçus, s’il y en a, seront gardés comme transcription partielle.');
    await back.scrollIntoViewIfNeeded();
    await shot(page, 'c2-07-confirmation');
    await back.getByRole('button', { name: 'Continuer' }).click();
    await expect(back).not.toContainText('Annuler la transcription ? Les passages déjà reçus, s’il y en a, seront gardés comme transcription partielle.');
    await back.getByRole('button', { name: 'Annuler la transcription' }).click();
    await back.getByRole('button', { name: 'Oui, annuler' }).click();
    await expect(back).toContainText('Transcription annulée : rien n’a été conservé.', { timeout: 15_000 });
    await back.scrollIntoViewIfNeeded();
    await shot(page, 'c2-08-annulee');
    expect((await api<{ transcripts: unknown[] }[]>(page, 'recordings.list', { meetingId: m1 })).map((r) => r.transcripts.length).sort()).toEqual([0, 1]);
    await back.getByRole('button', { name: 'Transcrire', exact: true }).click();
    await expect(back.locator('[data-transcript="1"] [data-transcript-text]')).toContainText('transcription locale simulée', { timeout: 40_000 });

    // 4. Le Journal montre l'annulation, en français et sans identifiant.
    await rubrique(page, 'Journal');
    await expect(page.getByRole('heading', { name: 'Journal' })).toBeVisible();
    await expect(page.getByText('Transcription annulée', { exact: false }).first()).toBeVisible();
    await shot(page, 'c2-09-journal');

    // 5. Chemin par micro (faux périphérique de Chromium) : réunion 2, notice déjà enregistrée pour l'espace.
    await openMeeting(page, 'R-2');
    const panel2 = page.locator(`[data-recording-panel="${m2}"]`);
    await expect(panel2).toContainText('Aucun accord d’enregistrement en vigueur');
    clicks = 0;
    await check(panel2.getByLabel('Les participants ont reçu l’information ci-dessus'));
    await click(panel2.getByRole('button', { name: 'Démarrer l’enregistrement' }));
    // Au moins deux secondes captées et des octets écrits (état affiché), plutôt qu'une durée fixe (QA-N06).
    await expect(panel2.locator('[data-capture="en-cours"]')).toContainText(/00:(0[2-9]|[1-5]\d) — [1-9]\d* Ko écrits/, { timeout: 30_000 });
    await panel2.locator('[data-step="source"]').scrollIntoViewIfNeeded();
    await shot(page, 'c2-10-micro');
    await click(panel2.getByRole('button', { name: 'Arrêter et conserver' }));
    const card3 = panel2.locator('[data-recording]').first();
    await expect(card3).toBeVisible({ timeout: 20_000 });
    await expect(card3).toContainText('La transcription se fait sur ce poste');
    await click(card3.getByRole('button', { name: 'Transcrire', exact: true }));
    await expect(card3.locator('[data-transcript="1"] [data-transcript-text]')).toContainText('transcription locale simulée', { timeout: 40_000 });
    const microClicks = clicks;
    console.log(`Décompte de l'essai (pas un chronométrage) : ${microClicks} clics, par micro, de l'ouverture à l'affichage du texte (notice déjà enregistrée).`);
    expect(microClicks).toBeLessThanOrEqual(4);

    // Mesure : une ligne par transcription (réussie, annulée), des nombres seulement ; résumé copié ; effacement ; Journal.
    const measure2 = panel2.locator('details.transcription-measure');
    await measure2.locator('summary').click();
    await expect(measure2.locator('.transcription-measure-table tbody tr')).toHaveCount(4);
    await expect(measure2).toContainText('Annulée');
    await expect(measure2).toContainText('Réussie');
    await measure2.scrollIntoViewIfNeeded();
    await shot(page, 'c2-13-mesure');
    await measure2.getByRole('button', { name: 'Copier le résumé' }).click();
    await expect(measure2).toContainText('Résumé copié');
    const rows = await api<{ rows: { outcome: string }[] }>(page, 'recordings.measures', undefined);
    expect(JSON.stringify(rows)).not.toMatch(/comite|suite\.wav|Comité|Camille|transcription locale simulée/);
    await measure2.getByRole('button', { name: 'Effacer les mesures' }).click();
    await expect(measure2).toContainText('Aucune mesure pour l’instant.');
    await rubrique(page, 'Journal');
    await expect(page.getByText('Mesure de la transcription réglée').first()).toBeVisible();

    // 6. Relance de l'application : transcriptions et accord conservés.
    await app.close();
    ({ app, page } = await launch(s, { fakeMedia: true }));
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace court');
    const after = await api<{ id: string; meetingId: string; transcripts: unknown[] }[]>(page, 'recordings.list', { projectId: project.id });
    expect(after.filter((r) => r.meetingId === m1).map((r) => r.transcripts.length).sort()).toEqual([1, 1]);
    expect(after.filter((r) => r.meetingId === m2).map((r) => r.transcripts.length)).toEqual([1]);
    for (const m of [m1, m2]) expect((await api<{ recordingConsent: unknown }>(page, 'recordings.meeting', { meetingId: m })).recordingConsent).not.toBeNull();
    await openMeeting(page, 'R-1');
    await expect(page.locator(`[data-recording-panel="${m1}"]`).locator('[data-transcript-text]').first()).toContainText('transcription locale simulée');
    await app.close();
  } finally {
    for (const [k, v] of [['POS_STT_ENGINE_DIR', saved.dir], ['POS_STT_WORKER', saved.worker], ['POS_STUB_DELAY_MS', saved.delay]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('moteur non installé : la phrase, la marche à suivre et les détails techniques repliés ; rien ne se lance', async () => {
  const s = sandbox();
  const saved = { dir: process.env.POS_STT_ENGINE_DIR, worker: process.env.POS_STT_WORKER };
  process.env.POS_STT_ENGINE_DIR = join(s.root, 'engine-absent'); // dossier du moteur absent
  process.env.POS_STT_WORKER = resolve('tests/helpers/stt-worker-stub.cjs');
  try {
    const { app, page } = await launch(s);
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace sans moteur');
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace sans moteur'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace sans moteur');
    const project = await api<{ id: string }>(page, 'projects.create', { name: 'Méthode simple', methodKey: 'builtin.simple' });
    const m = (await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité', date: '2026-10-01' })).meeting.id;
    await openMeeting(page, 'R-1');
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${m}"]`);
    await expect(panel).toContainText('Moteur de transcription non installé : voici comment faire');
    await expect(panel.locator('ol.transcription-steps li')).toHaveCount(3);
    const details = panel.locator('.transcription-engine details');
    await expect(details.locator('summary')).toHaveText('Détails techniques');
    await expect(details.locator('.transcription-technical')).toBeHidden(); // replié
    await panel.locator('.transcription-engine').scrollIntoViewIfNeeded();
    await shot(page, 'c2-12-moteur-non-installe');
    await expect(panel.getByRole('button', { name: 'Transcrire', exact: true })).toHaveCount(0);
    await app.close();
  } finally {
    for (const [k, v] of [['POS_STT_ENGINE_DIR', saved.dir], ['POS_STT_WORKER', saved.worker]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
