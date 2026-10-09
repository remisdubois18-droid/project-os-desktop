// Preuve conservée de l'impression PDF par Chromium (complète `tests/integration/documents-print-pdf-chromium.test.ts`,
// qui vérifie le PDF en mémoire) : même HTML imprimable (planning du corpus et texte hostile), même appel `page.pdf()`,
// PDF et capture écrits dans le dossier donné. Usage : node scripts/campagne/preuve-pdf-chromium.mjs <dossier>
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';

const out = resolve(process.argv[2] ?? 'preuves-pdf');
mkdirSync(out, { recursive: true });
const entry = join(out, 'impression.cjs');
await build({
  stdin: {
    contents: `
      import { readFileSync } from 'node:fs';
      import { join } from 'node:path';
      import { planningPrintDocument, printHtml } from './src/core/documents/print-html';
      import { parseMspdi } from './src/core/imports/mspdi';
      export function html(hostile, corpusDir) {
        const planning = planningPrintDocument(parseMspdi(readFileSync(join(corpusDir, 'pieces', 'planning-projet.xml'), 'utf8')), hostile);
        planning.tables[0].rows.push(['99', hostile, '', '', '', '', '', '']);
        return printHtml(planning);
      }`,
    resolveDir: process.cwd(),
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: entry,
  logLevel: 'warning',
});
const { html } = createRequire(import.meta.url)(entry);
const hostile = '<script>alert(1)</script><img src="http://127.0.0.1:9/x.png" onerror="alert(2)">';
const browser = await chromium.launch({ args: process.platform === 'linux' ? ['--no-sandbox'] : [] });
try {
  const page = await browser.newPage();
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.setContent(html(hostile, resolve('tests/fixtures/formats')), { waitUntil: 'load' });
  const pdf = await page.pdf({ format: 'A4', landscape: true, printBackground: true });
  writeFileSync(join(out, 'planning.pdf'), pdf);
  await page.screenshot({ path: join(out, 'planning.png'), fullPage: true });
  const facts = { chromium: browser.version(), octets: pdf.length, entete: pdf.subarray(0, 5).toString('latin1'), requetes: requests };
  writeFileSync(join(out, 'planning.json'), JSON.stringify(facts, null, 2));
  rmSync(entry);
  console.log(JSON.stringify(facts));
  if (facts.entete !== '%PDF-' || pdf.length <= 1000 || requests.length) process.exit(1);
} finally {
  await browser.close();
}
