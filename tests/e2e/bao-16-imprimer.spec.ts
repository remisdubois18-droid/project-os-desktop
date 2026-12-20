/**
 * BAO-16, étape 4, résultat 8 (UC-15, UC-21) — application construite : bouton « Imprimer » du tableau de bord et du
 * portefeuille. `window.print` est remplacé par une sonde (la boîte du système ne s'ouvre pas en essai) : appelée une fois ;
 * **pendant** l'appel, sous `page.emulateMedia({ media: 'print' })`, elle relève la classe de `<html>`, la visibilité calculée
 * du menu de l'espace (caché), du titre imprimé du projet et de l'encart « En retard » (visibles), la couleur du texte en
 * thème sombre (sombre sur page claire) et le défilement libéré des ancêtres de la zone. Le rendu imprimé réel est ensuite
 * produit par `printToPDF` sur la même page marquée : le menu n'y est pas, la fin du contenu y est (rien de coupé).
 * La boîte d'impression réelle sous Windows reste à vérifier à la main (point ouvert du propriétaire). Postes simulés.
 */
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { join } from 'node:path';
import type { ProjectOsBridge } from '../../src/core/contracts/bridge';
import { launch, sandbox } from './app';
import { ongletProjet } from './helpers/onglets-projet';
import { rubrique, nouveauProjet } from './helpers/espaces';
import { vuePortefeuille } from './helpers/vues-portefeuille';

async function api<T>(page: Page, method: string, params: unknown): Promise<T> {
  return page.evaluate(
    async ({ method, params }) => {
      const b = (globalThis as unknown as { projectOs: ProjectOsBridge }).projectOs;
      const r = await b.invoke(method as never, params as never);
      if (!r.ok) throw new Error(`${method} : ${r.error.message}`);
      return r.data as never;
    },
    { method, params },
  ) as Promise<T>;
}

interface Probe {
  cls: string;
  marked: string[];
  nav: { visibility: string; display: string } | null;
  heading: { visibility: string; color: string; text: string } | null;
  late: { visibility: string; color: string } | null;
  muted: string | null;
  buttons: string[];
  body: string;
  ancestors: { overflow: string; maxHeight: string; height: string; tag: string }[];
}

/**
 * Remplace `window.print` par une sonde qui relève l'état de la page pendant l'appel. Code de page en texte : les essais
 * de bout en bout sont vérifiés sans la bibliothèque DOM (`tsconfig.node.json`).
 */
const PROBE = `(() => {
  window.__probes = [];
  window.print = () => {
    const cs = (el) => (el ? getComputedStyle(el) : null);
    const zone = document.querySelector('[data-print-active]');
    const nav = document.querySelector('[aria-label="Navigation de l’espace"]');
    const heading = zone ? zone.querySelector('.print-heading h1') : null;
    const late = zone ? zone.querySelector('[data-cockpit="retards"] h2') || zone.querySelector('[data-portfolio="priorites"] th') : null;
    const ancestors = [];
    for (let e = zone ? zone.parentElement : null; e && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e);
      ancestors.push({ overflow: s.overflowX + '/' + s.overflowY, maxHeight: s.maxHeight, height: s.height, tag: e.tagName + '.' + e.className });
    }
    window.__probes.push({
      cls: document.documentElement.className,
      marked: [...document.querySelectorAll('[data-print-active]')].map((e) => e.dataset.printRoot),
      nav: nav ? { visibility: cs(nav).visibility, display: cs(nav).display } : null,
      heading: heading ? { visibility: cs(heading).visibility, color: cs(heading).color, text: heading.textContent } : null,
      late: late ? { visibility: cs(late).visibility, color: cs(late).color } : null,
      muted: zone && zone.querySelector('.muted') ? cs(zone.querySelector('.muted')).color : null,
      buttons: [...(zone ? zone.querySelectorAll('button.btn') : [])].filter((b) => getComputedStyle(b).display !== 'none').map((b) => b.textContent || ''),
      body: getComputedStyle(document.body).backgroundColor,
      ancestors,
    });
  };
})()`;
const installProbe = (page: Page) => page.evaluate(PROBE);
const probes = (page: Page) => page.evaluate<Probe[]>('window.__probes');
/** Marque la zone comme `printZone` (`on`) ou retire la marque. */
const mark = (page: Page, root: string, on: boolean) =>
  page.evaluate(
    on
      ? `document.documentElement.classList.add('pos-printing'); document.querySelector('[data-print-root="${root}"]').setAttribute('data-print-active', '')`
      : `document.documentElement.classList.remove('pos-printing'); document.querySelector('[data-print-root="${root}"]').removeAttribute('data-print-active')`,
  );

/** Rendu imprimé réel (Chromium) de la page marquée comme `printZone` la marque, puis texte lu par pdfjs-dist. */
async function printedText(app: ElectronApplication, page: Page, root: string): Promise<{ pages: number; text: string }> {
  await mark(page, root, true);
  const b64 = await app.evaluate(async ({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows().find((w) => w.isVisible()) ?? BrowserWindow.getAllWindows()[0]!;
    return Buffer.from(await win.webContents.printToPDF({ pageSize: 'A4' })).toString('base64');
  });
  await mark(page, root, false);
  const pdfjs = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as any;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(Buffer.from(b64, 'base64')), useSystemFonts: true, isEvalSupported: false }).promise;
  let text = '';
  for (let n = 1; n <= doc.numPages; n++) text += `${(await (await doc.getPage(n)).getTextContent()).items.map((i: any) => i.str).join(' ')}\n`;
  return { pages: doc.numPages as number, text: text.replace(/[ \t]+/g, ' ') };
}

const THEME_KEY = 'projectos.ui.theme';
const chooseTheme = (page: Page, value: string) => page.evaluate(`localStorage.setItem('${THEME_KEY}', '${value}'); window.dispatchEvent(new StorageEvent('storage', { key: '${THEME_KEY}' }))`);
/** Luminance relative d'une couleur `rgb(...)`. */
const luminance = (rgb: string) => {
  const [r, g, b] = (rgb.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};

test('« Imprimer » : tableau de bord puis portefeuille ; zone seule, menu caché, thème sombre lisible, rien de coupé', async () => {
  test.setTimeout(300_000);
  const s = sandbox();
  const { app, page } = await launch(s);
  const erreurs: string[] = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  await page.getByLabel('Nom de l’espace').fill('Impression');
  await page.getByLabel('Dossier de l’espace').fill(join(s.workspaces, 'Impression'));
  await page.locator('#ws-password').fill('essai-chiffrement');
  await page.locator('#ws-password2').fill('essai-chiffrement');
  await page.locator('#ws-remember').check();
  await page.getByRole('button', { name: 'Créer l’espace' }).click();
  await expect(page.getByRole('navigation', { name: 'Parties de l’application' })).toBeVisible();
  await nouveauProjet(page);
  await page.getByRole('radio', { name: /Méthode simple/ }).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await page.getByLabel('Nom du projet').fill('Refonte intranet');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Refonte intranet' })).toBeVisible();
  const projectId = (await api<{ id: string; name: string }[]>(page, 'projects.list', {})).find((p) => p.name === 'Refonte intranet')!.id;
  for (let i = 1; i <= 12; i++) await api(page, 'items.create', { projectId, typeKey: 'action', title: `Action en retard numéro ${i}`, fields: { echeance: `2001-01-${String(i).padStart(2, '0')}` } });
  await api(page, 'items.create', { projectId, typeKey: 'decision', title: 'Choisir l’hébergeur', fields: {} });
  // D2 (audit du 18/12/2026) : le tableau de bord est plus court (encarts vides masqués, deux colonnes) ; des décisions aux titres
  // longs le font encore tenir sur plusieurs pages, pour prouver que rien n'est coupé.
  for (let i = 1; i <= 5; i++) await api(page, 'items.create', { projectId, typeKey: 'decision', title: `Décision à instruire numéro ${i} : ${'arbitrage du périmètre, du calendrier et du budget du lot concerné, '.repeat(3)}`, fields: {} });

  await ongletProjet(page, 'Tableau de bord');
  const print = page.locator('[data-print="dashboard"]');
  await expect(print).toHaveText('Imprimer');
  // À l'écran : le titre imprimé est caché, la page n'est pas marquée.
  await expect(page.locator('[data-print-root="dashboard"] .print-heading')).toBeHidden();
  await chooseTheme(page, 'sombre');
  await expect.poll(() => page.evaluate(`document.documentElement.getAttribute('data-theme')`)).toBe('dark');
  await installProbe(page);
  await page.emulateMedia({ media: 'print' });
  await print.click();
  const [d] = await probes(page);
  expect(await probes(page)).toHaveLength(1);
  expect(d!.cls.split(' ')).toContain('pos-printing');
  expect(d!.marked).toEqual(['dashboard']);
  expect(d!.nav?.visibility).toBe('hidden');
  expect(d!.heading).toMatchObject({ visibility: 'visible', text: 'Tableau de bord — Refonte intranet' });
  expect(d!.late?.visibility).toBe('visible');
  // Thème sombre : texte sombre (page claire, Chromium n'imprime pas les fonds) ; fond du document clair.
  expect(luminance(d!.late!.color)).toBeLessThan(0.1);
  expect(luminance(d!.heading!.color)).toBeLessThan(0.1);
  // Texte secondaire (jeton `--muted`, clair en thème sombre à l'écran) : sombre à l'impression.
  const mutedOnScreen = await page.evaluate<string>(`getComputedStyle(document.querySelector('[data-print-root="dashboard"] .muted')).color`);
  expect(luminance(mutedOnScreen)).toBeGreaterThan(0.3);
  expect(luminance(d!.muted!)).toBeLessThan(0.1);
  expect(luminance(d!.body)).toBeGreaterThan(0.9);
  // Boutons d'action cachés dans la zone ; ancêtres sans défilement ni hauteur bornée.
  expect(d!.buttons).toEqual([]);
  for (const a of d!.ancestors) {
    expect(a.overflow, a.tag).toBe('visible/visible');
    expect(a.maxHeight, a.tag).toBe('none');
  }
  // Après l'appel : marque retirée.
  expect(await page.evaluate<boolean>(`document.documentElement.classList.contains('pos-printing')`)).toBe(false);
  expect(await page.locator('[data-print-active]').count()).toBe(0);
  await page.emulateMedia({ media: null });

  // Rendu imprimé réel : menu absent, titre, retards et fin du contenu présents ; plusieurs pages, rien de coupé.
  const pdf = await printedText(app, page, 'dashboard');
  for (const w of ['Tableau de bord', 'Refonte intranet', 'En retard', 'Action en retard numéro 1', 'Décisions attendues', 'Choisir']) expect(pdf.text, w).toContain(w);
  // Contenu plus long qu'une page : plusieurs pages, et le dernier encart (« Dernières modifications ») est imprimé.
  console.log(`pages imprimées du tableau de bord : ${pdf.pages}`);
  expect(pdf.pages).toBeGreaterThanOrEqual(2);
  expect(pdf.text).toContain('Dernières modifications');
  // « Dernières modifications » : les trois plus récentes (D2), dont la dernière décision créée.
  expect(pdf.text).toContain('Décision à instruire numéro 5');
  // D2 : le détail replié de l'avancement (mesures par type) est imprimé.
  expect(pdf.text).toContain('Éléments terminés (en nombre)');
  expect(pdf.text).not.toContain('Aucun coffre');
  expect(pdf.text).not.toContain('Rubriques du projet');
  expect(pdf.text).not.toContain('PILOTAGE');
  expect(pdf.text).not.toContain('Navigation de l');
  expect(pdf.text).not.toMatch(/\bMéthodes\b/);
  expect(pdf.text).not.toContain('Exporter…');
  expect(pdf.text).not.toContain('Imprimer');

  // Portefeuille : même bouton commun, zone « portfolio ».
  await chooseTheme(page, 'clair');
  await rubrique(page, 'Portefeuille');
  await expect(page.getByRole('heading', { level: 1, name: 'Portefeuille' })).toBeVisible();
  const printPf = page.locator('[data-print="portfolio"]');
  await expect(printPf).toHaveText('Imprimer');
  await installProbe(page);
  await page.emulateMedia({ media: 'print' });
  await printPf.click();
  const [pf] = await probes(page);
  expect(pf!.marked).toEqual(['portfolio']);
  expect(pf!.nav?.visibility).toBe('hidden');
  expect(pf!.heading).toMatchObject({ visibility: 'visible', text: 'Indicateurs du portefeuille' });
  expect(pf!.late?.visibility).toBe('visible');
  await page.emulateMedia({ media: null });
  const pfPdf = await printedText(app, page, 'portfolio');
  expect(pfPdf.text).toContain('Indicateurs du portefeuille');
  expect(pfPdf.text).toContain('Refonte intranet');
  expect(pfPdf.text).not.toContain('Inclure les projets clôturés');
  // Hors de l'onglet « Indicateurs » : pas de bouton « Imprimer » du portefeuille.
  await vuePortefeuille(page, 'Charge partagée');
  await expect(printPf).toHaveCount(0);
  expect(erreurs).toEqual([]);
  await app.close();
});
