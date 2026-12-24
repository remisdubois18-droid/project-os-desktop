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
import type { Item } from '../../src/core/contracts/entities';
import { planningPrintDocument, printHtml, type PrintDocument } from '../../src/core/documents/print-html';
import { budgetExportDocument, computeBudget, resolveFinanceConfig } from '../../src/core/finance';
import { parseMspdi } from '../../src/core/imports/mspdi';
import { simpleMethod } from '../../src/core/methods/builtin';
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

  /** Mots coupés entre deux lignes et tableaux plus larges que la page, sur une page A4 paysage. */
  async function layout(doc: PrintDocument): Promise<{ cut: string[]; wide: number }> {
    const page = await browser!.newPage({ viewport: { width: Math.round((273 / 25.4) * 96), height: 800 } });
    await page.emulateMedia({ media: 'print' });
    await page.setContent(printHtml(doc), { waitUntil: 'load' });
    // En texte : la compilation de Vitest ajoute des aides qui n'existent pas dans la page.
    const out = await page.evaluate<{ cut: string[]; wide: number }>(`(() => {
      const cut = [];
      for (const cell of document.querySelectorAll('th, td')) {
        cell.normalize();
        const text = cell.textContent;
        const nodes = [];
        const walk = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        for (let at = 0, n = walk.nextNode(); n; at += n.length, n = walk.nextNode()) nodes.push([n, at]);
        const place = (i) => { const f = nodes.findLast(([, at]) => at <= i); return [f[0], i - f[1]]; };
        const whole = /^[−-]?\\d[\\d\\s.,/]* ?€?$/.test(text) ? /[^]+/g : /[^ \\n]+/g;
        for (const m of text.matchAll(whole)) {
          const range = document.createRange();
          range.setStart(...place(m.index));
          const [n, k] = place(m.index + m[0].length - 1);
          range.setEnd(n, k + 1);
          if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) cut.push(m[0]);
        }
      }
      const wide = [...document.querySelectorAll('table')].filter((t) => t.getBoundingClientRect().width > document.body.clientWidth + 1).length;
      return { cut, wide };
    })()`);
    await page.close();
    return out;
  }

  const register = (treatment: string): PrintDocument => ({
    title: 'Registre des risques',
    footer: '',
    tables: [
      {
        columns: ['Réf.', 'Risque', 'Statut', 'Probabilité', 'Impact', 'Niveau', 'Responsable', 'Coût ou gain', 'Délai (jours)', 'Stratégie', 'Traitement', 'Échéance du traitement'],
        rows: [
          ['RQ-1', 'Retard de livraison du module de calcul', 'Ouvert', 'Probable', 'Majeur', 'Critique', 'Camille Martin', '10\u00a0000,50 €', '15', 'Réduire', 'Prévoir une version de secours et vérifier chaque semaine l’avancement avec le prestataire.', '15/01/2027'],
          ['RQ-12', 'Données de départ incomplètes', 'Ouvert', 'Possible', 'Modéré', 'Modéré', 'Dominique Leroy', '4\u00a0000,00 €', '5', 'Accepter', treatment, '01/02/2027'],
        ],
      },
    ],
  });

  /** Budget de la méthode simple : une vingtaine de colonnes dans « Lignes », dépassement et virement compris. */
  function budget(): PrintDocument {
    let n = 0;
    const item = (typeKey: string, state: string, title: string, fields: Item['fields']) =>
      ({ id: `i${++n}`, projectId: 'p', typeKey, ref: `${typeKey === 'virement' ? 'V' : 'B'}-${n}`, title, state, fields, deletedAt: null, rev: 1 }) as unknown as Item;
    const lines = [
      item('ligne_budgetaire', 'demande', 'Prestation d’intégration', { categorie: 'prestation', nature: 'fonctionnement', montant_prevu: 30500, montant_engage: 24000, montant_realise: 25000, date_commande: '2026-12-04', date_prevue: '2027-01-13' }),
      item('ligne_budgetaire', 'demande', 'Serveur de sauvegarde', { categorie: 'materiel', nature: 'investissement', montant_prevu: 12000, date_commande: '2026-12-04', date_prevue: '2027-01-13' }),
    ];
    const items = [...lines, item('virement', 'valide', 'Serveur plus cher', { ligne_origine: lines[0]!.id, ligne_arrivee: lines[1]!.id, montant: 4000 })];
    const summary = computeBudget(simpleMethod, resolveFinanceConfig(simpleMethod), items, { enveloppe_budgetaire: 62000 });
    return budgetExportDocument({ summary, projectName: 'Projet', projectCode: null, today: '2026-12-24', footer: '' }).doc;
  }

  // registres-4 : « 46 50 / 0,00 € », « R / é / f. », « Critiqu / e » alors que la place ne manquait pas.
  it.skipIf(browser === null)('registre et budget : aucun montant, aucune référence, aucun mot coupé ; rien ne dépasse la page', async () => {
    expect(await layout(register('Contrôler les fichiers avant la reprise.'))).toEqual({ cut: [], wide: 0 });
    const doc = budget();
    expect(Math.max(...doc.tables.map((t) => t.columns.length))).toBeGreaterThan(20);
    expect(await layout(doc)).toEqual({ cut: [], wide: 0 });
  }, 60_000);

  it.skipIf(browser === null)('un mot de 200 caractères se coupe, seul ; quarante colonnes tiennent encore dans la page', async () => {
    const long = 'x'.repeat(200);
    expect(await layout(register(long))).toEqual({ cut: [long], wide: 0 });
    const columns = Array.from({ length: 40 }, (_, i) => `Colonne ${i + 1}`);
    expect((await layout({ title: 'Vue large', footer: '', tables: [{ columns, rows: [columns.map((_, i) => (i % 3 ? 'Responsabilités partagées' : '12\u00a0000,00 €'))] }] })).wide).toBe(0);
  }, 60_000);
});
