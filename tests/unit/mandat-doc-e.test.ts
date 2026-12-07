/**
 * D-288, tranche Doc-E (L2.3-o) — matrice des formats avec « Modifier dans Project OS » (M) et « Diffuser » (D) ; toute
 * opération indispensable sans voie dans Project OS apparaît « écart bloquant ». Calcul pur (`core/formats/matrix.ts`) : ordre
 * des six opérations, états `blocking`, `todo`, `partial`, matrice réelle (exactement deux écarts bloquants : modifier un
 * classeur Excel et une présentation PowerPoint), en-têtes et cellules de `MATRICE.md`, incohérences signalées, libellés courts
 * sans fidélité ; l'écran des formats ne lit aucune donnée de projet (seuls l'état du convertisseur et du lecteur OneNote).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FORMAT_DECLARATIONS } from '../../src/core/formats/declarations';
import { FORMAT_INVENTORY } from '../../src/core/formats/inventory';
import { buildMatrix, cellLabel, cellShortLabel, declarationProblems, essentialCells, renderMatrixMarkdown } from '../../src/core/formats/matrix';
import { FORMAT_OPERATIONS, OPERATION_ABBREVIATIONS, OPERATION_LABELS, type FormatDeclaration, type InventoryFormat } from '../../src/core/formats/types';

const ROOT = join(__dirname, '..', '..');

describe('six opérations, dans l’ordre (I, P, G, E gardés en tête)', () => {
  it('libellés et abréviations M et D ajoutés en fin', () => {
    expect([...FORMAT_OPERATIONS]).toEqual(['import', 'preview', 'generate', 'export', 'edit', 'distribute']);
    expect(FORMAT_OPERATIONS.map((op) => OPERATION_ABBREVIATIONS[op])).toEqual(['I', 'P', 'G', 'E', 'M', 'D']);
    expect(OPERATION_LABELS.edit).toBe('Modifier dans Project OS');
    expect(OPERATION_LABELS.distribute).toBe('Diffuser');
  });
});

describe('états d’une opération indispensable', () => {
  const inv: InventoryFormat[] = [
    {
      key: 'x',
      extensions: ['.x'],
      label: 'X',
      family: 'text',
      origin: 'essai',
      lot: 'essai',
      expected: [{ module: 'documents', targets: { import: 3, export: 2, edit: 3, distribute: 3 }, essential: ['edit', 'distribute'] }],
    },
  ];
  const decl: FormatDeclaration[] = [
    {
      format: 'x',
      module: 'documents',
      operations: {
        import: { state: 'covered', fidelity: 3, proofs: ['tests/unit/a.test.ts'], detail: 'ok' },
        distribute: { state: 'covered', fidelity: 3, proofs: ['tests/unit/a.test.ts'], partial: 'copie seulement', detail: 'copie' },
      },
    },
  ];

  it('indispensable non déclaré : « écart bloquant » ; non indispensable non déclaré : « à faire » ; indispensable prouvé en partie : « partiel »', () => {
    const [row] = buildMatrix(inv, decl);
    expect(row!.cells.edit).toMatchObject({ state: 'blocking', target: 3, essential: true });
    expect(cellLabel(row!.cells.edit)).toBe('écart bloquant (cible F3)');
    expect(cellShortLabel(row!.cells.edit)).toBe('écart bloquant');
    expect(row!.cells.export.state).toBe('todo');
    expect(row!.cells.export.essential).toBeUndefined();
    expect(row!.cells.distribute).toMatchObject({ state: 'partial', fidelity: 3, essential: true });
    expect(cellLabel(row!.cells.distribute)).toBe('partiel F3 — copie seulement');
    expect(row!.cells.preview.state).toBe('na');
    expect(essentialCells([row!]).map((e) => [e.operation, e.cell.state])).toEqual([
      ['edit', 'blocking'],
      ['distribute', 'partial'],
    ]);
    // Module qui n'a encore rien déclaré : l'opération indispensable reste un écart bloquant (jamais « non déclaré » seul).
    const [silent] = buildMatrix(inv, []);
    expect(silent!.cells.edit.state).toBe('blocking');
    expect(silent!.cells.export.state).toBe('undeclared');
  });

  it('incohérences : indispensable sans cible, indispensable déclaré « non testé »', () => {
    const bad: InventoryFormat[] = [{ ...inv[0]!, expected: [{ module: 'documents', targets: { import: 3, edit: 3 }, essential: ['edit', 'distribute'] }] }];
    const untested: FormatDeclaration[] = [{ format: 'x', module: 'documents', operations: { edit: { state: 'untested', detail: 'sans preuve' } } }];
    expect(declarationProblems(bad, untested)).toEqual([
      'x/documents : edit indispensable déclaré non testé (prouvez-le ou retirez la déclaration : écart bloquant)',
      'x/documents : distribute indispensable alors que l’inventaire le dit sans objet',
    ]);
    expect(declarationProblems(inv, decl)).toEqual([]);
  });
});

describe('matrice réelle', () => {
  const rows = buildMatrix();
  const cell = (format: string, op: (typeof FORMAT_OPERATIONS)[number]) => rows.find((r) => r.format.key === format && r.module === 'documents')!.cells[op];

  it('exactement deux écarts bloquants : modifier un classeur Excel et une présentation PowerPoint', () => {
    const blocking = essentialCells(rows).filter((e) => e.cell.state === 'blocking');
    expect(blocking.map((e) => `${e.row.format.key}/${e.row.module}/${e.operation}`)).toEqual(['xlsx/documents/edit', 'pptx/documents/edit']);
    expect(essentialCells(rows).map((e) => `${e.row.format.key}:${e.operation}:${e.cell.state}`)).toEqual([
      'docx:edit:partial',
      'docx:distribute:partial',
      'xlsx:edit:blocking',
      'xlsx:distribute:partial',
      'pptx:edit:blocking',
      'pptx:distribute:partial',
      'pdf:distribute:partial',
    ]);
    expect(declarationProblems()).toEqual([]);
  });

  it('DOCX « Modifier » partiel F2 ; « Diffuser » partiel F3 sur DOCX, XLSX, PPTX, PDF et ODT ; ODT « Modifier » à faire ; autres formats sans objet', () => {
    expect(cellLabel(cell('docx', 'edit'))).toMatch(/^partiel F2 — Titre, intertitres, champs/);
    for (const f of ['docx', 'xlsx', 'pptx', 'pdf', 'odt']) {
      expect(cell(f, 'distribute'), f).toMatchObject({ state: 'partial', fidelity: 3, proofs: ['tests/integration/mandat-doc-e.test.ts'] });
      expect(cell(f, 'distribute').converter, f).toBeUndefined();
    }
    expect(cell('odt', 'edit').state).toBe('todo');
    expect(cell('pdf', 'edit').state).toBe('na');
    for (const r of rows) {
      if (['docx', 'xlsx', 'pptx', 'pdf', 'odt'].includes(r.format.key) && r.module === 'documents') continue;
      expect(r.cells.edit.state, `${r.format.key}/${r.module}`).toBe('na');
      expect(r.cells.distribute.state, `${r.format.key}/${r.module}`).toBe('na');
    }
  });

  it('libellés courts de l’écran et sous-ensembles sans code de fidélité (F1 à F3)', () => {
    for (const r of rows) {
      for (const op of FORMAT_OPERATIONS) {
        expect(cellShortLabel(r.cells[op])).not.toMatch(/F\d/u);
        if (r.cells[op].partial && (op === 'edit' || op === 'distribute')) expect(r.cells[op].partial).not.toMatch(/\bF[1-3]\b/u);
      }
    }
  });

  it('MATRICE.md : en-tête I, P, G, E, M, D, même nombre de cellules sur chaque ligne, légende dérivée, section des opérations indispensables', () => {
    const text = renderMatrixMarkdown();
    const header = '| Format | Extensions | Module (responsable) | I | P | G | E | M | D | Lot |';
    const lines = text.split('\n');
    const headers = lines.filter((l) => l.startsWith('| Format | Extensions | Module (responsable) | I |'));
    expect(headers.length).toBeGreaterThan(5);
    for (const h of headers) expect(h).toBe(header);
    const cellsOf = (l: string) => l.replace(/\\\|/g, '').split('|').length;
    // Toute ligne d'un tableau de famille a autant de cellules que l'en-tête.
    let inFamily = false;
    for (const l of lines) {
      if (l === header) inFamily = true;
      else if (!l.startsWith('|')) inFamily = false;
      if (inFamily) expect(cellsOf(l), l.slice(0, 80)).toBe(cellsOf(header));
    }
    expect(text).toContain('Opérations : I = importer, P = prévisualiser, G = générer, E = exporter, M = modifier dans Project OS, D = diffuser.');
    expect(text).toContain('« écart bloquant » = opération indispensable');
    expect(text).toContain('## Opérations indispensables');
    expect(text).toContain('2 écarts bloquants : Classeur Excel (Modifier dans Project OS), Présentation PowerPoint (Modifier dans Project OS).');
    expect(text).toContain('| Classeur Excel | `.xlsx` | Documents (chantier L) | Modifier dans Project OS | **écart bloquant (cible F3)** |');
    expect(text.indexOf('## Opérations indispensables')).toBeLessThan(text.indexOf('## Preuves et limites'));
  });

  it('chaque opération indispensable a une cible dans l’inventaire', () => {
    for (const f of FORMAT_INVENTORY) for (const e of f.expected) for (const op of e.essential ?? []) expect(e.targets[op], `${f.key} ${op}`).toBeTruthy();
    // Les déclarations ne citent M et D que là où l'inventaire les attend.
    for (const d of FORMAT_DECLARATIONS) {
      for (const op of ['edit', 'distribute'] as const) if (d.operations[op]) expect(['docx', 'xlsx', 'pptx', 'pdf', 'odt'], `${d.format} ${op}`).toContain(d.format);
    }
  });
});

describe('textes des cases fidèles au produit (relecture de la tranche, réserves R2 et R3)', () => {
  const rows = buildMatrix();
  it('R2 — « Diffuser » nomme le geste de l’écran : bouton « Exporter une copie… » de la version, dont le libellé réel commence ainsi', () => {
    const distribute = rows.filter((r) => r.cells.distribute.state === 'partial');
    expect(distribute.map((r) => r.format.key)).toEqual(['docx', 'odt', 'xlsx', 'pptx', 'pdf']);
    for (const r of distribute) expect(r.cells.distribute.partial, r.format.key).toMatch(/^Bouton « Exporter une copie… » de la version : copie à l’identique/u);
    const action = readFileSync(join(ROOT, 'src', 'renderer', 'features', 'documents', 'ExportOfficeAction.tsx'), 'utf8');
    expect(action).toContain('const label = extension ? `Exporter une copie (${extension})…` : \'Exporter une copie…\';');
  });

  it('R3 — DOCX « Modifier » : commentaires et révisions montrés verrouillés, ni acceptés ni refusés (jamais « non listés »)', () => {
    const edit = rows.find((r) => r.format.key === 'docx' && r.module === 'documents')!.cells.edit;
    expect(edit.partial).toContain('commentaires et révisions : montrés verrouillés avec leur motif, ni acceptés ni refusés dans Project OS');
    expect(cellLabel(edit)).not.toContain('non listés');
  });
});

describe('accès limité : l’écran ne lit aucune donnée de projet', () => {
  it('FormatsPage n’appelle que l’état du convertisseur et du lecteur OneNote', () => {
    const page = readFileSync(join(ROOT, 'src', 'renderer', 'features', 'documents', 'FormatsPage.tsx'), 'utf8');
    const calls = (src: string) => [...src.matchAll(/call\(\s*'([\w.]+)'/g)].map((m) => m[1]);
    expect(calls(page)).toEqual(['documents.oneStatus']);
    expect(page).not.toMatch(/useProject|projectId|invoke\(/);
    // Le seul bloc importé qui appelle l'application : l'état du convertisseur.
    expect([...page.matchAll(/import \{ ([^}]+) \} from '\.\/ExportPdfAction'/g)].map((m) => m[1]!.trim())).toEqual(['ConverterStatusBlock']);
    const exportPdf = readFileSync(join(ROOT, 'src', 'renderer', 'features', 'documents', 'ExportPdfAction.tsx'), 'utf8');
    const start = exportPdf.indexOf('export function ConverterStatusBlock');
    expect(start).toBeGreaterThanOrEqual(0);
    const next = exportPdf.indexOf('\nexport ', start + 10);
    expect(calls(exportPdf.slice(start, next < 0 ? undefined : next))).toEqual(['documents.converterStatus']);
  });
});
