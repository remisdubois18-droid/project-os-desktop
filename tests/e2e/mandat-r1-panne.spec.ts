/**
 * Mandat D-288, tranche r1-panne (RD-4b, suite de r1-public ; D-296) — panne du micro dite à la salle, dans l'application
 * assemblée, avec la source audio simulée de Chromium (aucun micro réel) :
 * (a) Claire projette le comité « Tablettes » et démarre l'enregistrement : « Enregistrement en cours » ; le flux du micro est
 *     coupé (pistes arrêtées, comme un périphérique débranché) : l'écran de la salle et la console disent
 *     « Enregistrement interrompu », l'intervalle « panne » reste ouvert ; Claire arrête et conserve la partie enregistrée
 *     (bandeau disparu) puis relance une capture : « Enregistrement en cours » ;
 * (b) panne quand l'écran public est fermé : rien ne casse ; la console dit la capture interrompue ; à la projection,
 *     la salle lit « Enregistrement interrompu », sans nom ni heure.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox } from './app';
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

async function preparer(page: Page, s: Sandbox): Promise<string> {
  await page.getByLabel('Nom de l’Espace de travail').fill('Espace salle');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Espace salle'));
  await page.getByLabel('Votre nom').fill('Claire Exemple');
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail', exact: true }).click();
  await expect(page.locator('.sidebar-ws-name')).toBeVisible();
  if (await page.getByRole('button', { name: 'Choisir « Complet »' }).isVisible()) await page.getByRole('button', { name: 'Choisir « Complet »' }).click();
  const project = await api<{ id: string }>(page, 'projects.create', { name: 'Tablettes', methodKey: 'builtin.simple' });
  const { meeting } = await api<{ meeting: { id: string } }>(page, 'meetings.schedule', { projectId: project.id, title: 'Comité Tablettes', date: '2026-12-09' });
  for (const title of ['Budget', 'Calendrier de livraison']) await api(page, 'meetings.addAgendaPoint', { meetingId: meeting.id, title });
  await api(page, 'recordings.setNotice', { notice: { purpose: 'Comité fictif', controller: 'Service fictif', recipients: 'Équipe projet', contact: 'contact@example.invalid', other: '' } });
  await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes', { exact: true });
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await expect(r1.locator('[data-console-current]')).toHaveText('Budget');
  // Garde la main sur les flux ouverts par l'application, pour couper le micro comme un périphérique débranché.
  await page.evaluate(() => {
    const g = globalThis as unknown as { navigator: { mediaDevices: { getUserMedia: (c: unknown) => Promise<{ getTracks(): { stop(): void }[] }> } }; __flux: unknown[] };
    const md = g.navigator.mediaDevices;
    const orig = md.getUserMedia.bind(md);
    g.__flux = [];
    md.getUserMedia = async (c) => {
      const st = await orig(c);
      g.__flux.push(st);
      return st;
    };
  });
  return meeting.id;
}

/** Panne : les pistes du dernier flux ouvert par le panneau s'arrêtent ; l'enregistreur du poste s'arrête alors de lui-même (`stop`). */
async function couperMicro(page: Page) {
  await page.evaluate(() => {
    const g = globalThis as unknown as { __flux: { getTracks(): { stop(): void }[] }[] };
    const flux = g.__flux.at(-1);
    if (!flux) throw new Error('aucun flux du micro intercepté : le panneau n’ouvre plus le micro par getUserMedia');
    for (const t of flux.getTracks()) t.stop();
  });
}

async function projeter(app: ElectronApplication, r1: Locator): Promise<Page> {
  const opened = app.waitForEvent('window');
  await r1.locator('[data-public-start]').click();
  const pub = await opened;
  await pub.waitForLoadState('domcontentloaded');
  await expect(pub.locator('#titre')).toHaveText('Budget');
  return pub;
}

const bandeau = (pub: Page) => pub.locator('#collecte');
type Cap = { id: string; status: string; bytes: number; gaps?: { kind: string; to: string | null }[] | null };

test('r1-panne (a) : micro coupé pendant la capture → « Enregistrement interrompu » ; nouvelle capture → « en cours »', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    const meetingId = await preparer(page, s);
    const caps = () => api<Cap[]>(page, 'recordings.captures', { meetingId });
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    const pub = await projeter(app, r1);
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meetingId}"]`);
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect(bandeau(pub)).toHaveText('Enregistrement en cours');
    await expect.poll(async () => (await caps()).at(-1)?.bytes ?? 0, { timeout: 20_000 }).toBeGreaterThan(0);

    await couperMicro(page);
    await expect(panel.locator('[data-capture]')).toHaveAttribute('data-capture', 'interrompue');
    await expect.poll(async () => (await caps()).at(-1)?.gaps?.map((g) => [g.kind, g.to]), { timeout: 20_000 }).toEqual([['panne', null]]);
    await expect(bandeau(pub)).toHaveText('Enregistrement interrompu');
    await expect(r1.locator('[data-public-collecte]')).toHaveText('La salle voit : Enregistrement interrompu');
    // Ni nom ni heure : la page publique ne montre que le point, le chronomètre et la phrase.
    const lignes = (await pub.locator('body').innerText()).split('\n').map((l) => l.trim()).filter(Boolean);
    expect(lignes).toHaveLength(3);
    expect(lignes[0]).toBe('Budget');
    expect(lignes[1]).toMatch(/^\d+:\d{2}$/);
    expect(lignes[2]).toBe('Enregistrement interrompu');
    await shot(pub, 'mandat-r1-panne-interrompu');
    await shot(page, 'mandat-r1-panne-console');

    // Claire garde la partie enregistrée, puis relance la capture : la salle relit « en cours ».
    await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
    await expect(panel.locator('[data-capture]')).toHaveCount(0);
    await expect(bandeau(pub)).toBeHidden();
    expect((await caps()).at(-1)?.gaps?.every((g) => g.to !== null)).toBe(true);
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect(panel.locator('[data-capture]')).toHaveAttribute('data-capture', 'en-cours');
    await expect(bandeau(pub)).toHaveText('Enregistrement en cours');
    await expect(r1.locator('[data-public-collecte]')).toHaveText('La salle voit : Enregistrement en cours');
    await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
    await expect(bandeau(pub)).toBeHidden();
  } finally {
    await app.close();
  }
});

test('r1-panne (b) : panne quand l’écran public est fermé → rien ne casse ; à la projection, « Enregistrement interrompu »', async () => {
  test.setTimeout(180_000);
  const s = sandbox();
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    const meetingId = await preparer(page, s);
    const caps = () => api<Cap[]>(page, 'recordings.captures', { meetingId });
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
    const panel = page.locator(`[data-recording-panel="${meetingId}"]`);
    await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
    await expect.poll(async () => (await caps()).at(-1)?.bytes ?? 0, { timeout: 20_000 }).toBeGreaterThan(0);
    await couperMicro(page);
    await expect(panel.locator('[data-capture]')).toHaveAttribute('data-capture', 'interrompue');
    await expect.poll(async () => (await caps()).at(-1)?.gaps?.map((g) => [g.kind, g.to]), { timeout: 20_000 }).toEqual([['panne', null]]);
    // Écran public fermé : aucune phrase « La salle voit », la console répond toujours.
    await expect(r1.locator('[data-public-collecte]')).toHaveCount(0);
    await expect(panel.getByRole('button', { name: 'Arrêter et conserver' })).toBeEnabled();

    const pub = await projeter(app, r1);
    await expect(bandeau(pub)).toHaveText('Enregistrement interrompu');
    await expect(r1.locator('[data-public-collecte]')).toHaveText('La salle voit : Enregistrement interrompu');
  } finally {
    await app.close();
  }
});
