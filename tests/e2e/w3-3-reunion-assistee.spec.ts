/**
 * W3-3 (D-220, vague 3 de l’audit avant diffusion) — parcours transversal « réunion assistée, de la préparation au compte
 * rendu », joué **par l’écran** dans l’application assemblée (Electron réel) par une cheffe de projet : préparer (ordre du
 * jour, participants), tenir (console, écran public, saisie rapide, présences), accord d’enregistrement et capture (faux
 * périphérique de Chromium, fichier WAV), transcription (faux moteur), compte rendu par type, propositions examinées
 * (doublon, contradiction, source), éléments validés visibles dans toutes les vues, partage (communication à copier).
 * L’interface de programmation ne sert que pour lire l’état (jamais pour agir), sauf mention « décor ».
 * Pas de vrai micro, pas de vrai moteur, pas de Windows, aucune personne : ce garde prouve le chemin de l’écran.
 */
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { LOCAL_STT_MODEL_FILES, LOCAL_STT_VAD_FILE } from '../../src/core/providers/localStt';
import { cheminsChoisisEnv, isoToday, launch, menuComplet, sandbox, shot, type Sandbox, optionsCreation } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { pickPerson } from './helpers/personne';
import { ouvrirProjet, rubrique, nouveauProjet } from './helpers/espaces';
import { deplier, deplierOutilsReunion } from './helpers/blocs-replies';
import { fermerFiche } from './helpers/fiche';
import { ouvrirEcranPublic } from './helpers/ecran-public';

// Le saut « application empaquetée » ne porte que sur le premier essai (faux moteur, POS_STT_*) : l'essai de la présence remise à « Présent » (D2) se joue aussi sur le produit empaqueté.

/** Lecture de l’état par l’interface (jamais pour agir). */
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

/** WAV PCM 16 bits mono 48 kHz : deux tons, lu en boucle par le faux périphérique de Chromium. */
function fakeWav(path: string, seconds: number): void {
  const rate = 48_000;
  const n = rate * seconds;
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * (i < n / 2 ? 440 : 660) * i) / rate) * 12_000), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(data.length, 40);
  writeFileSync(path, Buffer.concat([h, data]));
}

async function lancer(s: Sandbox, wav: string): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({
    args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`, resolve('dist/main/main.js')],
    env: { ...process.env, PROJECT_OS_USER_DATA: s.userData, PROJECT_OS_WORKSPACES_DIR: s.workspaces, ...cheminsChoisisEnv() },
  });
  const page = await app.firstWindow();
  await menuComplet(page);
  page.on('pageerror', (e) => console.error('[erreur de l’interface]', e));
  await page.waitForLoadState('domcontentloaded');
  await page.setViewportSize({ width: 1366, height: 768 });
  return { app, page };
}

/** Mots qu’une personne non informaticienne ne doit pas lire (anglais, clé technique, vocabulaire interdit, apostrophe droite). */
const INTERDITS: [string, RegExp][] = [
  ['« (s) »', /\(s\)/],
  ['« Phase »', /\bPhases?\b/],
  ['« dérogation »', /d[ée]rogation/i],
  ['valeur technique', /\b(undefined|null|NaN)\b|\[object|\bbuiltin\./],
  ['clé technique', /\b[a-z]+_[a-z]+(?:_[a-z]+)*\b/],
  ['identifiant technique', /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/],
  ['anglais', /\b(Submit|Cancel|Loading|Save|Delete|Error|Warning|Failed|Open|Close|Next|Previous)\b/],
  ['apostrophe droite', /\p{L}'\p{L}/u],
];

/** Regarde l’écran comme la personne : aucun mot interdit dans le texte visible, aucun défilement horizontal à 1366 × 768. */
async function ecran(page: Page, nom: string): Promise<void> {
  const r = await page.evaluate(`(() => {
    const t = document.body.innerText;
    return { texte: t, large: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, w: document.documentElement.scrollWidth, c: document.documentElement.clientWidth };
  })()`) as { texte: string; large: boolean; w: number; c: number };
  for (const [libelle, re] of INTERDITS) {
    const m = r.texte.match(re);
    expect(m, `Écran « ${nom} » : ${libelle} visible (« ${m?.[0] ?? ''} », autour de : ${m ? r.texte.slice(Math.max(0, (m.index ?? 0) - 40), (m.index ?? 0) + 60).replace(/\n/g, ' ') : ''})`).toBeNull();
  }
  expect(r.large, `Écran « ${nom} » : défilement horizontal (${r.w} > ${r.c})`).toBe(false);
}

/** Le focus est visible : l’élément actif a un contour ou une ombre rendus. */
async function focusVisible(page: Page, nom: string): Promise<void> {
  const r = await page.evaluate(`(() => {
    const e = document.activeElement; if (!e || e === document.body) return 'aucun élément actif';
    const c = getComputedStyle(e);
    const contour = c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0;
    const ombre = c.boxShadow && c.boxShadow !== 'none';
    return contour || ombre ? 'ok' : 'pas de contour visible sur ' + e.tagName + ' « ' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40) + ' »';
  })()`) as string;
  expect(r, `Focus : ${nom}`).toBe('ok');
}

/** Rouvre l’écran de la réunion R-1 depuis la liste des projets (après une relance). */
async function ouvrirReunion(page: Page): Promise<void> {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Refonte intranet');
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.getByRole('navigation', { name: 'Réunions du projet' }).getByRole('button', { name: /R-1 / }).click();
}

test('réunion assistée : préparer, tenir, enregistrer, transcrire, rédiger, examiner, intégrer, partager — relance au milieu', async () => {
  test.skip(!!process.env.PROJECT_OS_E2E_EXECUTABLE, 'SAUTÉ : aiguillages POS_STT_* ignorés en empaqueté, faux moteur non injectable (CH-88)');
  test.setTimeout(300_000);
  const s = sandbox();
  const wsDir = join(s.workspaces, 'Espace réunion');
  const aujourdhui = isoToday();
  // Faux moteur de transcription (comme c2-transcription.spec.ts) et faux micro (comme recordings-micro.spec.ts).
  const engine = join(s.root, 'engine');
  mkdirSync(join(engine, 'models', 'whisper-small'), { recursive: true });
  mkdirSync(join(engine, 'vad'), { recursive: true });
  for (const f of Object.values(LOCAL_STT_MODEL_FILES)) writeFileSync(join(engine, 'models', 'whisper-small', f), 'factice');
  writeFileSync(join(engine, 'vad', LOCAL_STT_VAD_FILE), 'factice');
  const saved = { dir: process.env.POS_STT_ENGINE_DIR, worker: process.env.POS_STT_WORKER, delay: process.env.POS_STUB_DELAY_MS };
  process.env.POS_STT_ENGINE_DIR = engine;
  process.env.POS_STT_WORKER = resolve('tests/helpers/stt-worker-stub.cjs');
  process.env.POS_STUB_DELAY_MS = '1500';
  const wav = join(s.root, 'reunion-simulee.wav');
  fakeWav(wav, 8);
  const dialog = (page: Page) => page.getByRole('dialog');
  let { app, page } = await lancer(s, wav);
  try {
    // 1. Espace et projet, par l’écran.
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace réunion');
    await optionsCreation(page);
    await page.getByLabel('Dossier de l’Espace de travail').fill(wsDir);
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace réunion');
    await nouveauProjet(page);
    await page.getByRole('radio', { name: /Méthode simple/ }).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Refonte intranet');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    await expect(page.getByRole('heading', { name: /Refonte intranet/ })).toBeVisible();
    await ecran(page, 'projet neuf');

    // Une action ouverte, pour que le dossier de préparation la propose.
    await page.getByRole('button', { name: '+ Action' }).click();
    await dialog(page).getByLabel('Titre').fill('Recenser les besoins');
    await dialog(page).getByLabel('Échéance').fill(aujourdhui);
    await dialog(page).getByRole('button', { name: 'Créer' }).click();
    await expect(dialog(page)).toBeHidden();

    // 2. Préparer : planifier, ordre du jour, participants.
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    await ecran(page, 'planifier une réunion');
    // Sans objet, « Planifier » reste inactif (le champ est marqué obligatoire par une étoile) : rien n’est créé par erreur.
    await expect(dialog(page).getByRole('button', { name: 'Planifier' })).toBeDisabled();
    await expect(dialog(page)).toContainText('Objet *');
    await ecran(page, 'planifier sans objet');
    await dialog(page).getByLabel('Objet').fill('Comité de suivi');
    await dialog(page).getByRole('button', { name: 'Planifier' }).click();
    await expect(dialog(page)).toBeHidden();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await expect(r1).toBeVisible();
    await deplier(r1.locator('[data-prep-dossier]'));
    await r1.getByRole('button', { name: 'Ajouter à l’ordre du jour : A-1' }).click();
    // Entrée ne soumet rien tant que le bouton d'ajout est désactivé (ajout de A-1 en cours, plus long sous Windows).
    await expect(r1.locator('.meetings-agenda > li')).toHaveCount(1);
    for (const point of ['Hébergement', 'Planning de déploiement']) {
      await r1.getByLabel('Nouveau point').fill(point);
      await r1.getByLabel('Nouveau point').press('Enter'); // clavier : Entrée ajoute le point
      await expect(r1.locator('.meetings-agenda > li').filter({ hasText: point })).toBeVisible();
    }
    await expect(r1.locator('.meetings-agenda > li')).toHaveCount(3);
    await ecran(page, 'préparation');
    await shot(page, 'w3-3-01-preparation');

    // 3. Tenir : participants et présences, console de séance, notes, point incertain, saisie rapide, écran public.
    await r1.getByRole('tab', { name: 'Tenue' }).click();
    await r1.getByLabel('Nom du participant').fill('Alex');
    await r1.getByLabel('Nom du participant').press('Enter'); // clavier : Entrée ajoute le participant
    await expect(r1.locator('tr[data-participant="Alex"]')).toBeVisible();
    await r1.getByLabel('Nom du participant').fill('Dominique');
    await r1.locator('.meetings-part-more').evaluate((d) => ((d as unknown as { open: boolean }).open = true));
    await r1.getByLabel('Présence', { exact: true }).selectOption('excused');
    await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
    await r1.getByLabel('Nom du participant').fill('Sam');
    await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
    await expect(r1.locator('tr[data-participant="Sam"]')).toBeVisible();
    await expect(r1.locator('[data-console-current]')).toHaveText('A-1 — Recenser les besoins');
    await ecran(page, 'tenue');
    await shot(page, 'w3-3-02-tenue');

    // Clavier : le bouton « Suivant » se rejoint par Tab, s’active par Entrée, et son focus se voit.
    const suivant = r1.getByRole('button', { name: 'Suivant', exact: true });
    await r1.locator('[data-console]').getByRole('button', { name: 'Démarrer', exact: true }).focus();
    for (let i = 0; i < 8 && (await page.evaluate("(document.activeElement?.textContent ?? '').trim()")) !== 'Suivant'; i++) await page.keyboard.press('Tab');
    await expect(suivant).toBeFocused();
    await focusVisible(page, 'bouton Suivant de la console');
    await page.keyboard.press('Enter');
    await expect(r1.locator('[data-console-current]')).toHaveText('Hébergement');
    await r1.getByRole('button', { name: 'Précédent', exact: true }).click();
    const point1 = r1.locator('li.meetings-point').nth(0);
    await point1.getByRole('textbox').fill('Alex rédige le cahier des charges à partir des besoins recensés.');
    await point1.getByRole('button', { name: 'Enregistrer les notes' }).click();
    await expect(point1.getByText('Modifications non enregistrées')).toBeHidden();
    await suivant.click();
    const point2 = r1.locator('li.meetings-point').nth(1);
    await point2.getByRole('textbox').fill('Hébergement interne privilégié.');
    await point2.getByRole('button', { name: 'Enregistrer les notes' }).click();
    await expect(point2.getByText('Modifications non enregistrées')).toBeHidden();

    // Saisie rapide en séance : une décision créée tout de suite, et ajoutée à l’ordre du jour.
    await r1.getByRole('button', { name: 'Saisir un élément depuis « Hébergement »' }).click();
    await ecran(page, 'saisie rapide');
    await dialog(page).getByLabel('Nature de l’élément').selectOption({ label: 'Décision' });
    await dialog(page).getByLabel('Titre', { exact: false }).first().fill('Héberger l’intranet en interne');
    await dialog(page).getByRole('button', { name: 'Enregistrer l’élément' }).click();
    await expect(dialog(page)).toBeHidden();

    // Écran public : seulement le titre du point courant, jamais les notes ; fermeture par le bouton.
    const pub = await ouvrirEcranPublic(app, () => r1.locator('[data-public-start]').click());
    await expect(pub.locator('#titre')).toHaveText('Hébergement');
    expect(await pub.locator('body').innerText()).not.toContain('Hébergement interne privilégié');
    await ecran(pub, 'écran public');
    await r1.getByRole('button', { name: 'Arrêter la projection' }).click();
    await expect.poll(() => app.windows().length).toBe(1);

    // 4. Accord d’enregistrement et capture (faux périphérique de Chromium) : la notice d’abord, l’accord au premier geste.
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const meetingId = (await r1.locator('[data-recording-panel]').first().getAttribute('data-recording-panel'))!;
    const panneau = page.locator(`[data-recording-panel="${meetingId}"]`);
    await panneau.scrollIntoViewIfNeeded();
    await expect(panneau).toContainText('Aucun accord d’enregistrement en vigueur');
    await expect(panneau.getByRole('button', { name: 'Démarrer l’enregistrement' })).toBeDisabled();
    await expect(panneau).toContainText('À compléter avant d’enregistrer');
    await panneau.getByLabel('Finalité').fill('Rédiger le compte rendu de la réunion.');
    await panneau.getByRole('button', { name: 'Intérêt légitime' }).click();
    await pickPerson(panneau.getByLabel('Responsable'), 'Direction de projet');
    await panneau.getByLabel('À qui s’adresser').fill('Camille Test');
    await ecran(page, 'notice aux participants');
    await panneau.getByRole('button', { name: 'Enregistrer la notice' }).click();
    await expect(panneau.locator('[data-notice="saved"]')).toBeVisible();
    await panneau.getByLabel('Les participants ont reçu l’information ci-dessus').check();
    await panneau.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    const direct = panneau.locator('[data-capture]');
    await expect(direct).toHaveAttribute('data-capture', 'en-cours');
    await expect(panneau).toContainText('Enregistrement en cours');
    await expect(panneau).toContainText('Enregistrement accordé le');
    await page.waitForTimeout(2_000); // attente voulue : quelques secondes de son enregistrées avant la pause
    await panneau.getByRole('button', { name: 'Pause' }).click();
    await expect(direct).toHaveAttribute('data-capture', 'pause');
    await panneau.getByRole('button', { name: 'Reprendre' }).click();
    await expect(direct).toHaveAttribute('data-capture', 'en-cours');
    await page.waitForTimeout(2_000); // attente voulue : quelques secondes de son enregistrées avant l'arrêt
    await ecran(page, 'enregistrement en cours');
    await shot(page, 'w3-3-03-capture');
    await panneau.getByRole('button', { name: 'Arrêter et conserver' }).click();
    await expect(panneau.locator('[data-capture]')).toHaveCount(0);
    await expect.poll(async () => (await api<{ status: string }[]>(page, 'recordings.captures', { meetingId }))[0]?.status, { timeout: 15_000 }).toBe('finished');

    // 5. Relance de l’application au milieu du parcours : le son conservé, l’accord et la notice sont retrouvés.
    await app.close();
    ({ app, page } = await lancer(s, wav));
    await ouvrirReunion(page);
    await deplierOutilsReunion(page); // NOV-06 : rouverte sur « Préparation », les outils sont repliés
    const panneau2 = page.locator(`[data-recording-panel="${meetingId}"]`);
    await expect(panneau2).toContainText('Enregistrement accordé le');
    const carte = panneau2.locator('[data-recording^="capture-"]');
    await expect(carte).toBeVisible();
    await ecran(page, 'réunion rouverte après la capture');

    // 6. Transcription par le faux moteur : un geste, avancement, texte rattaché à la réunion.
    await carte.getByRole('button', { name: 'Transcrire', exact: true }).click();
    await expect(carte.locator('[data-transcript="1"] [data-transcript-text]')).toContainText('transcription locale simulée', { timeout: 60_000 });
    await expect(carte.locator('[data-transcript="1"]')).toContainText('Transcription n° 1');
    await carte.scrollIntoViewIfNeeded();
    await ecran(page, 'texte transcrit');
    await shot(page, 'w3-3-04-transcription');

    // La décision D-1 est prise en réunion : la cheffe de projet la passe à « décidée » dans la liste des décisions.
    await ongletProjet(page, 'Registre des décisions', { exact: true });
    await page.locator('.decision-register-table tr[data-item-ref="D-1"]').getByRole('button', { name: 'Héberger l’intranet en interne' }).click();
    await expect(dialog(page).getByLabel('Titre')).toBeVisible();
    await expect(dialog(page).locator('.transitions')).toContainText('Le champ « Décideur » doit être renseigné.'); // refus lisible, en français
    await pickPerson(dialog(page).getByLabel('Décideur'), 'Camille Test');
    await dialog(page).getByLabel('Date de décision').fill(aujourdhui);
    await dialog(page).getByRole('button', { name: 'Enregistrer la décision' }).click();
    await expect(dialog(page).locator('.transitions')).not.toContainText('Le champ « Décideur » doit être renseigné.');
    await dialog(page).getByRole('button', { name: 'Fermer', exact: true }).first().click();
    await expect(dialog(page)).toBeHidden();
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue

    // 7. Propositions depuis les notes : une action, un doublon d’une action existante, une décision qui contredit la décision D-1.
    const r1b = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1b.getByRole('tab', { name: 'Tenue' }).click();
    // Depuis la tranche B-1 du mandat D-288 (console de séance, reprise après coupure), la séance reprend au point laissé
    // avant la relance (« Hébergement ») et le dit ; la cheffe de projet revient au premier point par « Précédent ».
    await expect(r1b.locator('[data-seance-reprise]')).toContainText('Reprise au point « Hébergement »');
    await expect(r1b.locator('[data-console-current]')).toHaveText('Hébergement');
    await r1b.getByRole('button', { name: 'Précédent', exact: true }).click();
    await expect(r1b.locator('[data-console-current]')).toHaveText('A-1 — Recenser les besoins');
    for (let i = 0; i < 2; i++) await expect(r1b.locator('li.meetings-point').nth(0)).toBeVisible();
    await expect(r1b.locator('li.meetings-point').nth(0).getByRole('textbox')).toHaveValue('Alex rédige le cahier des charges à partir des besoins recensés.');
    // Clavier : Échap referme la fenêtre de proposition et rend le focus au bouton qui l’a ouverte ; Tab reste dans la fenêtre.
    const proposer = r1b.locator('li.meetings-point').nth(0).getByRole('button', { name: /^Proposer une action/ });
    await proposer.click();
    await page.keyboard.press('Tab');
    await focusVisible(page, 'dans la fenêtre de proposition');
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate("!!document.activeElement?.closest('[role=dialog]')"), 'le focus reste dans la fenêtre de proposition').toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await expect(proposer).toBeFocused();
    await proposer.click();
    await dialog(page).getByLabel('Nature de l’élément proposé').selectOption('action');
    await dialog(page).getByLabel('Intitulé').fill('Recenser les besoins');
    await expect(dialog(page).locator('[data-alert="duplicate_item"]')).toContainText('Doublon possible');
    await expect(dialog(page).locator('[data-alert="duplicate_item"]')).toContainText('A-1');
    await ecran(page, 'proposition avec doublon');
    await dialog(page).getByRole('button', { name: 'Enregistrer la proposition' }).click();
    await expect(dialog(page)).toBeHidden();
    await r1b.locator('li.meetings-point').nth(0).getByRole('button', { name: /^Proposer une action/ }).click();
    await dialog(page).getByLabel('Nature de l’élément proposé').selectOption('action');
    await dialog(page).getByLabel('Intitulé').fill('Rédiger le cahier des charges');
    await pickPerson(dialog(page).getByLabel('Responsable', { exact: true }), 'Alex');
    await dialog(page).getByLabel('Échéance').fill('2099-01-15');
    await expect(dialog(page).getByLabel('Extrait source (note de réunion)')).toHaveValue('Alex rédige le cahier des charges à partir des besoins recensés.');
    await dialog(page).getByRole('button', { name: 'Enregistrer la proposition' }).click();
    await expect(dialog(page)).toBeHidden();
    await r1b.getByRole('button', { name: 'Suivant', exact: true }).click();
    await r1b.locator('li.meetings-point').nth(1).getByRole('button', { name: /^Proposer une action/ }).click();
    await dialog(page).getByLabel('Nature de l’élément proposé').selectOption('decision');
    await dialog(page).getByLabel('Intitulé').fill('Héberger l’intranet chez un prestataire');
    await expect(dialog(page).locator('[data-alert="already_decided"]')).toContainText('Contradiction possible');
    await expect(dialog(page).locator('[data-alert="already_decided"]')).toContainText('D-1');
    await ecran(page, 'proposition avec contradiction');
    await shot(page, 'w3-3-05-contradiction');
    await dialog(page).getByRole('button', { name: 'Enregistrer la proposition' }).click();
    await expect(dialog(page)).toBeHidden();
    await expect(r1b.getByRole('tab', { name: /Propositions \(3 en attente\)/ })).toBeVisible();

    // 8. Examen : doublon rejeté avec motif, action modifiée puis acceptée, contradiction acceptée après vérification.
    await r1b.getByRole('tab', { name: /^Propositions/ }).click();
    const doublon = r1b.locator('li.meetings-proposal[data-proposal-title="Recenser les besoins"]');
    await expect(doublon).toContainText('Doublon possible');
    await expect(doublon).toContainText('depuis le point « A-1 — Recenser les besoins »');
    await expect(doublon).toContainText('Alex rédige le cahier des charges à partir des besoins recensés.'); // extrait source
    await ecran(page, 'examen des propositions');
    await shot(page, 'w3-3-06-examen');
    await doublon.getByRole('button', { name: 'Rejeter' }).click();
    await expect(doublon.getByRole('button', { name: 'Confirmer le rejet' })).toBeDisabled(); // motif obligatoire
    await doublon.getByLabel('Motif du rejet').fill('Déjà suivie sous la référence A-1');
    await doublon.getByRole('button', { name: 'Confirmer le rejet' }).click();
    await expect(r1b.locator('li.meetings-proposal[data-proposal-title="Recenser les besoins"]')).toHaveCount(0);

    const action = r1b.locator('li.meetings-proposal[data-proposal-title="Rédiger le cahier des charges"]');
    await action.getByRole('button', { name: 'Modifier puis accepter' }).click();
    await expect(dialog(page).getByLabel('Échéance')).toHaveValue('2099-01-15');
    await dialog(page).getByLabel('Échéance').fill(aujourdhui);
    await dialog(page).getByRole('button', { name: 'Accepter avec ces modifications' }).click();
    await expect(dialog(page)).toBeHidden();

    const decision = r1b.locator('li.meetings-proposal[data-proposal-title="Héberger l’intranet chez un prestataire"]');
    await expect(decision).toContainText('Contradiction possible');
    await decision.getByRole('button', { name: 'Accepter', exact: true }).click();
    await expect(decision.getByRole('group', { name: 'Confirmation de l’acceptation' })).toContainText('confirmez que vous les avez vérifiées');
    await decision.getByRole('button', { name: 'J’ai vérifié : accepter' }).click();
    await expect(r1b.locator('li.meetings-proposal')).toHaveCount(0);
    await expect(r1b.locator('tr[data-proposal-title="Recenser les besoins"]')).toContainText('Déjà suivie sous la référence A-1');
    await expect(r1b.locator('tr[data-proposal-title="Rédiger le cahier des charges"]')).toContainText('Acceptée A-2');
    await expect(r1b.locator('tr[data-proposal-title="Héberger l’intranet chez un prestataire"]')).toContainText('Acceptée D-2');
    await ecran(page, 'propositions examinées');

    // 9. L’élément validé est visible, sous la même référence, dans toutes les vues du projet.
    await ongletProjet(page, 'Actions', { exact: true });
    const ligne = page.locator('.view-list tr[data-item-ref="A-2"]');
    await expect(ligne).toContainText('Rédiger le cahier des charges');
    await expect(ligne).toContainText('Alex');
    await expect(page.locator('.view-list tr[data-item-ref="A-3"]')).toHaveCount(0); // le doublon rejeté n’a rien créé
    await ongletProjet(page, 'Kanban', { exact: true });
    await expect(page.locator('.kanban-card[data-item-ref="A-2"]')).toContainText('Rédiger le cahier des charges');
    await ongletProjet(page, 'Planning', { exact: true });
    await expect(page.locator('.timeline-row[data-item-ref="A-2"] .timeline-bar')).toBeVisible();
    await ongletProjet(page, 'Calendrier', { exact: true });
    await expect(page.locator(`td[data-date="${aujourdhui}"] [data-item-ref="A-2"]`)).toContainText('Rédiger le cahier des charges');
    await ongletProjet(page, 'Registre des décisions', { exact: true });
    await expect(page.locator('.decision-register-table tr[data-item-ref="D-2"]')).toContainText('Héberger l’intranet chez un prestataire');
    await ecran(page, 'décisions');
    await ongletProjet(page, 'Actions', { exact: true });
    await page.locator('.view-list tr[data-item-ref="A-2"]').getByRole('button', { name: 'Rédiger le cahier des charges' }).click();
    await expect(dialog(page)).toContainText('validée par Camille Test');
    await expect(dialog(page)).toContainText('modifiée avant validation');
    await ecran(page, 'fiche de l’action validée');
    await page.keyboard.press('Escape'); // clavier : Échap ferme la fiche
    await expect(dialog(page)).toBeHidden();

    // 10. Clore la réunion : un refus en français tant qu’une présence est inconnue, puis « Tenue ».
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.locator('.meetings-row[data-item-ref="R-1"]').click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    await r1b.getByRole('tab', { name: 'Tenue' }).click();
    await r1b.getByLabel('Chemin du fichier à joindre').fill(join(s.root, 'absent.txt'));
    await r1b.getByRole('button', { name: 'Joindre' }).click();
    await expect(r1b).toContainText('Fichier introuvable ou illisible.');
    await expect(r1b.getByLabel('Présence de Sam')).toHaveValue('present'); // arrivé « Présent » : la présence de Dominique ne s’est pas reportée
    await ecran(page, 'tenue avant clôture');
    // Refus en français tant qu’une présence est inconnue : Sam repasse à « Non renseignée », « Tenue » est refusée.
    await r1b.getByLabel('Présence de Sam').selectOption('unknown');
    await expect(r1b.getByLabel('Présence de Sam')).toHaveValue('unknown');
    await r1b.getByRole('button', { name: 'Fiche et statut' }).click();
    await dialog(page).getByRole('button', { name: 'Tenue', exact: true }).click();
    await expect(dialog(page)).toContainText('La présence de ce participant n’est pas qualifiée : Sam. Indiquez présent, excusé ou absent avant de tenir la réunion.');
    await expect(dialog(page).locator('[data-state="tenue"]')).toHaveCount(0);
    await ecran(page, 'clôture refusée (présence inconnue)');
    await fermerFiche(dialog(page));
    await expect(dialog(page)).toBeHidden();
    await expect(r1b.locator('[data-meeting-state="held"]')).toHaveCount(0);
    // Puis la présence est qualifiée, et « Tenue » est acceptée.
    await r1b.getByLabel('Présence de Sam').selectOption('absent');
    await expect(r1b.getByLabel('Présence de Sam')).toHaveValue('absent');
    await r1b.getByRole('button', { name: 'Fiche et statut' }).click();
    await dialog(page).getByRole('button', { name: 'Tenue', exact: true }).click();
    await expect(dialog(page).locator('[data-state="tenue"]')).toBeVisible();
    await fermerFiche(dialog(page));
    await expect(r1b.locator('[data-meeting-state="held"]')).toBeVisible();

    // 11. Compte rendu : brouillon du type, puis « Le texte parlé » classé par point.
    await r1b.getByRole('tab', { name: 'Compte rendu' }).click();
    await expect(r1b.getByLabel('Participants', { exact: true })).toHaveValue('Présents : Alex\nExcusés : Dominique\nAbsents : Sam');
    await expect(r1b.getByLabel('Faits et échanges')).toHaveValue(/Alex rédige le cahier des charges/);
    await expect(r1b.getByLabel('Décisions et actions validées')).toHaveValue(/A-2 \[Action\] Rédiger le cahier des charges/);
    await expect(r1b.getByLabel('Décisions et actions validées')).toHaveValue(/D-2 \[Décision\] Héberger l’intranet chez un prestataire/);
    await expect(r1b.getByLabel('Propositions en attente')).toHaveValue('');
    await ecran(page, 'compte rendu : brouillon');
    await shot(page, 'w3-3-08-brouillon');
    const mode = r1b.locator('[data-minutes-mode]');
    await mode.getByLabel('Le texte parlé').click();
    await expect(mode.getByLabel('Le texte parlé')).toBeChecked();
    const parle = mode.locator('[data-spoken]');
    await expect(parle).toContainText('transcription locale simulée');
    await parle.getByRole('button', { name: 'Un point commence ici' }).click();
    await parle.getByRole('button', { name: /^1\. / }).click();
    await expect(parle.locator('[data-marks-summary]')).toContainText('1 point sur 4 a un repère.');
    await expect(r1b.locator('[data-source-changed]')).toBeVisible(); // le brouillon n’est plus à jour : la publication est refusée
    await expect(r1b.getByRole('button', { name: 'Valider le compte rendu' })).toBeDisabled();
    await r1b.getByRole('button', { name: 'Régénérer à partir de la réunion' }).click();
    await r1b.getByRole('button', { name: 'Confirmer la régénération' }).click();
    await expect(r1b.getByLabel('Faits et échanges')).toHaveValue(/Texte parlé\s:\n\s+transcription locale simulée/);
    await ecran(page, 'compte rendu : texte parlé');
    await shot(page, 'w3-3-09-texte-parle');

    // 12. Relance au milieu : brouillon, repère et choix du texte parlé retrouvés ; puis publication.
    await app.close();
    ({ app, page } = await lancer(s, wav));
    await ouvrirReunion(page);
    const r1c = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1c.getByRole('tab', { name: 'Compte rendu' }).click();
    await expect(r1c.locator('[data-minutes-mode]').getByLabel('Le texte parlé')).toBeChecked();
    await expect(r1c.locator('[data-minutes-mode] [data-marks-summary]')).toContainText('1 point sur 4 a un repère.');
    await expect(r1c.getByLabel('Faits et échanges')).toHaveValue(/transcription locale simulée/);
    await expect(r1c.locator('[data-source-changed]')).toHaveCount(0);
    await r1c.getByRole('button', { name: 'Valider le compte rendu' }).click();
    const v1 = r1c.locator('details[data-version="1"]');
    await expect(v1).toContainText('Figée');
    await expect(v1).toContainText('A-2 [Action] Rédiger le cahier des charges');
    await expect(r1c.getByRole('button', { name: 'Valider la version 2' })).toBeDisabled();
    await ecran(page, 'compte rendu publié');
    await shot(page, 'w3-3-10-publie', { hideNotifications: true });

    // 13. Partager : communication « Compte rendu de réunion », texte à copier (rien n’est envoyé).
    await ongletProjet(page, 'Communications');
    await page.getByLabel('Partir d’un modèle').selectOption({ label: 'Compte rendu de réunion' });
    await page.getByRole('button', { name: 'Ajouter ce standard' }).click();
    await expect(page.getByLabel('Réunion du compte rendu')).toContainText('Comité de suivi');
    const apercu = page.locator('[data-comm="apercu"]');
    await expect(apercu).toContainText('Rédiger le cahier des charges');
    await expect(apercu).toContainText('Héberger l’intranet chez un prestataire');
    await expect(apercu).toContainText('transcription locale simulée');
    await ecran(page, 'communication : compte rendu');
    await shot(page, 'w3-3-11-communication');
    await page.getByRole('radio', { name: /Mail/ }).check();
    await page.getByRole('button', { name: 'Copier', exact: true }).click();
    await expect(page.getByText('Copié au format « Mail (objet + corps) »')).toBeVisible();
    const copie = await app.evaluate(({ clipboard }) => clipboard.readText());
    expect(copie).toMatch(/^Objet\s: /);
    expect(copie).toContain('Rédiger le cahier des charges');
    expect(copie).not.toMatch(/à compléter/i);

    // 14. Traces : le Journal et la rubrique « Enregistrements » parlent français, sans clé technique.
    const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
    await rubrique(nav, 'Journal');
    await expect(page.getByRole('heading', { name: 'Journal' })).toBeVisible();
    await expect(page.getByText('D-2 → R-1 (décision prise en réunion)').first()).toBeVisible();
    await expect(page.getByText('R-1 « Comité de suivi »').first()).toBeVisible();
    await ecran(page, 'Journal');
    await rubrique(nav, 'Enregistrements');
    await expect(page.getByRole('heading', { name: 'Enregistrements' }).first()).toBeVisible();
    await ecran(page, 'rubrique Enregistrements');

    await app.close();
  } finally {
    for (const [k, v] of [['POS_STT_ENGINE_DIR', saved.dir], ['POS_STT_WORKER', saved.worker], ['POS_STUB_DELAY_MS', saved.delay]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('tenue : le formulaire d’ajout d’un participant revient à « Présent » après chaque ajout (pas de présence reportée sur le suivant)', async () => {
  const s = sandbox();
  const { app, page } = await launch(s);
  try {
    await page.getByLabel('Nom de l’Espace de travail').fill('Espace présences');
    await optionsCreation(page);
    await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace présences'));
    await page.getByLabel('Votre nom').fill('Camille Test');
    await page.locator('#ws-password').fill('essai-chiffrement');
    await page.locator('#ws-password2').fill('essai-chiffrement');
    await page.locator('#ws-remember').check();
    await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
    await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
    await nouveauProjet(page);
    await page.getByRole('radio', { name: /Méthode simple/ }).check();
    await page.getByRole('button', { name: 'Continuer' }).click();
    await page.getByLabel('Nom du projet').fill('Refonte intranet');
    await page.getByRole('button', { name: 'Créer le projet' }).click();
    await ongletProjet(page, 'Réunions', { exact: true });
    await page.getByRole('button', { name: 'Planifier une réunion' }).click();
    await page.getByRole('dialog').getByLabel('Objet').fill('Comité de suivi');
    await page.getByRole('dialog').getByRole('button', { name: 'Planifier' }).click();
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await r1.getByRole('tab', { name: 'Tenue' }).click();
    await r1.getByLabel('Nom du participant').fill('Dominique');
    await r1.locator('.meetings-part-more').evaluate((d) => ((d as unknown as { open: boolean }).open = true));
    await r1.getByLabel('Présence', { exact: true }).selectOption('excused');
    await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
    await expect(r1.locator('tr[data-participant="Dominique"]')).toBeVisible();
    // Le participant suivant arrive « Présent » : la présence choisie pour Dominique ne se reporte pas sans que la personne le voie.
    await expect(r1.getByLabel('Présence', { exact: true })).toHaveValue('present');
    await r1.getByLabel('Nom du participant').fill('Sam');
    await r1.getByRole('button', { name: 'Ajouter le participant' }).click();
    await expect(r1.getByLabel('Présence de Sam')).toHaveValue('present');
  } finally {
    await app.close();
  }
});
