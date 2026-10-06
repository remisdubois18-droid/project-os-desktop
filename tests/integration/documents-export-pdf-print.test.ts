/**
 * Décision Q-23, demande L-17 : export en PDF d'une vue (`documents.exportView`, format `pdf`) et d'un planning importé
 * comme pièce (`documents.exportPlanningPdf`) par le port d'impression (`ctx.print`), avec le double d'essai de la
 * coordination (`fakePrinter`) ; l'impression réelle est essayée dans l'application construite
 * (`tests/e2e/documents-export-pdf.spec.ts`). Refus : sans imprimeur, résultat qui n'est pas un PDF, bornes avant
 * l'impression, fichier existant (R-41), pas un planning ; rien d'écrit.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { sha256 } from '../../src/backend/util/hash';
import { PRINT_HTML_LIMITS } from '../../src/core/documents/print-html';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { CORPUS_DIR } from '../fixtures/formats/corpus';
import { testEnv, type TestEnv } from '../helpers/backend';
import { FAKE_PDF, fakePrinter, type FakePrinter } from '../helpers/print';

let env: TestEnv;
let app: BackendApp;
let printer: FakePrinter;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  printer = fakePrinter();
  app = env.makeApp({ printer });
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY })).id;
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Recenser les besoins <b>', fields: {} });
  await app.call('items.create', { projectId, typeKey: 'action', title: 'Rédiger le cahier', fields: {} });
});
afterEach(() => env.cleanup());

const importPiece = async (name: string) => (await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, ...name.split('/')), title: 'Planning' })).item.id;

describe('export en PDF par le port d’impression', () => {
  it('vue de la méthode en PDF : document imprimable transmis au port (A4 paysage), PDF écrit hors de l’espace (formats:pdf:export)', async () => {
    const target = join(env.root, 'actions.pdf');
    const r = await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'pdf', targetPath: target });
    expect(readFileSync(target).equals(Buffer.from(FAKE_PDF))).toBe(true);
    expect(r).toMatchObject({ path: target, format: 'pdf', rows: 2, truncated: 0, sha256: sha256(readFileSync(target)), replaced: false });
    expect(printer.calls).toHaveLength(1);
    expect(printer.calls[0]!.options).toEqual({ orientation: 'landscape', pageSize: 'A4' });
    const html = printer.calls[0]!.html;
    expect(html).toContain('<h1>Actions</h1><p class="sub">Refonte intranet</p>');
    expect(html).toContain('Recenser les besoins &lt;b&gt;');
    expect(html).toMatch(/<footer>Produit par Project OS le \d{1,2} \S+ \d{4} à \d{2}:\d{2}<\/footer>/u);
  });

  it('planning MPX et XML de projet en PDF : tâches et ressources, fichier écrit, aucune nouvelle version', async () => {
    for (const name of ['pieces/planning.mpx', 'pieces/planning-projet.xml']) {
      const documentId = await importPiece(name);
      const target = join(env.root, `${name.replace(/\W/g, '-')}.pdf`);
      const r = await app.call('documents.exportPlanningPdf', { documentId, targetPath: target });
      expect(r).toMatchObject({ path: target, version: 1, tasks: 2, resources: 1, replaced: false });
      expect(readFileSync(target).subarray(0, 5).toString('latin1')).toBe('%PDF-');
      const html = printer.calls.at(-1)!.html;
      expect(html).toContain('<h1>Refonte intranet</h1>');
      expect(html).toContain('<td>Étude préalable</td><td>2026-10-16</td>');
      expect(html).toContain('<h2>Ressources</h2>');
      expect((await app.call('documents.get', { documentId })).versions).toHaveLength(1);
    }
  });

  it('refus, rien d’écrit : sans imprimeur, résultat qui n’est pas un PDF, fichier existant non confirmé, pas un planning', async () => {
    // Sans imprimeur (essais, assistant) : UNSUPPORTED (espace distinct, ouvert par une application sans imprimeur).
    const env2 = testEnv();
    try {
      const bare = env2.makeApp();
      await bare.call('workspace.create', { directory: join(env2.workspacesDir, 'ws'), name: 'WS' });
      await bare.call('methods.importDefinition', { definition: noteMethod() });
      const p2 = (await bare.call('projects.create', { name: 'Sans imprimeur', code: 'SI', methodKey: NOTE_METHOD_KEY })).id;
      const none = join(env2.root, 'refus.pdf');
      await expect(bare.call('documents.exportView', { projectId: p2, viewKey: 'actions', format: 'pdf', targetPath: none })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
      expect(existsSync(none)).toBe(false);
    } finally {
      env2.cleanup();
    }
    const out = join(env.root, 'refus.pdf');
    // Imprimeur qui rend autre chose qu'un PDF : jamais cru.
    printer.htmlToPdf = async () => new TextEncoder().encode('<html>pas un PDF</html>');
    await expect(app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'pdf', targetPath: out })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringContaining('n’a pas produit un PDF') });
    const planning = await importPiece('pieces/planning.mpx');
    await expect(app.call('documents.exportPlanningPdf', { documentId: planning, targetPath: out })).rejects.toMatchObject({ code: 'VALIDATION' });
    expect(existsSync(out)).toBe(false);
    // Fichier existant sans confirmation (R-41) : refus avant toute impression.
    const restored = fakePrinter();
    printer.htmlToPdf = restored.htmlToPdf;
    const taken = join(env.root, 'pris.pdf');
    writeFileSync(taken, 'à garder');
    const before = printer.calls.length;
    await expect(app.call('documents.exportPlanningPdf', { documentId: planning, targetPath: taken })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(taken, 'utf8')).toBe('à garder');
    expect(printer.calls.length).toBe(before);
    // Pas un planning.
    const docx = (await app.call('documents.importFile', { projectId, typeKey: 'note', sourcePath: join(CORPUS_DIR, 'texte', 'note.docx'), title: 'Note' })).item.id;
    await expect(app.call('documents.exportPlanningPdf', { documentId: docx, targetPath: out })).rejects.toMatchObject({ code: 'UNSUPPORTED' });
    expect(existsSync(out)).toBe(false);
  });

  it('borne en lignes contrôlée avant l’impression (MC87-B-3) : refus nommé, nombre et borne cités, port jamais appelé', async () => {
    const saved = PRINT_HTML_LIMITS.maxRows;
    PRINT_HTML_LIMITS.maxRows = 1;
    try {
      const out = join(env.root, 'trop.pdf');
      await expect(app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'pdf', targetPath: out })).rejects.toMatchObject({
        code: 'VALIDATION',
        message: 'Impression impossible : 2 lignes, au-delà de 1 lignes par impression. Réduisez le contenu (recherche, filtre), puis recommencez.',
      });
      expect(printer.calls).toHaveLength(0);
      expect(existsSync(out)).toBe(false);
    } finally {
      PRINT_HTML_LIMITS.maxRows = saved;
    }
  });

  it('vue en PDF, règle R-41 (MC89-L-3) : fichier existant non confirmé refusé avant toute impression, fichier intact ; confirmé : remplacé', async () => {
    const taken = join(env.root, 'vue-existante.pdf');
    writeFileSync(taken, 'à garder');
    await expect(app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'pdf', targetPath: taken })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(readFileSync(taken, 'utf8')).toBe('à garder');
    expect(printer.calls).toHaveLength(0);
    expect(await app.call('documents.exportView', { projectId, viewKey: 'actions', format: 'pdf', targetPath: taken, overwrite: true })).toMatchObject({ replaced: true });
    expect(readFileSync(taken).equals(Buffer.from(FAKE_PDF))).toBe(true);
  });

  it('planning en PDF : borne en lignes contrôlée avant l’impression (MC89-L-3) ; tâches et ressources comptées', async () => {
    const documentId = await importPiece('pieces/planning.mpx');
    const saved = PRINT_HTML_LIMITS.maxRows;
    PRINT_HTML_LIMITS.maxRows = 2;
    try {
      const out = join(env.root, 'planning-trop.pdf');
      await expect(app.call('documents.exportPlanningPdf', { documentId, targetPath: out })).rejects.toMatchObject({
        code: 'VALIDATION',
        message: 'Impression impossible : 3 lignes, au-delà de 2 lignes par impression. Réduisez le contenu (recherche, filtre), puis recommencez.',
      });
      expect(printer.calls).toHaveLength(0);
      expect(existsSync(out)).toBe(false);
    } finally {
      PRINT_HTML_LIMITS.maxRows = saved;
    }
  });

  it('vue volumineuse par le produit (MC89-L-1) : refus nommé « 20 Mio » (VALIDATION, jamais une erreur interne), port jamais appelé, rien d’écrit', async () => {
    // Espace distinct : méthode avec une vue qui montre la description (texte long).
    const env3 = testEnv();
    try {
      const printer3 = fakePrinter();
      const big = env3.makeApp({ printer: printer3 });
      await big.call('workspace.create', { directory: join(env3.workspacesDir, 'ws'), name: 'WS' });
      const definition = noteMethod();
      definition.views.push({ key: 'actions_detail', label: 'Actions détaillées', kind: 'list', typeKeys: ['action'], columns: ['ref', 'title', 'description'] });
      await big.call('methods.importDefinition', { definition });
      const p3 = (await big.call('projects.create', { name: 'Volumineux', code: 'VOL', methodKey: NOTE_METHOD_KEY })).id;
      // 140 descriptions de 32 767 « & » (échappés en « &amp; », 5 octets) : plus de 20 Mio une fois imprimables.
      const amp = '&'.repeat(32_767);
      for (let k = 0; k < 140; k++) await big.call('items.create', { projectId: p3, typeKey: 'action', title: `A${k}`, fields: { description: amp } });
      const out = join(env3.root, 'volumineux.pdf');
      const started = Date.now();
      await expect(big.call('documents.exportView', { projectId: p3, viewKey: 'actions_detail', format: 'pdf', targetPath: out })).rejects.toMatchObject({
        code: 'VALIDATION',
        message: 'Impression impossible : le document dépasse 20 Mio. Réduisez le contenu, puis recommencez.',
      });
      expect(Date.now() - started).toBeLessThan(5_000);
      expect(printer3.calls).toHaveLength(0);
      expect(existsSync(out)).toBe(false);
    } finally {
      env3.cleanup();
    }
  }, 60_000);
});
