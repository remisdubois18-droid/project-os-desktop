/**
 * HTML imprimable (`core/documents/print-html.ts`, décision Q-23) imprimé en PDF par le Chromium des essais
 * (`page.pdf()` de Playwright, même moteur que `webContents.printToPDF` d'Electron) : PDF produit, **aucune requête**
 * émise (texte hostile compris), aucun script exécuté. Prépare le branchement du port de la coordination (demande L-17) ;
 * ne prouve pas `printToPDF` lui-même (processus principal, coordination). Ignoré proprement sans Chromium.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from '@playwright/test';
import { afterAll, describe, expect, it } from 'vitest';
import { planningPrintDocument, printHtml } from '../../src/core/documents/print-html';
import { parseMspdi } from '../../src/core/imports/mspdi';
import { CORPUS_DIR } from '../fixtures/formats/corpus';

// Chromium de Playwright ; à défaut (version des navigateurs installés différente), le lien `chromium` du dossier des
// navigateurs (`PLAYWRIGHT_BROWSERS_PATH`) s'il existe ; sinon l'essai est ignoré.
async function launch(): Promise<Browser | null> {
  const args = process.platform === 'linux' ? ['--no-sandbox'] : [];
  const fallback = process.env['PLAYWRIGHT_BROWSERS_PATH'] ? join(process.env['PLAYWRIGHT_BROWSERS_PATH'], 'chromium') : null;
  for (const executablePath of [undefined, ...(fallback && existsSync(fallback) ? [fallback] : [])]) {
    try {
      return await chromium.launch({ args, ...(executablePath ? { executablePath } : {}) });
    } catch {
      /* essai suivant */
    }
  }
  return null;
}
const browser = await launch();
afterAll(async () => {
  await browser?.close();
});

describe.skipIf(browser === null)('impression en PDF par Chromium', () => {
  it('texte hostile et planning du corpus : PDF produit, aucune requête, aucun script exécuté', async () => {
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
