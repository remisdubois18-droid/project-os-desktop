/**
 * Lectures et longues listes sur un projet de 3 000 éléments (audit du 21/12/2026 : RCI-06, FSE-05, RCI-11), à la demande.
 * Une ligne `MESURE | …` par écran : ouverture, éléments de page, puis ce que coûte une écriture faite ailleurs (nombre de
 * lectures relancées, lectures identiques, temps du moteur, temps jusqu'au calme). Puis une rafale d'écritures sur « Mon travail » avec 5 000
 * éléments. Aucun seuil de durée : seuls les
 * comptes, qui ne dépendent pas du poste, sont bornés.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { join } from 'node:path';
import { ongletProjet } from '../e2e/helpers/onglets-projet';
import { ouvrirProjet, rubrique } from '../e2e/helpers/espaces';
import { api, launch, sandbox } from './aides';

const NOMBRE = Number(process.env.MESURE_ELEMENTS ?? 3000);

interface Appel {
  method: string;
  key: string;
  ms: number;
}

/** Relève, dans le processus principal, chaque appel de l'écran : méthode, paramètres, durée. */
async function relever(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ ipcMain }) => {
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const real = handlers.get('pos:invoke')!;
    const g = globalThis as unknown as { appels: unknown[]; enCours: number; dernier: number };
    Object.assign(g, { appels: [], enCours: 0, dernier: Date.now() });
    handlers.set('pos:invoke', async (event, payload) => {
      const p = payload as { method: string; params?: unknown };
      // Suivi périodique de la sauvegarde programmée : il ne dépend ni de l'écran ouvert ni de l'écriture.
      if (p.method === 'backup.progress') return real(event, payload);
      const t0 = Date.now();
      g.enCours++;
      try {
        return await real(event, payload);
      } finally {
        g.enCours--;
        g.dernier = Date.now();
        g.appels.push({ method: p.method, key: `${p.method} ${JSON.stringify(p.params ?? null)}`, ms: g.dernier - t0 });
      }
    });
  });
}
const vider = (app: ElectronApplication) => app.evaluate(() => void ((globalThis as unknown as { appels: unknown[] }).appels = []));
/** Attend une seconde sans aucun appel, puis rend les appels relevés et l'instant du dernier. */
async function calme(app: ElectronApplication): Promise<{ appels: Appel[]; dernier: number }> {
  await expect
    .poll(() => app.evaluate(() => { const g = globalThis as unknown as { enCours: number; dernier: number }; return g.enCours === 0 && Date.now() - g.dernier > 1000; }), { timeout: 60_000, intervals: [100] })
    .toBe(true);
  return app.evaluate(() => { const g = globalThis as unknown as { appels: Appel[]; dernier: number }; return { appels: g.appels, dernier: g.dernier }; });
}

/** Espace neuf avec un projet de `nombre` éléments ; les appels de l'écran sont relevés. */
async function volume(nombre: number): Promise<{ app: ElectronApplication; page: Page; nav: Locator; projectId: string }> {
  const s = sandbox();
  const { app, page } = await launch(s);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByLabel('Nom de l’Espace de travail').fill('Volume');
  await page.getByLabel('Dossier de l’Espace de travail').fill(join(s.workspaces, 'Volume'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’Espace de travail' }).click();
  await expect(page.locator('.sidebar-ws-name')).toHaveText('Volume');
  const nav = page.getByRole('navigation', { name: 'Navigation de l’Espace de travail' });
  await rubrique(nav, 'Apparence');

  const projet = await api<{ id: string }>(page, 'projects.create', { name: 'Grand projet', methodKey: 'builtin.simple', fields: {} });
  await remplir(page, projet.id, nombre);
  await relever(app);
  return { app, page, nav, projectId: projet.id };
}

test(`${NOMBRE} éléments : ouverture des écrans et coût d'une écriture`, async () => {
  test.setTimeout(900_000);
  const { app, page, nav, projectId } = await volume(NOMBRE);

  let n = 0;
  const mesurer = async (nom: string, ouvrir: () => Promise<void>): Promise<void> => {
    await rubrique(nav, 'Apparence');
    await calme(app);
    await vider(app);
    const t0 = Date.now();
    await ouvrir();
    const ouverture = (await calme(app)).dernier - t0;
    const noeuds = await page.locator('*').count();
    await vider(app);
    const t1 = Date.now();
    await api(page, 'items.create', { projectId, typeKey: 'action', title: `Écrite ailleurs ${++n}` });
    const { appels, dernier } = await calme(app);
    const lectures = appels.filter((a) => a.method !== 'items.create');
    const doubles = lectures.length - new Set(lectures.map((a) => a.key)).size;
    const moteur = lectures.reduce((t, a) => t + a.ms, 0);
    process.stderr.write(`\nMESURE | ${nom.padEnd(26)} | ouverture ${ouverture} ms | ${noeuds} éléments de page | écriture : ${lectures.length} lectures dont ${doubles} identiques | moteur ${moteur} ms | calme après ${dernier - t1} ms\n`);
    if (process.env.MESURE_DETAIL) {
      const par = new Map<string, number>();
      for (const a of lectures) par.set(a.key, (par.get(a.key) ?? 0) + 1);
      for (const [k, v] of [...par].sort((a, b) => b[1] - a[1])) process.stderr.write(`         ${v} × ${k.slice(0, 150)}\n`);
    }
    // Avant RCI-06 et RCI-11 : jusqu'à 11 lectures identiques et 36 460 éléments de page.
    expect(doubles, nom).toBeLessThanOrEqual(3);
    expect(noeuds, nom).toBeLessThan(10_000);
  };

  await mesurer('Mon travail', () => rubrique(nav, 'Mon travail'));
  await mesurer('Projets', () => rubrique(nav, 'Projets'));
  for (const onglet of ['Tableau de bord', 'Actions', 'Kanban', 'Calendrier', 'Planning']) {
    await mesurer(onglet, async () => {
      await ouvrirProjet(page, 'Grand projet');
      await ongletProjet(page, onglet, { exact: true });
    });
  }
  await app.close();
});

test('5 000 éléments : une rafale d’écritures ne sature pas « Mon travail », et la dernière s’affiche (FSE-05)', async () => {
  test.setTimeout(900_000);
  const { app, page, nav, projectId } = await volume(5_000);
  await rubrique(nav, 'Mon travail');
  await calme(app);
  await vider(app);
  const t0 = Date.now();
  for (let i = 1; i <= 40; i++) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Rafale ${i}` });
  const rafale = Date.now() - t0;
  const { appels, dernier } = await calme(app);
  const fois = (method: string): number => appels.filter((a) => a.method === method).length;
  // Une lecture par projet pour la page (`meetings.list`) et pour sa feuille de la semaine (`timesheets.week`).
  const relectures = Math.max(fois('meetings.list'), fois('timesheets.week'));
  process.stderr.write(`\nMESURE | Mon travail, 5 000 éléments | 40 écritures en ${rafale} ms | ${relectures} relectures de l'écran | ${appels.length - 40} lectures en tout | calme après ${dernier - t0} ms\n`);
  // Une relecture au départ, une par demi-seconde au plus, une dernière après la dernière écriture.
  expect(relectures).toBeLessThanOrEqual(Math.ceil((dernier - t0) / 500) + 2);
  const derniereEcriture = appels.findLastIndex((a) => a.method === 'items.create');
  expect(appels.slice(derniereEcriture).some((a) => a.key.startsWith('items.list'))).toBe(true);
  await app.close();
});

async function remplir(page: Page, projectId: string, total: number): Promise<void> {
  await page.evaluate(
    async ([id, nombre]) => {
      const b = (globalThis as unknown as { projectOs: { invoke(m: string, p?: unknown, o?: unknown): Promise<{ ok: boolean; data?: unknown; error?: { message: string } }> } }).projectOs;
      const ok = async (m: string, p?: unknown, o?: unknown) => {
        const r = await b.invoke(m, p, o);
        if (!r.ok) throw new Error(`${m} : ${r.error!.message}`);
        return r.data;
      };
      for (let i = 0; i < nombre; ) {
        const { id: batch } = (await ok('batch.begin')) as { id: string };
        for (const fin = Math.min(nombre, i + 250); i < fin; i++) await ok('items.create', { projectId: id, typeKey: 'action', title: `Action ${i + 1}` }, { batch });
        await ok('batch.commit', { id: batch });
      }
    },
    [projectId, total] as const,
  );
}
