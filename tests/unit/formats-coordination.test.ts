/**
 * Déclarations de formats des modules de la coordination (écart EC-45) : import de projets (UC-06) et journal (UC-37).
 * Leur branchement dans la liste agrégée appartient au chantier L ; ce test vérifie dès maintenant qu'une fois
 * branchées elles donnent les cases attendues de l'inventaire. Les preuves (marques `formats:…` dans les titres des
 * tests cités) sont exécutées par `formats-matrix.test.ts` après le branchement.
 */
import { describe, expect, it } from 'vitest';
import { AUDIT_FORMATS } from '../../src/core/backup/formats';
import { FORMAT_DECLARATIONS } from '../../src/core/formats/declarations';
import { FORMAT_INVENTORY } from '../../src/core/formats/inventory';
import { buildMatrix } from '../../src/core/formats/matrix';
import type { FormatOperation } from '../../src/core/formats/types';
import { IMPORTS_FORMATS } from '../../src/core/imports/formats';

describe('déclarations de formats de la coordination (EC-45)', () => {
  const extra = [...IMPORTS_FORMATS, ...AUDIT_FORMATS];
  const rows = buildMatrix(FORMAT_INVENTORY, [...FORMAT_DECLARATIONS.filter((d) => d.module !== 'imports' && d.module !== 'audit'), ...extra]);

  it('chaque déclaration correspond à une ligne attendue de l’inventaire, sans opération hors cible', () => {
    for (const d of extra) {
      const format = FORMAT_INVENTORY.find((f) => f.key === d.format);
      expect(format, d.format).toBeDefined();
      const expected = format!.expected.find((e) => e.module === d.module);
      expect(expected, `${d.format} × ${d.module}`).toBeDefined();
      for (const [op, decl] of Object.entries(d.operations)) {
        expect(expected!.targets[op as FormatOperation], `${d.format} ${op}`).toBeTruthy();
        expect(decl!.state === 'covered' && decl!.proofs.length > 0, `${d.format} ${op} : preuve`).toBe(true);
      }
    }
  });

  it('import CSV, XLSX, Access et ODB, aperçu CSV/XLSX, export du journal : couverts ; autres imports de la coordination à faire', () => {
    const cell = (format: string, module: string, op: 'import' | 'preview' | 'export') =>
      rows.find((r) => r.format.key === format && r.module === module)?.cells[op].state;
    expect(cell('csv', 'imports', 'import')).toBe('covered');
    expect(cell('csv', 'imports', 'preview')).toBe('covered');
    expect(cell('xlsx', 'imports', 'import')).toBe('covered');
    expect(cell('xlsx', 'imports', 'preview')).toBe('covered');
    expect(cell('csv', 'audit', 'export')).toBe('covered');
    expect(cell('accdb', 'imports', 'import')).toBe('covered');
    expect(IMPORTS_FORMATS.find((d) => d.format === 'accdb')!.operations.import).toMatchObject({ fidelity: 2, proofs: ['tests/integration/imports-access.test.ts'] });
    expect(cell('odb', 'imports', 'import')).toBe('covered');
    expect(IMPORTS_FORMATS.find((d) => d.format === 'odb')!.operations.import).toMatchObject({ fidelity: 2, proofs: ['tests/integration/imports-odb-lecteur.test.ts'] });
    const importRows = rows.filter((r) => r.module === 'imports' && !['csv', 'xlsx', 'accdb', 'odb'].includes(r.format.key));
    for (const r of importRows) expect(r.cells.import.state, r.format.key).toBe('todo');
  });

  it('matrice du produit : vCard, MPX et XML de projet couverts par le lot R6 (chantier R, branché par L), jamais déclarés deux fois (MC12-L-1)', () => {
    const real = buildMatrix(FORMAT_INVENTORY, FORMAT_DECLARATIONS);
    for (const key of ['vcf', 'mpp']) {
      const row = real.find((r) => r.format.key === key && r.module === 'imports');
      expect(row?.cells.import.state, key).toBe(key === 'mpp' ? 'partial' : 'covered');
      expect(row?.cells.preview.state, key).toBe(key === 'mpp' ? 'partial' : 'covered');
      expect(FORMAT_DECLARATIONS.filter((d) => d.format === key && d.module === 'imports')).toHaveLength(1);
    }
  });
});
