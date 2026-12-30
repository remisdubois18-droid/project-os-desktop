/**
 * Mandat D-288, tranche r1-public (D-296, RD-4b partie V1, UC-30) — état de la collecte visible sur l'écran public de la
 * salle, dans l'application assemblée, avec la source audio simulée de Chromium (aucun micro réel) :
 * (a) Claire projette le comité « Tablettes », démarre l'enregistrement : « Enregistrement en cours » ; pause :
 *     « Enregistrement suspendu » ; reprise ; arrêt : bandeau disparu ;
 * (b) écran noir : bandeau masqué ;
 * (c) panne : fermeture brutale pendant la capture, réouverture, Tenue, projeter : « Enregistrement interrompu » ; après
 *     « Supprimer » (puis, sur une seconde coupure, « Conserver la partie enregistrée ») : bandeau disparu ;
 * (d) aucune capture : aucun bandeau ; la page publique ne montre que le point et le chronomètre.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox, shot, type Sandbox, arretBrutal } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { ouvrirProjet, rubrique } from './helpers/espaces';
import { deplierOutilsReunion } from './helpers/blocs-replies';
import { ouvrirEcranPublic } from './helpers/ecran-public';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(async ([m, p]) => {
    const r = await (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs.invoke(m as never, p as never);
    if (!r.ok) throw new Error(r.error.message);
    return r.data as T;
  }, [method, params] as const);
}

/** Espace, projet « Tablettes », réunion « Comité Tablettes » à deux points ; accord d'enregistrement si `accord`. */
async function preparer(page: Page, s: Sandbox, accord: boolean): Promise<string> {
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
  if (accord) {
    await api(page, 'recordings.setNotice', { notice: { purpose: 'Comité fictif', controller: 'Service fictif', recipients: 'Équipe projet', contact: 'contact@example.invalid', other: '' } });
    await api(page, 'recordings.recordConsent', { meetingId: meeting.id, decision: 'granted', participantsInformed: true });
  }
  await ouvrirTenue(page);
  return meeting.id;
}

async function ouvrirTenue(page: Page): Promise<Locator> {
  await rubrique(page, 'Projets');
  await ouvrirProjet(page, 'Tablettes', { exact: true });
  await ongletProjet(page, 'Réunions', { exact: true });
  await page.locator('.meetings-row[data-item-ref="R-1"]').click();
  await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
  const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
  await r1.getByRole('tab', { name: 'Tenue' }).click();
  await expect(r1.locator('[data-console-current]')).toHaveText('Budget');
  return r1;
}

async function projeter(app: ElectronApplication, r1: Locator): Promise<Page> {
  const pub = await ouvrirEcranPublic(app, () => r1.locator('[data-public-start]').click());
  await expect(pub.locator('#titre')).toHaveText('Budget');
  return pub;
}

const bandeau = (pub: Page) => pub.locator('#collecte');

test('r1-public (a, b) : en cours, suspendu, repris, arrêté ; écran noir masque le bandeau', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
        const meetingId = await preparer(page, s, true);
        const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
        const pub = await projeter(app, r1);
        await expect(bandeau(pub)).toBeHidden();
        await expect(r1.locator('[data-public-collecte]')).toHaveCount(0);

        await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
        const panel = page.locator(`[data-recording-panel="${meetingId}"]`);
        await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
        await expect(panel.locator('[data-capture]')).toHaveAttribute('data-capture', 'en-cours');
        await expect(bandeau(pub)).toBeVisible();
        await expect(bandeau(pub)).toHaveText('Enregistrement en cours');
        await expect(r1.locator('[data-public-collecte]')).toHaveText('La salle voit : Enregistrement en cours');
        // Marie Martin arrive en retard : elle lit le bandeau ; image fixe (aucune animation ni transition).
        expect(await bandeau(pub).evaluate((el) => { const st = (globalThis as unknown as { getComputedStyle(e: unknown): { animationName: string; transitionDuration: string } }).getComputedStyle(el); return [st.animationName, st.transitionDuration]; })).toEqual(['none', '0s']);
        // R2 (relance 1) : pendant une seconde d'état stable (le chronomètre est rendu toutes les 250 ms), le texte du
        // bandeau n'est jamais réécrit : le `role="status"` n'est pas réannoncé.
        const reecritures = await bandeau(pub).evaluate(async (el) => {
          const g = globalThis as unknown as { MutationObserver: new (cb: (m: unknown[]) => void) => { observe(n: unknown, o: object): void; disconnect(): void } };
          let n = 0;
          const obs = new g.MutationObserver((m) => { n += m.length; });
          obs.observe(el, { childList: true, characterData: true, subtree: true, attributes: true });
          await new Promise((r) => setTimeout(r, 1000));
          obs.disconnect();
          return n;
        });
        expect(reecritures).toBe(0);
        await shot(pub, 'mandat-r1-public-en-cours');
        await shot(page, 'mandat-r1-public-console');

        await panel.getByRole('button', { name: 'Pause', exact: true }).click();
        await expect(bandeau(pub)).toHaveText('Enregistrement suspendu');
        await expect(r1.locator('[data-public-collecte]')).toHaveText('La salle voit : Enregistrement suspendu');
        await panel.getByRole('button', { name: 'Reprendre', exact: true }).click();
        await expect(bandeau(pub)).toHaveText('Enregistrement en cours');

        // (b) Écran noir : le bandeau est masqué comme le reste ; la console ne dit plus « La salle voit ».
        await r1.locator('[data-public-black]').click();
        await expect(pub.locator('#public')).toHaveAttribute('data-noir', 'true');
        await expect(bandeau(pub)).toBeHidden();
        await expect(r1.locator('[data-public-collecte]')).toHaveCount(0);
        await r1.locator('[data-public-black]').click();
        await expect(bandeau(pub)).toHaveText('Enregistrement en cours');

        await panel.getByRole('button', { name: 'Arrêter et conserver' }).click();
        await expect(panel.locator('[data-capture]')).toHaveCount(0);
        await expect(bandeau(pub)).toBeHidden();
        await expect(r1.locator('[data-public-collecte]')).toHaveCount(0);
        expect(await pub.locator('body').innerText()).not.toContain('Enregistrement');
  } finally {
    await app.close();
  }
});

test('r1-public (c) : fermeture brutale pendant la capture → « Enregistrement interrompu » à la reprise ; Supprimer ou Conserver → bandeau disparu', async () => {
  test.setTimeout(240_000);
  const s = sandbox();
  let { app, page } = await launch(s, { fakeMedia: true });
  try {
    const meetingId = await preparer(page, s, true);
    const caps = () => api<{ status: string; bytes: number }[]>(page, 'recordings.captures', { meetingId });
    for (const geste of ['Supprimer', 'Conserver la partie enregistrée'] as const) {
      await deplierOutilsReunion(page); // NOV-06 (audit du 21/12) : outils de la réunion repliés hors de la Tenue
      const panel = page.locator(`[data-recording-panel="${meetingId}"]`);
      await panel.getByRole('button', { name: 'Démarrer l’enregistrement' }).click();
      // D-360 : au second tour, la capture supprimée du premier (8 Ko) restait la dernière de la liste tant que la nouvelle
      // n'était pas créée : l'attente passait aussitôt et l'arrêt brutal tombait avant tout son écrit (« 0 Ko », pas de « Conserver »).
      await expect.poll(async () => (await caps()).find((c) => c.status === 'active')?.bytes ?? 0, { timeout: 20_000 }).toBeGreaterThan(0);

      // Panne : processus tué, sans fermeture propre.
      await arretBrutal(app);
      ({ app, page } = await launch(s, { fakeMedia: true }));
      await expect(page.locator('.sidebar-ws-name')).toHaveText('Espace salle');
      // D-1258 : dit dès l'ouverture, sur tout écran ; « Plus tard » le range, et la réunion le montre en tête.
      const coupe = page.locator('[data-cut-recording]');
      await expect(coupe).toContainText('L’enregistrement de « ');
      await expect(coupe).toContainText('a été coupé');
      if (geste === 'Supprimer') await shot(page, 'd1258-coupe');
      await coupe.getByRole('button', { name: 'Plus tard' }).click();
      await expect(coupe).toHaveCount(0);
      const r1 = await ouvrirTenue(page);
      await expect(coupe).toContainText('L’enregistrement de cette réunion');
      // La reprise de séance peut être proposée : on projette par « Projeter » (ou par la reprise si elle est affichée).
      const reprise = r1.locator('[data-seance-reprendre]');
      let pub: Page;
      if (await reprise.isVisible()) {
        pub = await ouvrirEcranPublic(app, () => reprise.click());
      } else pub = await projeter(app, r1);
      await expect(bandeau(pub)).toHaveText('Enregistrement interrompu');
      await expect(r1.locator('[data-public-collecte]')).toHaveText('La salle voit : Enregistrement interrompu');
      if (geste === 'Supprimer') await shot(pub, 'mandat-r1-public-interrompu');

      const panel2 = page.locator(`[data-recording-panel="${meetingId}"]`);
      await panel2.locator('[data-capture-interrupted]').getByRole('button', { name: geste, exact: true }).click();
      await expect(panel2.locator('[data-capture-interrupted]')).toHaveCount(0);
      await expect(coupe).toHaveCount(0);
      await expect(bandeau(pub)).toBeHidden();
      await expect(r1.locator('[data-public-collecte]')).toHaveCount(0);
      const closed = pub.waitForEvent('close');
      await r1.locator('[data-public-stop]').click();
      await closed;
    }
  } finally {
    await app.close();
  }
});

test('r1-public (d) : aucune capture → aucun bandeau ; la page publique ne montre que le point et le chronomètre', async () => {
  test.setTimeout(120_000);
  const s = sandbox();
  const { app, page } = await launch(s, { fakeMedia: true });
  try {
    await preparer(page, s, false);
    const r1 = page.locator('.meetings-meeting[data-meeting-ref="R-1"]');
    const pub = await projeter(app, r1);
    await pub.waitForTimeout(600); // attente voulue : vérification négative : aucun bandeau n'apparaît
    await expect(bandeau(pub)).toBeHidden();
    await expect(r1.locator('[data-public-collecte]')).toHaveCount(0);
    const texte = (await pub.locator('body').innerText()).trim();
    expect(texte).not.toContain('Comité Tablettes');
    expect(texte).not.toContain('Tablettes');
    expect(texte).not.toContain('Claire');
    expect(texte).not.toContain('Calendrier de livraison');
    expect(texte.split('\n').map((l) => l.trim()).filter(Boolean)).toEqual(['Budget', '0:00']);
  } finally {
    await app.close();
  }
});
