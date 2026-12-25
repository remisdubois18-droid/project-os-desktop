/**
 * Mandat D-288, tranche rd-0e (RD-0e ; RD-2b en partie ; suites de r1-panne) — son du poste pendant une visio tenue dans
 * l'outil d'un autre, dans l'application assemblée, source audio simulée de Chromium (aucun micro réel).
 *
 * Limite connue : sous Linux, Electron ne capte pas le son du système (Windows seulement ; macOS à vérifier). Ce
 * parcours prouve la garde (demande d'écran refusée hors capture armée avec le son du poste, jamais l'écran), le choix de
 * la source avant la séance, le refus du son du poste, et le mélange avec un **flux simulé** donné à la place de la
 * demande d'écran ; la preuve réelle reste Q12 (poste Windows).
 *
 * (a) garde : demande d'écran refusée sans capture, et pendant une capture du micro seul ; accordée pendant une capture
 *     avec le son du poste, sans jamais l'image de l'écran ;
 * (b) Claire choisit « Micro et son du poste » dans « Avant la séance », projette, démarre : le son du poste (simulé) est
 *     mêlé au micro, l'image simulée est arrêtée aussitôt ; pause puis panne du micro : la salle lit « interrompu » ;
 * (c) son du poste refusé : message clair, capture abandonnée, rien n'est enregistré ; « Micro seul » enregistre.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { IPC_INVOKE_CHANNEL, type ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplier, deplierOutilsReunion } from './helpers/blocs-replies';
import { ouvrirEcranPublic } from './helpers/ecran-public';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(async ([m, p]) => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!r.ok) throw new Error(r.error.message);
    return r.data as T;
  }, [method, params] as const);
}

async function preparer(page: Page, s: Sandbox): Promise<string> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace visio');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace visio'));
  await page.getByLabel('Votre nom').fill('Claire Exemple');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail', exact: true }).click();
  await expect(page.locator('.sidebar-ws-name')).toBeVisible();
  if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey: 'builtin.simple' });
  const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Visio du prestataire', date: '2026-12-11' });
  await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title: 'Planning' });
  await api(page, 'recordings.setNotice', { notice: { purpose: 'Comité fictif', controller: 'Service fictif', recipients: 'Équipe projet', contact: 'contact@example.invalid', other: '' } });
  await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes', { exact: true });
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  return meeting.id;
}

/** Ce que l'écran dit de la fin d'un enregistrement, même un instant : message de fin, bandeaux « restée ouverte » et « interrompue ». */
const FIN_RELEVEE = `(() => {
  window.finRelevee = [];
  new MutationObserver(() => {
    for (const e of document.querySelectorAll('[data-capture="fin"], [data-capture-orphan], [data-capture-interrupted]')) {
      const dit = e.textContent.trim();
      if (!window.finRelevee.includes(dit)) window.finRelevee.push(dit);
    }
  }).observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
})()`;

/** À l'arrêt, l'enregistreur livre un dernier morceau reconnaissable, que la partie locale refuse ; les autres passent. */
async function refuserLeDernierMorceau(app: ElectronApplication, page: Page): Promise<void> {
  await app.evaluate(({ ipcMain }, channel) => {
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const original = handlers.get(channel)!;
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, payload: { method?: string; params?: { chunk?: Uint8Array } }) =>
      payload?.method === 'recordings.appendCapture' && Buffer.from(payload.params?.chunk ?? []).toString() === 'DERNIER-MORCEAU' ? { ok: false, error: { code: 'INTERNAL', message: 'Panne simulée pour l’essai.' } } : original(event, payload),
    );
  }, IPC_INVOKE_CHANNEL);
  await page.evaluate(`(() => {
    const arret = MediaRecorder.prototype.stop;
    MediaRecorder.prototype.stop = function () {
      this.dispatchEvent(new BlobEvent('dataavailable', { data: new Blob(['DERNIER-MORCEAU']) }));
      return arret.call(this);
    };
  })()`);
}

type Essai = { ok: boolean; name?: string | undefined; audio?: number; video?: number; surface?: string | null };
/** Vraie demande d'écran de la page (aucune substitution) : refus ou pistes reçues, aussitôt arrêtées. */
async function demandeEcran(page: Page): Promise<Essai> {
  return page.evaluate(async () => {
    type Track = { kind: string; stop(): void; getSettings(): { displaySurface?: string } };
    const md = (navigator as unknown as { mediaDevices: { getDisplayMedia(c: unknown): Promise<{ getTracks(): Track[] }> } }).mediaDevices;
    try {
      const st = await md.getDisplayMedia({ video: true, audio: true });
      const tracks = st.getTracks();
      const video = tracks.filter((t) => t.kind === 'video');
      const out = { ok: true, audio: tracks.filter((t) => t.kind === 'audio').length, video: video.length, surface: video[0]?.getSettings().displaySurface ?? null };
      tracks.forEach((t) => t.stop());
      return out;
    } catch (e) {
      return { ok: false, name: (e as Error).name };
    }
  });
}

/** Demande de l'écran par `getUserMedia` (source `desktop` de Chromium) : ne doit jamais aboutir. */
async function ecranParGetUserMedia(page: Page): Promise<Essai> {
  return page.evaluate(async () => {
    const md = (navigator as unknown as { mediaDevices: { getUserMedia(c: unknown): Promise<{ getTracks(): { stop(): void }[] }> } }).mediaDevices;
    try {
      const st = (await md.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: 'desktop' } } })) as unknown as { getTracks(): { kind: string; label: string; stop(): void; getSettings(): { displaySurface?: string; width?: number } }[] };
      const tracks = st.getTracks();
      const v = tracks.filter((t) => t.kind === 'video');
      tracks.forEach((t) => t.stop());
      return { ok: true, video: v.length, audio: tracks.length - v.length, surface: v[0]?.getSettings().displaySurface ?? null, name: v[0]?.label };
    } catch (e) {
      return { ok: false, name: (e as Error).name };
    }
  });
}

/**
 * Flux simulé à la place de la demande d'écran : une image (toile) et un son (oscillateur), comme ce que rend le poste
 * Windows (image de la fenêtre et son `loopback`). `refus` : la demande est refusée. Les flux du micro sont gardés pour
 * simuler la panne.
 */
async function simulerSonDuPoste(page: Page, refus = false) {
  await page.evaluate((refuser) => {
    const g = globalThis as unknown as Record<string, unknown> & { navigator: { mediaDevices: Record<string, (c: unknown) => Promise<unknown>> } };
    const md = g.navigator.mediaDevices;
    const gum = md.getUserMedia!.bind(md);
    g.__micros = [];
    md.getUserMedia = async (c: unknown) => {
      const st = await gum(c);
      (g.__micros as unknown[]).push(st);
      return st;
    };
    g.__ecrans = [];
    md.getDisplayMedia = async () => {
      if (refuser) throw new DOMException('Permission denied by system', 'NotAllowedError');
      const W = globalThis as unknown as { AudioContext: new () => { createOscillator(): { connect(d: unknown): void; start(): void }; createMediaStreamDestination(): { stream: { getAudioTracks(): unknown[] } } }; MediaStream: new (t: unknown[]) => unknown; document: { createElement(t: string): { getContext(k: string): unknown; captureStream(f: number): { getVideoTracks(): unknown[] } } } };
      const ctx = new W.AudioContext();
      const osc = ctx.createOscillator();
      const dest = ctx.createMediaStreamDestination();
      osc.connect(dest);
      osc.start();
      const canvas = W.document.createElement('canvas');
      canvas.getContext('2d');
      const st = new W.MediaStream([...canvas.captureStream(5).getVideoTracks(), ...dest.stream.getAudioTracks()]);
      (g.__ecrans as unknown[]).push(st);
      return st;
    };
  }, refus);
}

async function etatSimule(page: Page) {
  return page.evaluate(() => {
    type Tr = { kind: string; readyState: string };
    const g = globalThis as unknown as { __ecrans: { getTracks(): Tr[] }[] };
    return g.__ecrans.map((s) => s.getTracks().map((t) => `${t.kind}:${t.readyState}`).sort().reverse());
  });
}

async function couperMicro(page: Page) {
  await page.evaluate(() => {
    const g = globalThis as unknown as { __micros: { getTracks(): { stop(): void; dispatchEvent(e: Event): boolean }[] }[] };
    const flux = g.__micros.at(-1);
    if (!flux) throw new Error('aucun flux du micro intercepté');
    // `stop()` n'émet pas « ended » sur la piste elle-même (spécification) : le débranchement l'émet ; on le reproduit.
    for (const t of flux.getTracks()) {
      t.stop();
      t.dispatchEvent(new Event('ended'));
    }
  });
}

async function projeter(app: ElectronApplication, r1: Locator): Promise<Page> {
  const pub = await ouvrirEcranPublic(app, () => r1.locator('[data-public-start]').click());
  await expect(pub.locator('#titre')).toHaveText('Planning');
  return pub;
}

type Cap = { id: string; status: string; bytes: number; audioSource?: string; gaps?: { kind: string; to: string | null }[] | null };

test('rd-0e (a) : garde — demande d’écran refusée hors capture avec le son du poste, jamais l’écran', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    const meetingId = await preparer(page, s);
    expect(await demandeEcran(page)).toMatchObject({ ok: false });
    // Capture du micro seul : le micro est accordé, la demande d'écran reste refusée.
    const micro = await api<{ id: string }>(page, 'recordings.startCapture', { meetingId, mimeType: 'audio/webm', audioSource: 'microphone' });
    expect(await demandeEcran(page)).toMatchObject({ ok: false });
    await api(page, 'recordings.abortCapture', { captureId: micro.id });
    // Capture avec le son du poste : la demande passe la garde ; jamais l'écran ni une autre fenêtre (au plus la fenêtre
    // de Project OS, que l'interface arrête aussitôt). Sous Linux, le son du système n'existe pas : refus ou aucune piste.
    const sys = await api<{ id: string }>(page, 'recordings.startCapture', { meetingId, mimeType: 'audio/webm', audioSource: 'microphone+system' });
    const r = await demandeEcran(page);
    test.info().annotations.push({ type: 'demande d’écran (Linux)', description: JSON.stringify(r) });
    // Accordée : le son (sous Linux, pas celui du système) et l'image de la seule fenêtre de Project OS (`browser`).
    expect(r).toMatchObject({ ok: true, video: 1, surface: 'browser' });
    expect(r.audio ?? 0).toBeGreaterThanOrEqual(1);
    // Une seule demande par capture (relecture) : une seconde demande d'écran, ou une demande de l'écran par la voie
    // `getUserMedia` (source `desktop`, qui ne passe pas par le gestionnaire de demande d'écran), est refusée.
    expect(await demandeEcran(page)).toMatchObject({ ok: false });
    expect(await ecranParGetUserMedia(page)).toMatchObject({ ok: false });
    await api(page, 'recordings.abortCapture', { captureId: sys.id });
    expect(await demandeEcran(page)).toMatchObject({ ok: false });
  } finally {
    await app.close();
  }
});

test('rd-0e (d) : getUserMedia « desktop » lancé avant la demande de l’interface — ce qu’il obtient, puis la demande de l’interface refusée', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    const meetingId = await preparer(page, s);
    const sys = await api<{ id: string }>(page, 'recordings.startCapture', { meetingId, mimeType: 'audio/webm', audioSource: 'microphone+system' });
    // La permission sans type est à usage unique : ce premier appel la consomme, quelle que soit sa voie.
    const devance = await ecranParGetUserMedia(page);
    test.info().annotations.push({ type: 'getUserMedia desktop avant la demande de l’interface', description: JSON.stringify(devance) });
    // Constat (2026-12-11, Electron 44, Linux) : il obtient une fois l'image de l'écran (`{ ok: true, video: 1, name: 'Screen' }`) ;
    // c'est le reste connu de la garde, écrit dans la note. Ensuite tout est refusé : la demande de l'interface et un second essai.
    expect(await demandeEcran(page)).toMatchObject({ ok: false });
    expect(await ecranParGetUserMedia(page)).toMatchObject({ ok: false });
    await api(page, 'recordings.abortCapture', { captureId: sys.id });
  } finally {
    await app.close();
  }
});

test('rd-0e (b) : « Micro et son du poste » choisi avant la séance ; mélange ; pause puis panne → « interrompu »', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    const meetingId = await preparer(page, s);
    const caps = () => api<Cap[]>(page, 'recordings.captures', { meetingId });
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    // Avant la séance : choix de la source.
    await deplier(r1.locator('[data-before-recording]'));
    const before = r1.locator('[data-before-source]');
    await expect(before.getByLabel('Micro seul')).toBeChecked();
    await before.getByLabel('Micro et son du poste').check();
    await expect(before).toContainText('Sous Windows seulement : non pris en charge pour l’instant sur Mac.');
    await shot(page, 'mandat-rd-0e-avant-la-seance');
    await simulerSonDuPoste(page);

    await r1.getByRole('tab', { name: 'Tenue' }).click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meetingId}"]`);
    await expect(panel.getByLabel('Micro et son du poste')).toBeChecked();
    const pub = await projeter(app, r1);
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect(panel.locator('[data-capture-with-system]')).toHaveText(' (micro et son du poste)');
    await expect(pub.locator('#collecte')).toHaveText('Enregistrement en cours');
    await expect.poll(async () => (await caps()).at(-1)?.bytes ?? 0, { timeout: 20_000 }).toBeGreaterThan(0);
    expect((await caps()).at(-1)).toMatchObject({ status: 'active', audioSource: 'microphone+system' });
    // L'image simulée est arrêtée aussitôt ; le son du poste reste capté.
    expect(await etatSimule(page)).toEqual([['video:ended', 'audio:live']]);
    await shot(page, 'mandat-rd-0e-capture-melee');

    // Pause, puis le micro tombe pendant la pause (suite de r1-panne, passage 1) : la salle lit « interrompu ».
    await panel.getByRole('button', { name: 'Pause' }).click();
    await expect(panel.locator('[data-capture]')).toHaveAttribute('data-capture', 'pause');
    await expect(pub.locator('#collecte')).toHaveText('Enregistrement suspendu');
    await couperMicro(page);
    await expect(panel.locator('[data-capture]')).toHaveAttribute('data-capture', 'interrompue');
    await expect.poll(async () => (await caps()).at(-1)?.gaps?.map((g) => [g.kind, g.to === null]), { timeout: 20_000 }).toEqual([['pause', false], ['panne', true]]);
    await expect(pub.locator('#collecte')).toHaveText('Enregistrement interrompu');
    await shot(pub, 'mandat-rd-0e-salle-interrompu');
    // Tout est rendu : le son du poste simulé aussi.
    expect(await etatSimule(page)).toEqual([['video:ended', 'audio:ended']]);
    await page.evaluate(FIN_RELEVEE);
    await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
    // Le panneau ne se vide qu'une fois le son gardé (refus du passage Windows 51325032507 : la lecture qui suit le trouvait vide).
    await expect(panel.locator('[data-capture]')).toHaveCount(0);
    const st = await api<{ recordings: { id: string }[] }>(page, 'recordings.meeting', { meetingId });
    expect(st.recordings).toHaveLength(1);
    await expect(panel.locator('[data-recording]')).toHaveCount(1);
    expect(await page.evaluate('window.finRelevee')).toEqual(['Micro coupé. Le son est en train d’être gardé…']);
  } finally {
    await app.close();
  }
});

test('rd-0e (c) : son du poste refusé → message clair, rien n’est enregistré ; « Micro seul » enregistre', async () => {
  test.setTimeout(150_000);
  const s = sandbox();
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    const meetingId = await preparer(page, s);
    const caps = () => api<Cap[]>(page, 'recordings.captures', { meetingId });
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await simulerSonDuPoste(page, true);
    await r1.getByRole('tab', { name: 'Tenue' }).click();
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meetingId}"]`);
    await panel.getByLabel('Micro et son du poste').check();
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect(panel.getByRole('alert')).toContainText('Son du poste indisponible ou refusé');
    await expect(panel.getByRole('alert')).toContainText('Choisissez « Micro seul » pour enregistrer quand même.');
    expect((await caps()).map((c) => c.status)).toEqual(['aborted']);
    // Le micro intercepté a été rendu.
    expect(await page.evaluate(() => (globalThis as unknown as { __micros: { getTracks(): { readyState: string }[] }[] }).__micros.flatMap((s) => s.getTracks().map((t) => t.readyState)))).toEqual(['ended']);
    await shot(page, 'mandat-rd-0e-refus');
    await panel.getByLabel('Micro seul').check();
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect(panel.locator('[data-capture]')).toHaveAttribute('data-capture', 'en-cours');
    await expect(panel.locator('[data-capture-with-system]')).toHaveCount(0);
    await expect.poll(async () => (await caps()).at(-1)?.bytes ?? 0, { timeout: 20_000 }).toBeGreaterThan(0);
    expect((await caps()).at(-1)).toMatchObject({ audioSource: 'microphone' });
    // Dernier morceau refusé pendant la fin (disque plein, durée atteinte) : le reste est gardé, et l'écran dit ce qui manque.
    await refuserLeDernierMorceau(app, page);
    await page.evaluate(FIN_RELEVEE);
    await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
    await expect(panel.locator('[data-capture]')).toHaveCount(0);
    await expect(panel.locator('[data-recording]')).toHaveCount(1);
    await expect(panel.getByRole('alert')).toContainText('La toute fin de l’enregistrement n’a pas pu être écrite : quelques secondes peuvent manquer.');
    expect(await page.evaluate('window.finRelevee')).toEqual(['Micro coupé. Le son est en train d’être gardé…']);
  } finally {
    await app.close();
  }
});
