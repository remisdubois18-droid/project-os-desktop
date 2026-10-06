/**
 * HTML imprimable (`core/documents/print-html.ts`, décision Q-23) imprimé en PDF par le Chromium des essais
 * (`page.pdf()` de Playwright, même moteur que `webContents.printToPDF` d'Electron) : PDF produit, **aucune requête**
 * émise (texte hostile compris), aucun script exécuté. Prépare le branchement du port de la coordination (demande L-17) ;
 * ne prouve pas `printToPDF` lui-même (processus principal, coordination). Ignoré seulement sans exécutable Chromium.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, describe, expect, it } from 'vitest';
import { planningPrintDocument, printHtml } from '../../src/core/documents/print-html';
import { parseMspdi } from '../../src/core/imports/mspdi';
import { CORPUS_DIR } from '../fixtures/formats/corpus';

// Chromium de Playwright ; à défaut (version des navigateurs installés différente), le lien `chromium` du dossier des
// navigateurs (`PLAYWRIGHT_BROWSERS_PATH`). Ignoré **seulement si aucun exécutable n'existe** ; un exécutable présent qui
// ne démarre pas fait échouer l'essai avec sa cause (MC86-L-3).
const fallback = process.env['PLAYWRIGHT_BROWSERS_PATH'] ? join(process.env['PLAYWRIGHT_BROWSERS_PATH'], 'chromium') : null;
const candidates = [chromium.executablePath(), ...(fallback ? [fallback] : [])].filter((p) => existsSync(p));
let browser: Browser | null = null;
let launchError: unknown = null;
for (const executablePath of candidates) {
  try {
    browser = await chromium.launch({ executablePath, args: process.platform === 'linux' ? ['--no-sandbox'] : [] });
    break;
  } catch (e) {
    launchError = e;
  }
}
afterAll(async () => {
  await browser?.close();
});

describe.skipIf(candidates.length === 0)('impression en PDF par Chromium', () => {
  it('le Chromium trouvé démarre', () => {
    if (!browser) throw new Error(`Chromium présent (${candidates.join(', ')}) mais non démarré : ${String(launchError)}`);
  });

  // Sauté proprement si le Chromium trouvé n'a pas démarré (l'essai précédent en donne la cause, MC88-L-3).
  it.skipIf(browser === null)('texte hostile et planning du corpus : PDF produit, aucune requête, aucun script exécuté', async () => {
    const page = await browser!.newPage();
    const requests: string[] = [];
    page.on('request', (r) => requests.push(r.url()));
    const dialogs: string[] = [];
    page.on('dialog', (d) => {
      dialogs.push(d.message());
      void d.dismiss();
    });
    const hostile = '<script>alert(1)</script><img src="http://127.0.0.1:9/x.png" onerror="alert(2)"><link rel="stylesheet" href="http://127.0.0.1:9/s.css">';
    const planning = planningPrintDocument(parseMspdi(readFileSync(join(CORPUS_DIR, 'pieces', 'planning-projet.xml'), 'utf8')), hostile);
    planning.tables[0]!.rows.push(['99', hostile, '', '', '', '', '', '']);
    await page.setContent(printHtml(planning), { waitUntil: 'load' });
    const pdf = await page.pdf({ format: 'A4', landscape: true, printBackground: true });
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(1000);
    expect(requests).toEqual([]);
    expect(dialogs).toEqual([]);
    // Le texte hostile est affiché tel quel (texte), jamais interprété.
    expect(await page.locator('td', { hasText: '<script>alert(1)</script>' }).count()).toBe(1);
    expect(await page.locator('script, img, link[href]').count()).toBe(0);
    await page.close();
  }, 60_000);
});
