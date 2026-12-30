/**
 * Vitesse sur un gros espace (60 projets de 500 éléments et un projet de 3 000), à la demande. Une ligne `MESURE | …` par écran et par
 * geste : temps jusqu'à l'écran posé (plus d'appel, plus de changement de la page), plus long blocage de l'interface, appels les plus
 * longs. Un écran deux fois au-delà de son seuil (`seuils-vitesse.ts`, D-1123) fait échouer l'essai. `MESURE_ESPACE` garde l'espace d'un
 * passage à l'autre ; `MESURE_SEULEMENT` limite aux lignes dont le nom répond à cette expression.
 */
import { expect, test, type ElectronApplication, type Locator, type Page } from '@playwright/test';
import { lienProjet, ouvrirProjet, partie, rubrique } from '../e2e/helpers/espaces';
import { ongletProjet, ongletsProjet } from '../e2e/helpers/onglets-projet';
import { VUE_PRINCIPALE, vuePortefeuille } from '../e2e/helpers/vues-portefeuille';
import { api, launch } from './aides';
import { GRAND_PROJET, grosEspace } from './gros-espace';
import { depassement, EFFACEMENT_MS, type Mesure } from './seuils-vitesse';

const SEULEMENT = process.env.MESURE_SEULEMENT;
interface Appel {
  method: string;
  ms: number;
}

/** Appels relevés dans le processus principal ; changements de la page et blocages relevés dans la page. */
async function relever(app: ElectronApplication, page: Page): Promise<void> {
  await app.evaluate(({ ipcMain }) => {
    const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, (...a: unknown[]) => unknown> })._invokeHandlers;
    const real = handlers.get('pos:invoke')!;
    const g = globalThis as unknown as { appels: unknown[]; enCours: number };
    Object.assign(g, { appels: [], enCours: 0 });
    handlers.set('pos:invoke', async (event, payload) => {
      const { method } = payload as { method: string };
      if (method === 'backup.progress') return real(event, payload);
      const t0 = Date.now();
      g.enCours++;
      try {
        return await real(event, payload);
      } finally {
        g.enCours--;
        g.appels.push({ method, ms: Date.now() - t0 });
      }
    });
  });
  await page.evaluate(`(() => {
    const m = (window.__mesure = { dernier: Date.now(), blocage: 0 });
    new MutationObserver(() => { m.dernier = Date.now(); }).observe(document.body, { childList: true, subtree: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { m.blocage = Math.max(m.blocage, e.duration); m.dernier = Math.max(m.dernier, performance.timeOrigin + e.startTime + e.duration); } }).observe({ entryTypes: ['longtask'] });
  })()`);
}

async function pose(app: ElectronApplication, page: Page): Promise<{ dernier: number; blocage: number }> {
  let m = { dernier: 0, blocage: 0 };
  await expect
    .poll(
      async () => {
        const enCours = await app.evaluate(() => (globalThis as unknown as { enCours: number }).enCours);
        m = await page.evaluate(() => (globalThis as unknown as { __mesure: typeof m }).__mesure);
        return enCours === 0 && Date.now() - m.dernier > 600;
      },
      { timeout: 120_000, intervals: [100] },
    )
    .toBe(true);
  return m;
}

test('gros espace : écrans et gestes', async () => {
  // Plusieurs minutes, dont deux pour fabriquer l'espace : seulement quand on le demande, jamais avec `npm run mesures`.
  test.skip(!process.env.MESURE_ESPACE, 'MESURE_ESPACE absent');
  test.setTimeout(3_600_000);
  const s = await grosEspace();
  const t0 = Date.now();
  const { app, page } = await launch(s);
  page.setDefaultTimeout(15_000);
  await page.locator('.sidebar-ws-name').waitFor({ timeout: 120_000 });
  process.stderr.write(`\nMESURE | lancement, espace rouvert | ${Date.now() - t0} ms\n`);
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.setContentSize(1440, 900));
  await relever(app, page);

  const depassements: string[] = [];
  const unPassage = async (nom: string, geste: () => Promise<unknown>, avant?: () => Promise<unknown>): Promise<Mesure> => {
    await avant?.();
    await pose(app, page);
    await app.evaluate(() => void ((globalThis as unknown as { appels: unknown[] }).appels = []));
    await page.evaluate(() => void Object.assign((globalThis as unknown as { __mesure: object }).__mesure, { blocage: 0 }));
    const debut = Date.now();
    await geste();
    const m = await pose(app, page);
    const appels = await app.evaluate(() => (globalThis as unknown as { appels: Appel[] }).appels);
    const longs = appels.filter((a) => a.ms > 100).sort((a, b) => b.ms - a.ms).slice(0, 4);
    const mesure = { ms: Math.max(0, m.dernier - debut), blocage: m.blocage };
    process.stderr.write(`\nMESURE | ${nom.padEnd(48)} | ${String(Math.round(mesure.ms)).padStart(6)} ms | blocage ${String(Math.round(m.blocage)).padStart(5)} ms | ${String(appels.length).padStart(3)} appels | ${longs.map((a) => `${a.method} ${a.ms} ms`).join(', ')}\n`);
    return mesure;
  };
  /** Un dépassement se confirme par un second passage : une seule mesure haute peut venir de l'ordinateur. */
  const mesurer = async (nom: string, geste: () => Promise<unknown>, avant?: () => Promise<unknown>): Promise<void> => {
    if (SEULEMENT && !new RegExp(SEULEMENT).test(nom)) return;
    try {
      if (!depassement(nom, await unPassage(nom, geste, avant))) return;
      const confirme = depassement(nom, await unPassage(nom, geste, avant));
      if (confirme) depassements.push(confirme);
    } catch (e) {
      depassements.push(`${nom} : en échec, ${String((e as Error).message).split('\n')[0]}`);
      process.stderr.write(`\nMESURE | ${nom} | en échec : ${String((e as Error).message).split('\n')[0]}\n`);
    }
  };
  const neutre = () => rubrique(page, 'Apparence');

  await mesurer('Première minute (chargements du départ)', async () => undefined);
  for (const nom of ['Mon travail', 'Projets', 'Toutes les tâches', 'Demandes', 'Rapports', 'Vue d’ensemble', 'Registre des décisions', 'Liste des personnes', 'Réunions', 'Méthodes', 'Sauvegarde et restauration', 'Durées de conservation', 'Journal']) {
    await mesurer(nom, () => rubrique(page, nom), neutre);
    await mesurer(`${nom}, deuxième fois`, () => rubrique(page, nom), neutre);
  }
  for (const vue of ['Kanban', 'Calendrier', 'Planning']) await mesurer(`Toutes les tâches, ${vue}`, () => page.locator('main').getByText(vue, { exact: true }).click(), () => rubrique(page, 'Toutes les tâches'));
  for (const vue of ['Dépendances', 'Charge partagée', 'Feuille de route', 'Priorités', 'Arbitrages', VUE_PRINCIPALE]) await mesurer(`Portefeuille, ${vue}`, () => vuePortefeuille(page, vue), () => rubrique(page, 'Vue d’ensemble'));

  for (const projet of ['Projet 002', GRAND_PROJET]) {
    // Le lien est cherché avant de compter : le trouver est le travail de l'essai, pas celui de l'application.
    let lien: Locator;
    await mesurer(`${projet} : ouverture`, () => lien.click(), async () => {
      await neutre();
      lien = await lienProjet(page, projet);
    });
    await ouvrirProjet(page, projet);
    await expect.poll(async () => (await ongletsProjet(page)).length).toBeGreaterThan(0);
    for (const { onglets } of await ongletsProjet(page)) {
      for (const onglet of onglets) await mesurer(`${projet} : ${onglet}`, () => ongletProjet(page, onglet, { exact: true }), () => ongletProjet(page, 'Tableau de bord', { exact: true }));
    }
    const id = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === projet)!.id;
    // Affichages du Planning (D-1328) : l'onglet n'ouvre que le dernier choisi, donc jamais le Gantt.
    const planning = (vue: string) => page.getByTestId('planning-switch').getByText(vue, { exact: true }).click();
    const frise = async () => {
      await ongletProjet(page, 'Planning', { exact: true });
      await planning('Frise');
    };
    for (const vue of ['Gantt', 'Réseau']) await mesurer(`${projet} : Planning, ${vue}`, () => planning(vue), frise);
    if (projet !== GRAND_PROJET) {
      // Une seule échéance deux cents ans trop loin : le planning entier la comptait jour par jour (D-1321).
      const { id: tache, rev, fields } = (await api<{ id: string; rev: number; typeKey: string; fields: { echeance?: string } }[]>(page, 'items.list', { projectId: id })).find((i) => i.typeKey === 'action' && i.fields.echeance)!;
      const change = await api<{ rev: number }>(page, 'items.update', { id: tache, rev, fields: { echeance: fields.echeance!.replace(/^\d{4}/, '2227') } });
      for (const vue of ['Gantt', 'Réseau']) await mesurer(`${projet} : Planning, ${vue}, une année mal tapée`, () => planning(vue), frise);
      await api(page, 'items.update', { id: tache, rev: change.rev, fields: { echeance: fields.echeance! } });
    }
    // L'affichage choisi est retenu : la suite mesure la Frise.
    await frise();
    let n = 0;
    const ecrire = () => api(page, 'items.create', { projectId: id, typeKey: 'action', title: `Écrite ailleurs ${++n}` });
    for (const onglet of ['Tableau de bord', 'Kanban', 'Planning']) await mesurer(`${projet} : écriture, ${onglet} ouvert`, ecrire, () => ongletProjet(page, onglet, { exact: true }));
    for (const nom of ['Mon travail', 'Toutes les tâches', 'Vue d’ensemble']) await mesurer(`${projet} : écriture, ${nom} ouvert`, ecrire, () => rubrique(page, nom));
  }
  await partie(page, 'Ma journée');
  await mesurer('Recherche : « dossier 17 »', async () => {
    await page.keyboard.press('Control+k');
    await page.getByRole('dialog').getByRole('combobox').or(page.getByRole('dialog').getByRole('searchbox')).first().fill('dossier 17');
  });
  // Effacer pour de bon (D-1320) : un projet créé pour cela. La partie locale ne répond pas pendant ce temps : il a son propre seuil.
  const effacer = () =>
    page.evaluate(async () => {
      type Pont = { invoke(m: string, p: unknown, o?: unknown): Promise<{ ok: boolean; data: { id: string; rev: number }; error?: { message: string } }> };
      const { projectOs } = globalThis as unknown as { projectOs: Pont };
      const faire = async (m: string, p: unknown) => {
        const r = await projectOs.invoke(m, p);
        if (!r.ok) throw new Error(`${m} : ${r.error?.message ?? ''}`);
        return r.data;
      };
      const nom = `À effacer ${Date.now()}`;
      const { id } = await faire('projects.create', { name: nom, methodKey: 'builtin.simple' });
      for (let i = 0; i < 300; i += 1) await faire('items.create', { projectId: id, typeKey: 'action', title: `Ligne ${i}` });
      const lu = (await faire('projects.get', { id })) as unknown as { project?: { rev: number }; rev: number };
      await faire('projects.delete', { id, rev: (lu.project ?? lu).rev });
      const debut = performance.now();
      await faire('trash.purgeProject', { projectId: id, confirmName: nom });
      return performance.now() - debut;
    });
  await mesurer('Effacer définitivement un projet de 300 éléments', async () => {
    let ms = await effacer();
    if (ms > EFFACEMENT_MS) ms = Math.min(ms, await effacer());
    process.stderr.write(`\nMESURE | Effacement seul, application muette | ${Math.round(ms)} ms\n`);
    if (ms > EFFACEMENT_MS) depassements.push(`Effacement d'un projet de 300 éléments : ${Math.round(ms)} ms (seuil ${EFFACEMENT_MS} ms)`);
  });
  await app.close();
  expect(depassements, 'écrans au-delà de leur seuil (tests/qualite/seuils-vitesse.ts)').toEqual([]);
});
