/**
 * Chantier L, lot FMT-0 — matrice des formats prouvée : déclarations cohérentes, preuves réelles, adaptateurs et
 * déclarations en correspondance, matrice commitée identique à la matrice produite, corpus reproductible, aucun format
 * de l'inventaire confirmé (FORMATS.md §3) retiré.
 *
 * Régénération (qui intègre) : `UPDATE_FORMATS_MATRIX=1 npx vitest run tests/unit/formats-matrix.test.ts` ;
 * corpus : `UPDATE_FORMATS_CORPUS=1 npx vitest run tests/unit/formats-matrix.test.ts`.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { ADAPTERS } from '../../src/backend/modules/documents/adapters';
import { FORMAT_DECLARATIONS } from '../../src/core/formats/declarations';
import { DOCUMENTS_FORMATS } from '../../src/core/formats/documents';
import { FORMAT_INVENTORY } from '../../src/core/formats/inventory';
import { buildMatrix, cellLabel, declarationProblems, renderMatrixMarkdown, requiredProofs } from '../../src/core/formats/matrix';
import { FORMAT_OPERATIONS, proofTag, type FormatDeclaration, type InventoryFormat } from '../../src/core/formats/types';
import { buildCorpusFile, CORPUS, CORPUS_DIR, corpusContent } from '../fixtures/formats/corpus';

const ROOT = join(__dirname, '..', '..');
const MATRIX_FILE = join(ROOT, 'docs', 'formats', 'MATRICE.md');
const tmp = mkdtempSync(join(tmpdir(), 'formats-matrix-'));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe('déclarations et preuves (formats:matrice)', () => {
  it('déclarations cohérentes avec l’inventaire : aucun doublon, aucun module inattendu, aucune case couverte sans preuve', () => {
    expect(declarationProblems()).toEqual([]);
  });

  it('chaque case « couverte » est prouvée : le fichier de test cité existe et porte la marque de la case', () => {
    const proofs = requiredProofs();
    expect(proofs.length).toBeGreaterThan(0);
    const missing = proofs.filter((p) => !existsSync(join(ROOT, p.file)) || !readFileSync(join(ROOT, p.file), 'utf8').includes(p.tag));
    expect(missing).toEqual([]);
  });

  it('chaque adaptateur déclare ses formats ; toute déclaration du module Documents a son adaptateur (et ses extensions)', () => {
    const fromAdapters = ADAPTERS.flatMap((a) => a.declarations);
    expect(new Set(fromAdapters)).toEqual(new Set(DOCUMENTS_FORMATS));
    expect(fromAdapters).toHaveLength(DOCUMENTS_FORMATS.length);
    for (const a of ADAPTERS) {
      const declared = a.declarations.flatMap((d) => FORMAT_INVENTORY.find((f) => f.key === d.format)!.extensions).sort();
      expect(declared).toEqual([...a.extensions].sort());
    }
    // La liste agrégée contient les déclarations du module Documents.
    for (const d of DOCUMENTS_FORMATS) expect(FORMAT_DECLARATIONS).toContain(d);
  });

  it('aucune réduction silencieuse : chaque extension de FORMATS.md §3 figure à l’inventaire et dans la matrice', () => {
    const design = readFileSync(join(ROOT, 'docs', 'conception', 'FORMATS.md'), 'utf8');
    const section = design.slice(design.indexOf('## 3.'), design.indexOf('## 4.'));
    const extensions = [...new Set([...section.matchAll(/`(\.[a-z0-9]+)`/g)].map((m) => m[1]!))];
    expect(extensions.length).toBeGreaterThan(40);
    const known = new Set(FORMAT_INVENTORY.flatMap((f) => f.extensions));
    expect(extensions.filter((e) => !known.has(e))).toEqual([]);
    const rows = buildMatrix();
    for (const f of FORMAT_INVENTORY) expect(rows.some((r) => r.format.key === f.key)).toBe(true);
  });
});

describe('calcul de la matrice (formats:matrice)', () => {
  const inv: InventoryFormat[] = [
    {
      key: 'x',
      extensions: ['.x'],
      label: 'X',
      family: 'text',
      origin: 'essai',
      lot: 'FMT-0',
      expected: [
        { module: 'documents', targets: { import: 3, preview: 2, generate: 3, export: null } },
        { module: 'connectors', targets: { import: 2 } },
      ],
    },
  ];

  it('couvert seulement avec preuve ; « couvert » sans preuve affiché « non testé » ; cible sans déclaration « à faire » ; module muet « non déclaré »', () => {
    const decl: FormatDeclaration[] = [
      {
        format: 'x',
        module: 'documents',
        operations: {
          import: { state: 'covered', fidelity: 3, proofs: ['tests/unit/a.test.ts'], detail: 'ok' },
          preview: { state: 'covered', fidelity: 1, proofs: [], detail: 'sans preuve' },
        },
      },
    ];
    const [docs, conn] = buildMatrix(inv, decl);
    expect(cellLabel(docs!.cells.import)).toBe('couvert F3');
    expect(cellLabel(docs!.cells.preview)).toBe('non testé (F1 visé)');
    expect(cellLabel(docs!.cells.generate)).toBe('à faire (cible F3)');
    expect(cellLabel(docs!.cells.export)).toBe('sans objet');
    expect(cellLabel(conn!.cells.import)).toBe('non déclaré par son module (cible F2)');
    expect(declarationProblems(inv, decl)).toEqual(['x/documents : preview couvert sans preuve']);
  });

  it('incohérences signalées : format inconnu, module inattendu, opération sans objet, preuve hors des tests', () => {
    const decl: FormatDeclaration[] = [
      { format: 'inconnu', module: 'documents', operations: {} },
      { format: 'x', module: 'audit', operations: {} },
      { format: 'x', module: 'documents', operations: { export: { state: 'covered', fidelity: 3, proofs: ['src/x.ts'], detail: '' } } },
    ];
    expect(declarationProblems(inv, decl)).toEqual([
      'inconnu/documents : format absent de l’inventaire',
      'x/audit : module non attendu pour ce format (ajoutez-le à l’inventaire par une demande au chantier L)',
      'x/documents : export déclaré alors que l’inventaire le dit sans objet',
      'x/documents : export : preuve hors des tests (src/x.ts)',
    ]);
  });

  it('état réel : DOCX, DOTX, ODT, OTT couverts ; formats des autres modules « non déclaré » (jamais couverts)', () => {
    const rows = buildMatrix();
    for (const key of ['docx', 'dotx', 'odt', 'ott']) {
      const row = rows.find((r) => r.format.key === key && r.module === 'documents')!;
      expect(FORMAT_OPERATIONS.map((op) => cellLabel(row.cells[op]))).toEqual(['couvert F3', 'couvert F1', 'couvert F3', 'couvert F3']);
    }
    const external = rows.filter((r) => r.module !== 'documents');
    expect(external.length).toBeGreaterThan(0);
    for (const r of external) for (const op of FORMAT_OPERATIONS) expect(['undeclared', 'na']).toContain(r.cells[op].state);
    expect(proofTag('odt', 'generate')).toBe('formats:odt:generate');
  });
});

describe('matrice commitée et corpus reproductible (formats:matrice)', () => {
  it('docs/formats/MATRICE.md est identique à la matrice produite par les déclarations', () => {
    const produced = renderMatrixMarkdown();
    if (process.env.UPDATE_FORMATS_MATRIX === '1') writeFileSync(MATRIX_FILE, produced);
    expect(existsSync(MATRIX_FILE)).toBe(true);
    expect(readFileSync(MATRIX_FILE, 'utf8')).toBe(produced);
  });

  it('chaque fichier du corpus commité a le contenu que produit le script de génération', () => {
    for (const f of CORPUS) {
      const committed = join(CORPUS_DIR, f.file);
      if (process.env.UPDATE_FORMATS_CORPUS === '1') buildCorpusFile(f, committed);
      const fresh = buildCorpusFile(f, join(tmp, f.file));
      expect(existsSync(committed), f.file).toBe(true);
      expect(corpusContent(committed), f.file).toBe(corpusContent(fresh));
    }
    // Chaque format couvert du module Documents a au moins un fichier exploitable dans le corpus.
    for (const d of DOCUMENTS_FORMATS) expect(CORPUS.some((f) => f.format === d.format && f.kind === 'valid'), d.format).toBe(true);
  });
});
